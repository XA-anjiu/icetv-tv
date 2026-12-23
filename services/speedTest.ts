import { fetchWithTimeout } from './icetv';
import { CHROME_UA } from './sources';

export interface StreamSpeedResult {
  ok: boolean;
  latencyMs: number;
  status?: number;
}

function resolveRelativeUrl(baseUrl: string, ref: string): string {
  const trimmed = ref.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) {
    const proto = baseUrl.startsWith('https:') ? 'https:' : 'http:';
    return `${proto}${trimmed}`;
  }
  const m = /^(https?:\/\/[^/?#]+)(\/[^?#]*)?/i.exec(baseUrl);
  if (!m) return trimmed;
  const origin = m[1];
  const path = m[2] || '/';
  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  return `${origin}${dir}${trimmed}`;
}

function extractFirstMediaLine(m3u8Text: string): string {
  for (const raw of m3u8Text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    return line;
  }
  return '';
}

/**
 * Deep media stream speed probe:
 * - For HLS (.m3u8): fetches manifest, follows Master Playlist (#EXT-X-STREAM-INF) if present,
 *   then ACTUALLY downloads the first 64KB of the first video segment (.ts/.m4s) with Range header!
 *   This eliminates "fake fast" CMS sources whose index.m3u8 is fast (200ms) but whose actual
 *   .ts video segments are dead/403/throttled!
 * - For direct video files (.mp4): fetches first 64KB with Range header.
 */
export async function probeStreamSpeed(
  rawUrl: string,
  timeoutMs = 3800,
): Promise<StreamSpeedResult> {
  const url = (rawUrl || '').trim();
  if (!url) return { ok: false, latencyMs: 99999 };

  const start = Date.now();
  const remaining = () => Math.max(400, timeoutMs - (Date.now() - start));
  const isPlaylist = /\.m3u8(\?|$)/i.test(url) || url.includes('m3u8');
  const baseHeaders: Record<string, string> = {
    'User-Agent': CHROME_UA,
    Accept: '*/*',
  };

  try {
    if (!isPlaylist) {
      const res = await fetchWithTimeout(
        url,
        { method: 'GET', headers: { ...baseHeaders, Range: 'bytes=0-65535' } },
        remaining(),
      );
      if (!res.ok && res.status !== 206) {
        return { ok: false, latencyMs: 99999, status: res.status };
      }
      const buf = await res.arrayBuffer();
      if (!buf || buf.byteLength === 0) {
        return { ok: false, latencyMs: 99999, status: res.status };
      }
      return { ok: true, latencyMs: Math.max(1, Date.now() - start), status: res.status };
    }

    // Step 1: Fetch top-level m3u8
    const res1 = await fetchWithTimeout(url, { method: 'GET', headers: baseHeaders }, remaining());
    if (!res1.ok) {
      return { ok: false, latencyMs: 99999, status: res1.status };
    }
    let playlistUrl = res1.url || url;
    let text = await res1.text();
    if (!text || (!text.includes('#EXTM3U') && !text.includes('#EXTINF'))) {
      return { ok: false, latencyMs: 99999, status: res1.status };
    }

    // Step 2: If Master Playlist (#EXT-X-STREAM-INF), follow into sub-playlist
    if (text.includes('#EXT-X-STREAM-INF')) {
      const subRef = extractFirstMediaLine(text);
      if (subRef) {
        const subUrl = resolveRelativeUrl(playlistUrl, subRef);
        const res2 = await fetchWithTimeout(subUrl, { method: 'GET', headers: baseHeaders }, remaining());
        if (!res2.ok) {
          return { ok: false, latencyMs: 99999, status: res2.status };
        }
        playlistUrl = res2.url || subUrl;
        text = await res2.text();
        if (!text || (!text.includes('#EXTM3U') && !text.includes('#EXTINF'))) {
          return { ok: false, latencyMs: 99999, status: res2.status };
        }
      }
    }

    // Step 3: Probe the first real media segment (.ts / .m4s / etc.) with 64KB Range read
    const segRef = extractFirstMediaLine(text);
    if (segRef) {
      const segUrl = resolveRelativeUrl(playlistUrl, segRef);
      const segRes = await fetchWithTimeout(
        segUrl,
        { method: 'GET', headers: { ...baseHeaders, Range: 'bytes=0-65535' } },
        remaining(),
      );
      if (!segRes.ok && segRes.status !== 206) {
        return { ok: false, latencyMs: 99999, status: segRes.status };
      }
      // Actually pull response bytes (capped by Range 64KB) so stalled segment CDNs get caught
      const cl = parseInt(segRes.headers.get('content-length') || '0', 10);
      if (segRes.status === 206 || (cl > 0 && cl <= 256 * 1024)) {
        const segBuf = await segRes.arrayBuffer();
        if (!segBuf || segBuf.byteLength === 0) {
          return { ok: false, latencyMs: 99999, status: segRes.status };
        }
      }
    }

    return { ok: true, latencyMs: Math.max(1, Date.now() - start), status: 200 };
  } catch {
    return { ok: false, latencyMs: 99999 };
  }
}

/**
 * Run concurrent speed tests across multiple stream candidates.
 */
export async function testStreamsBatch<T extends { key: string; url: string }>(
  items: T[],
  options?: {
    concurrency?: number;
    timeoutMs?: number;
    onProgress?: (key: string, result: StreamSpeedResult) => void;
    isAborted?: () => boolean;
  },
): Promise<Record<string, StreamSpeedResult>> {
  const concurrency = Math.max(1, options?.concurrency ?? 5);
  const timeoutMs = options?.timeoutMs ?? 3800;
  const results: Record<string, StreamSpeedResult> = {};
  let cursor = 0;

  const worker = async () => {
    while (cursor < items.length) {
      if (options?.isAborted?.()) return;
      const item = items[cursor++];
      if (!item) return;
      const res = await probeStreamSpeed(item.url, timeoutMs);
      if (options?.isAborted?.()) return;
      results[item.key] = res;
      options?.onProgress?.(item.key, res);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

export function formatSpeedLabel(res?: StreamSpeedResult | null): string {
  if (!res) return '';
  if (!res.ok) return '不可用';
  return `${res.latencyMs}ms`;
}
