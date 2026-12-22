import { icetvClient, fetchWithTimeout } from './icetv';
import { SearchResult, VideoGroup } from './iceTypes';
import { CHROME_UA, LOCAL_SOURCES, LocalCmsSource } from './sources';

export function normalizeTitle(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s:：·\-—_()（）\[\]【】《》.!！?？,，'"“”]/g, '');
}

export function parseEpisodes(vodPlayUrl: string): string[] {
  // vod_play_url: "第1集$http://a.m3u8#第2集$http://b.m3u8$$$另一组..."
  // Pick the group with the most direct .m3u8/.mp4 links
  let best: string[] = [];
  for (const group of String(vodPlayUrl || '').split('$$$')) {
    const eps: string[] = [];
    for (const item of group.split('#')) {
      const idx = item.indexOf('$');
      const url = (idx >= 0 ? item.slice(idx + 1) : item).trim();
      if (/^https?:\/\//i.test(url) && /\.(m3u8|mp4)(\?|$)/i.test(url)) {
        eps.push(url);
      }
    }
    if (eps.length > best.length) best = eps;
  }
  return best;
}

function buildCmsUrl(apiUrl: string, params: Record<string, string>): string {
  const [basePart, queryPart = ''] = apiUrl.split('?');
  const map = new Map<string, string>();
  if (queryPart) {
    for (const pair of queryPart.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      if (eq >= 0) {
        map.set(decodeURIComponent(pair.slice(0, eq)), decodeURIComponent(pair.slice(eq + 1)));
      } else {
        map.set(decodeURIComponent(pair), '');
      }
    }
  }
  for (const [k, v] of Object.entries(params)) {
    map.set(k, v);
  }
  const qs = Array.from(map.entries())
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `${basePart}?${qs}`;
}

function toResult(it: any, source: LocalCmsSource): SearchResult | null {
  const episodes = parseEpisodes(it?.vod_play_url || '');
  if (!episodes.length) return null;
  return {
    id: String(it.vod_id),
    title: String(it.vod_name || '').trim(),
    poster: it.vod_pic || '',
    episodes,
    source: source.key,
    source_name: source.name,
    year: String(it.vod_year || '').replace(/\D/g, '').slice(0, 4),
    type_name: it.type_name || '',
    desc: String(it.vod_content || it.vod_blurb || '')
      .replace(/<[^>]+>/g, '')
      .trim()
      .slice(0, 500),
    remarks: it.vod_remarks || '',
    area: it.vod_area || '',
    director: it.vod_director || '',
    actor: it.vod_actor || '',
    origin: 'local',
  };
}

export async function searchOneLocal(
  source: LocalCmsSource,
  q: string,
  timeoutMs = 9500,
): Promise<SearchResult[]> {
  const url = buildCmsUrl(source.api, { ac: 'videolist', wd: q });
  const r = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': CHROME_UA,
        Accept: 'application/json,*/*',
      },
    },
    timeoutMs,
  );
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = await r.text();
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('not json');
  }
  const list = Array.isArray(j?.list) ? j.list : [];
  const nq = normalizeTitle(q);
  const out: SearchResult[] = [];
  for (const it of list) {
    const res = toResult(it, source);
    if (!res) continue;
    const nt = normalizeTitle(res.title);
    if (nt.includes(nq) || nq.includes(nt)) {
      out.push(res);
    }
  }
  return out;
}

export async function fetchLocalDetail(sourceKey: string, id: string): Promise<SearchResult> {
  const src = LOCAL_SOURCES.find((s) => s.key === sourceKey);
  if (!src) throw new Error('未知的本地源');
  const url = buildCmsUrl(src.api, { ac: 'videolist', ids: String(id) });
  const r = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': CHROME_UA,
        Accept: 'application/json,*/*',
      },
    },
    12000,
  );
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  const it = Array.isArray(j?.list) ? j.list[0] : null;
  if (!it) throw new Error('源里没有这个条目');
  const result = toResult(it, src);
  if (!result) throw new Error('没有可播放的直链');
  return result;
}

export async function fetchUnifiedDetail(
  origin: 'icetv' | 'local',
  source: string,
  id: string,
): Promise<SearchResult> {
  if (origin === 'icetv') {
    return icetvClient.detail(source, id);
  }
  return fetchLocalDetail(source, id);
}

function groupKey(r: SearchResult): string {
  const t = String(r.title || '')
    .toLowerCase()
    .replace(/[\s:：·\-—_]/g, '');
  return `${t}|${r.year || ''}`;
}

export function groupResults(results: SearchResult[]): VideoGroup[] {
  const map = new Map<string, VideoGroup>();
  for (const r of results) {
    if (!r || !r.title) continue;
    const k = groupKey(r);
    if (!map.has(k)) {
      map.set(k, {
        key: k,
        title: r.title,
        year: r.year || '',
        poster: r.poster || '',
        variants: [],
      });
    }
    const g = map.get(k)!;
    if (!g.poster && r.poster) g.poster = r.poster;
    if (!g.year && r.year) g.year = r.year;
    if (!g.variants.some((v) => v.origin === r.origin && v.source === r.source && String(v.id) === String(r.id))) {
      g.variants.push(r);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.variants.length - a.variants.length || (b.year || '').localeCompare(a.year || ''),
  );
}

export interface SearchProgressPayload {
  total: number;
  groups: VideoGroup[];
  failed: { source: string; error: string }[];
  doneCount: number;
  totalTasks: number;
}

/**
 * Search IceTV + enabled local CMS sources with bounded concurrency (default 7)
 * and progressive updates so TV UI displays results as they arrive.
 */
export async function searchAllSources(
  q: string,
  disabledMap: Record<string, boolean>,
  onProgress?: (payload: SearchProgressPayload) => void,
  shouldAbort?: () => boolean,
): Promise<SearchProgressPayload> {
  const enabled = LOCAL_SOURCES.filter((s) => !disabledMap[s.key]);
  const allResults: SearchResult[] = [];
  const failed: { source: string; error: string }[] = [];
  const totalTasks = enabled.length + (icetvClient.isLoggedIn() ? 1 : 0);
  let doneCount = 0;

  const emit = () => {
    if (shouldAbort?.()) return;
    onProgress?.({
      total: allResults.length,
      groups: groupResults(allResults),
      failed: [...failed],
      doneCount,
      totalTasks,
    });
  };

  type Task = () => Promise<void>;
  const tasks: Task[] = [];

  if (icetvClient.isLoggedIn()) {
    tasks.push(async () => {
      try {
        const res = await icetvClient.search(q);
        allResults.push(...res);
      } catch (e: any) {
        failed.push({ source: 'IceTV', error: String(e?.message || e) });
      } finally {
        doneCount += 1;
        emit();
      }
    });
  }

  for (const s of enabled) {
    tasks.push(async () => {
      if (shouldAbort?.()) return;
      try {
        const res = await searchOneLocal(s, q, 9500);
        allResults.push(...res);
      } catch (e: any) {
        failed.push({ source: s.name, error: String(e?.message || e) });
      } finally {
        doneCount += 1;
        emit();
      }
    });
  }

  const concurrency = 7;
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (cursor < tasks.length) {
      if (shouldAbort?.()) break;
      const idx = cursor++;
      await tasks[idx]();
    }
  });

  await Promise.all(workers);

  const finalPayload: SearchProgressPayload = {
    total: allResults.length,
    groups: groupResults(allResults),
    failed,
    doneCount,
    totalTasks,
  };
  emit();
  return finalPayload;
}
