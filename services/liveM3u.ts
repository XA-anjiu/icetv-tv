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

const GH_MIRRORS = [
  'https://edgeone.gh-proxy.com/',
  'https://gh-proxy.com/',
  'https://hk.gh-proxy.com/',
];

const FALLBACK_CN_M3U_URLS = [
  'https://edgeone.gh-proxy.com/https://raw.githubusercontent.com/iptv-org/iptv/master/streams/cn.m3u',
  'https://gh-proxy.com/https://raw.githubusercontent.com/iptv-org/iptv/master/streams/cn.m3u',
  'https://cdn.jsdelivr.net/gh/iptv-org/iptv@master/streams/cn.m3u',
  'https://hk.gh-proxy.com/https://raw.githubusercontent.com/iptv-org/iptv/master/streams/cn.m3u',
];

function buildCandidateUrls(rawUrl: string): string[] {
  const clean = rawUrl.trim();
  if (!clean) return [...FALLBACK_CN_M3U_URLS];

  const out: string[] = [];
  const push = (u: string) => {
    if (u && !out.includes(u)) out.push(u);
  };

  if (clean.includes('iptv-org.github.io/iptv/countries/cn.m3u')) {
    FALLBACK_CN_M3U_URLS.forEach(push);
    push(clean);
    return out;
  }

  if (
    clean.startsWith('https://raw.githubusercontent.com/') ||
    clean.startsWith('https://github.com/')
  ) {
    for (const prefix of GH_MIRRORS) {
      push(`${prefix}${clean}`);
    }
    push(clean);
    return out;
  }

  push(clean);
  return out;
}

export async function fetchM3uChannels(url: string): Promise<LiveChannel[]> {
  const candidates = buildCandidateUrls(url);
  let lastErr: any = null;

  for (const candidate of candidates) {
    try {
      const r = await fetchWithTimeout(
        candidate,
        {
          headers: {
            'User-Agent': CHROME_UA,
            Accept: '*/*',
          },
        },
        12000,
      );
      if (!r.ok) {
        lastErr = new Error(`HTTP ${r.status}`);
        continue;
      }
      const text = await r.text();
      const parsed = parseM3u(text);
      if (parsed.length > 0) {
        return parsed;
      }
      lastErr = new Error('未解析到频道');
    } catch (e) {
      lastErr = e;
    }
  }

  throw new Error(`获取直播源失败（${String(lastErr?.message || lastErr || '网络异常')}）`);
}
