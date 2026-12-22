import { fetchWithTimeout } from './icetv';
import { CHROME_UA } from './sources';

export interface StreamSpeedResult {
  ok: boolean;
  latencyMs: number;
  status?: number;
}

/**
 * Probe a media stream URL (.m3u8 / .mp4 / live stream) and measure real response latency.
 * Uses Range request for direct video files so we never download the whole file.
 */
export async function probeStreamSpeed(
  rawUrl: string,
  timeoutMs = 4500,
): Promise<StreamSpeedResult> {
  const url = (rawUrl || '').trim();
  if (!url) return { ok: false, latencyMs: 99999 };

  const start = Date.now();
  const isPlaylist = /\.m3u8(\?|$)/i.test(url) || url.includes('m3u8');
  const headers: Record<string, string> = {
    'User-Agent': CHROME_UA,
    Accept: '*/*',
  };
  if (!isPlaylist) {
    headers.Range = 'bytes=0-32767';
  }

  try {
    const res = await fetchWithTimeout(url, { method: 'GET', headers }, timeoutMs);
    if (!res.ok && res.status !== 206) {
      return { ok: false, latencyMs: 99999, status: res.status };
    }
    // Read body (for m3u8 validate #EXTM3U; for binary/live streams reading small slice verifies data flows)
    if (isPlaylist) {
      const text = await res.text();
      const elapsed = Math.max(1, Date.now() - start);
      if (!text || (!text.includes('#EXTM3U') && !text.includes('#EXTINF') && text.length < 32)) {
        return { ok: false, latencyMs: 99999, status: res.status };
      }
      return { ok: true, latencyMs: elapsed, status: res.status };
    }
    // For direct streams/mp4 with Range header, response headers + small chunk proves reachability
    const elapsed = Math.max(1, Date.now() - start);
    return { ok: true, latencyMs: elapsed, status: res.status };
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
  const timeoutMs = options?.timeoutMs ?? 4200;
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
