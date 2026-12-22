import React, { useEffect, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TVPressable as Pressable } from './TVPressable';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Search, Smartphone } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceRemoteModal } from './IceRemoteModal';
import { ChannelType } from '@/services/iceTypes';
import { useIceStore } from '@/stores/iceStore';

export type NavKey =
  | 'home'
  | 'movie'
  | 'tv'
  | 'anime'
  | 'show'
  | 'short'
  | 'manju'
  | 'live'
  | 'me'
  | 'settings';

interface NavItemDef {
  key: NavKey;
  label: string;
  channelType?: ChannelType;
  route?: string;
}

const NAV_ITEMS: NavItemDef[] = [
  { key: 'home', label: '首页', route: '/' },
  { key: 'movie', label: '电影', channelType: 'movie' },
  { key: 'tv', label: '剧集', channelType: 'tv' },
  { key: 'anime', label: '动漫', channelType: 'anime' },
  { key: 'show', label: '综艺', channelType: 'show' },
  { key: 'short', label: '短剧', channelType: 'short' },
  { key: 'manju', label: '漫剧', channelType: 'manju' },
  { key: 'live', label: '直播', route: '/live' },
  { key: 'me', label: '我的', route: '/me' },
  { key: 'settings', label: '设置', route: '/settings' },
];

const INDICATOR_WIDTH = 16;

interface IceTopNavProps {
  activeKey: NavKey;
  transparent?: boolean;
}

