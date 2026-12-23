import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast, { ToastConfig } from 'react-native-toast-message';
import { IceRemoteModal } from '@/components/ice/IceRemoteModal';
import { IceUpdateModal } from '@/components/ice/IceUpdateModal';
import { ICE_COLORS } from '@/constants/IceTheme';
import { iceRemoteService } from '@/services/iceRemote';
import { recordToVariant } from '@/services/iceTypes';
import {
  checkLatestRelease,
  CURRENT_APP_VERSION,
  downloadAndInstallApk,
  ReleaseInfo,
} from '@/services/iceUpdate';
import { useIceStore } from '@/stores/iceStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

const IceDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: ICE_COLORS.gray[950],
    card: ICE_COLORS.gray[900],
    text: ICE_COLORS.gray[100],
    border: ICE_COLORS.borderSubtle,
    primary: ICE_COLORS.brand[500],
  },
};

// Non-focusable TV-safe toast renderer (default BaseToast uses TouchableOpacity at top-center
// which steals Android TV D-pad focus over the middle top-nav tabs even when hidden!)
const renderTvToast = (accent: string) => ({ text1, text2 }: { text1?: string; text2?: string }) => (
  <View pointerEvents="none" accessible={false} style={[styles.toastBox, { borderLeftColor: accent }]}>
    {!!text1 && <Text style={styles.toastTitle}>{text1}</Text>}
    {!!text2 && <Text style={styles.toastSub}>{text2}</Text>}
  </View>
);

const TV_TOAST_CONFIG: ToastConfig = {
  info: renderTvToast(ICE_COLORS.brand[400]),
  success: renderTvToast(ICE_COLORS.emerald400),
  error: renderTvToast(ICE_COLORS.rose400),
};

