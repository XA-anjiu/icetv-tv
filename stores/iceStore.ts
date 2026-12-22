import { create } from 'zustand';
import { icetvClient } from '@/services/icetv';
import { defaultAuthState, iceStorage } from '@/services/iceStorage';
import { DEFAULT_TV_CREDENTIALS } from '@/services/localCredentials';
import {
  AuthState,
  FavoriteItem,
  PlayRecord,
  SearchResult,
  VideoGroup,
} from '@/services/iceTypes';
import { DEFAULT_ICETV_BASE_URL, DEFAULT_LIVE_M3U_URL } from '@/services/sources';

interface IceStoreState {
  hydrated: boolean;
  auth: AuthState;
  disabledSources: Record<string, boolean>;
  records: Record<string, PlayRecord>;
  favorites: Record<string, FavoriteItem>;
  history: string[];
  liveUrl: string;

  // Navigation context for Detail / Play
  activeVariant: SearchResult | null;
  activeGroup: VideoGroup | null;
  activeEpisodeIndex: number;
  playIntent: { title: string; year?: string; poster?: string } | null;

  // Actions
  hydrate: () => Promise<void>;
  login: (username: string, password: string, baseUrl: string) => Promise<void>;
  logout: () => Promise<void>;
  toggleSource: (key: string) => Promise<void>;
  setAllSourcesEnabled: (enabled: boolean, keys: string[]) => Promise<void>;
  saveRecord: (key: string, record: Omit<PlayRecord, 'save_time'>) => Promise<void>;
  deleteRecord: (key: string) => Promise<void>;
  toggleFavorite: (key: string, item: Omit<FavoriteItem, 'save_time'>) => Promise<boolean>;
  deleteFavorite: (key: string) => Promise<void>;
  addHistory: (keyword: string) => Promise<void>;
  deleteHistory: (keyword?: string) => Promise<void>;
  setLiveUrl: (url: string) => Promise<void>;
  setActiveMedia: (variant: SearchResult, group?: VideoGroup | null, episodeIndex?: number) => void;
  setPlayIntent: (intent: { title: string; year?: string; poster?: string } | null) => void;
  setActiveEpisodeIndex: (index: number) => void;
}

export const useIceStore = create<IceStoreState>((set, get) => ({
  hydrated: false,
  auth: defaultAuthState,
  disabledSources: {},
  records: {},
  favorites: {},
  history: [],
  liveUrl: DEFAULT_LIVE_M3U_URL,

  activeVariant: null,
  activeGroup: null,
  activeEpisodeIndex: 0,
  playIntent: null,

  hydrate: async () => {
    const [auth, disabledSources, records, favorites, history, liveUrl] = await Promise.all([
      iceStorage.getAuth(),
      iceStorage.getDisabledSources(),
      iceStorage.getRecords(),
      iceStorage.getFavorites(),
      iceStorage.getHistory(),
      iceStorage.getLiveUrl(),
    ]);

    icetvClient.configure(auth, (updated) => {
      set({ auth: updated });
      iceStorage.setAuth(updated);
    });

    set({
      hydrated: true,
      auth,
      disabledSources,
      records,
      favorites,
      history,
      liveUrl,
    });

    // Auto-login on TV launch using built-in personal credentials if not yet logged in
    if (!auth.loggedIn && DEFAULT_TV_CREDENTIALS.username && DEFAULT_TV_CREDENTIALS.password) {
      icetvClient
        .login(
          DEFAULT_TV_CREDENTIALS.username,
          DEFAULT_TV_CREDENTIALS.password,
          auth.baseUrl || DEFAULT_ICETV_BASE_URL,
        )
        .then((nextAuth) => {
          set({ auth: nextAuth });
          return iceStorage.setAuth(nextAuth);
        })
        .catch(() => {
          // silently ignore if offline at boot; user can still use 22 local sources
        });
    }
  },

  login: async (username, password, baseUrl) => {
    const nextAuth = await icetvClient.login(username, password, baseUrl);
    set({ auth: nextAuth });
    await iceStorage.setAuth(nextAuth);
  },

  logout: async () => {
    const nextAuth = await icetvClient.logout();
    set({ auth: nextAuth });
    await iceStorage.setAuth(nextAuth);
  },

  toggleSource: async (key) => {
    const cur = get().disabledSources;
    const next = { ...cur, [key]: !cur[key] };
    set({ disabledSources: next });
    await iceStorage.setDisabledSources(next);
  },

  setAllSourcesEnabled: async (enabled, keys) => {
    const next: Record<string, boolean> = {};
    if (!enabled) {
      for (const k of keys) next[k] = true;
    }
    set({ disabledSources: next });
    await iceStorage.setDisabledSources(next);
  },

  saveRecord: async (key, record) => {
    const next = {
      ...get().records,
      [key]: { ...record, save_time: Date.now() },
    };
    set({ records: next });
    await iceStorage.setRecords(next);
  },

  deleteRecord: async (key) => {
    const next = { ...get().records };
    delete next[key];
    set({ records: next });
    await iceStorage.setRecords(next);
  },

  toggleFavorite: async (key, item) => {
    const cur = get().favorites;
    const exists = !!cur[key];
    const next = { ...cur };
    if (exists) {
      delete next[key];
    } else {
      next[key] = { ...item, save_time: Date.now() };
    }
    set({ favorites: next });
    await iceStorage.setFavorites(next);
    return !exists;
  },

  deleteFavorite: async (key) => {
    const next = { ...get().favorites };
    delete next[key];
    set({ favorites: next });
    await iceStorage.setFavorites(next);
  },

  addHistory: async (keyword) => {
    const kw = keyword.trim();
    if (!kw) return;
    const next = [kw, ...get().history.filter((x) => x !== kw)].slice(0, 50);
    set({ history: next });
    await iceStorage.setHistory(next);
  },

  deleteHistory: async (keyword) => {
    const next = keyword ? get().history.filter((x) => x !== keyword) : [];
    set({ history: next });
    await iceStorage.setHistory(next);
  },

  setLiveUrl: async (url) => {
    const clean = url.trim();
    set({ liveUrl: clean });
    await iceStorage.setLiveUrl(clean);
  },

  setActiveMedia: (variant, group = null, episodeIndex = 0) => {
    set({
      activeVariant: variant,
      activeGroup: group,
      activeEpisodeIndex: episodeIndex,
      playIntent: null,
    });
  },

  setPlayIntent: (intent) => {
    set({
      playIntent: intent,
      activeVariant: null,
      activeGroup: null,
      activeEpisodeIndex: 0,
    });
  },

  setActiveEpisodeIndex: (index) => set({ activeEpisodeIndex: index }),
}));
