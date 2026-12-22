import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthState, FavoriteItem, PlayRecord } from './iceTypes';
import { DEFAULT_ICETV_BASE_URL, DEFAULT_LIVE_M3U_URL } from './sources';

const KEYS = {
  AUTH: 'icetv_auth_v1',
  DISABLED_SOURCES: 'icetv_disabled_sources_v1',
  RECORDS: 'icetv_records_v1',
  FAVORITES: 'icetv_favorites_v1',
  HISTORY: 'icetv_history_v1',
  LIVE_URL: 'icetv_live_url_v1',
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export const defaultAuthState: AuthState = {
  baseUrl: DEFAULT_ICETV_BASE_URL,
  username: '',
  password: '',
  cookie: '',
  loggedIn: false,
};

export const iceStorage = {
  getAuth: () => readJson<AuthState>(KEYS.AUTH, defaultAuthState),
  setAuth: (auth: AuthState) => writeJson(KEYS.AUTH, auth),

  getDisabledSources: () => readJson<Record<string, boolean>>(KEYS.DISABLED_SOURCES, {}),
  setDisabledSources: (disabled: Record<string, boolean>) => writeJson(KEYS.DISABLED_SOURCES, disabled),

  getRecords: () => readJson<Record<string, PlayRecord>>(KEYS.RECORDS, {}),
  setRecords: (records: Record<string, PlayRecord>) => writeJson(KEYS.RECORDS, records),

  getFavorites: () => readJson<Record<string, FavoriteItem>>(KEYS.FAVORITES, {}),
  setFavorites: (favorites: Record<string, FavoriteItem>) => writeJson(KEYS.FAVORITES, favorites),

  getHistory: () => readJson<string[]>(KEYS.HISTORY, []),
  setHistory: (history: string[]) => writeJson(KEYS.HISTORY, history),

  getLiveUrl: async () => {
    try {
      const val = await AsyncStorage.getItem(KEYS.LIVE_URL);
      return val !== null ? val : DEFAULT_LIVE_M3U_URL;
    } catch {
      return DEFAULT_LIVE_M3U_URL;
    }
  },
  setLiveUrl: async (url: string) => {
    try {
      await AsyncStorage.setItem(KEYS.LIVE_URL, url);
    } catch {
      // ignore
    }
  },
};
