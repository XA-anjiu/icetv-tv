import TCPHttpServer from './tcpHttpServer';
import { getIceRemoteHTML } from './iceRemoteHtml';
import { CURRENT_APP_VERSION } from './iceUpdate';
import { icetvClient } from './icetv';
import { getPosterCandidates } from './imageUrl';
import { searchAllSources } from './localSources';
import { BangumiCalendarDay, DoubanItem, VideoGroup } from './iceTypes';
import { useIceStore } from '@/stores/iceStore';

export type RemoteAction =
  | { type: 'search'; query: string }
  | { type: 'searchPlay'; index: number }
  | { type: 'playDouban'; title: string; year?: string; poster?: string }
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
        | 'speedTest';
      value?: number;
    }
  | {
      type: 'live';
      cmd: 'selectChannel' | 'selectLine' | 'selectSource' | 'fullscreen' | 'retry' | 'speedTest';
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
  live: RemoteLiveState;
  player: RemotePlayerState;
  search: RemoteSearchState;
  update: RemoteUpdateState;
}

type ActionListener = (action: RemoteAction) => void;
type ConnectListener = () => void;

interface BrowseItemDTO {
  title: string;
  poster: string;
  rate: string;
  year: string;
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

function bangumiToBrowse(days: BangumiCalendarDay[]): BrowseItemDTO[] {
  const out: BrowseItemDTO[] = [];
  const seen = new Set<string>();
  const todayEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
  const ordered = [
    ...days.filter((d) => d.weekday?.en === todayEn),
    ...days.filter((d) => d.weekday?.en !== todayEn),
  ];
  for (const d of ordered) {
    for (const it of d.items || []) {
      const title = it.name_cn || it.name;
      if (!title || seen.has(title)) continue;
      seen.add(title);
      const rawPoster = it.images?.large || it.images?.common || it.images?.medium || '';
      out.push({
        title,
        poster: fastPoster(rawPoster),
        rate: it.rating?.score ? it.rating.score.toFixed(1) : '',
        year: (it.air_date || '').slice(0, 4),
      });
      if (out.length >= 24) return out;
    }
  }
  return out;
}

class IceRemoteService {
  private server = new TCPHttpServer();
  private listeners = new Set<ActionListener>();
  private connectListeners = new Set<ConnectListener>();
  private serverUrl = '';
  private browseCache = new Map<string, { ts: number; items: BrowseItemDTO[] }>();
  private lastPhoneSearchGroups: VideoGroup[] = [];

  private state: RemoteSyncState = {
    page: 'home',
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

      if (req.method === 'GET' && (req.url === '/state' || req.url.startsWith('/state?'))) {
        return {
          statusCode: 200,
          headers: jsonHeaders,
          body: JSON.stringify(this.state),
        };
      }

      if (req.method === 'GET' && req.url.startsWith('/api/browse')) {
        const cat = parseQueryParam(req.url, 'cat') || 'movie';
        const data = await this.handleBrowse(cat);
        return {
          statusCode: 200,
          headers: jsonHeaders,
          body: JSON.stringify(data),
        };
      }

      if (req.method === 'GET' && req.url.startsWith('/api/search')) {
        const q = parseQueryParam(req.url, 'q').trim();
        if (!q) {
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body: JSON.stringify({ results: [] }),
          };
        }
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
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body: JSON.stringify({ results }),
          };
        } catch (e: any) {
          return {
            statusCode: 200,
            headers: jsonHeaders,
            body: JSON.stringify({ results: [], error: String(e?.message || e) }),
          };
        }
      }

      if (req.method === 'GET' && req.url.startsWith('/api/mine')) {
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
        return {
          statusCode: 200,
          headers: jsonHeaders,
          body: JSON.stringify({ records, favorites }),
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

  private async handleBrowse(cat: string): Promise<{ items: BrowseItemDTO[]; message?: string }> {
    const cached = this.browseCache.get(cat);
    if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
      return { items: cached.items };
    }
    // Wait briefly if TV auto-login is still completing right after cold start
    for (let wait = 0; wait < 6 && !useIceStore.getState().auth.loggedIn; wait++) {
      await new Promise((r) => setTimeout(r, 500));
    }
    const auth = useIceStore.getState().auth;
    if (!auth.loggedIn) {
      return { items: [], message: '电视端正在登录 IceTV，请稍候点击刷新或直接用上方搜索框搜片' };
    }
    try {
      let items: BrowseItemDTO[] = [];
      const mapDouban = (list: DoubanItem[]) =>
        (list || []).slice(0, 24).map((x) => ({
          title: x.title,
          poster: fastPoster(x.poster),
          rate: x.rate || '',
          year: x.year || '',
        }));

      if (cat === 'movie') {
        const r = await icetvClient.douban('movie', '热门', 24);
        items = mapDouban(r.list || []);
      } else if (cat === 'tv') {
        const r = await icetvClient.doubanRecommends({ kind: 'tv', format: '电视剧', limit: 24 });
        items = mapDouban(r.list || []);
      } else if (cat === 'anime') {
        const days = await icetvClient.bangumiCalendar();
        items = bangumiToBrowse(days || []);
      } else if (cat === 'show') {
        const r = await icetvClient.doubanRecommends({ kind: 'tv', format: '综艺', limit: 24 });
        items = mapDouban(r.list || []);
      } else if (cat === 'short' || cat === 'manju') {
        const cfg = await icetvClient.serverConfig();
        const kw = cat === 'short' ? '短剧' : '漫剧';
        const cats = (cfg.CustomCategories || []).filter((c) => c.name === kw);
        for (const c of cats.slice(0, 4)) {
          try {
            const catRes = await icetvClient.sourceCategory(c.query, undefined, 1);
            const list = catRes.items || [];
            if (list.length > 0) {
              items = list.slice(0, 24).map((x) => ({
                title: x.title,
                poster: fastPoster(x.poster),
                rate: x.remarks || '',
                year: x.year || '',
              }));
              break;
            }
          } catch {
            // try next category source
          }
        }
      }

      if (items.length > 0) {
        this.browseCache.set(cat, { ts: Date.now(), items });
      }
      return { items };
    } catch (e: any) {
      return { items: [], message: `加载失败：${String(e?.message || e)}` };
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
  }

  updateLiveState(patch: Partial<RemoteLiveState>) {
    this.state.live = { ...this.state.live, ...patch };
  }

  updatePlayerState(patch: Partial<RemotePlayerState>) {
    this.state.player = { ...this.state.player, ...patch };
  }

  updateSearchState(patch: Partial<RemoteSearchState>) {
    this.state.search = { ...this.state.search, ...patch };
  }

  updateOtaState(patch: Partial<RemoteUpdateState>) {
    this.state.update = { ...this.state.update, ...patch };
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