export default function RootLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useIceStore((s) => s.hydrated);
  const hydrate = useIceStore((s) => s.hydrate);
  const [updateRelease, setUpdateRelease] = useState<ReleaseInfo | null>(null);
  const [updateVisible, setUpdateVisible] = useState(false);
  const [autoDownloadUpdate, setAutoDownloadUpdate] = useState(false);
  const [startupQrVisible, setStartupQrVisible] = useState(false);
  const startupQrShownRef = React.useRef(false);
  const latestReleaseRef = React.useRef<ReleaseInfo | null>(null);

  useEffect(() => {
    const p = pathname || '/';
    if (p.startsWith('/live')) iceRemoteService.setPage('live');
    else if (p.startsWith('/play')) iceRemoteService.setPage('play');
    else if (p.startsWith('/search')) iceRemoteService.setPage('search');
    else if (p.startsWith('/channel')) iceRemoteService.setPage('channel');
    else if (p.startsWith('/me')) iceRemoteService.setPage('me');
    else if (p.startsWith('/settings')) iceRemoteService.setPage('settings');
    else iceRemoteService.setPage('home');
  }, [pathname]);

  useEffect(() => {
    hydrate().finally(() => {
      SplashScreen.hideAsync().catch(() => {});
    });
  }, [hydrate]);

  // Show phone remote QR modal once right after cold start; auto-close once phone connects
  useEffect(() => {
    if (!hydrated || startupQrShownRef.current) return;
    startupQrShownRef.current = true;
    const timer = setTimeout(() => {
      setStartupQrVisible(true);
    }, 650);
    const unsubConn = iceRemoteService.onClientConnect(() => {
      setStartupQrVisible(false);
    });
    return () => {
      clearTimeout(timer);
      unsubConn();
    };
  }, [hydrated]);

  // Always check GitHub Release on every app launch; auto-download & install if newer version exists
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(async () => {
      try {
        const info = await checkLatestRelease();
        latestReleaseRef.current = info;
        iceRemoteService.updateOtaState({
          currentVersion: CURRENT_APP_VERSION,
          hasUpdate: info.hasUpdate,
          latestVersion: info.version,
          notes: info.notes,
          message: info.hasUpdate ? `发现新版本 v${info.version}` : `当前 v${CURRENT_APP_VERSION} 已是最新版本`,
          error: '',
        });
        if (info.hasUpdate) {
          setStartupQrVisible(false);
          setUpdateRelease(info);
          setAutoDownloadUpdate(true);
          setUpdateVisible(true);
        }
      } catch {
        // silent ignore on auto-check
      }
    }, 1800);
    return () => clearTimeout(timer);
  }, [hydrated]);

  // Listen to global phone remote nav/search/direct-play/update commands
  useEffect(() => {
    iceRemoteService.ensureStarted().catch(() => {});
    return iceRemoteService.subscribe((action) => {
      const store = useIceStore.getState();
      if (action.type === 'search' && action.query) {
        router.push({ pathname: '/search', params: { q: action.query } } as any);
      } else if (action.type === 'playDouban' && action.title) {
        store.setPlayIntent({
          title: action.title,
          year: action.year || '',
          poster: action.poster || '',
        });
        router.push('/play' as any);
      } else if (action.type === 'playSourceItem' && action.source && action.id) {
        store.setActiveMedia(
          {
            id: action.id,
            title: action.title,
            poster: action.poster || '',
            episodes: [],
            source: action.source,
            source_name: action.sourceName || action.source,
            year: action.year || '',
            origin: 'icetv',
          },
          null,
          0,
        );
        router.push('/play' as any);
      } else if (action.type === 'playPhoneSearch') {
        const g = iceRemoteService.getPhoneSearchGroup(action.index);
        if (g && g.variants.length) {
          store.setActiveMedia(g.variants[0], g, 0);
          router.push('/play' as any);
        }
      } else if (action.type === 'playRecord') {
        const rec = store.records[action.key];
        const v = rec ? recordToVariant(rec, action.key) : null;
        if (v) {
          store.setActiveMedia(v, null, rec.index ?? 0);
          router.push('/play' as any);
        }
      } else if (action.type === 'playFav') {
        const f = store.favorites[action.key];
        if (f) {
          store.setActiveMedia(
            {
              id: f.id,
              title: f.title,
              poster: f.poster || '',
              episodes: [],
              source: f.source,
              source_name: f.source_name || '',
              year: f.year || '',
              origin: f.origin || 'local',
            },
            null,
            0,
          );
          router.push('/play' as any);
        }
      } else if (action.type === 'nav') {
        if (action.route === 'back') {
          if (router.canGoBack()) router.back();
        } else if (action.route === '/channel' && action.channelType) {
          router.replace({ pathname: '/channel', params: { type: action.channelType } } as any);
        } else {
          router.replace(action.route as any);
        }
      } else if (action.type === 'update') {
        if (action.cmd === 'check') {
          iceRemoteService.updateOtaState({
            checking: true,
            error: '',
            message: '正在检查新版本…',
          });
          checkLatestRelease()
            .then((info) => {
              latestReleaseRef.current = info;
              iceRemoteService.updateOtaState({
                checking: false,
                hasUpdate: info.hasUpdate,
                latestVersion: info.version,
                notes: info.notes,
                message: info.hasUpdate
                  ? `发现新版本 v${info.version}`
                  : `当前 v${CURRENT_APP_VERSION} 已是最新版本`,
                error: '',
              });
              if (info.hasUpdate) {
                setUpdateRelease(info);
                setUpdateVisible(true);
              }
            })
            .catch((e: any) => {
              iceRemoteService.updateOtaState({
                checking: false,
                error: String(e?.message || e),
              });
            });
        } else if (action.cmd === 'install') {
          const runInstall = async () => {
            try {
              let info = latestReleaseRef.current;
              if (!info || !info.hasUpdate || !info.downloadUrls.length) {
                iceRemoteService.updateOtaState({ checking: true, error: '' });
                info = await checkLatestRelease();
                latestReleaseRef.current = info;
                iceRemoteService.updateOtaState({
                  checking: false,
                  hasUpdate: info.hasUpdate,
                  latestVersion: info.version,
                  notes: info.notes,
                });
              }
              if (!info.hasUpdate || !info.downloadUrls.length) {
                iceRemoteService.updateOtaState({
                  message: `当前 v${CURRENT_APP_VERSION} 已是最新版本`,
                });
                return;
              }
              setUpdateRelease(info);
              setUpdateVisible(true);
              iceRemoteService.updateOtaState({
                downloading: true,
                progress: 0,
                error: '',
                message: `正在下载 v${info.version}…`,
              });
              await downloadAndInstallApk(info.downloadUrls, (pct) => {
                iceRemoteService.updateOtaState({ progress: pct });
              });
              iceRemoteService.updateOtaState({
                downloading: false,
                progress: 100,
                message: '下载完成，请在电视上确认安装',
              });
            } catch (e: any) {
              iceRemoteService.updateOtaState({
                checking: false,
                downloading: false,
                error: String(e?.message || e),
              });
            }
          };
          runInstall();
        }
      }
    });
  }, [router]);

  if (!hydrated) {
    return <View style={styles.container} />;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider value={IceDarkTheme}>
        <StatusBar style="light" backgroundColor={ICE_COLORS.gray[950]} />
        <View style={styles.container}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: ICE_COLORS.gray[950] },
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="channel" />
            <Stack.Screen name="search" />
            <Stack.Screen name="detail" />
            <Stack.Screen name="play" />
            <Stack.Screen name="live" />
            <Stack.Screen name="me" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="+not-found" />
          </Stack>
        </View>
        <IceRemoteModal
          visible={startupQrVisible && !updateVisible}
          onClose={() => setStartupQrVisible(false)}
        />
        <IceUpdateModal
          visible={updateVisible}
          release={updateRelease}
          autoStart={autoDownloadUpdate}
          onClose={() => {
            setUpdateVisible(false);
            setAutoDownloadUpdate(false);
          }}
        />
        <Toast config={TV_TOAST_CONFIG} position="bottom" bottomOffset={36} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
  toastBox: {
    maxWidth: 420,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: 'rgba(24, 26, 31, 0.94)',
    borderWidth: 1,
    borderColor: ICE_COLORS.borderMedium,
    borderLeftWidth: 4,
  },
  toastTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  toastSub: {
    marginTop: 2,
    fontSize: 12,
    color: ICE_COLORS.gray[300],
  },
});
