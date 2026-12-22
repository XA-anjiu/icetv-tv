export type OriginType = 'icetv' | 'local';

export type ChannelType = 'movie' | 'tv' | 'anime' | 'show' | 'short' | 'manju';

export interface CustomCategory {
  name: string;
  type: string;
  query: string;
  channel?: boolean;
  sourceName?: string;
}

export interface ServerConfig {
  SiteName?: string;
  CustomCategories?: CustomCategory[];
  EnableLiveEntry?: boolean;
}

export interface SourceClass {
  id: number;
  name: string;
}

export interface SourceCategoryItem {
  id: string;
  title: string;
  poster: string;
  year?: string;
  episodes?: number;
  remarks?: string;
}

export interface SourceCategoryResult {
  classes?: SourceClass[];
  items?: SourceCategoryItem[];
  page?: number;
  pageCount?: number;
  error?: string;
}

export interface BangumiItem {
  id: number;
  name: string;
  name_cn?: string;
  rating?: { score?: number };
  air_date?: string;
  images?: { large?: string; common?: string; medium?: string; small?: string; grid?: string };
}

export interface BangumiCalendarDay {
  weekday: { en: string; cn?: string };
  items: BangumiItem[];
}

export interface DoubanItem {
  id: string;
  title: string;
  poster: string;
  rate?: string;
  year?: string;
}

export interface DoubanSubject {
  rate: number | null;
  directors: string[];
  actors: string[];
  duration: string;
  region: string;
  types: string[];
  episodesCount: number | null;
  shortComment: { content: string; author: string } | null;
}

export interface SearchResult {
  id: string;
  title: string;
  poster: string;
  episodes: string[];
  source: string;
  source_name: string;
  year?: string;
  desc?: string;
  type_name?: string;
  remarks?: string;
  area?: string;
  director?: string;
  actor?: string;
  origin: OriginType;
}

export interface VideoGroup {
  key: string;
  title: string;
  year: string;
  poster: string;
  variants: SearchResult[];
}

export interface PlayRecord {
  title: string;
  poster?: string;
  source_name?: string;
  origin: OriginType;
  source: string;
  id: string;
  year?: string;
  index: number;
  total_episodes: number;
  time: number; // seconds
  duration: number; // seconds
  episodes: string[];
  save_time: number;
}

export interface FavoriteItem {
  title: string;
  poster?: string;
  source_name?: string;
  origin: OriginType;
  source: string;
  id: string;
  year?: string;
  save_time: number;
}

export interface LiveChannel {
  name: string;
  group: string;
  logo: string;
  url: string;
}

export interface AuthState {
  baseUrl: string;
  username: string;
  password: string;
  cookie: string;
  loggedIn: boolean;
}

export const recKey = (v: { origin: string; source: string; id: string }) =>
  `${v.origin}:${v.source}:${v.id}`;

export function recordToVariant(rec: PlayRecord, key: string): SearchResult | null {
  const [origin, source, ...rest] = key.split(':');
  const id = rest.join(':');
  if (!origin || !source || !id) return null;
  return {
    id,
    title: rec.title,
    poster: rec.poster || '',
    episodes: rec.episodes || [],
    source,
    source_name: rec.source_name || source,
    year: rec.year || '',
    origin: origin as OriginType,
  };
}
