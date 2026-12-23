import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronDown,
  ChevronUp,
  Delete,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IcePosterCard } from '@/components/ice/IcePosterCard';
import { IceRemoteModal } from '@/components/ice/IceRemoteModal';
import { iceRemoteService } from '@/services/iceRemote';
import { IceSkeletonGrid } from '@/components/ice/IceSkeletonGrid';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { SearchProgressPayload, searchAllSources } from '@/services/localSources';
import { VideoGroup } from '@/services/iceTypes';
import { useIceStore } from '@/stores/iceStore';

const TV_KEYS = [
  'A', 'B', 'C', 'D', 'E', 'F',
  'G', 'H', 'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P', 'Q', 'R',
  'S', 'T', 'U', 'V', 'W', 'X',
  'Y', 'Z', '0', '1', '2', '3',
  '4', '5', '6', '7', '8', '9',
];

export default function SearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQ = (params.q || '').trim();

  const disabledSources = useIceStore((s) => s.disabledSources);
  const history = useIceStore((s) => s.history);
  const addHistory = useIceStore((s) => s.addHistory);
  const deleteHistory = useIceStore((s) => s.deleteHistory);
  const setActiveMedia = useIceStore((s) => s.setActiveMedia);

  const [draft, setDraft] = useState(initialQ);
  const [query, setQuery] = useState(initialQ);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchProgressPayload | null>(null);
  const [showFailed, setShowFailed] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const runIdRef = useRef(0);

  const runSearch = useCallback(
    async (kw: string) => {
      const clean = kw.trim();
      if (!clean) return;
      const myRun = ++runIdRef.current;
      setQuery(clean);
      setDraft(clean);
      setLoading(true);
      setResult(null);
      setShowFailed(false);
      addHistory(clean);

      try {
        const finalRes = await searchAllSources(
          clean,
          disabledSources,
          (partial) => {
            if (runIdRef.current === myRun) {
              setResult(partial);
            }
          },
          () => runIdRef.current !== myRun,
        );
        if (runIdRef.current === myRun) {
          setResult(finalRes);
        }
      } finally {
        if (runIdRef.current === myRun) {
          setLoading(false);
        }
      }
    },
    [addHistory, disabledSources],
  );

  useEffect(() => {
    if (initialQ) {
      runSearch(initialQ);
    }
  }, [initialQ, runSearch]);

  const openGroup = useCallback(
    (g: VideoGroup) => {
      if (!g.variants.length) return;
      setActiveMedia(g.variants[0], g, 0);
      router.push('/play' as any);
    },
    [setActiveMedia, router],
  );

  // Sync search results to phone companion web UI
  useEffect(() => {
    iceRemoteService.updateSearchState({
      query,
      loading,
      results: (result?.groups || []).slice(0, 30).map((g, idx) => ({
        index: idx,
        title: g.title,
        year: g.year || '',
        sourceCount: g.variants.length,
      })),
    });
  }, [query, loading, result]);

  // Allow phone companion to click a search result and play directly on TV
  useEffect(() => {
    return iceRemoteService.subscribe((action) => {
      if (action.type !== 'searchPlay') return;
      const g = result?.groups?.[action.index];
      if (g) openGroup(g);
    });
  }, [result, openGroup]);

  const appendChar = (ch: string) => setDraft((prev) => prev + ch);
  const backspace = () => setDraft((prev) => prev.slice(0, -1));
  const clearAll = () => {
    runIdRef.current += 1;
    setLoading(false);
    setDraft('');
    setQuery('');
    setResult(null);
  };

  return (
    <View style={styles.screen}>
      <IceTopNav activeKey="home" />

      <View style={styles.splitWrap}>
        {/* Left Column: TV D-pad A-Z / 0-9 Keypad + Phone QR Shortcut */}
        <ScrollView
          style={styles.keypadCol}
          contentContainerStyle={{ paddingBottom: 16 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.keypadCard}>
            <View style={[styles.inputBox, focusedKey === 'input' && styles.inputBoxFocused]}>
              <Search size={16} color={ICE_COLORS.gray[400]} />
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder="输入片名或点下方字母"
                placeholderTextColor={ICE_COLORS.gray[500]}
                returnKeyType="search"
                onSubmitEditing={() => runSearch(draft)}
                onFocus={() => setFocusedKey('input')}
                onBlur={() => setFocusedKey(null)}
              />
              {!!draft && (
                <Pressable onPress={clearAll} style={styles.clearIconBtn}>
                  <X size={15} color={ICE_COLORS.gray[400]} />
                </Pressable>
              )}
            </View>

            {/* Action row: Backspace / Clear / Search */}
            <View style={styles.keyActionRow}>
              <Pressable
                onPress={backspace}
                onFocus={() => setFocusedKey('key-bs')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.actionKey, focusedKey === 'key-bs' && styles.keyFocused]}
              >
                <Delete size={14} color={ICE_COLORS.gray[200]} />
                <Text style={styles.actionKeyText}>退格</Text>
              </Pressable>

              <Pressable
                onPress={clearAll}
                onFocus={() => setFocusedKey('key-clr')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.actionKey, focusedKey === 'key-clr' && styles.keyFocused]}
              >
                <Text style={styles.actionKeyText}>清空</Text>
              </Pressable>

              <Pressable
                onPress={() => runSearch(draft)}
                onFocus={() => setFocusedKey('key-go')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.searchKey, focusedKey === 'key-go' && styles.searchKeyFocused]}
              >
                <Text style={styles.searchKeyText}>搜索</Text>
              </Pressable>
            </View>

            {/* 6x6 A-Z & 0-9 TV Remote Keypad */}
            <View style={styles.keyGrid}>
              {TV_KEYS.map((ch) => {
                const fk = `k-${ch}`;
                return (
                  <Pressable
                    key={ch}
                    onPress={() => appendChar(ch)}
                    onFocus={() => setFocusedKey(fk)}
                    onBlur={() => setFocusedKey(null)}
                    style={[styles.keyBtn, focusedKey === fk && styles.keyFocused]}
                  >
                    <Text style={styles.keyText}>{ch}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Phone QR Search Shortcut */}
            <Pressable
              onPress={() => setRemoteOpen(true)}
              onFocus={() => setFocusedKey('key-qr')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.qrShortcut, focusedKey === 'key-qr' && styles.keyFocused]}
            >
              <Smartphone size={15} color={ICE_COLORS.brand[300]} />
              <Text style={styles.qrShortcutText}>手机扫码打中文搜片</Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* Right Column: History & Results */}
        <ScrollView
          style={styles.rightCol}
          contentContainerStyle={styles.rightContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!query ? (
            <View style={styles.historySection}>
              <View style={styles.historyHeader}>
                <Text style={styles.sectionTitle}>搜索历史</Text>
                {history.length > 0 && (
                  <Pressable
                    onPress={() => deleteHistory()}
                    onFocus={() => setFocusedKey('clearHist')}
                    onBlur={() => setFocusedKey(null)}
                    style={[styles.clearHistBtn, focusedKey === 'clearHist' && styles.focusOutline]}
                  >
                    <Trash2 size={14} color={ICE_COLORS.rose400} />
                    <Text style={styles.clearHistText}>清空</Text>
                  </Pressable>
                )}
              </View>
              {history.length === 0 ? (
                <Text style={styles.mutedText}>
                  可用左侧字母键盘选择，或点「手机扫码打中文搜片」直接推送中文片名。
                </Text>
              ) : (
                <View style={styles.chipWrap}>
                  {history.map((kw) => (
                    <Pressable
                      key={kw}
                      onPress={() => runSearch(kw)}
                      onFocus={() => setFocusedKey(`h-${kw}`)}
                      onBlur={() => setFocusedKey(null)}
                      style={[styles.chip, focusedKey === `h-${kw}` && styles.chipFocused]}
                    >
                      <Text style={styles.chipText}>{kw}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ) : (
            <View>
              <View style={styles.resultHeader}>
                <Text style={styles.resultTitle}>「{query}」的搜索结果</Text>
                <View style={styles.statusRow}>
                  {loading && <ActivityIndicator size="small" color={ICE_COLORS.brand[400]} />}
                  {result && (
                    <Text style={styles.resultStats}>
                      {result.total} 条 · {result.groups.length} 部作品
                      {loading ? ` · 已查 ${result.doneCount}/${result.totalTasks} 源` : ''}
                    </Text>
                  )}
                </View>
              </View>

              {loading && (!result || result.groups.length === 0) && (
                <IceSkeletonGrid count={8} cardWidth={142} />
              )}

              {!loading && result && result.groups.length === 0 && (
                <View style={styles.emptyBox}>
                  <Text style={styles.mutedText}>没有找到匹配的可播放片源</Text>
                </View>
              )}

              {result && result.groups.length > 0 && (
                <View style={styles.grid}>
                  {result.groups.map((g) => (
                    <IcePosterCard
                      key={g.key}
                      width={142}
                      poster={g.poster}
                      title={g.title}
                      badge={`${g.variants.length} 源`}
                      subtitle={g.year || undefined}
                      onPress={() => openGroup(g)}
                    />
                  ))}
                </View>
              )}

              {result && result.failed.length > 0 && (
                <View style={styles.failedWrap}>
                  <Pressable
                    onPress={() => setShowFailed((s) => !s)}
                    onFocus={() => setFocusedKey('failedToggle')}
                    onBlur={() => setFocusedKey(null)}
                    style={[
                      styles.failedToggle,
                      focusedKey === 'failedToggle' && styles.focusOutline,
                    ]}
                  >
                    <Text style={styles.failedSummary}>
                      {result.failed.length} 个源超时或失败
                    </Text>
                    {showFailed ? (
                      <ChevronUp size={14} color={ICE_COLORS.gray[500]} />
                    ) : (
                      <ChevronDown size={14} color={ICE_COLORS.gray[500]} />
                    )}
                  </Pressable>
                  {showFailed && (
                    <View style={styles.failedList}>
                      {result.failed.map((f, i) => (
                        <Text key={i} style={styles.failedItem}>
                          {f.source}：{f.error}
                        </Text>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </View>

      <IceRemoteModal visible={remoteOpen} onClose={() => setRemoteOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
  splitWrap: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 28,
    paddingTop: 16,
    gap: 24,
  },
  keypadCol: {
    width: 304,
    flexGrow: 0,
    flexShrink: 0,
  },
  keypadCard: {
    borderRadius: 16,
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
    padding: 14,
    gap: 10,
  },
  inputBox: {
    height: 40,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: ICE_COLORS.borderMedium,
  },
  inputBoxFocused: {
    backgroundColor: ICE_COLORS.glass11,
    borderColor: ICE_COLORS.brand[400],
  },
  input: {
    flex: 1,
    color: ICE_COLORS.gray[100],
    fontSize: 13,
    paddingVertical: 0,
  },
  clearIconBtn: {
    padding: 3,
  },
  keyActionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  actionKey: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.glass07,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  actionKeyText: {
    fontSize: 12,
    fontWeight: '600',
    color: ICE_COLORS.gray[200],
  },
  searchKey: {
    flex: 1.2,
    height: 34,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.brand[500],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  searchKeyFocused: {
    backgroundColor: ICE_COLORS.brand[600],
    borderColor: ICE_COLORS.white,
  },
  searchKeyText: {
    fontSize: 13,
    fontWeight: '700',
    color: ICE_COLORS.white,
  },
  keyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  keyBtn: {
    width: 40,
    height: 36,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.glass06,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  keyFocused: {
    backgroundColor: ICE_COLORS.brandTint,
    borderColor: ICE_COLORS.brand[400],
  },
  keyText: {
    fontSize: 14,
    fontWeight: '600',
    color: ICE_COLORS.gray[100],
  },
  qrShortcut: {
    height: 38,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.brandTint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
    marginTop: 2,
  },
  qrShortcutText: {
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.brand[200],
  },
  rightCol: {
    flex: 1,
  },
  rightContent: {
    paddingBottom: 48,
  },
  historySection: {
    paddingTop: 4,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: ICE_COLORS.gray[100],
  },
  clearHistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  clearHistText: {
    fontSize: 13,
    color: ICE_COLORS.rose400,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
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
  resultHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 12,
    marginBottom: 16,
  },
  resultTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: ICE_COLORS.gray[50],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultStats: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  emptyBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  mutedText: {
    fontSize: 13,
    lineHeight: 20,
    color: ICE_COLORS.gray[500],
  },
  failedWrap: {
    marginTop: 24,
  },
  failedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  failedSummary: {
    fontSize: 12,
    color: ICE_COLORS.gray[500],
  },
  failedList: {
    marginTop: 8,
    gap: 4,
    paddingLeft: 8,
  },
  failedItem: {
    fontSize: 12,
    color: ICE_COLORS.gray[500],
  },
  focusOutline: {
    borderColor: ICE_COLORS.brand[400],
  },
});
