import React, { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { TVPressable as Pressable } from './TVPressable';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Play, Search, Star } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { icetvClient } from '@/services/icetv';
import { DoubanItem, DoubanSubject } from '@/services/iceTypes';
import { IceCoverImage } from './IceCoverImage';

interface IceHeroProps {
  items: DoubanItem[];
  loggedIn: boolean;
  onPlayItem: (item: DoubanItem) => void;
  onSearch: (keyword: string) => void;
  onGoSettings: () => void;
}

export const IceHero = memo(function IceHero({ items, loggedIn, onPlayItem, onSearch, onGoSettings }: IceHeroProps) {
  const isFocused = useIsFocused();
  const { height: winHeight } = useWindowDimensions();
  const heroHeight = Math.min(390, Math.max(290, Math.round(winHeight * 0.58)));
  const [idx, setIdx] = useState(0);
  const [subjects, setSubjects] = useState<Record<string, DoubanSubject | null>>({});
  const [focusedBtn, setFocusedBtn] = useState<string | null>(null);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!items.length || !isFocused) return;
    setIdx((i) => Math.min(i, items.length - 1));
    const timer = setInterval(() => {
      setIdx((i) => (i + 1) % items.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [items, isFocused]);

  useEffect(() => {
    if (!items.length || !isFocused) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: 8000, easing: Easing.linear });
  }, [idx, items.length, isFocused, progress]);

  useEffect(() => {
    const it = items[idx];
    if (!it?.id || subjects[it.id] !== undefined) return;
    icetvClient
      .doubanSubject(it.id)
      .then((r) => setSubjects((s) => ({ ...s, [it.id]: r.subject })))
      .catch(() => setSubjects((s) => ({ ...s, [it.id]: null })));
  }, [items, idx, subjects]);

  // GPU-only scaleX transform (avoids 60fps Yoga width layout thrashing!)
  const progressStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -28 * (1 - progress.value) }, { scaleX: progress.value }],
  }));

  if (!items.length) {
    return (
      <View style={styles.emptyHero}>
        <LinearGradient
          colors={['rgba(21, 43, 63, 0.55)', ICE_COLORS.gray[950]]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.emptyHeroContent}>
          <Text style={styles.eyebrow}>{loggedIn ? '豆瓣精选' : 'IceTV'}</Text>
          <Text style={styles.heroTitle}>发现下一部想看的好片</Text>
          <Text style={styles.heroSub}>
            {loggedIn
              ? '正在加载豆瓣热门推荐…'
              : '登录 IceTV 后可浏览豆瓣热门推荐与频道，也可以直接搜索 22 个本地影视源。'}
          </Text>
          <View style={styles.ctaRow}>
            {!loggedIn ? (
              <Pressable
                onPress={onGoSettings}
                onFocus={() => setFocusedBtn('login')}
                onBlur={() => setFocusedBtn(null)}
                style={[styles.primaryBtn, focusedBtn === 'login' && styles.primaryBtnFocused]}
              >
                <Text style={styles.primaryBtnText}>前往设置登录</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => onSearch('')}
              onFocus={() => setFocusedBtn('search')}
              onBlur={() => setFocusedBtn(null)}
              style={[styles.secondaryBtn, focusedBtn === 'search' && styles.secondaryBtnFocused]}
            >
              <Search size={16} color={ICE_COLORS.gray[200]} />
              <Text style={styles.secondaryBtnText}>直接搜索本地源</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  const safeIdx = Math.max(0, Math.min(idx, items.length - 1));
  const it = items[safeIdx];
  if (!it) return null;
  const sub = subjects[it.id];
  const metaParts = [
    it.year,
    sub?.region,
    sub?.types?.slice(0, 3).join(' / '),
    sub?.episodesCount ? `${sub.episodesCount} 集` : sub?.duration,
  ].filter(Boolean);

  return (
    <View style={[styles.hero, { height: heroHeight }]} renderToHardwareTextureAndroid>
      {/* Lightweight blurred backdrop (blurRadius=6 avoids Android GPU stalls) */}
      {!!it.poster && (
        <IceCoverImage url={it.poster} size="card" style={styles.backdrop} blurRadius={6} />
      )}
      <LinearGradient
        colors={[ICE_COLORS.gray[950], 'rgba(13,14,17,0.72)', 'rgba(13,14,17,0.18)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={['rgba(13,14,17,0.35)', 'rgba(13,14,17,0)', ICE_COLORS.gray[950]]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.heroInner}>
        {/* Left poster */}
        <View style={styles.heroPosterBox}>
          <IceCoverImage url={it.poster} title={it.title} size="hero" style={styles.heroPoster} />
        </View>

        {/* Center info */}
        <View style={styles.heroInfo}>
          <Text style={styles.eyebrow}>豆瓣 · 热门推荐</Text>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {it.title}
          </Text>

          <View style={styles.metaRow}>
            {!!it.rate && (
              <View style={styles.rateBadge}>
                <Star size={14} color={ICE_COLORS.amber300} fill={ICE_COLORS.amber300} />
                <Text style={styles.rateText}>{it.rate}</Text>
              </View>
            )}
            {metaParts.length > 0 && (
              <Text style={styles.metaText} numberOfLines={1}>
                {metaParts.join(' · ')}
              </Text>
            )}
          </View>

          {!!sub?.shortComment?.content && (
            <Text style={styles.comment} numberOfLines={2}>
              {sub.shortComment.content}
            </Text>
          )}

          {(sub?.directors?.length || sub?.actors?.length) ? (
            <View style={styles.castRow}>
              {!!sub?.directors?.length && (
                <View style={styles.castItem}>
                  <View style={styles.castTag}>
                    <Text style={styles.castTagText}>导演</Text>
                  </View>
                  <Text style={styles.castText} numberOfLines={1}>
                    {sub.directors.slice(0, 2).join(' / ')}
                  </Text>
                </View>
              )}
              {!!sub?.actors?.length && (
                <View style={styles.castItem}>
                  <View style={styles.castTag}>
                    <Text style={styles.castTagText}>主演</Text>
                  </View>
                  <Text style={styles.castText} numberOfLines={1}>
                    {sub.actors.slice(0, 3).join(' / ')}
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          <View style={styles.ctaRow}>
            <Pressable
              onPress={() => onPlayItem(it)}
              onFocus={() => setFocusedBtn('play')}
              onBlur={() => setFocusedBtn(null)}
              style={[styles.primaryBtn, focusedBtn === 'play' && styles.primaryBtnFocused]}
            >
              <Play size={16} color={ICE_COLORS.white} fill={ICE_COLORS.white} />
              <Text style={styles.primaryBtnText}>立即播放</Text>
            </Pressable>
            <Pressable
              onPress={() => onSearch(it.title)}
              onFocus={() => setFocusedBtn('more')}
              onBlur={() => setFocusedBtn(null)}
              style={[styles.secondaryBtn, focusedBtn === 'more' && styles.secondaryBtnFocused]}
            >
              <Text style={styles.secondaryBtnText}>搜索片源</Text>
            </Pressable>
          </View>
        </View>

        {/* Right thumbnail switcher */}
        <View style={styles.thumbRow}>
          {items.map((x, i) => {
            const active = i === idx;
            const focused = focusedBtn === `thumb-${i}`;
            return (
              <Pressable
                key={x.id || i}
                onPress={() => setIdx(i)}
                onFocus={() => setFocusedBtn(`thumb-${i}`)}
                onBlur={() => setFocusedBtn(null)}
                style={styles.thumbWrap}
              >
                <View
                  style={[
                    styles.thumbBox,
                    active ? styles.thumbActive : styles.thumbIdle,
                    focused && styles.thumbFocused,
                  ]}
                >
                  <IceCoverImage url={x.poster} size="card" style={styles.thumbImg} />
                </View>
                {active && (
                  <View style={styles.thumbProgressTrack}>
                    <Animated.View style={[styles.thumbProgressFill, progressStyle]} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  hero: {
    height: 410,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  emptyHero: {
    height: 290,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  emptyHeroContent: {
    paddingHorizontal: 32,
    paddingBottom: 32,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.4,
    transform: [{ scale: 1.08 }],
  },
  heroInner: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 32,
    paddingBottom: 34,
    gap: 28,
  },
  heroPosterBox: {
    width: 168,
    aspectRatio: 2 / 3,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderMedium,
    elevation: 12,
  },
  heroPoster: {
    width: '100%',
    height: '100%',
  },
  heroInfo: {
    flex: 1,
    paddingBottom: 4,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    color: ICE_COLORS.brand[300],
  },
  heroTitle: {
    marginTop: 6,
    fontSize: 34,
    fontWeight: '800',
    color: ICE_COLORS.white,
    letterSpacing: -0.5,
  },
  heroSub: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 22,
    color: ICE_COLORS.gray[400],
    maxWidth: 560,
  },
  metaRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rateText: {
    fontSize: 15,
    fontWeight: '700',
    color: ICE_COLORS.amber300,
    fontVariant: ['tabular-nums'],
  },
  metaText: {
    flex: 1,
    fontSize: 14,
    color: ICE_COLORS.gray[300],
  },
  comment: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: ICE_COLORS.gray[300],
    maxWidth: 620,
  },
  castRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  castItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 280,
  },
  castTag: {
    backgroundColor: ICE_COLORS.glass10,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  castTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: ICE_COLORS.gray[400],
  },
  castText: {
    fontSize: 13,
    color: ICE_COLORS.gray[200],
    flexShrink: 1,
  },
  ctaRow: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryBtn: {
    height: 44,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[500],
    paddingLeft: 20,
    paddingRight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  primaryBtnFocused: {
    backgroundColor: ICE_COLORS.brand[600],
    borderColor: ICE_COLORS.white,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  secondaryBtn: {
    height: 44,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  secondaryBtnFocused: {
    backgroundColor: ICE_COLORS.glass15,
    borderColor: ICE_COLORS.brand[400],
  },
  secondaryBtnText: {
    fontSize: 15,
    color: ICE_COLORS.gray[200],
  },
  thumbRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingBottom: 6,
  },
  thumbWrap: {
    position: 'relative',
  },
  thumbBox: {
    width: 56,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  thumbActive: {
    opacity: 1,
    borderColor: ICE_COLORS.brand[400],
  },
  thumbIdle: {
    opacity: 0.55,
    borderColor: ICE_COLORS.borderMedium,
  },
  thumbFocused: {
    opacity: 1,
    borderColor: ICE_COLORS.white,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  thumbProgressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -6,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: ICE_COLORS.glass15,
    overflow: 'hidden',
  },
  thumbProgressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: ICE_COLORS.brand[400],
  },
});
