import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { IceUpdateModal } from '@/components/ice/IceUpdateModal';
import { ICE_COLORS } from '@/constants/IceTheme';
import { iceRemoteService } from '@/services/iceRemote';
import { checkLatestRelease, ReleaseInfo, shouldAutoCheckUpdate } from '@/services/iceUpdate';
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

export default function RootLayout() {
  const router = useRouter();
  const hydrated = useIceStore((s) => s.hydrated);
  const hydrate = useIceStore((s) => s.hydrate);
  const [updateRelease, setUpdateRelease] = useState<ReleaseInfo | null>(null);
  const [updateVisible, setUpdateVisible] = useState(false);

  useEffect(() => {
    hydrate().finally(() => {
      SplashScreen.hideAsync().catch(() => {});
    });
  }, [hydrate]);

  // Silent auto-check GitHub Release once every 6 hours
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(async () => {
      try {
        if (!(await shouldAutoCheckUpdate())) return;
        const info = await checkLatestRelease();
        if (info.hasUpdate) {
          setUpdateRelease(info);
          setUpdateVisible(true);
        }
      } catch {
        // silent ignore on auto-check
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, [hydrated]);

  // Listen to global phone remote nav/search commands
  useEffect(() => {
    iceRemoteService.ensureStarted().catch(() => {});
    return iceRemoteService.subscribe((action) => {
      if (action.type === 'search' && action.query) {
        router.push({ pathname: '/search', params: { q: action.query } } as any);
      } else if (action.type === 'nav') {
        router.replace(action.route as any);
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
        <IceUpdateModal
          visible={updateVisible}
          release={updateRelease}
          onClose={() => setUpdateVisible(false)}
        />
        <Toast />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
});
