import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { fetchWithTimeout } from './icetv';

export const GITHUB_REPO = 'XA-anjiu/icetv-tv';
// Keep version in TS source so Gradle/Metro always invalidates JS bundle cache on bump
export const CURRENT_APP_VERSION = '1.3.22';
const LAST_CHECK_KEY = 'icetv_update_last_check_v1';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface ReleaseInfo {
  version: string;
  notes: string;
  downloadUrls: string[];
  hasUpdate: boolean;
}

export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function buildMirrorUrls(directUrl: string): string[] {
  if (!directUrl) return [];
  return [
    `https://edgeone.gh-proxy.com/${directUrl}`,
    `https://gh-proxy.com/${directUrl}`,
    `https://hk.gh-proxy.com/${directUrl}`,
    directUrl,
  ];
}

export async function shouldAutoCheckUpdate(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const raw = await AsyncStorage.getItem(LAST_CHECK_KEY);
    if (!raw) return true;
    const last = parseInt(raw, 10) || 0;
    return Date.now() - last > CHECK_INTERVAL_MS;
  } catch {
    return true;
  }
}

export async function markUpdateChecked(): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

export async function checkLatestRelease(): Promise<ReleaseInfo> {
  await markUpdateChecked();

  // 1. Try China-accessible mirrors reading package.json first (fast & no GitHub API rate limit!)
  const versionSources = [
    `https://edgeone.gh-proxy.com/https://raw.githubusercontent.com/${GITHUB_REPO}/main/package.json?t=${Date.now()}`,
    `https://gh-proxy.com/https://raw.githubusercontent.com/${GITHUB_REPO}/main/package.json?t=${Date.now()}`,
    `https://cdn.jsdelivr.net/gh/${GITHUB_REPO}@main/package.json`,
  ];

  for (const url of versionSources) {
    try {
      const r = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 8000);
      if (!r.ok) continue;
      const remotePkg = await r.json();
      const remoteVersion = String(remotePkg?.version || '').replace(/^v/i, '').trim();
      if (remoteVersion) {
        const directUrl = `https://github.com/${GITHUB_REPO}/releases/download/v${remoteVersion}/IceTV-tv.apk`;
        return {
          version: remoteVersion,
          notes: `发现新版本 v${remoteVersion}，点击立即下载并覆盖安装。`,
          downloadUrls: buildMirrorUrls(directUrl),
          hasUpdate: compareVersions(remoteVersion, CURRENT_APP_VERSION) > 0,
        };
      }
    } catch {
      // try next mirror
    }
  }

  // 2. Fallback to official GitHub Releases API
  const rApi = await fetchWithTimeout(
    `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'IceTV-AndroidTV',
      },
    },
    10000,
  );
  if (!rApi.ok) {
    throw new Error(`无法获取最新版本信息 (HTTP ${rApi.status})`);
  }
  const data = await rApi.json();
  const rawTag = String(data?.tag_name || '').replace(/^v/i, '').trim();
  if (!rawTag) {
    throw new Error('未解析到有效版本号');
  }
  const assets: Array<{ name?: string; browser_download_url?: string }> = Array.isArray(
    data?.assets,
  )
    ? data.assets
    : [];
  const apkAsset = assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));
  const directUrl =
    apkAsset?.browser_download_url ||
    `https://github.com/${GITHUB_REPO}/releases/download/v${rawTag}/IceTV-tv.apk`;
  return {
    version: rawTag,
    notes: String(data?.body || '').trim(),
    downloadUrls: buildMirrorUrls(directUrl),
    hasUpdate: compareVersions(rawTag, CURRENT_APP_VERSION) > 0,
  };
}

async function cleanOldApks(): Promise<void> {
  try {
    const dir = FileSystem.documentDirectory;
    if (!dir) return;
    const files = await FileSystem.readDirectoryAsync(dir);
    for (const f of files) {
      if (f.startsWith('IceTV_update_') && f.endsWith('.apk')) {
        await FileSystem.deleteAsync(`${dir}${f}`, { idempotent: true }).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

export async function downloadAndInstallApk(
  urls: string[],
  onProgress?: (percent: number) => void,
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error('仅支持 Android 端自动安装');
  }
  const dir = FileSystem.documentDirectory;
  if (!dir) throw new Error('无法访问应用存储目录');

  await cleanOldApks();
  const targetUri = `${dir}IceTV_update_${Date.now()}.apk`;
  let lastErr: unknown = null;

  for (const url of urls) {
    try {
      onProgress?.(0);
      const task = FileSystem.createDownloadResumable(url, targetUri, {}, (dp) => {
        if (dp.totalBytesExpectedToWrite > 0) {
          const pct = Math.min(
            100,
            Math.round((dp.totalBytesWritten / dp.totalBytesExpectedToWrite) * 100),
          );
          onProgress?.(pct);
        }
      });
      const res = await task.downloadAsync();
      if (res && res.status >= 200 && res.status < 300 && res.uri) {
        onProgress?.(100);
        await launchApkInstaller(res.uri);
        return res.uri;
      }
    } catch (e) {
      lastErr = e;
      await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
    }
  }

  throw new Error(
    lastErr instanceof Error ? `下载失败：${lastErr.message}` : '所有下载源均失败，请稍后重试',
  );
}

export async function launchApkInstaller(fileUri: string): Promise<void> {
  const contentUri = await FileSystem.getContentUriAsync(fileUri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    type: 'application/vnd.android.package-archive',
  });
}
