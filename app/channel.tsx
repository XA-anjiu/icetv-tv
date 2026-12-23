import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CHANNEL_TITLE,
  ChannelOption,
  ICE_COLORS,
  PRIMARY_OPTIONS,
  SECONDARY_OPTIONS,
  todayWeekday,
  WEEKDAYS,
} from '@/constants/IceTheme';
import { IceCapsuleSelector } from '@/components/ice/IceCapsuleSelector';
import { IcePosterCard } from '@/components/ice/IcePosterCard';
import { IceSkeletonGrid } from '@/components/ice/IceSkeletonGrid';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { icetvClient } from '@/services/icetv';
import {
  BangumiCalendarDay,
  ChannelType,
  CustomCategory,
  DoubanItem,
  SourceClass,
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

export default function ChannelScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const type = (['movie', 'tv', 'anime', 'show', 'short', 'manju'].includes(params.type || '')
    ? params.type
    : 'movie') as ChannelType;

  const auth = useIceStore((s) => s.auth);
  const setActiveMedia = useIceStore((s) => s.setActiveMedia);
  const setPlayIntent = useIceStore((s) => s.setPlayIntent);

  const isSource = type === 'short' || type === 'manju';
  const title = CHANNEL_TITLE[type];

  const [customCats, setCustomCats] = useState<CustomCategory[]>([]);
  const [primary, setPrimary] = useState('');
  const [secondary, setSecondary] = useState('');
  const [weekday, setWeekday] = useState(todayWeekday());
  const [items, setItems] = useState<DoubanItem[]>([]);
  const [classes, setClasses] = useState<SourceClass[]>([]);
  const [classId, setClassId] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [focusedMore, setFocusedMore] = useState(false);

  useEffect(() => {
    setPage(1);
    setItems([]);
    setError('');
    setClassId('');
    setClasses([]);
    if (isSource) {
      setPrimary(title);
      if (!auth.loggedIn) return;
      let alive = true;
      icetvClient
        .serverConfig()
        .then((c) => {
          if (!alive) return;
          const cats = (c.CustomCategories || []).filter((x) => x.name === title);
          setCustomCats(cats);
          setSecondary(cats[0]?.query || '');
        })
        .catch((e: any) => {
          if (alive) setError(String(e?.message || e));
        });
      return () => {
        alive = false;
      };
    }
    setCustomCats([]);
    if (type === 'movie') {
      setPrimary('热门');
      setSecondary('全部');
    } else if (type === 'tv') {
      setPrimary('最近热门');
      setSecondary('tv');
    } else if (type === 'show') {
      setPrimary('最近热门');
      setSecondary('show');
    } else {
      setPrimary('每日放送');
      setSecondary('');
    }
  }, [type, isSource, title, auth.loggedIn]);

  useEffect(() => {
    setPage(1);
  }, [primary, secondary, weekday, classId]);

  useEffect(() => {
    setClassId('');
    setClasses([]);
  }, [secondary]);

  const primaryOptions: ChannelOption[] = isSource
    ? [{ label: title, value: title }]
    : PRIMARY_OPTIONS[type as 'movie' | 'tv' | 'show' | 'anime'];

  const secondaryOptions: ChannelOption[] = isSource
    ? customCats.map((c) => ({ label: c.sourceName || c.query, value: c.query }))
    : type === 'anime'
      ? []
      : SECONDARY_OPTIONS[type as 'movie' | 'tv' | 'show'];

  useEffect(() => {
    if (!auth.loggedIn || !primary) return;
    let alive = true;
    setLoading(true);
    setError('');
    const start = (page - 1) * 30;

    (async () => {
      try {
        if (isSource) {
          if (!secondary) return;
          const r = await icetvClient.sourceCategory(secondary, classId || undefined, page);
          if (!alive) return;
          const list = (r.items || []).map((it) => ({
            id: it.id,
            title: it.title,
            poster: it.poster,
            year: it.year || '',
            rate: '',
          }));
          setItems((prev) => (page === 1 ? list : [...prev, ...list]));
          setClasses(r.classes || []);
          setHasMore((r.pageCount || 1) > page);
          return;
        }

        if (type === 'anime') {
          if (primary === '每日放送') {
            const days = await icetvClient.bangumiCalendar();
            if (!alive) return;
            setItems(bangumiToItems(days, weekday));
            setHasMore(false);
          } else {
            const r =
              primary === '番剧'
                ? await icetvClient.doubanRecommends({
                    kind: 'tv',
                    category: '动画',
                    format: '电视剧',
                    limit: 30,
                    start,
                  })
                : await icetvClient.doubanRecommends({
                    kind: 'movie',
                    category: '动画',
                    limit: 30,
                    start,
                  });
            if (!alive) return;
            setItems((prev) => (page === 1 ? r.list : [...prev, ...r.list]));
            setHasMore((r.list || []).length >= 30);
          }
          return;
        }

        let list: DoubanItem[] = [];
        if (primary === '全部') {
          const r = await icetvClient.doubanRecommends({
            kind: type === 'show' ? 'tv' : (type as 'movie' | 'tv'),
            format: type === 'show' ? '综艺' : type === 'tv' ? '电视剧' : '',
            limit: 30,
            start,
          });
          list = r.list || [];
        } else if (type === 'movie') {
          const r = await icetvClient.doubanCategories({
            kind: 'movie',
            category: primary,
            type: secondary,
            limit: 30,
            start,
          });
          list = r.list || [];
        } else {
          const r = await icetvClient.doubanCategories({
            kind: 'tv',
            category: type,
            type: secondary,
            limit: 30,
            start,
          });
          list = r.list || [];
        }
        if (!alive) return;
        setItems((prev) => (page === 1 ? list : [...prev, ...list]));
        setHasMore(list.length >= 30);
      } catch (e: any) {
        if (alive) setError(String(e?.message || e));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [auth.loggedIn, type, isSource, primary, secondary, weekday, classId, page]);

  const handleCardPress = (it: DoubanItem) => {
    if (isSource && secondary) {
      setActiveMedia(
        {
          id: it.id,
          title: it.title,
          poster: it.poster,
          episodes: [],
          source: secondary,
          source_name: customCats.find((c) => c.query === secondary)?.sourceName || secondary,
          year: it.year || '',
          origin: 'icetv',
        },
        null,
        0,
      );
      router.push('/play' as any);
    } else {
      setPlayIntent({ title: it.title, year: it.year, poster: it.poster });
      router.push('/play' as any);
    }
  };

  return (
    <View style={styles.screen}>
      <IceTopNav activeKey={type} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>{title}</Text>

        {!auth.loggedIn ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              频道数据来自 IceTV 服务器，请先前往「设置」登录账号。
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.filters}>
              {primaryOptions.length > 1 && (
                <IceCapsuleSelector
                  options={primaryOptions}
                  activeValue={primary}
                  onChange={setPrimary}
                />
              )}
              {secondaryOptions.length > 0 && (
                <IceCapsuleSelector
                  options={secondaryOptions}
                  activeValue={secondary}
                  onChange={setSecondary}
                />
              )}
              {type === 'anime' && primary === '每日放送' && (
                <IceCapsuleSelector
                  options={WEEKDAYS}
                  activeValue={weekday}
                  onChange={setWeekday}
                />
              )}
              {isSource && classes.length > 0 && (
                <IceCapsuleSelector
                  options={[
                    { label: '全部', value: '' },
                    ...classes.map((c) => ({ label: c.name, value: String(c.id) })),
                  ]}
                  activeValue={classId}
                  onChange={setClassId}
                />
              )}
            </View>

            {!!error && <Text style={styles.errorText}>加载失败：{error}</Text>}

            {loading && page === 1 ? (
              <IceSkeletonGrid count={12} />
            ) : items.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>暂无内容</Text>
              </View>
            ) : (
              <View style={styles.grid}>
                {items.map((it, idx) => (
                  <IcePosterCard
                    key={`${it.id}-${idx}`}
                    width={156}
                    poster={it.poster}
                    title={it.title}
                    badge={it.rate || undefined}
                    subtitle={it.year || undefined}
                    onPress={() => handleCardPress(it)}
                  />
                ))}
              </View>
            )}

            {hasMore && !loading && (
              <View style={styles.moreWrap}>
                <Pressable
                  onPress={() => setPage((p) => p + 1)}
                  onFocus={() => setFocusedMore(true)}
                  onBlur={() => setFocusedMore(false)}
                  style={[styles.loadMoreBtn, focusedMore && styles.loadMoreBtnFocused]}
                >
                  <Text style={styles.loadMoreText}>加载更多</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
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
  content: {
    paddingHorizontal: 32,
    paddingTop: 22,
    paddingBottom: 48,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: ICE_COLORS.gray[50],
    marginBottom: 16,
  },
  filters: {
    gap: 10,
    marginBottom: 22,
  },
  errorText: {
    color: ICE_COLORS.rose400,
    fontSize: 13,
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  emptyBox: {
    paddingVertical: 48,
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: ICE_COLORS.borderMedium,
  },
  emptyText: {
    fontSize: 14,
    color: ICE_COLORS.gray[400],
  },
  moreWrap: {
    marginTop: 28,
    alignItems: 'center',
  },
  loadMoreBtn: {
    height: 42,
    paddingHorizontal: 28,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  loadMoreBtnFocused: {
    backgroundColor: ICE_COLORS.brand[500],
    borderColor: ICE_COLORS.white,
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
});
