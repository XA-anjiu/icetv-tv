import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronLeft, Play } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceFavoriteHeartButton } from '@/components/ice/IceFavoriteHeartButton';
import { IceCoverImage } from '@/components/ice/IceCoverImage';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { fetchUnifiedDetail } from '@/services/localSources';
import { recKey, SearchResult } from '@/services/iceTypes';
import { CHROME_UA } from '@/services/sources';
import { useIceStore } from '@/stores/iceStore';

export default function DetailScreen() {
  const router = useRouter();
  const activeVariant = useIceStore((s) => s.activeVariant);
  const activeGroup = useIceStore((s) => s.activeGroup);
  const favorites = useIceStore((s) => s.favorites);
  const records = useIceStore((s) => s.records);
  const toggleFavorite = useIceStore((s) => s.toggleFavorite);
  const setActiveMedia = useIceStore((s) => s.setActiveMedia);

  const [current, setCurrent] = useState<SearchResult | null>(activeVariant);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  useEffect(() => {
    setCurrent(activeVariant);
  }, [activeVariant]);

  useEffect(() => {
    if (!current || current.episodes?.length) return;
    let alive = true;
    setLoadingDetail(true);
    setDetailError('');
    fetchUnifiedDetail(current.origin, current.source, current.id)
      .then((d) => {
        if (!alive) return;
        const merged: SearchResult = { ...current, ...d, origin: current.origin };
        setCurrent(merged);
        setActiveMedia(merged, activeGroup, 0);
      })
      .catch((e: any) => {
        if (alive) setDetailError(String(e?.message || e));
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [current?.origin, current?.source, current?.id]);

  if (!current) {
    return (
      <View style={styles.screen}>
        <IceTopNav activeKey="home" />
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>未选择影片</Text>
        </View>
      </View>
    );
  }

  const key = recKey(current);
  const isFav = !!favorites[key];
  const savedRec = records[key];
  const eps = current.episodes || [];
  const meta = [current.year, current.area, current.remarks].filter(Boolean).join(' · ');
  const tags = String(current.type_name || '')
    .split(/[\/,，]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const posterSource = current.poster
    ? { uri: current.poster, headers: { 'User-Agent': CHROME_UA } }
    : undefined;

  const startPlay = (epIndex: number) => {
    if (!eps.length) return;
    setActiveMedia(current, activeGroup, epIndex);
    router.push('/play' as any);
  };

  const switchVariant = (v: SearchResult) => {
    setCurrent(v);
    setActiveMedia(v, activeGroup, 0);
  };

  const handleToggleFav = () => {
    toggleFavorite(key, {
      title: current.title,
      poster: current.poster,
      source_name: current.source_name,
      origin: current.origin,
      source: current.source,
      id: current.id,
      year: current.year,
    });
  };

  return (
    <View style={styles.screen}>
      <IceTopNav activeKey="home" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Detail Banner */}
        <View style={styles.banner}>
          {!!current.poster && (
            <IceCoverImage url={current.poster} size="card" style={styles.backdrop} blurRadius={24} />
          )}
          <LinearGradient
            colors={[ICE_COLORS.gray[950], 'rgba(13,14,17,0.82)', 'rgba(13,14,17,0.28)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(13,14,17,0.3)', 'rgba(13,14,17,0)', ICE_COLORS.gray[950]]}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.bannerInner}>
            <Pressable
              onPress={() => router.back()}
              onFocus={() => setFocusedKey('back')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.backBtn, focusedKey === 'back' && styles.focusRing]}
            >
              <ChevronLeft size={16} color={ICE_COLORS.gray[200]} />
              <Text style={styles.backText}>返回</Text>
            </Pressable>

            <View style={styles.infoRow}>
              <View style={styles.coverBox}>
                <IceCoverImage url={current.poster} title={current.title} size="card" style={styles.coverImg} />
              </View>

              <View style={styles.infoCol}>
                <Text style={styles.title} numberOfLines={2}>
                  {current.title}
                </Text>

                {!!meta && <Text style={styles.meta}>{meta}</Text>}

                {tags.length > 0 && (
                  <View style={styles.tagRow}>
                    {tags.map((t) => (
                      <View key={t} style={styles.tagChip}>
                        <Text style={styles.tagText}>{t}</Text>
                      </View>
                    ))}
                    <View style={styles.sourceTag}>
                      <Text style={styles.sourceTagText}>
                        {current.origin === 'icetv' ? 'IceTV' : '本地源'} · {current.source_name}
                      </Text>
                    </View>
                  </View>
                )}

                {!!current.desc && (
                  <Text style={styles.desc} numberOfLines={4}>
                    {current.desc}
                  </Text>
                )}

                <View style={styles.actionRow}>
                  <Pressable
                    disabled={!eps.length}
                    onPress={() => startPlay(savedRec?.index ?? 0)}
                    onFocus={() => setFocusedKey('play')}
                    onBlur={() => setFocusedKey(null)}
                    hasTVPreferredFocus
                    style={[
                      styles.playBtn,
                      !eps.length && styles.playBtnDisabled,
                      focusedKey === 'play' && styles.playBtnFocused,
                    ]}
                  >
                    <Play size={16} color={ICE_COLORS.white} fill={ICE_COLORS.white} />
                    <Text style={styles.playBtnText}>
                      {savedRec && savedRec.time > 10
                        ? `继续播放 第 ${savedRec.index + 1} 集`
                        : '立即播放'}
                    </Text>
                  </Pressable>

                  <IceFavoriteHeartButton favorited={isFav} onToggle={handleToggleFav} />
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Sources & Episodes Panel */}
        <View style={styles.panelWrap}>
          {/* Source switcher if group has multiple variants */}
          {activeGroup && activeGroup.variants.length > 1 && (
            <View style={styles.panel}>
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>
                  播放源{' '}
                  <Text style={styles.panelCount}>{activeGroup.variants.length}</Text>
                </Text>
                <View style={styles.panelUnderline} />
              </View>
              <View style={styles.sourceWrap}>
                {activeGroup.variants.map((v) => {
                  const selected =
                    v.origin === current.origin &&
                    v.source === current.source &&
                    String(v.id) === String(current.id);
                  const fk = `src-${v.origin}-${v.source}-${v.id}`;
                  return (
                    <Pressable
                      key={fk}
                      onPress={() => switchVariant(v)}
                      onFocus={() => setFocusedKey(fk)}
                      onBlur={() => setFocusedKey(null)}
                      style={[
                        styles.sourceChip,
                        selected && styles.sourceChipActive,
                        focusedKey === fk && styles.chipFocus,
                      ]}
                    >
                      <Text style={[styles.sourceChipText, selected && styles.sourceChipTextActive]}>
                        {v.source_name} ({v.episodes?.length || 0}集)
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* Episodes Grid */}
          <View style={styles.panel}>
            <View style={styles.panelHead}>
              <Text style={styles.panelTitle}>
                选集 <Text style={styles.panelCount}>{eps.length}</Text>
              </Text>
              <View style={styles.panelUnderline} />
            </View>

            <View style={styles.panelBody}>
              {loadingDetail ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={ICE_COLORS.brand[400]} />
                  <Text style={styles.loadingText}>正在获取剧集列表…</Text>
                </View>
              ) : detailError ? (
                <Text style={styles.errorText}>获取详情失败：{detailError}</Text>
              ) : eps.length === 0 ? (
                <Text style={styles.emptyText}>暂无可播放剧集</Text>
              ) : (
                <View style={styles.epGrid}>
                  {eps.map((_, i) => {
                    const isCurrent = savedRec?.index === i;
                    const fk = `ep-${i}`;
                    return (
                      <Pressable
                        key={i}
                        onPress={() => startPlay(i)}
                        onFocus={() => setFocusedKey(fk)}
                        onBlur={() => setFocusedKey(null)}
                        style={[
                          styles.epBtn,
                          isCurrent && styles.epBtnActive,
                          focusedKey === fk && styles.chipFocus,
                        ]}
                      >
                        <Text style={[styles.epText, isCurrent && styles.epTextActive]}>
                          {i + 1}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 48,
  },
  banner: {
    position: 'relative',
    overflow: 'hidden',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.3,
    transform: [{ scale: 1.08 }],
  },
  bannerInner: {
    paddingHorizontal: 32,
    paddingTop: 20,
    paddingBottom: 28,
  },
  backBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  backText: {
    fontSize: 13,
    color: ICE_COLORS.gray[300],
  },
  infoRow: {
    flexDirection: 'row',
    gap: 24,
  },
  coverBox: {
    width: 150,
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
  },
  coverImg: {
    width: '100%',
    height: '100%',
  },
  infoCol: {
    flex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: ICE_COLORS.gray[50],
    lineHeight: 34,
  },
  meta: {
    marginTop: 6,
    fontSize: 13,
    color: ICE_COLORS.gray[300],
  },
  tagRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    borderRadius: 4,
    backgroundColor: ICE_COLORS.glass06,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 11,
    color: ICE_COLORS.gray[400],
  },
  sourceTag: {
    borderRadius: 4,
    backgroundColor: ICE_COLORS.brandTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sourceTagText: {
    fontSize: 11,
    color: ICE_COLORS.brand[300],
    fontWeight: '600',
  },
  desc: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 22,
    color: ICE_COLORS.gray[400],
    maxWidth: 720,
  },
  actionRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playBtn: {
    height: 42,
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
  playBtnDisabled: {
    opacity: 0.45,
  },
  playBtnFocused: {
    backgroundColor: ICE_COLORS.brand[600],
    borderColor: ICE_COLORS.white,
  },
  playBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  panelWrap: {
    paddingHorizontal: 32,
    gap: 18,
  },
  panel: {
    borderRadius: 14,
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  panelHead: {
    height: 48,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: ICE_COLORS.borderSubtle,
    justifyContent: 'center',
    position: 'relative',
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  panelCount: {
    fontSize: 12,
    fontWeight: '400',
    color: ICE_COLORS.gray[500],
  },
  panelUnderline: {
    position: 'absolute',
    left: 20,
    bottom: 0,
    width: 36,
    height: 2,
    borderRadius: 2,
    backgroundColor: ICE_COLORS.brand[400],
  },
  panelBody: {
    padding: 20,
  },
  sourceWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 20,
  },
  sourceChip: {
    height: 34,
    borderRadius: 8,
    paddingHorizontal: 14,
    backgroundColor: ICE_COLORS.glass06,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  sourceChipActive: {
    backgroundColor: ICE_COLORS.brand[500],
  },
  sourceChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: ICE_COLORS.gray[300],
  },
  sourceChipTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '600',
  },
  epGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  epBtn: {
    minWidth: 52,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.glass06,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  epBtnActive: {
    backgroundColor: ICE_COLORS.brand[500],
  },
  epText: {
    fontSize: 13,
    fontWeight: '500',
    color: ICE_COLORS.gray[300],
    fontVariant: ['tabular-nums'],
  },
  epTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '700',
  },
  chipFocus: {
    borderColor: ICE_COLORS.brand[300],
    backgroundColor: ICE_COLORS.glass14,
  },
  focusRing: {
    backgroundColor: ICE_COLORS.glass10,
    borderColor: ICE_COLORS.brand[400],
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
  },
  errorText: {
    fontSize: 13,
    color: ICE_COLORS.rose400,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: ICE_COLORS.gray[500],
  },
});
