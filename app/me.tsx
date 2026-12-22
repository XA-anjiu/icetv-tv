import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceCapsuleSelector } from '@/components/ice/IceCapsuleSelector';
import { IcePosterCard } from '@/components/ice/IcePosterCard';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { recordToVariant, SearchResult } from '@/services/iceTypes';
import { useIceStore } from '@/stores/iceStore';

export default function MeScreen() {
  const router = useRouter();
  const auth = useIceStore((s) => s.auth);
  const records = useIceStore((s) => s.records);
  const favorites = useIceStore((s) => s.favorites);
  const history = useIceStore((s) => s.history);
  const deleteRecord = useIceStore((s) => s.deleteRecord);
  const deleteFavorite = useIceStore((s) => s.deleteFavorite);
  const deleteHistory = useIceStore((s) => s.deleteHistory);
  const setActiveMedia = useIceStore((s) => s.setActiveMedia);

  const [tab, setTab] = useState<'records' | 'favorites' | 'history'>('records');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const recordList = useMemo(
    () =>
      Object.entries(records)
        .sort((a, b) => (b[1].save_time || 0) - (a[1].save_time || 0))
        .map(([key, rec]) => ({ key, rec, variant: recordToVariant(rec, key) })),
    [records],
  );

  const favList = useMemo(
    () => Object.entries(favorites).sort((a, b) => (b[1].save_time || 0) - (a[1].save_time || 0)),
    [favorites],
  );

  const openVariant = (v: SearchResult, epIndex = 0) => {
    setActiveMedia(v, null, epIndex);
    router.push('/play' as any);
  };

  return (
    <View style={styles.screen}>
      <IceTopNav activeKey="me" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* User Profile Header */}
        <View style={styles.headerBanner}>
          <LinearGradient
            colors={['rgba(61, 65, 73, 0.45)', ICE_COLORS.gray[950]]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(auth.loggedIn && auth.username ? auth.username : '?').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.username}>
                {auth.loggedIn && auth.username ? auth.username : '未登录 IceTV'}
              </Text>
              <View style={styles.statsRow}>
                <Text style={styles.statText}>播放记录 {recordList.length}</Text>
                <Text style={styles.statText}>收藏 {favList.length}</Text>
                <Text style={styles.statText}>搜索历史 {history.length}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.tabWrap}>
            <IceCapsuleSelector
              options={[
                { label: `播放记录 ${recordList.length}`, value: 'records' },
                { label: `收藏 ${favList.length}`, value: 'favorites' },
                { label: `搜索历史 ${history.length}`, value: 'history' },
              ]}
              activeValue={tab}
              onChange={(v) => setTab(v as 'records' | 'favorites' | 'history')}
            />
          </View>

          {tab === 'records' && (
            <View style={styles.grid}>
              {recordList.length === 0 ? (
                <Text style={styles.emptyText}>还没有播放记录</Text>
              ) : (
                recordList.map(({ key, rec, variant }) => (
                  <View key={key} style={styles.cardCol}>
                    <IcePosterCard
                      width={156}
                      poster={rec.poster}
                      title={rec.title}
                      subtitle={`第 ${(rec.index ?? 0) + 1} 集 / 共 ${
                        rec.total_episodes || rec.episodes?.length || '?'
                      } 集`}
                      progress={rec.duration ? ((rec.time || 0) / rec.duration) * 100 : 0}
                      onPress={() => variant && openVariant(variant, rec.index ?? 0)}
                    />
                    <Pressable
                      onPress={() => deleteRecord(key)}
                      onFocus={() => setFocusedKey(`dr-${key}`)}
                      onBlur={() => setFocusedKey(null)}
                      style={[styles.delBtn, focusedKey === `dr-${key}` && styles.delBtnFocused]}
                    >
                      <Text style={styles.delText}>删除记录</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </View>
          )}

          {tab === 'favorites' && (
            <View style={styles.grid}>
              {favList.length === 0 ? (
                <Text style={styles.emptyText}>还没有收藏</Text>
              ) : (
                favList.map(([key, f]) => (
                  <View key={key} style={styles.cardCol}>
                    <IcePosterCard
                      width={156}
                      poster={f.poster}
                      title={f.title}
                      subtitle={f.source_name}
                      onPress={() =>
                        openVariant({
                          id: f.id,
                          title: f.title,
                          poster: f.poster || '',
                          episodes: [],
                          source: f.source,
                          source_name: f.source_name || '',
                          year: f.year || '',
                          origin: f.origin || 'local',
                        })
                      }
                    />
                    <Pressable
                      onPress={() => deleteFavorite(key)}
                      onFocus={() => setFocusedKey(`df-${key}`)}
                      onBlur={() => setFocusedKey(null)}
                      style={[styles.delBtn, focusedKey === `df-${key}` && styles.delBtnFocused]}
                    >
                      <Text style={styles.delText}>取消收藏</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </View>
          )}

          {tab === 'history' && (
            <View style={styles.chipWrap}>
              {history.length === 0 ? (
                <Text style={styles.emptyText}>还没有搜索历史</Text>
              ) : (
                <>
                  {history.map((kw) => (
                    <Pressable
                      key={kw}
                      onPress={() => router.push({ pathname: '/search', params: { q: kw } } as any)}
                      onFocus={() => setFocusedKey(`h-${kw}`)}
                      onBlur={() => setFocusedKey(null)}
                      style={[styles.chip, focusedKey === `h-${kw}` && styles.chipFocused]}
                    >
                      <Text style={styles.chipText}>{kw}</Text>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={() => deleteHistory()}
                    onFocus={() => setFocusedKey('clearAll')}
                    onBlur={() => setFocusedKey(null)}
                    style={[styles.clearChip, focusedKey === 'clearAll' && styles.delBtnFocused]}
                  >
                    <Text style={styles.clearChipText}>清空历史</Text>
                  </Pressable>
                </>
              )}
            </View>
          )}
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
  headerBanner: {
    position: 'relative',
    paddingHorizontal: 32,
    paddingTop: 28,
    paddingBottom: 22,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: ICE_COLORS.brand[300],
  },
  profileInfo: {
    flex: 1,
  },
  username: {
    fontSize: 18,
    fontWeight: '700',
    color: ICE_COLORS.gray[50],
  },
  statsRow: {
    marginTop: 6,
    flexDirection: 'row',
    gap: 18,
  },
  statText: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
  },
  body: {
    paddingHorizontal: 32,
    paddingTop: 12,
  },
  tabWrap: {
    marginBottom: 22,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  cardCol: {
    width: 156,
  },
  delBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  delBtnFocused: {
    borderColor: ICE_COLORS.rose400,
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
  },
  delText: {
    fontSize: 11,
    color: ICE_COLORS.gray[500],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass06,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  chipFocused: {
    backgroundColor: ICE_COLORS.glass14,
    borderColor: ICE_COLORS.brand[400],
  },
  chipText: {
    fontSize: 14,
    color: ICE_COLORS.gray[200],
  },
  clearChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  clearChipText: {
    fontSize: 14,
    color: ICE_COLORS.rose400,
  },
  emptyText: {
    fontSize: 14,
    color: ICE_COLORS.gray[500],
    paddingVertical: 28,
  },
});
