import { NativeEventEmitter, NativeModules } from 'react-native';
import TCPHttpServer from './tcpHttpServer';
import { getIceRemoteHTML } from './iceRemoteHtml';
import { CURRENT_APP_VERSION } from './iceUpdate';
import { icetvClient } from './icetv';
import { getPosterCandidates } from './imageUrl';
import { searchAllSources } from './localSources';
import { BangumiCalendarDay, DoubanItem, VideoGroup } from './iceTypes';
import {
  CHANNEL_TITLE,
  ChannelOption,
  PRIMARY_OPTIONS,
  SECONDARY_OPTIONS,
  todayWeekday,
  WEEKDAYS,
} from '@/constants/IceTheme';
import { useIceStore } from '@/stores/iceStore';

export type RemoteAction =
  | { type: 'search'; query: string }
  | { type: 'searchPlay'; index: number }
  | { type: 'playDouban'; title: string; year?: string; poster?: string }
  | {
      type: 'playSourceItem';
      id: string;
      title: string;
      poster?: string;
      year?: string;
      source: string;
      sourceName?: string;
    }
  | { type: 'playPhoneSearch'; index: number }
  | { type: 'playRecord'; key: string }
  | { type: 'playFav'; key: string }
  | {
      type: 'nav';
      route:
        | '/'
        | '/channel'
        | '/live'
        | '/search'
        | '/me'
        | '/settings'
        | 'back';
      channelType?: 'movie' | 'tv' | 'anime' | 'show' | 'short' | 'manju';
    }
  | {
      type: 'player';
      cmd:
        | 'togglePlay'
        | 'seekBack'
        | 'seekForward'
        | 'seekTo'
        | 'prevEp'
        | 'nextEp'
        | 'selectEp'
        | 'selectSource'
        | 'setRate'
        | 'toggleFav'
        | 'fullscreen'
        | 'speedTest'
        | 'setVolume'
        | 'toggleMute';
      value?: number;
    }
  | {
      type: 'live';
      cmd: 'selectChannel' | 'selectLine' | 'selectSource' | 'fullscreen' | 'retry' | 'speedTest' | 'setVolume' | 'toggleMute';
      value?: string | number;
    }
  | {
      type: 'update';
      cmd: 'check' | 'install';
    };

export interface RemoteLiveState {
  active: boolean;
  sourceKey: string;
  sourceName: string;
  sources: Array<{ key: string; name: string }>;
  currentGroupKey: string;
  currentChannelName: string;
  lineIndex: number;
  lineCount: number;
  fullscreen: boolean;
  loading: boolean;
  errorText: string;
  speedTesting?: boolean;
  lineSpeeds?: Array<{ index: number; ok: boolean; latencyMs: number }>;
  channelCount?: number;
  channelsVersion?: number;
  channels: Array<{ groupKey: string; name: string; lineCount: number }>;
}

export interface RemotePlayerState {
  active: boolean;
  title: string;
  sourceName: string;
  epIndex: number;
  epCount: number;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  rate: number;
  fullscreen: boolean;
  isFav: boolean;
  speedTesting?: boolean;
  sources: Array<{
    index: number;
    name: string;
    epCount: number;
    active: boolean;
    latencyMs?: number;
    speedOk?: boolean;
  }>;
}

export interface RemoteSearchState {
  query: string;
  loading: boolean;
  results: Array<{ index: number; title: string; year: string; sourceCount: number }>;
}

export interface RemoteUpdateState {
  currentVersion: string;
  checking: boolean;
  hasUpdate: boolean;
  latestVersion: string;
  notes: string;
  downloading: boolean;
  progress: number;
  message: string;
  error: string;
}

export interface RemoteSyncState {
  page: 'home' | 'channel' | 'live' | 'play' | 'search' | 'me' | 'settings';
  volume: number; // 0..100
  muted: boolean;
  live: RemoteLiveState;
  player: RemotePlayerState;
  search: RemoteSearchState;
  update: RemoteUpdateState;
}

