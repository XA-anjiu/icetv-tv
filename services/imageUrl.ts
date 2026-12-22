import { icetvClient } from './icetv';
import { CHROME_UA } from './sources';

const DOUBAN_IMG_RE = /img\d+\.doubanio\.com/i;
const DOUBAN_MIRROR_RE = /^https:\/\/img\.doubanio\.cmliussss\.(?:net|com)\//i;
const DOUBAN_POSTER_SIZE_RE = /\/view\/photo\/[sml]_ratio_poster\//i;
const BANGUMI_COVER_RE = /^https?:\/\/lain\.bgm\.tv\/pic\/cover\/([lcmgs])\/([0-9a-f]{2})\/([0-9a-f]{2})\/([^?#]+)/i;

export interface ImageSourceCandidate {
  uri: string;
  headers?: Record<string, string>;
}

/**
 * Upgrade Bangumi cover to high-res `l` (large) variant and ensure https.
 */
export function normalizeBangumiCover(url: string): string {
  if (!url) return '';
  const httpsUrl = url.replace(/^http:\/\//i, 'https://');
  const m = BANGUMI_COVER_RE.exec(httpsUrl);
  if (!m) return httpsUrl;
  // Always use 'l' (large) for crisp poster quality on TV
  return `https://lain.bgm.tv/pic/cover/l/${m[2]}/${m[3]}/${m[4]}`;
}

/**
 * Build ordered fallback image candidates matching IceTV upstream:
 * - Douban: Tencent CDN mirror (m_ratio_poster for cards) -> Aliyun CDN mirror -> IceTV server proxy -> direct
 * - Bangumi: Direct HTTPS large -> IceTV server /api/bangumi-cover proxy
 * - Other CMS posters: Direct with browser UA
 */
export function getPosterCandidates(
  rawUrl?: string,
  size: 'card' | 'hero' = 'card',
): ImageSourceCandidate[] {
  if (!rawUrl || !rawUrl.trim()) return [];
  const trimmed = rawUrl.trim();
  const baseUrl = icetvClient.getBaseUrl();

  // 1. Bangumi covers
  if (trimmed.includes('lain.bgm.tv')) {
    const hdUrl = normalizeBangumiCover(trimmed);
    const m = BANGUMI_COVER_RE.exec(hdUrl);
    const list: ImageSourceCandidate[] = [
      {
        uri: hdUrl,
        headers: { 'User-Agent': CHROME_UA },
      },
    ];
    if (m && baseUrl) {
      list.push({
        uri: `${baseUrl}/api/bangumi-cover/${m[1]}/${m[2]}/${m[3]}/${m[4]}`,
        headers: { 'User-Agent': CHROME_UA },
      });
    }
    return list;
  }

  // 2. Douban posters
  if (trimmed.includes('doubanio.com') || DOUBAN_MIRROR_RE.test(trimmed)) {
    const original = trimmed
      .replace(/^http:\/\//i, 'https://')
      .replace(DOUBAN_MIRROR_RE, 'https://img1.doubanio.com/');
    const sized = DOUBAN_POSTER_SIZE_RE.test(original)
      ? original.replace(
          DOUBAN_POSTER_SIZE_RE,
          size === 'hero' ? '/view/photo/l_ratio_poster/' : '/view/photo/m_ratio_poster/',
        )
      : original;

    const tencent = sized.replace(DOUBAN_IMG_RE, 'img.doubanio.cmliussss.net');
    const ali = sized.replace(DOUBAN_IMG_RE, 'img.doubanio.cmliussss.com');
    const list: ImageSourceCandidate[] = [
      { uri: tencent, headers: { 'User-Agent': CHROME_UA } },
      { uri: ali, headers: { 'User-Agent': CHROME_UA } },
    ];
    if (baseUrl && icetvClient.isLoggedIn()) {
      list.push({
        uri: `${baseUrl}/api/image-proxy?url=${encodeURIComponent(sized)}`,
        headers: { 'User-Agent': CHROME_UA },
      });
    }
    list.push({
      uri: sized,
      headers: {
        'User-Agent': CHROME_UA,
        Referer: 'https://movie.douban.com/',
      },
    });
    return list;
  }

  // 3. Relative path from IceTV server
  if (trimmed.startsWith('/') && baseUrl) {
    return [{ uri: `${baseUrl}${trimmed}`, headers: { 'User-Agent': CHROME_UA } }];
  }

  // 4. Generic CMS poster URL
  return [
    {
      uri: trimmed,
      headers: {
        'User-Agent': CHROME_UA,
      },
    },
  ];
}
