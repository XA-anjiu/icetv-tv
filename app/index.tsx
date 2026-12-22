import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { ICE_COLORS, todayWeekday } from '@/constants/IceTheme';
import { IceHero } from '@/components/ice/IceHero';
import { IcePosterCard } from '@/components/ice/IcePosterCard';
import { IceSkeletonGrid } from '@/components/ice/IceSkeletonGrid';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { icetvClient } from '@/services/icetv';
import {
  BangumiCalendarDay,
  ChannelType,
  DoubanItem,
  recordToVariant,
  SearchResult,
} from '@/services/iceTypes';
import { useIceStore } from '@/stores/iceStore';

function bangumiToItems(days: BangumiCalendarDay[], weekday: string): DoubanItem[] {
  const day = days.find((d) => d.weekday?.en === weekday);
  return (day?.items || []).map((it) => ({
    id: String(it.id),
    title: it.name_cn || it.name,
    poster:
      it.images?.large ||
      it.images?.common ||
      it.images?.medium ||
      it.images?.small ||
      '',
    rate: it.rating?.score ? it.rating.score.toFixed(1) : '',
    year: it.air_date?.slice(0, 4) || '',
  }));
}

export default function HomeScreen() {
  const router = useRouter();
  const auth = useIceStore((s) => s.auth);
  const records = useIceStore((s) => s.records);
  const setActiveMedia = useIceStore((s) => s.setActiveMedia);
  const setPlayIntent = useIceStore((s) => s.setPlayIntent);

  const [movieList, setMovieList] = useState<DoubanItem[]>([]);
  const [tvList, setTvList] = useState<DoubanItem[]>([]);
  const [animeList, setAnimeList] = useState<DoubanItem[]>([]);
  const [showList, setShowList] = useState<DoubanItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!auth.loggedIn) {
      setMovieList([]);
      setTvList([]);
      setAnimeList([]);
      setShowList([]);
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');

    Promise.all([
      icetvClient.douban('movie', '热门', 18).catch(() => ({ list: [] as DoubanItem[] })),
      icetvClient
        .doubanRecommends({ kind: 'tv', format: '电视剧', limit: 18 })
        .catch(() => ({ list: [] as DoubanItem[] })),
      icetvClient
        .bangumiCalendar()
        .then((days) => ({ list: bangumiToItems(days, todayWeekday()) }))
        .catch(() => ({ list: [] as DoubanItem[] })),
      icetvClient
        .doubanRecommends({ kind: 'tv', format: '综艺', limit: 18 })
        .catch(() => ({ list: [] as DoubanItem[] })),
    ])
      .then(([m, t, a, s]) => {
        if (!alive) return;
        setMovieList(m.list || []);
        setTvList(t.list || []);
        setAnimeList(a.list || []);
        setShowList(s.list || []);
      })
      .catch((e: any) => {
        if (alive) setError(String(e?.message || e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [auth.loggedIn]);

  const recent = useMemo(
    () =>
      Object.entries(records)
        .map(([key, rec]) => ({ key, rec, variant: recordToVariant(rec, key) }))
        .filter((x) => x.variant && (x.rec.episodes?.length || 0) > 0)
        .sort((a, b) => (b.rec.save_time || 0) - (a.rec.save_time || 0))
        .slice(0, 14),
    [records],
  );

  const goSearch = useCallback(
    (keyword: string) => {
      router.push({ pathname: '/search', params: keyword ? { q: keyword } : {} } as any);
    },
    [router],
  );

  const goChannel = useCallback(
    (type: ChannelType) => {
      router.replace({ pathname: '/channel', params: { type } } as any);
    },
    [router],
  );

  const openVariantDirectPlay = useCallback(
    (variant: SearchResult, epIndex = 0) => {
      setActiveMedia(variant, null, epIndex);
      router.push('/play' as any);
    },
    [setActiveMedia, router],
  );

  const playDoubanItem = useCallback(
    (it: DoubanItem) => {
      setPlayIntent({ title: it.title, year: it.year, poster: it.poster });
      router.push('/play' as any);
    },
    [setPlayIntent, router],
  );

  const goSettings = useCallback(() => {
    router.replace('/settings' as any);
  }, [router]);

  return (
    <View style={styles.screen}>
      <IceTopNav activeKey="home" transparent />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews
      >
        <IceHero
          items={movieList.slice(0, 3)}
          loggedIn={auth.loggedIn}
          onPlayItem={playDoubanItem}
          onSearch={goSearch}
          onGoSettings={goSettings}
        />

        <View style={styles.body}>
          {!!error && <Text style={styles.errorText}>加载失败：{error}</Text>}

          {recent.length > 0 && (
            <View style={styles.section}>
              <SectionHead title="继续观看" />
              <FlatList
                horizontal
                data={recent}
                keyExtractor={(item) => item.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.rowContent}
                initialNumToRender={7}
                maxToRenderPerBatch={5}
                windowSize={3}
                removeClippedSubviews
                renderItem={({ item: { rec, variant } }) => (
                  <IcePosterCard
                    width={156}
                    poster={rec.poster}
                    title={rec.title}
                    subtitle={`第 ${(rec.index ?? 0) + 1} 集 / 共 ${
                      rec.total_episodes || rec.episodes?.length || '?'
                    } 集`}
                    progress={rec.duration ? ((rec.time || 0) / rec.duration) * 100 : 0}
                    onPress={() => variant && openVariantDirectPlay(variant, rec.index ?? 0)}
                  />
                )}
              />
            </View>
          )}

          {auth.loggedIn && loading && (
            <View style={styles.section}>
              <IceSkeletonGrid count={12} />
            </View>
          )}

          {auth.loggedIn && !loading && (
            <>
              <PosterRow
                title="电影"
                items={movieList}
                onSelect={playDoubanItem}
                onMore={() => goChannel('movie')}
              />
              <PosterRow
                title="剧集"
                items={tvList}
                onSelect={playDoubanItem}
                onMore={() => goChannel('tv')}
              />
              <PosterRow
                title="新番放送"
                items={animeList}
                onSelect={playDoubanItem}
                onMore={() => goChannel('anime')}
              />
              <PosterRow
                title="热门综艺"
                items={showList}
                onSelect={playDoubanItem}
                onMore={() => goChannel('show')}
              />
            </>
          )}

          <Text style={styles.footer}>IceTV TV · 仅供个人/家庭使用 · 内容来自第三方站点</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function SectionHead({ title, onMore }: { title: string; onMore?: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onMore && (
        <Pressable
          onPress={onMore}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.moreBtn, focused && styles.moreBtnFocused]}
        >
          <Text style={[styles.moreText, focused && styles.moreTextFocused]}>更多</Text>
          <ChevronRight size={15} color={focused ? ICE_COLORS.white : ICE_COLORS.gray[400]} />
        </Pressable>
      )}
    </View>
  );
}

const PosterRow = memo(function PosterRow({
  title,
  items,
  onSelect,
  onMore,
}: {
  title: string;
  items: DoubanItem[];
  onSelect: (it: DoubanItem) => void;
  onMore?: () => void;
}) {
  if (!items.length) return null;
  return (
    <View style={styles.section}>
      <SectionHead title={title} onMore={onMore} />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(it, idx) => it.id || `${it.title}-${idx}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rowContent}
        initialNumToRender={7}
        maxToRenderPerBatch={5}
        windowSize={3}
        removeClippedSubviews
        renderItem={({ item: it }) => (
          <IcePosterCard
            width={156}
            poster={it.poster}
            title={it.title}
            badge={it.rate || undefined}
            onPress={() => onSelect(it)}
          />
        )}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  body: {
    paddingHorizontal: 32,
    paddingTop: 8,
  },
  errorText: {
    color: ICE_COLORS.rose400,
    fontSize: 13,
    marginBottom: 12,
  },
  section: {
    marginBottom: 28,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: ICE_COLORS.gray[100],
    letterSpacing: -0.3,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  moreBtnFocused: {
    backgroundColor: ICE_COLORS.glass10,
    borderColor: ICE_COLORS.brand[400],
  },
  moreText: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
  },
  moreTextFocused: {
    color: ICE_COLORS.white,
  },
  rowContent: {
    gap: 16,
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  footer: {
    marginTop: 24,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: ICE_COLORS.borderSubtle,
    textAlign: 'center',
    fontSize: 12,
    color: ICE_COLORS.gray[500],
  },
});
