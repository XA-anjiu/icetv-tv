import { fetchWithTimeout } from './icetv';
import { LiveChannel } from './iceTypes';
import { CHROME_UA } from './sources';

export function parseM3u(text: string): LiveChannel[] {
  const channels: LiveChannel[] = [];
  let pending: Omit<LiveChannel, 'url'> | null = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('#EXTINF')) {
      const name = (t.split(',').slice(1).join(',') || '').trim() || '未知频道';
      const group = (/group-title="([^"]*)"/.exec(t) || [])[1] || '未分组';
      const logo = (/tvg-logo="([^"]*)"/.exec(t) || [])[1] || '';
      pending = { name, group, logo };
    } else if (!t.startsWith('#') && pending) {
      channels.push({ ...pending, url: t });
      pending = null;
    }
  }
  return channels;
}

export async function fetchM3uChannels(url: string): Promise<LiveChannel[]> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return [];
  const r = await fetchWithTimeout(
    cleanUrl,
    {
      headers: {
        'User-Agent': CHROME_UA,
        Accept: '*/*',
      },
    },
    20000,
  );
  if (!r.ok) {
    throw new Error(`获取 M3U 失败 HTTP ${r.status}`);
  }
  const text = await r.text();
  return parseM3u(text);
}
