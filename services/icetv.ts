import CookieManager from '@react-native-cookies/cookies';
import { Platform } from 'react-native';
import {
  AuthState,
  BangumiCalendarDay,
  DoubanItem,
  DoubanSubject,
  SearchResult,
  ServerConfig,
  SourceCategoryResult,
} from './iceTypes';
import { CHROME_UA, DEFAULT_ICETV_BASE_URL } from './sources';

export function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function cleanBaseUrl(url: string): string {
  return (url || DEFAULT_ICETV_BASE_URL).trim().replace(/\/+$/, '');
}

function extractCookieFromResponse(res: Response): string {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  // Split multiple Set-Cookie headers safely (ignoring Expires=..., Day, DD Mon YYYY)
  const parts = raw.split(/,(?=\s*[^;,=\s]+=[^;,]+)/g);
  return parts
    .map((p) => p.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

async function getNativeCookieString(baseUrl: string): Promise<string> {
  if (Platform.OS === 'web') return '';
  try {
    const cookies = await CookieManager.get(baseUrl);
    return Object.entries(cookies)
      .map(([k, v]) => `${k}=${v.value}`)
      .join('; ');
  } catch {
    return '';
  }
}

class IceTVClient {
  private auth: AuthState = {
    baseUrl: DEFAULT_ICETV_BASE_URL,
    username: '',
    password: '',
    cookie: '',
    loggedIn: false,
  };
  private onAuthUpdated?: (auth: AuthState) => void;
  private reloginInFlight: Promise<boolean> | null = null;

  configure(auth: AuthState, onAuthUpdated?: (auth: AuthState) => void) {
    this.auth = { ...auth, baseUrl: cleanBaseUrl(auth.baseUrl) };
    if (onAuthUpdated) this.onAuthUpdated = onAuthUpdated;
  }

  getBaseUrl(): string {
    return cleanBaseUrl(this.auth.baseUrl);
  }

  isLoggedIn(): boolean {
    return !!this.auth.loggedIn && !!(this.auth.cookie || (this.auth.username && this.auth.password));
  }

  async login(username: string, password: string, baseUrl?: string): Promise<AuthState> {
    const base = cleanBaseUrl(baseUrl || this.auth.baseUrl);
    if (Platform.OS !== 'web') {
      try {
        await CookieManager.clearAll();
      } catch {
        // ignore
      }
    }

    const r = await fetchWithTimeout(
      `${base}/api/login`,
      {
        method: 'POST',
        headers: {
          'User-Agent': CHROME_UA,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ username, password }),
        credentials: 'include',
      },
      20000,
    );

    const text = await r.text();
    if (!r.ok) {
      let msg = text.slice(0, 200);
      try {
        const j = JSON.parse(text);
        if (j?.error) msg = j.error;
      } catch {
        // keep text
      }
      throw new Error(`登录失败: ${msg || `HTTP ${r.status}`}`);
    }

    let cookie = extractCookieFromResponse(r);
    if (!cookie) {
      cookie = await getNativeCookieString(base);
    }

    const nextAuth: AuthState = {
      baseUrl: base,
      username,
      password,
      cookie,
      loggedIn: true,
    };
    this.auth = nextAuth;
    this.onAuthUpdated?.(nextAuth);
    return nextAuth;
  }

  async logout(): Promise<AuthState> {
    if (Platform.OS !== 'web') {
      try {
        await CookieManager.clearAll();
      } catch {
        // ignore
      }
    }
    const nextAuth: AuthState = {
      baseUrl: this.getBaseUrl(),
      username: '',
      password: '',
      cookie: '',
      loggedIn: false,
    };
    this.auth = nextAuth;
    this.onAuthUpdated?.(nextAuth);
    return nextAuth;
  }

  private async relogin(): Promise<boolean> {
    if (!this.auth.username || !this.auth.password) return false;
    if (!this.reloginInFlight) {
      this.reloginInFlight = (async () => {
        try {
          await this.login(this.auth.username, this.auth.password, this.auth.baseUrl);
          return true;
        } catch {
          return false;
        } finally {
          this.reloginInFlight = null;
        }
      })();
    }
    return this.reloginInFlight;
  }

  async request(pathname: string, options: RequestInit = {}, timeoutMs = 18000): Promise<Response> {
    const base = this.getBaseUrl();
    const call = () => {
      const headers: Record<string, string> = {
        'User-Agent': CHROME_UA,
        Accept: 'application/json',
        ...((options.headers as Record<string, string>) || {}),
      };
      if (this.auth.cookie) {
        headers.Cookie = this.auth.cookie;
      }
      return fetchWithTimeout(
        `${base}${pathname}`,
        {
          ...options,
          headers,
          credentials: 'include',
        },
        timeoutMs,
      );
    };

    let r = await call();
    if (r.status === 401 && this.auth.username && this.auth.password) {
      if (await this.relogin()) {
        r = await call();
      }
    }
    return r;
  }

  private async requestJson<T>(pathname: string, timeoutMs = 18000): Promise<T> {
    const r = await this.request(pathname, {}, timeoutMs);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw new Error((data as any)?.error || `HTTP ${r.status}`);
    }
    return data as T;
  }

  async search(q: string): Promise<SearchResult[]> {
    if (!this.auth.loggedIn) return [];
    const data = await this.requestJson<{ results?: SearchResult[] }>(
      `/api/search?q=${encodeURIComponent(q)}`,
      20000,
    );
    const results = Array.isArray(data.results) ? data.results : [];
    return results.map((x) => ({ ...x, origin: 'icetv' as const }));
  }

  async detail(source: string, id: string): Promise<SearchResult> {
    const data = await this.requestJson<SearchResult>(
      `/api/detail?source=${encodeURIComponent(source)}&id=${encodeURIComponent(id)}`,
      20000,
    );
    return { ...data, origin: 'icetv' as const };
  }

  async douban(type: string, tag: string, pageSize = 18, pageStart = 0): Promise<{ code?: number; list: DoubanItem[] }> {
    return this.requestJson(
      `/api/douban?type=${encodeURIComponent(type)}&tag=${encodeURIComponent(tag)}&pageSize=${pageSize}&pageStart=${pageStart}`,
    );
  }

  async doubanSubject(id: string): Promise<{ subject: DoubanSubject | null }> {
    if (!/^\d{1,12}$/.test(String(id))) return { subject: null };
    return this.requestJson(`/api/douban/subject?id=${encodeURIComponent(id)}`, 15000);
  }

  async doubanCategories(p: {
    kind: 'movie' | 'tv';
    category: string;
    type: string;
    limit?: number;
    start?: number;
  }): Promise<{ code?: number; list: DoubanItem[]; message?: string }> {
    return this.requestJson(
      `/api/douban/categories?kind=${p.kind}&category=${encodeURIComponent(p.category)}&type=${encodeURIComponent(p.type)}&limit=${p.limit ?? 30}&start=${p.start ?? 0}`,
    );
  }

  async doubanRecommends(p: {
    kind: 'movie' | 'tv';
    limit?: number;
    start?: number;
    category?: string;
    format?: string;
    region?: string;
    year?: string;
    platform?: string;
    sort?: string;
    label?: string;
  }): Promise<{ code?: number; list: DoubanItem[]; message?: string }> {
    const pairs: string[] = [
      `kind=${encodeURIComponent(p.kind)}`,
      `limit=${encodeURIComponent(String(p.limit ?? 30))}`,
      `start=${encodeURIComponent(String(p.start ?? 0))}`,
    ];
    for (const k of ['category', 'format', 'region', 'year', 'platform', 'sort', 'label'] as const) {
      if (p[k]) pairs.push(`${k}=${encodeURIComponent(p[k] as string)}`);
    }
    return this.requestJson(`/api/douban/recommends?${pairs.join('&')}`);
  }

  async bangumiCalendar(): Promise<BangumiCalendarDay[]> {
    return this.requestJson<BangumiCalendarDay[]>('/api/bangumi/calendar');
  }

  async serverConfig(): Promise<ServerConfig> {
    return this.requestJson<ServerConfig>('/api/server-config');
  }

  async sourceCategory(q: string, t?: string, page = 1): Promise<SourceCategoryResult> {
    const tPart = t ? `&t=${encodeURIComponent(t)}` : '';
    return this.requestJson<SourceCategoryResult>(
      `/api/source-category?q=${encodeURIComponent(q)}${tPart}&page=${page}`,
    );
  }

  async liveSources(): Promise<{
    success?: boolean;
    data?: Array<{
      key: string;
      name: string;
      url?: string;
      epg?: string;
      channelNumber?: number;
    }>;
  }> {
    return this.requestJson('/api/live/sources', 15000);
  }

  async liveChannels(sourceKey: string): Promise<{
    success?: boolean;
    data?: Array<{
      id: string;
      name: string;
      url: string;
      logo?: string;
      group?: string;
      tvgId?: string;
      tvgName?: string;
    }>;
  }> {
    return this.requestJson(
      `/api/live/channels?source=${encodeURIComponent(sourceKey)}`,
      20000,
    );
  }

  async liveEpg(
    sourceKey: string,
    channelName: string,
    tvgId?: string,
  ): Promise<{
    success?: boolean;
    data?: {
      programs?: Array<{ title: string; start: string; end: string }>;
    };
  }> {
    const qs = [
      `source=${encodeURIComponent(sourceKey)}`,
      `channel=${encodeURIComponent(channelName)}`,
    ];
    if (tvgId) qs.push(`tvgId=${encodeURIComponent(tvgId)}`);
    return this.requestJson(`/api/live/epg?${qs.join('&')}`, 12000);
  }
}

export const icetvClient = new IceTVClient();