export function IceTopNav({ activeKey, transparent = false }: IceTopNavProps) {
  const router = useRouter();
  const auth = useIceStore((s) => s.auth);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [remoteVisible, setRemoteVisible] = useState(false);
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});

  const indicatorX = useSharedValue(0);
  const indicatorScaleX = useSharedValue(1);
  const indicatorOpacity = useSharedValue(0);

  useEffect(() => {
    const box = layouts[activeKey];
    if (!box) return;
    const targetX = box.x + (box.width - INDICATOR_WIDTH) / 2;
    if (indicatorOpacity.value === 0) {
      indicatorX.value = targetX;
      indicatorOpacity.value = 1;
      return;
    }
    indicatorX.value = withTiming(targetX, {
      duration: 460,
      easing: Easing.bezier(0.22, 1.2, 0.36, 1),
    });
    indicatorScaleX.value = withSequence(
      withTiming(1.85, { duration: 160, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 300, easing: Easing.bezier(0.34, 1.56, 0.64, 1) }),
    );
  }, [activeKey, layouts, indicatorOpacity, indicatorScaleX, indicatorX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    transform: [
      { translateX: indicatorX.value },
      { scaleX: indicatorScaleX.value },
    ],
  }));

  const onNavPress = (item: NavItemDef) => {
    if (item.key === activeKey) return;
    if (item.channelType) {
      router.replace({ pathname: '/channel', params: { type: item.channelType } } as any);
    } else if (item.route) {
      router.replace(item.route as any);
    }
  };

  const onItemLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const cur = prev[key];
      if (cur && Math.abs(cur.x - x) < 1 && Math.abs(cur.width - width) < 1) return prev;
      return { ...prev, [key]: { x, width } };
    });
  };

  return (
    <View style={[styles.header, transparent ? styles.headerTransparent : styles.headerSolid]}>
      <View style={styles.inner}>
        {/* Brand logo */}
        <Pressable
          onPress={() => router.replace('/' as any)}
          onFocus={() => setFocusedKey('brand')}
          onBlur={() => setFocusedKey(null)}
          style={[styles.brandBtn, focusedKey === 'brand' && styles.focusRing]}
        >
          <Image
            source={require('@/assets/images/icon.png')}
            style={styles.brandIcon}
            resizeMode="cover"
          />
          <Text style={styles.brandText}>IceTV</Text>
        </Pressable>

        {/* Nav items */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.navRow}
          style={styles.navScroll}
        >
          {NAV_ITEMS.map((item) => {
            const active = item.key === activeKey;
            const focused = focusedKey === item.key;
            return (
              <Pressable
                key={item.key}
                onLayout={onItemLayout(item.key)}
                onPress={() => onNavPress(item)}
                onFocus={() => setFocusedKey(item.key)}
                onBlur={() => setFocusedKey(null)}
                style={[
                  styles.navItem,
                  focused && styles.navItemFocused,
                ]}
              >
                <Text
                  style={[
                    styles.navText,
                    active ? styles.navTextActive : styles.navTextIdle,
                    focused && styles.navTextFocused,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
          <Animated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]} />
        </ScrollView>

        {/* Search pill button */}
        <Pressable
          onPress={() => router.push('/search' as any)}
          onFocus={() => setFocusedKey('search')}
          onBlur={() => setFocusedKey(null)}
          style={[styles.searchBtn, focusedKey === 'search' && styles.searchBtnFocused]}
        >
          <Search size={16} color={focusedKey === 'search' ? ICE_COLORS.white : ICE_COLORS.gray[400]} />
          <Text style={styles.searchPlaceholder}>搜索影片</Text>
        </Pressable>

        {/* Phone Remote QR button */}
        <Pressable
          onPress={() => setRemoteVisible(true)}
          onFocus={() => setFocusedKey('remote')}
          onBlur={() => setFocusedKey(null)}
          style={[styles.remoteBtn, focusedKey === 'remote' && styles.focusRing]}
        >
          <Smartphone size={16} color={focusedKey === 'remote' ? ICE_COLORS.white : ICE_COLORS.brand[300]} />
        </Pressable>

        {/* User pill */}
        <Pressable
          onPress={() => router.replace((auth.loggedIn ? '/me' : '/settings') as any)}
          onFocus={() => setFocusedKey('user')}
          onBlur={() => setFocusedKey(null)}
          style={[styles.userBtn, focusedKey === 'user' && styles.focusRing]}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {auth.loggedIn && auth.username ? auth.username.slice(0, 1).toUpperCase() : '?'}
            </Text>
          </View>
          <Text style={styles.userText} numberOfLines={1}>
            {auth.loggedIn && auth.username ? auth.username : '未登录'}
          </Text>
        </Pressable>
      </View>
      <IceRemoteModal visible={remoteVisible} onClose={() => setRemoteVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 64,
    zIndex: 40,
    borderBottomWidth: 1,
    justifyContent: 'center',
  },
  headerSolid: {
    backgroundColor: ICE_COLORS.headerSolid,
    borderBottomColor: ICE_COLORS.borderSubtle,
  },
  headerTransparent: {
    backgroundColor: 'rgba(13, 14, 17, 0.35)',
    borderBottomColor: 'transparent',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 16,
  },
  brandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    overflow: 'hidden',
  },
  brandText: {
    fontSize: 18,
    fontWeight: '700',
    color: ICE_COLORS.white,
    letterSpacing: -0.3,
  },
  navScroll: {
    flex: 1,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
    paddingBottom: 6,
    paddingTop: 2,
  },
  navItem: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  navItemFocused: {
    backgroundColor: ICE_COLORS.glass10,
    borderColor: ICE_COLORS.brand[400],
  },
  navText: {
    fontSize: 15,
  },
  navTextIdle: {
    color: ICE_COLORS.gray[400],
    fontWeight: '400',
  },
  navTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '600',
  },
  navTextFocused: {
    color: ICE_COLORS.white,
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 3,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[400],
  },
  searchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 14,
    minWidth: 150,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  searchBtnFocused: {
    backgroundColor: ICE_COLORS.glass11,
    borderColor: ICE_COLORS.brand[400],
  },
  searchPlaceholder: {
    color: ICE_COLORS.gray[400],
    fontSize: 13,
  },
  remoteBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  userBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: ICE_COLORS.brand[300],
  },
  userText: {
    fontSize: 13,
    color: ICE_COLORS.gray[300],
    maxWidth: 96,
  },
  focusRing: {
    backgroundColor: ICE_COLORS.glass07,
    borderColor: ICE_COLORS.brand[400],
  },
});