type ActionListener = (action: RemoteAction) => void;
type ConnectListener = () => void;

interface BrowseItemDTO {
  id?: string;
  title: string;
  poster: string;
  rate: string;
  year: string;
  source?: string;
  sourceName?: string;
}

interface BrowseResponseDTO {
  cat: string;
  items?: BrowseItemDTO[];
  sections?: Array<{ key: string; title: string; items: BrowseItemDTO[] }>;
  primaryOptions?: ChannelOption[];
  secondaryOptions?: ChannelOption[];
  weekdayOptions?: ChannelOption[];
  classes?: Array<{ id: string; name: string }>;
  activePrimary?: string;
  activeSecondary?: string;
  activeWeekday?: string;
  activeClassId?: string;
  page?: number;
  hasMore?: boolean;
  message?: string;
}

function fastPoster(raw?: string): string {
  const cands = getPosterCandidates(raw, 'card');
  return cands[0]?.uri || raw || '';
}

function parseQueryParam(url: string, key: string): string {
  const qIdx = url.indexOf('?');
  if (qIdx < 0) return '';
  const pairs = url.slice(qIdx + 1).split('&');
  for (const p of pairs) {
    const [k, v = ''] = p.split('=');
    if (k === key) {
      try {
        return decodeURIComponent(v.replace(/\+/g, ' '));
      } catch {
        return v;
      }
    }
  }
  return '';
}

function bangumiByWeekday(days: BangumiCalendarDay[], weekday: string): BrowseItemDTO[] {
  const day = days.find((d) => d.weekday?.en === weekday);
  return (day?.items || []).map((it) => ({
    id: String(it.id),
    title: it.name_cn || it.name,
    poster: fastPoster(it.images?.large || it.images?.common || it.images?.medium || ''),
    rate: it.rating?.score ? it.rating.score.toFixed(1) : '',
    year: (it.air_date || '').slice(0, 4),
  }));
}

class IceRemoteService {
  private server = new TCPHttpServer();
  private nativeServer = (NativeModules as any).NativeRemoteServer || null;
  private nativeEmitter: NativeEventEmitter | null = null;
  private listeners = new Set<ActionListener>();
  private connectListeners = new Set<ConnectListener>();
  private serverUrl = '';
  private browseCache = new Map<string, { ts: number; data: BrowseResponseDTO }>();
  private lastPhoneSearchGroups: VideoGroup[] = [];
  private nativeSyncTimer: ReturnType<typeof setTimeout> | null = null;

  private state: RemoteSyncState = {
    page: 'home',
    volume: 100,
    muted: false,
    live: {
      active: false,
      sourceKey: '',
      sourceName: '',
      sources: [],
      currentGroupKey: '',
      currentChannelName: '',
      lineIndex: 0,
      lineCount: 0,
      fullscreen: false,
      loading: false,
      errorText: '',
      channels: [],
    },
    player: {
      active: false,
      title: '',
      sourceName: '',
      epIndex: 0,
      epCount: 0,
      isPlaying: false,
      positionSec: 0,
      durationSec: 0,
      rate: 1,
      fullscreen: false,
      isFav: false,
      sources: [],
    },
    search: {
      query: '',
      loading: false,
      results: [],
    },
    update: {
      currentVersion: CURRENT_APP_VERSION,
      checking: false,
      hasUpdate: false,
      latestVersion: '',
      notes: '',
      downloading: false,
      progress: 0,
      message: '',
      error: '',
    },
  };

  constructor() {
    if (this.nativeServer) {
      this.nativeEmitter = new NativeEventEmitter(this.nativeServer);
      this.nativeEmitter.addListener('IceRemoteClientConnect', () => {
        this.connectListeners.forEach((fn) => fn());
      });
      this.nativeEmitter.addListener('IceRemoteAction', (ev: { body?: string }) => {
        try {
          const action = JSON.parse(ev?.body || '{}') as RemoteAction;
          if (action && action.type) {
            this.listeners.forEach((fn) => fn(action));
          }
        } catch {
          // ignore invalid json
        }
      });
      this.nativeEmitter.addListener('IceRemoteApiRequest', async (ev: { reqId: string; url: string }) => {
        try {
          const body = await this.handleApiRequest(ev.url || '');
          this.nativeServer.resolveApiRequest(ev.reqId, body);
        } catch (e: any) {
          this.nativeServer.resolveApiRequest(
            ev.reqId,
            JSON.stringify({ error: String(e?.message || e), items: [], results: [] }),
          );
        }
      });
    } else {
      this.server.setRequestHandler(async (req) => {
        const jsonHeaders: Record<string, string> = {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        };

        if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?'))) {
          this.connectListeners.forEach((fn) => fn());
          return {
            statusCode: 200,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
              Pragma: 'no-cache',
              Expires: '0',
            } as Record<string, string>,
            body: getIceRemoteHTML(),
          };
        }

        if (req.method === 'GET' && (req.url === '/api/ping' || req.url.startsWith('/api/ping?'))) {
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body: JSON.stringify({
              ok: true,
              app: 'IceTV-TV',
              version: CURRENT_APP_VERSION,
              page: this.state.page,
            }),
          };
        }

        if (req.method === 'GET' && (req.url === '/state' || req.url.startsWith('/state?'))) {
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body: this.serializeLiteState(),
          };
        }

        if (req.method === 'GET' && req.url.startsWith('/api/live-channels')) {
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body: this.serializeLiveChannels(),
          };
        }

        if (
          req.method === 'GET' &&
          (req.url.startsWith('/api/browse') ||
            req.url.startsWith('/api/search') ||
            req.url.startsWith('/api/mine'))
        ) {
          const body = await this.handleApiRequest(req.url);
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body,
          };
        }

        if (req.method === 'POST' && req.url === '/action') {
          try {
            const action = JSON.parse(req.body || '{}') as RemoteAction;
            if (action && action.type) {
              this.listeners.forEach((fn) => fn(action));
            }
            return {
              statusCode: 200,
              headers: jsonHeaders,
              body: JSON.stringify({ ok: true }),
            };
          } catch {
            return {
              statusCode: 400,
              headers: jsonHeaders,
              body: JSON.stringify({ error: 'Invalid JSON' }),
            };
          }
        }

        return {
          statusCode: 404,
          headers: { 'Content-Type': 'text/plain' },
          body: 'Not Found',
        };
      });
    }
  }

  private serializeLiteState(): string {
    const { channels: _omitted, ...liveLite } = this.state.live;
    return JSON.stringify({
      ...this.state,
      live: {
        ...liveLite,
        channelCount: this.state.live.channels.length,
        channelsVersion: this.state.live.channelsVersion || 0,
      },
    });
  }

  private serializeLiveChannels(): string {
    return JSON.stringify({
      version: this.state.live.channelsVersion || 0,
      channels: this.state.live.channels || [],
    });
  }

  private pushNativeState() {
    if (!this.nativeServer) return;
    if (this.nativeSyncTimer) return;
    this.nativeSyncTimer = setTimeout(() => {
      this.nativeSyncTimer = null;
      try {
        this.nativeServer.updateStateJson(this.serializeLiteState());
      } catch {
        // ignore
      }
    }, 80);
  }

  private async handleApiRequest(url: string): Promise<string> {
    if (url.startsWith('/api/browse')) {
      const cat = parseQueryParam(url, 'cat') || 'home';
      const primary = parseQueryParam(url, 'primary');
      const secondary = parseQueryParam(url, 'secondary');
      const weekday = parseQueryParam(url, 'weekday');
      const classId = parseQueryParam(url, 'classId');
      const page = Math.max(1, parseInt(parseQueryParam(url, 'page') || '1', 10) || 1);
      const data = await this.handleBrowse({ cat, primary, secondary, weekday, classId, page });
      return JSON.stringify(data);
    }

    if (url.startsWith('/api/search')) {
      const q = parseQueryParam(url, 'q').trim();
      if (!q) return JSON.stringify({ results: [] });
      try {
        const disabled = useIceStore.getState().disabledSources;
        const res = await searchAllSources(q, disabled);
        this.lastPhoneSearchGroups = res.groups || [];
        const results = this.lastPhoneSearchGroups.slice(0, 36).map((g, idx) => ({
          index: idx,
          title: g.title,
          year: g.year || '',
          poster: fastPoster(g.poster),
          sourceCount: g.variants.length,
          epCount: g.variants[0]?.episodes?.length || 0,
        }));
        return JSON.stringify({ results });
      } catch (e: any) {
        return JSON.stringify({ results: [], error: String(e?.message || e) });
      }
    }

    if (url.startsWith('/api/mine')) {
      const st = useIceStore.getState();
      const records = Object.entries(st.records || {})
        .sort((a, b) => (b[1].save_time || 0) - (a[1].save_time || 0))
        .slice(0, 24)
        .map(([key, r]) => ({
          key,
          title: r.title,
          poster: fastPoster(r.poster),
          epIndex: r.index ?? 0,
          pct: r.duration ? Math.min(100, Math.round(((r.time || 0) / r.duration) * 100)) : 0,
        }));
      const favorites = Object.entries(st.favorites || {})
        .sort((a, b) => (b[1].save_time || 0) - (a[1].save_time || 0))
        .slice(0, 24)
        .map(([key, f]) => ({
          key,
          title: f.title,
          poster: fastPoster(f.poster),
          sourceName: f.source_name || '',
        }));
      return JSON.stringify({ records, favorites });
    }

    return JSON.stringify({ error: 'Not Found' });
  }

  private async handleBrowse(params: {
    cat: string;
    primary: string;
    secondary: string;
    weekday: string;
    classId: string;
    page: number;
  }): Promise<BrowseResponseDTO> {
    const { cat, page } = params;
    const cacheKey = `${cat}|${params.primary}|${params.secondary}|${params.weekday}|${params.classId}|${page}`;
    const cached = this.browseCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 3 * 60 * 1000) {
      return cached.data;
    }

    // Wait briefly if TV auto-login is still completing right after cold start
    for (let wait = 0; wait < 6 && !useIceStore.getState().auth.loggedIn; wait++) {
      await new Promise((r) => setTimeout(r, 500));
    }
    const auth = useIceStore.getState().auth;
    if (!auth.loggedIn) {
      return { cat, items: [], message: '电视端正在登录 IceTV，请稍候点刷新或直接用上方搜索框搜片' };
    }

    const mapDouban = (list: DoubanItem[]): BrowseItemDTO[] =>
      (list || []).map((x) => ({
        id: x.id,
        title: x.title,
        poster: fastPoster(x.poster),
        rate: x.rate || '',
        year: x.year || '',
      }));

    try {
      // 1. Home: mirrors TV HomeScreen sections
      if (cat === 'home') {
        const wd = todayWeekday();
        const [m, t, a, s] = await Promise.all([
          icetvClient.douban('movie', '热门', 12).catch(() => ({ list: [] as DoubanItem[] })),
          icetvClient
            .doubanRecommends({ kind: 'tv', format: '电视剧', limit: 12 })
            .catch(() => ({ list: [] as DoubanItem[] })),
          icetvClient
            .bangumiCalendar()
            .then((days) => bangumiByWeekday(days || [], wd).slice(0, 12))
            .catch(() => [] as BrowseItemDTO[]),
          icetvClient
            .doubanRecommends({ kind: 'tv', format: '综艺', limit: 12 })
            .catch(() => ({ list: [] as DoubanItem[] })),
        ]);
        const data: BrowseResponseDTO = {
          cat: 'home',
          sections: [
            { key: 'movie', title: '热门电影', items: mapDouban(m.list || []) },
            { key: 'tv', title: '热门剧集', items: mapDouban(t.list || []) },
            { key: 'anime', title: '每日动漫', items: a },
            { key: 'show', title: '热门综艺', items: mapDouban(s.list || []) },
          ].filter((sec) => sec.items.length > 0),
        };
        if (data.sections && data.sections.length > 0) {
          this.browseCache.set(cacheKey, { ts: Date.now(), data });
        }
        return data;
      }

      const start = (page - 1) * 30;

      // 2. Source categories: 短剧 / 漫剧
      if (cat === 'short' || cat === 'manju') {
        const title = CHANNEL_TITLE[cat];
        const cfg = await icetvClient.serverConfig();
        const customCats = (cfg.CustomCategories || []).filter((x) => x.name === title);
        const secondaryOptions: ChannelOption[] = customCats.map((c) => ({
          label: c.sourceName || c.query,
          value: c.query,
        }));
        const activeSecondary = params.secondary || secondaryOptions[0]?.value || '';
        if (!activeSecondary) {
          return { cat, items: [], secondaryOptions: [], message: `暂无${title}片源` };
        }
        const activeSourceName =
          customCats.find((c) => c.query === activeSecondary)?.sourceName || activeSecondary;
        const r = await icetvClient.sourceCategory(
          activeSecondary,
          params.classId || undefined,
          page,
        );
        const items: BrowseItemDTO[] = (r.items || []).map((it) => ({
          id: it.id,
          title: it.title,
          poster: fastPoster(it.poster),
          year: it.year || '',
          rate: it.remarks || '',
          source: activeSecondary,
          sourceName: activeSourceName,
        }));
        const data: BrowseResponseDTO = {
          cat,
          items,
          secondaryOptions,
          activeSecondary,
          classes: (r.classes || []).map((c: any) => ({
            id: String(c.id ?? c.type_id ?? ''),
            name: String(c.name ?? c.type_name ?? ''),
          })),
          activeClassId: params.classId || '',
          page,
          hasMore: (r.pageCount || 1) > page,
        };
        if (items.length > 0) this.browseCache.set(cacheKey, { ts: Date.now(), data });
        return data;
      }

      // 3. Anime: 每日放送 (weekdays) / 番剧 / 剧场版
      if (cat === 'anime') {
        const primaryOptions = PRIMARY_OPTIONS.anime;
        const activePrimary = params.primary || '每日放送';
        const activeWeekday = params.weekday || todayWeekday();
        if (activePrimary === '每日放送') {
          const days = await icetvClient.bangumiCalendar();
          const items = bangumiByWeekday(days || [], activeWeekday);
          const data: BrowseResponseDTO = {
            cat,
            items,
            primaryOptions,
            activePrimary,
            weekdayOptions: WEEKDAYS,
            activeWeekday,
            page: 1,
            hasMore: false,
          };
          if (items.length > 0) this.browseCache.set(cacheKey, { ts: Date.now(), data });
          return data;
        }
        const r =
          activePrimary === '番剧'
            ? await icetvClient.doubanRecommends({
                kind: 'tv',
                category: '动画',
                format: '电视剧',
                limit: 30,
                start,
              })
            : await icetvClient.doubanRecommends({
                kind: 'movie',
                category: '动画',
                limit: 30,
                start,
              });
        const items = mapDouban(r.list || []);
        const data: BrowseResponseDTO = {
          cat,
          items,
          primaryOptions,
          activePrimary,
          page,
          hasMore: items.length >= 30,
        };
        if (items.length > 0) this.browseCache.set(cacheKey, { ts: Date.now(), data });
        return data;
      }

      // 4. Movie / TV / Show: exact parity with TV ChannelScreen primary + secondary filters + pagination
      const validCat = (cat === 'tv' || cat === 'show' ? cat : 'movie') as 'movie' | 'tv' | 'show';
      const primaryOptions = PRIMARY_OPTIONS[validCat];
      const secondaryOptions = SECONDARY_OPTIONS[validCat];
      const activePrimary =
        params.primary || (validCat === 'movie' ? '热门' : '最近热门');
      const activeSecondary =
        params.secondary || (validCat === 'movie' ? '全部' : validCat);

      let list: DoubanItem[] = [];
      if (activePrimary === '全部') {
        const r = await icetvClient.doubanRecommends({
          kind: validCat === 'show' ? 'tv' : validCat,
          format: validCat === 'show' ? '综艺' : validCat === 'tv' ? '电视剧' : '',
          limit: 30,
          start,
        });
        list = r.list || [];
      } else if (validCat === 'movie') {
        const r = await icetvClient.doubanCategories({
          kind: 'movie',
          category: activePrimary,
          type: activeSecondary,
          limit: 30,
          start,
        });
        list = r.list || [];
      } else {
        const r = await icetvClient.doubanCategories({
          kind: 'tv',
          category: validCat,
          type: activeSecondary,
          limit: 30,
          start,
        });
        list = r.list || [];
      }

      const items = mapDouban(list);
      const data: BrowseResponseDTO = {
        cat: validCat,
        items,
        primaryOptions,
        secondaryOptions,
        activePrimary,
        activeSecondary,
        page,
        hasMore: items.length >= 30,
      };
      if (items.length > 0) this.browseCache.set(cacheKey, { ts: Date.now(), data });
      return data;
    } catch (e: any) {
      return { cat, items: [], message: `加载失败：${String(e?.message || e)}` };
    }
  }

  getPhoneSearchGroup(index: number): VideoGroup | null {
    return this.lastPhoneSearchGroups[index] || null;
  }

  onClientConnect(fn: ConnectListener): () => void {
    this.connectListeners.add(fn);
    return () => {
      this.connectListeners.delete(fn);
    };
  }

  setPage(page: RemoteSyncState['page']) {
    this.state.page = page;
    this.pushNativeState();
  }

  setVolumeState(volume: number, muted?: boolean) {
    this.state.volume = Math.max(0, Math.min(100, Math.round(volume)));
    if (muted !== undefined) this.state.muted = muted;
    this.pushNativeState();
  }

  updateLiveState(patch: Partial<RemoteLiveState>) {
    const next = { ...this.state.live, ...patch };
    if (patch.channels !== undefined) {
      next.channelCount = patch.channels.length;
      next.channelsVersion = (this.state.live.channelsVersion || 0) + 1;
    }
    this.state.live = next;
    if (patch.channels !== undefined && this.nativeServer) {
      try {
        this.nativeServer.updateLiveChannelsJson(this.serializeLiveChannels());
      } catch {
        // ignore
      }
    }
    this.pushNativeState();
  }

  updatePlayerState(patch: Partial<RemotePlayerState>) {
    this.state.player = { ...this.state.player, ...patch };
    this.pushNativeState();
  }

  updateSearchState(patch: Partial<RemoteSearchState>) {
    this.state.search = { ...this.state.search, ...patch };
    this.pushNativeState();
  }

  updateOtaState(patch: Partial<RemoteUpdateState>) {
    this.state.update = { ...this.state.update, ...patch };
    this.pushNativeState();
  }

  getState(): RemoteSyncState {
    return this.state;
  }

  subscribe(fn: ActionListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  async ensureStarted(): Promise<string> {
    if (this.nativeServer) {
      const base = await this.nativeServer.startServer(
        12346,
        CURRENT_APP_VERSION,
        getIceRemoteHTML(),
        this.serializeLiteState(),
      );
      this.serverUrl = base;
      return `${base}/?v=${CURRENT_APP_VERSION}`;
    }
    if (this.server.getIsRunning() && this.serverUrl) {
      return `${this.serverUrl}/?v=${CURRENT_APP_VERSION}`;
    }
    this.serverUrl = await this.server.start();
    return `${this.serverUrl}/?v=${CURRENT_APP_VERSION}`;
  }

  getUrl(): string {
    return this.serverUrl ? `${this.serverUrl}/?v=${CURRENT_APP_VERSION}` : '';
  }
}

export const iceRemoteService = new IceRemoteService();
