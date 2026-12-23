import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  FlatList,
  HWEvent,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useTVEventHandler,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { ResizeMode, Video } from 'expo-av';
import { useKeepAwake } from 'expo-keep-awake';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  Radio,
  RefreshCw,
  Search,
  Star,
  Target,
  Tv,
  X,
  Zap,
} from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { iceRemoteService } from '@/services/iceRemote';
import { icetvClient } from '@/services/icetv';
import { StreamSpeedResult, testStreamsBatch } from '@/services/speedTest';
import { fetchM3uChannels } from '@/services/liveM3u';
import { CHROME_UA } from '@/services/sources';
import { useIceStore } from '@/stores/iceStore';

interface LiveSourceItem {
  key: string;
  name: string;
  origin: 'icetv' | 'm3u';
  url?: string;
  channelNumber?: number;
}

interface LiveLine {
  id: string;
  name: string;
  url: string;
  logo: string;
  group: string;
  tvgId?: string;
}

interface LiveChannelGroup {
  groupKey: string;
  name: string;
  group: string;
  logo: string;
  lines: LiveLine[];
}

interface EpgProgram {
  title: string;
  start: string;
  end: string;
}

function normalizeChannelName(name: string): string {
  return name.trim().toLowerCase().replace(/[\s\-_]+/g, '');
}

function groupLinesByChannel(lines: LiveLine[]): LiveChannelGroup[] {
  const map = new Map<string, LiveChannelGroup>();
  for (const line of lines) {
    const gk = normalizeChannelName(line.name);
    if (!gk) continue;
    const existing = map.get(gk);
    if (!existing) {
      map.set(gk, {
        groupKey: gk,
        name: line.name,
        group: line.group || '其他',
        logo: line.logo || '',
        lines: [line],
      });
    } else {
      if (!existing.logo && line.logo) existing.logo = line.logo;
      if (!existing.lines.some((l) => l.url === line.url)) {
        existing.lines.push(line);
      }
    }
  }
  return Array.from(map.values());
}

function formatHHMM(raw: string): string {
  if (!raw) return '';
  const m = /(\d{2}:\d{2})/.exec(raw);
  if (m) return m[1];
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return raw.slice(0, 5);
}

export default function LiveScreen() {
  useKeepAwake();
  const auth = useIceStore((s) => s.auth);
  const savedLiveUrl = useIceStore((s) => s.liveUrl);
  const saveLiveUrl = useIceStore((s) => s.setLiveUrl);

  const [sources, setSources] = useState<LiveSourceItem[]>([]);
  const [currentSource, setCurrentSource] = useState<LiveSourceItem | null>(null);
  const [customM3uUrl, setCustomM3uUrl] = useState(savedLiveUrl);
  const [channels, setChannels] = useState<LiveChannelGroup[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [favoriteKeys, setFavoriteKeys] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'channels' | 'epg' | 'sources'>('channels');

  const [currentGroup, setCurrentGroup] = useState<LiveChannelGroup | null>(null);
  const [lineIndex, setLineIndex] = useState(0);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  const [epgPrograms, setEpgPrograms] = useState<EpgProgram[]>([]);
  const [epgLoading, setEpgLoading] = useState(false);

  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [volume, setVolume] = useState(() => (iceRemoteService.getState().volume ?? 100) / 100);
  const [muted, setMuted] = useState(() => !!iceRemoteService.getState().muted);
  const [showFsBanner, setShowFsBanner] = useState(true);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [lineSpeeds, setLineSpeeds] = useState<Record<number, StreamSpeedResult>>({});
  const [speedTesting, setSpeedTesting] = useState(false);
  const speedRunIdRef = useRef(0);
  const autoTestedLiveRef = useRef('');
  const fsBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoRef = useRef<Video>(null);
  const isScreenFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const active = next === 'active';
      setAppActive(active);
      if (!active) {
        videoRef.current?.stopAsync().catch(() => {});
        videoRef.current?.unloadAsync().catch(() => {});
      }
    });
    return () => {
      sub.remove();
      videoRef.current?.stopAsync().catch(() => {});
      videoRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!isScreenFocused) {
      videoRef.current?.stopAsync().catch(() => {});
      videoRef.current?.unloadAsync().catch(() => {});
    }
  }, [isScreenFocused]);

  const canPlayLive = isScreenFocused && appActive;
  const currentLine = currentGroup?.lines[lineIndex] || currentGroup?.lines[0] || null;
  const loadRunIdRef = useRef(0);
  const channelListRef = useRef<FlatList<LiveChannelGroup>>(null);

  const loadSourceChannels = useCallback(async (src: LiveSourceItem): Promise<boolean> => {
    const runId = ++loadRunIdRef.current;
    setCurrentSource(src);
    setLoadingChannels(true);
    setErrorText('');
    setPlaybackFailed(false);
    try {
      let rawLines: LiveLine[] = [];
      if (src.origin === 'icetv') {
        const res = await icetvClient.liveChannels(src.key);
        const list = res.data || [];
        rawLines = list.map((c, idx) => ({
          id: c.id || `${src.key}-${idx}`,
          name: c.name || '未知频道',
          url: c.url,
          logo: c.logo || '',
          group: c.group || '其他',
          tvgId: c.tvgId,
        }));
      } else {
        const list = await fetchM3uChannels(src.url || '');
        rawLines = list.map((c, idx) => ({
          id: `m3u-${idx}`,
          name: c.name,
          url: c.url,
          logo: c.logo,
          group: c.group || '未分组',
        }));
      }
      if (loadRunIdRef.current !== runId) return false;

      const grouped = groupLinesByChannel(rawLines);
      setChannels(grouped);
      if (grouped.length > 0) {
        setCurrentGroup(grouped[0]);
        setLineIndex(0);
        setIsVideoLoading(true);
        return true;
      } else {
        setCurrentGroup(null);
        setIsVideoLoading(false);
        setErrorText('该直播源没有解析到频道');
        return false;
      }
    } catch (e: any) {
      if (loadRunIdRef.current !== runId) return false;
      setErrorText(String(e?.message || e));
      setChannels([]);
      setCurrentGroup(null);
      setIsVideoLoading(false);
      return false;
    } finally {
      if (loadRunIdRef.current === runId) {
        setLoadingChannels(false);
      }
    }
  }, []);

  // Initialize live sources whenever login state or saved M3U changes (with alive guard)
  useEffect(() => {
    let alive = true;
    (async () => {
      const list: LiveSourceItem[] = [];
      if (auth.loggedIn) {
        try {
          const r = await icetvClient.liveSources();
          if (!alive) return;
          for (const s of r.data || []) {
            list.push({
              key: s.key,
              name: s.name || s.key,
              origin: 'icetv',
              channelNumber: s.channelNumber,
            });
          }
        } catch {
          // IceTV live may be disabled; seamlessly fall back to local M3U
        }
      }
      if (!alive) return;
      list.push({
        key: 'local-m3u',
        name: '国内镜像 M3U 直播源',
        origin: 'm3u',
        url: savedLiveUrl,
      });
      setSources(list);
      for (const src of list) {
        if (!alive) return;
        const ok = await loadSourceChannels(src);
        if (ok) break;
      }
    })();
    return () => {
      alive = false;
    };
  }, [auth.loggedIn, savedLiveUrl, loadSourceChannels]);

  // Fetch EPG when using IceTV source
  useEffect(() => {
    if (!currentSource || currentSource.origin !== 'icetv' || !currentLine) {
      setEpgPrograms([]);
      return;
    }
    let alive = true;
    setEpgLoading(true);
    icetvClient
      .liveEpg(currentSource.key, currentLine.name, currentLine.tvgId)
      .then((r) => {
        if (alive) setEpgPrograms(r.data?.programs || []);
      })
      .catch(() => {
        if (alive) setEpgPrograms([]);
      })
      .finally(() => {
        if (alive) setEpgLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [currentSource, currentLine?.name, currentLine?.tvgId]);

  // Flat channel list (favorites pinned to top, no category tabs)
  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? channels.filter(
          (c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
        )
      : channels;
    return [...list].sort((a, b) => {
      const fa = favoriteKeys[a.groupKey] ? 1 : 0;
      const fb = favoriteKeys[b.groupKey] ? 1 : 0;
      return fb - fa;
    });
  }, [channels, searchQuery, favoriteKeys]);

  const selectChannel = useCallback((ch: LiveChannelGroup) => {
    setCurrentGroup(ch);
    setLineIndex(0);
    setPlaybackFailed(false);
    setIsVideoLoading(true);
  }, []);

  const stepChannel = useCallback(
    (delta: number) => {
      if (!filteredChannels.length) return;
      const idx = filteredChannels.findIndex((c) => c.groupKey === currentGroup?.groupKey);
      const next =
        filteredChannels[(idx + delta + filteredChannels.length) % filteredChannels.length];
      selectChannel(next);
    },
    [filteredChannels, currentGroup?.groupKey, selectChannel],
  );

  // Back button exits fullscreen first
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (fullscreen) {
        setFullscreen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [fullscreen]);

  const flashFsBanner = useCallback(() => {
    setShowFsBanner(true);
    if (fsBannerTimerRef.current) clearTimeout(fsBannerTimerRef.current);
    fsBannerTimerRef.current = setTimeout(() => setShowFsBanner(false), 4000);
  }, []);

  useEffect(() => {
    if (fullscreen) {
      flashFsBanner();
    }
    return () => {
      if (fsBannerTimerRef.current) clearTimeout(fsBannerTimerRef.current);
    };
  }, [fullscreen, currentGroup?.groupKey, flashFsBanner]);

  // TV D-pad Up/Down channel switching in fullscreen
  const handleTVEvent = useCallback(
    (evt: HWEvent) => {
      if (!fullscreen) return;
      if (evt.eventType === 'up') {
        stepChannel(-1);
        flashFsBanner();
      } else if (evt.eventType === 'down') {
        stepChannel(1);
        flashFsBanner();
      } else if (evt.eventType === 'select' || evt.eventType === 'menu') {
        flashFsBanner();
      }
    },
    [fullscreen, stepChannel, flashFsBanner],
  );
  useTVEventHandler(handleTVEvent);

  const runLiveLineSpeedTest = useCallback(
    async (group: LiveChannelGroup | null, isAuto = false) => {
      if (!group || !group.lines.length) return;
      const runId = ++speedRunIdRef.current;
      setSpeedTesting(true);
      setLineSpeeds({});
      if (!isAuto) {
        Toast.show({
          type: 'info',
          text1: `正在测速「${group.name}」${group.lines.length} 条路线…`,
          visibilityTime: 1800,
        });
      }
      const items = group.lines.map((l, idx) => ({ key: String(idx), url: l.url }));
      const results = await testStreamsBatch(items, {
        concurrency: 5,
        timeoutMs: 3800,
        isAborted: () => speedRunIdRef.current !== runId,
        onProgress: (k, r) => {
          if (speedRunIdRef.current === runId) {
            setLineSpeeds((prev) => ({ ...prev, [Number(k)]: r }));
          }
        },
      });
      if (speedRunIdRef.current !== runId) return;
      setSpeedTesting(false);

      let bestIdx = -1;
      let bestMs = 99999;
      for (let i = 0; i < group.lines.length; i++) {
        const r = results[String(i)];
        if (r?.ok && r.latencyMs < bestMs) {
          bestMs = r.latencyMs;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        if (bestIdx !== lineIndex) {
          setLineIndex(bestIdx);
          setPlaybackFailed(false);
          setIsVideoLoading(true);
          Toast.show({
            type: 'success',
            text1: `已优选线路 ${bestIdx + 1} (${bestMs}ms)`,
            visibilityTime: 2000,
          });
        } else if (!isAuto) {
          Toast.show({
            type: 'info',
            text1: `当前线路 ${bestIdx + 1} 最快 (${bestMs}ms)`,
            visibilityTime: 2000,
          });
        }
      } else if (!isAuto) {
        Toast.show({
          type: 'error',
          text1: '测速完成，当前路线均连接超时',
          visibilityTime: 2200,
        });
      }
    },
    [lineIndex],
  );

  // Auto speed-test routes when switching to a channel with multiple lines
  useEffect(() => {
    setLineSpeeds({});
    if (!currentGroup || currentGroup.lines.length < 2) return;
    const k = `${currentSource?.key || ''}:${currentGroup.groupKey}`;
    if (autoTestedLiveRef.current === k) return;
    autoTestedLiveRef.current = k;
    runLiveLineSpeedTest(currentGroup, true);
  }, [currentGroup, currentSource?.key, runLiveLineSpeedTest]);

  // Sync live state to phone companion web UI
  useEffect(() => {
    iceRemoteService.updateLiveState({
      active: true,
      sourceKey: currentSource?.key || '',
      sourceName: currentSource?.name || '',
      sources: sources.map((s) => ({ key: s.key, name: s.name })),
      currentGroupKey: currentGroup?.groupKey || '',
      currentChannelName: currentGroup?.name || '',
      lineIndex,
      lineCount: currentGroup?.lines.length || 0,
      fullscreen,
      loading: loadingChannels,
      errorText,
      speedTesting,
      lineSpeeds: Object.entries(lineSpeeds).map(([idx, r]) => ({
        index: Number(idx),
        ok: r.ok,
        latencyMs: r.latencyMs,
      })),
      channels: filteredChannels.map((c) => ({
        groupKey: c.groupKey,
        name: c.name,
        lineCount: c.lines.length,
      })),
    });
  }, [
    currentSource,
    sources,
    currentGroup,
    lineIndex,
    fullscreen,
    loadingChannels,
    errorText,
    speedTesting,
    lineSpeeds,
    filteredChannels,
  ]);

  // Listen to phone companion live actions
  useEffect(() => {
    return iceRemoteService.subscribe((action) => {
      if (action.type !== 'live') return;
      switch (action.cmd) {
        case 'selectChannel': {
          const target = channels.find((c) => c.groupKey === String(action.value || ''));
          if (target) selectChannel(target);
          break;
        }
        case 'selectLine': {
          const idx = Number(action.value);
          if (!Number.isNaN(idx) && currentGroup && idx >= 0 && idx < currentGroup.lines.length) {
            setLineIndex(idx);
            setPlaybackFailed(false);
            setIsVideoLoading(true);
          }
          break;
        }
        case 'selectSource': {
          const src = sources.find((s) => s.key === String(action.value || ''));
          if (src) loadSourceChannels(src);
          break;
        }
        case 'fullscreen':
          setFullscreen((f) => !f);
          break;
        case 'retry':
          setPlaybackFailed(false);
          setIsVideoLoading(true);
          setRetryTick((t) => t + 1);
          break;
        case 'speedTest':
          runLiveLineSpeedTest(currentGroup, false);
          break;
        case 'setVolume': {
          const pct = Math.max(0, Math.min(100, Math.round(Number(action.value ?? 100))));
          const nextMuted = pct === 0;
          setVolume(pct / 100);
          setMuted(nextMuted);
          iceRemoteService.setVolumeState(pct, nextMuted);
          Toast.show({ type: 'info', text1: nextMuted ? '静音' : `音量 ${pct}%`, visibilityTime: 1200 });
          break;
        }
        case 'toggleMute': {
          setMuted((prev) => {
            const next = !prev;
            const pct = Math.round(volume * 100);
            iceRemoteService.setVolumeState(pct, next);
            Toast.show({ type: 'info', text1: next ? '已静音' : `音量 ${pct}%`, visibilityTime: 1200 });
            return next;
          });
          break;
        }
      }
    });
  }, [channels, currentGroup, sources, selectChannel, loadSourceChannels, runLiveLineSpeedTest, volume]);

  const toggleFavChannel = (gk: string) => {
    setFavoriteKeys((prev) => ({ ...prev, [gk]: !prev[gk] }));
  };

  const handleLoadCustomM3u = async () => {
    const clean = customM3uUrl.trim();
    if (!clean) return;
    await saveLiveUrl(clean);
    const m3uSource: LiveSourceItem = {
      key: 'local-m3u',
      name: '本地 M3U 直播源',
      origin: 'm3u',
      url: clean,
    };
    setSources((prev) => prev.map((s) => (s.key === 'local-m3u' ? m3uSource : s)));
    await loadSourceChannels(m3uSource);
    setActiveTab('channels');
  };

  const currentProgramIdx = useMemo(() => {
    if (!epgPrograms.length) return -1;
    const now = Date.now();
    return epgPrograms.findIndex((p) => {
      const s = Date.parse(p.start);
      const e = Date.parse(p.end);
      return !Number.isNaN(s) && !Number.isNaN(e) && now >= s && now <= e;
    });
  }, [epgPrograms]);

  const currentProgram = currentProgramIdx >= 0 ? epgPrograms[currentProgramIdx] : null;
  const nextProgram =
    currentProgramIdx >= 0 && currentProgramIdx + 1 < epgPrograms.length
      ? epgPrograms[currentProgramIdx + 1]
      : null;

  const programSummary = currentProgram
    ? `正在播放 ${currentProgram.title} ${formatHHMM(currentProgram.start)}–${formatHHMM(currentProgram.end)}${
        nextProgram ? ` · 接下来 ${nextProgram.title}` : ''
      }`
    : currentSource
      ? `${currentSource.name} · 共 ${channels.length} 个频道`
      : '暂无节目信息';

  const playerView = (
    <View style={fullscreen ? styles.fullscreenBox : styles.videoBox}>
      {currentLine && canPlayLive ? (
        <Video
          ref={videoRef}
          key={`${currentLine.url}-${retryTick}`}
          source={{ uri: currentLine.url, headers: { 'User-Agent': CHROME_UA } }}
          style={StyleSheet.absoluteFill}
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay={canPlayLive}
          volume={volume}
          isMuted={muted}
          onLoadStart={() => {
            setIsVideoLoading(true);
            setPlaybackFailed(false);
          }}
          onLoad={() => {
            setIsVideoLoading(false);
            setPlaybackFailed(false);
          }}
          onError={() => {
            setIsVideoLoading(false);
            setPlaybackFailed(true);
          }}
        />
      ) : null}

      {/* IceTV LivePlayerOverlay: Loading */}
      {(loadingChannels || isVideoLoading) && !playbackFailed && (
        <View pointerEvents="none" style={styles.stateOverlay}>
          <ActivityIndicator size="large" color={ICE_COLORS.brand[400]} />
          <Text style={styles.stateTitle}>
            {loadingChannels ? '正在加载直播频道…' : '正在连接直播流'}
          </Text>
        </View>
      )}

      {/* IceTV LivePlayerOverlay: Playback Failed */}
      {playbackFailed && (
        <View style={styles.stateOverlay}>
          <View style={styles.errorIconCircle}>
            <AlertTriangle size={22} color={ICE_COLORS.rose400} />
          </View>
          <Text style={styles.stateTitle}>直播流加载失败</Text>
          <Text style={styles.stateSub}>可以重试，或切换其他线路 / 频道。</Text>
          <View style={styles.overlayBtnRow}>
            <Pressable
              onPress={() => {
                setPlaybackFailed(false);
                setIsVideoLoading(true);
                setRetryTick((t) => t + 1);
              }}
              onFocus={() => setFocusedKey('liveRetry')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.overlayPrimaryBtn, focusedKey === 'liveRetry' && styles.focusWhite]}
            >
              <RefreshCw size={14} color={ICE_COLORS.white} />
              <Text style={styles.overlayPrimaryText}>重试</Text>
            </Pressable>
            {currentGroup && currentGroup.lines.length > 1 && (
              <Pressable
                onPress={() => {
                  setLineIndex((i) => (i + 1) % currentGroup.lines.length);
                  setPlaybackFailed(false);
                  setIsVideoLoading(true);
                }}
                onFocus={() => setFocusedKey('liveSwitchLine')}
                onBlur={() => setFocusedKey(null)}
                style={[
                  styles.overlaySecondaryBtn,
                  focusedKey === 'liveSwitchLine' && styles.focusBrand,
                ]}
              >
                <Text style={styles.overlaySecondaryText}>换一条线路</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Fullscreen Exit Pill (auto-hides after 4s so it never blocks TV view) */}
      {fullscreen && showFsBanner && (
        <Pressable
          onPress={() => setFullscreen(false)}
          onFocus={() => setFocusedKey('exitFs')}
          onBlur={() => setFocusedKey(null)}
          style={[styles.fsExitPill, focusedKey === 'exitFs' && styles.focusBrand]}
        >
          <Minimize2 size={15} color={ICE_COLORS.white} />
          <Text style={styles.fsExitText}>
            {currentGroup?.name || '直播'} · 返回键退出全屏（↑↓ 切台）
          </Text>
        </Pressable>
      )}
    </View>
  );

  // Keep <Video> mounted in the exact same React tree position across fullscreen toggles
  // so toggling fullscreen never reconnects/restarts the live stream
  return (
    <View style={[styles.screen, fullscreen && styles.fullscreenRoot]}>
      {!fullscreen && <IceTopNav activeKey="live" />}

      <View style={[styles.pageWrap, fullscreen && { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }]}>
        {/* IceTV Live Heading Bar */}
        {!fullscreen && (
        <View style={styles.headingWrap}>
          <View style={styles.headingRow}>
            <Text style={styles.headingTitle} numberOfLines={1}>
              {currentGroup?.name || currentSource?.name || '直播'}
            </Text>
            {!!currentGroup?.group && (
              <Text style={styles.headingSuffix}>{currentGroup.group}</Text>
            )}

            <View style={styles.headingActions}>
              {/* Multi-line switcher chips (exact IceTV LiveChannelActions) */}
              {currentGroup && currentGroup.lines.length > 1 && (
                <View style={styles.lineChips}>
                  {currentGroup.lines.slice(0, 4).map((_, i) => (
                    <Pressable
                      key={i}
                      onPress={() => {
                        setLineIndex(i);
                        setPlaybackFailed(false);
                        setIsVideoLoading(true);
                      }}
                      onFocus={() => setFocusedKey(`line-${i}`)}
                      onBlur={() => setFocusedKey(null)}
                      style={[
                        styles.lineChip,
                        i === lineIndex && styles.lineChipActive,
                        focusedKey === `line-${i}` && styles.focusBrand,
                      ]}
                    >
                      <Text
                        style={[
                          styles.lineChipText,
                          i === lineIndex && styles.lineChipTextActive,
                        ]}
                      >
                        线路 {i + 1}
                        {lineSpeeds[i]
                          ? lineSpeeds[i].ok
                            ? ` · ${lineSpeeds[i].latencyMs}ms`
                            : ' · 慢'
                          : ''}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {currentGroup && (
                <Pressable
                  disabled={speedTesting}
                  onPress={() => runLiveLineSpeedTest(currentGroup, false)}
                  onFocus={() => setFocusedKey('liveSpeed')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.headingBtn, focusedKey === 'liveSpeed' && styles.focusBrand]}
                >
                  {speedTesting ? (
                    <ActivityIndicator size="small" color={ICE_COLORS.brand[300]} />
                  ) : (
                    <Zap size={15} color={ICE_COLORS.brand[300]} />
                  )}
                  <Text style={styles.headingBtnText}>{speedTesting ? '测速中' : '测速'}</Text>
                </Pressable>
              )}

              {currentGroup && (
                <Pressable
                  onPress={() => toggleFavChannel(currentGroup.groupKey)}
                  onFocus={() => setFocusedKey('favCh')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.headingBtn, focusedKey === 'favCh' && styles.focusBrand]}
                >
                  <Star
                    size={15}
                    color={
                      favoriteKeys[currentGroup.groupKey]
                        ? ICE_COLORS.amber300
                        : ICE_COLORS.gray[300]
                    }
                    fill={
                      favoriteKeys[currentGroup.groupKey] ? ICE_COLORS.amber300 : 'transparent'
                    }
                  />
                </Pressable>
              )}

              <Pressable
                onPress={() => setFullscreen(true)}
                onFocus={() => setFocusedKey('liveFs')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.headingBtn, focusedKey === 'liveFs' && styles.focusBrand]}
              >
                <Maximize2 size={15} color={ICE_COLORS.gray[200]} />
                <Text style={styles.headingBtnText}>全屏</Text>
              </Pressable>

              <Pressable
                onPress={() => setPanelCollapsed((c) => !c)}
                onFocus={() => setFocusedKey('liveCollapse')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.headingBtn, focusedKey === 'liveCollapse' && styles.focusBrand]}
              >
                {panelCollapsed ? (
                  <ChevronLeft size={15} color={ICE_COLORS.gray[200]} />
                ) : (
                  <ChevronRight size={15} color={ICE_COLORS.gray[200]} />
                )}
                <Text style={styles.headingBtnText}>{panelCollapsed ? '展开' : '收起'}</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.programSummary} numberOfLines={1}>
            {errorText ? `提示：${errorText}` : programSummary}
          </Text>
        </View>
        )}

        {/* Two-column Split: Left Player + Right IceTV LiveChannelSidebar */}
        <View style={[styles.splitRow, fullscreen && { gap: 0 }]}>
          <View style={styles.leftCol}>{playerView}</View>

          {!fullscreen && !panelCollapsed && (
            <View style={styles.rightPanel}>
              {/* PlayerPanelTabBar: 频道 / 节目单 / 直播源 */}
              <View style={styles.tabBar}>
                {(
                  [
                    { key: 'channels', label: '频道' },
                    { key: 'epg', label: '节目单' },
                    { key: 'sources', label: '直播源' },
                  ] as const
                ).map((t) => (
                  <Pressable
                    key={t.key}
                    onPress={() => setActiveTab(t.key)}
                    onFocus={() => setFocusedKey(`ltab-${t.key}`)}
                    onBlur={() => setFocusedKey(null)}
                    style={[
                      styles.tabBtn,
                      focusedKey === `ltab-${t.key}` && styles.tabBtnFocused,
                    ]}
                  >
                    <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>
                      {t.label}
                    </Text>
                    {activeTab === t.key && <View style={styles.tabUnderline} />}
                  </Pressable>
                ))}
              </View>

              {/* Tab 1: 频道 */}
              {activeTab === 'channels' && (
                <View style={styles.tabContent}>
                  {/* Optional channel search (collapsed by default on TV so D-pad goes straight into channels without opening IME) */}
                  {showSearch && (
                    <View style={styles.searchWrap}>
                      <View
                        style={[
                          styles.searchBox,
                          focusedKey === 'chSearch' && styles.focusBrand,
                        ]}
                      >
                        <Search size={15} color={ICE_COLORS.gray[400]} />
                        <TextInput
                          style={styles.searchInput}
                          value={searchQuery}
                          onChangeText={setSearchQuery}
                          placeholder="搜索频道"
                          placeholderTextColor={ICE_COLORS.gray[500]}
                          onFocus={() => setFocusedKey('chSearch')}
                          onBlur={() => setFocusedKey(null)}
                        />
                        <Pressable
                          onPress={() => {
                            setSearchQuery('');
                            setShowSearch(false);
                          }}
                        >
                          <X size={15} color={ICE_COLORS.gray[400]} />
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {/* Flat scrollable channel list (all channels, no categories, D-pad safe to very end) */}
                  <FlatList
                    ref={channelListRef}
                    data={filteredChannels}
                    keyExtractor={(item) => item.groupKey}
                    style={styles.listScroll}
                    contentContainerStyle={styles.channelListBody}
                    showsVerticalScrollIndicator
                    removeClippedSubviews={false}
                    initialNumToRender={30}
                    maxToRenderPerBatch={30}
                    windowSize={21}
                    onScrollToIndexFailed={() => {}}
                    ListEmptyComponent={
                      <Text style={styles.mutedText}>
                        {loadingChannels ? '正在加载频道…' : '暂无频道'}
                      </Text>
                    }
                    renderItem={({ item: ch, index }) => {
                      const isActive = ch.groupKey === currentGroup?.groupKey;
                      const isFav = !!favoriteKeys[ch.groupKey];
                      const fk = `ch-${ch.groupKey}`;
                      return (
                        <Pressable
                          onPress={() => selectChannel(ch)}
                          onFocus={() => {
                            setFocusedKey(fk);
                            channelListRef.current?.scrollToIndex({
                              index,
                              animated: true,
                              viewPosition: 0.5,
                            });
                          }}
                          onBlur={() => setFocusedKey(null)}
                          style={[
                            styles.channelRow,
                            isActive && styles.channelRowActive,
                            focusedKey === fk && styles.focusBrand,
                          ]}
                        >
                          <View style={styles.logoBox}>
                            {ch.logo ? (
                              <Image
                                source={{ uri: ch.logo, headers: { 'User-Agent': CHROME_UA } } as any}
                                style={styles.logoImg}
                                resizeMode="contain"
                              />
                            ) : (
                              <Tv size={18} color={ICE_COLORS.gray[500]} />
                            )}
                          </View>
                          <View style={styles.channelInfo}>
                            <Text
                              style={[
                                styles.channelName,
                                isActive && styles.channelNameActive,
                              ]}
                              numberOfLines={1}
                            >
                              {ch.name}
                            </Text>
                            <Text style={styles.channelSub} numberOfLines={1}>
                              {ch.lines.length > 1 ? `${ch.lines.length} 条线路` : '高清直播'}
                            </Text>
                          </View>
                          {isFav && (
                            <Star
                              size={14}
                              color={ICE_COLORS.amber300}
                              fill={ICE_COLORS.amber300}
                            />
                          )}
                        </Pressable>
                      );
                    }}
                  />
                </View>
              )}

              {/* Tab 2: 节目单 (EPG) */}
              {activeTab === 'epg' && (
                <View style={styles.tabContent}>
                  {currentGroup && (
                    <View style={styles.epgHeader}>
                      <View style={styles.logoBoxLg}>
                        {currentGroup.logo ? (
                          <Image
                            source={{
                              uri: currentGroup.logo,
                              headers: { 'User-Agent': CHROME_UA },
                            } as any}
                            style={styles.logoImg}
                            resizeMode="contain"
                          />
                        ) : (
                          <Tv size={22} color={ICE_COLORS.gray[500]} />
                        )}
                      </View>
                      <View style={styles.channelInfo}>
                        <Text style={styles.channelName} numberOfLines={1}>
                          {currentGroup.name}
                        </Text>
                        <Text style={styles.channelSub} numberOfLines={1}>
                          {[currentSource?.name, currentGroup.group].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                    </View>
                  )}

                  <ScrollView
                    style={styles.listScroll}
                    contentContainerStyle={styles.epgBody}
                    showsVerticalScrollIndicator={false}
                  >
                    {epgLoading ? (
                      <ActivityIndicator
                        size="small"
                        color={ICE_COLORS.brand[400]}
                        style={{ marginTop: 28 }}
                      />
                    ) : epgPrograms.length === 0 ? (
                      <View style={styles.epgEmpty}>
                        <Clock size={24} color={ICE_COLORS.gray[600]} />
                        <Text style={styles.mutedText}>暂无节目单</Text>
                      </View>
                    ) : (
                      epgPrograms.map((p, idx) => {
                        const isCur = idx === currentProgramIdx;
                        return (
                          <View
                            key={`${p.start}-${idx}`}
                            style={[styles.epgCard, isCur && styles.epgCardActive]}
                          >
                            <View style={styles.epgTimeRow}>
                              <Text style={[styles.epgTime, isCur && styles.epgTimeActive]}>
                                {formatHHMM(p.start)}
                              </Text>
                              <Text style={styles.epgTimeEnd}>{formatHHMM(p.end)}</Text>
                            </View>
                            <Text style={styles.epgTitle} numberOfLines={2}>
                              {p.title}
                            </Text>
                            {isCur && (
                              <View style={styles.epgNowRow}>
                                <Target size={12} color={ICE_COLORS.brand[400]} />
                                <Text style={styles.epgNowText}>正在播放</Text>
                              </View>
                            )}
                          </View>
                        );
                      })
                    )}
                  </ScrollView>
                </View>
              )}

              {/* Tab 3: 直播源 */}
              {activeTab === 'sources' && (
                <ScrollView
                  style={styles.listScroll}
                  contentContainerStyle={styles.sourcesBody}
                  showsVerticalScrollIndicator={false}
                >
                  {sources.map((s) => {
                    const active = currentSource?.key === s.key;
                    const fk = `lsrc-${s.key}`;
                    return (
                      <Pressable
                        key={s.key}
                        onPress={() => loadSourceChannels(s)}
                        onFocus={() => setFocusedKey(fk)}
                        onBlur={() => setFocusedKey(null)}
                        style={[
                          styles.sourceCard,
                          active && styles.sourceCardActive,
                          focusedKey === fk && styles.focusBrand,
                        ]}
                      >
                        <View style={styles.sourceCardRow}>
                          <Radio
                            size={15}
                            color={active ? ICE_COLORS.brand[300] : ICE_COLORS.gray[400]}
                          />
                          <Text
                            style={[styles.sourceCardName, active && styles.channelNameActive]}
                            numberOfLines={1}
                          >
                            {s.name}
                          </Text>
                          <View style={styles.originTag}>
                            <Text style={styles.originTagText}>
                              {s.origin === 'icetv' ? 'IceTV' : 'M3U'}
                            </Text>
                          </View>
                        </View>
                        {typeof s.channelNumber === 'number' && s.channelNumber > 0 && (
                          <Text style={styles.channelSub}>共 {s.channelNumber} 个频道</Text>
                        )}
                      </Pressable>
                    );
                  })}

                  {/* Custom M3U URL editor */}
                  <View style={styles.m3uEditor}>
                    <Text style={styles.m3uLabel}>自定义 M3U 地址</Text>
                    <TextInput
                      style={[
                        styles.m3uInput,
                        focusedKey === 'm3uUrl' && styles.focusBrand,
                      ]}
                      value={customM3uUrl}
                      onChangeText={setCustomM3uUrl}
                      placeholder="https://iptv-org.github.io/iptv/countries/cn.m3u"
                      placeholderTextColor={ICE_COLORS.gray[500]}
                      onFocus={() => setFocusedKey('m3uUrl')}
                      onBlur={() => setFocusedKey(null)}
                    />
                    <Pressable
                      onPress={handleLoadCustomM3u}
                      onFocus={() => setFocusedKey('m3uApply')}
                      onBlur={() => setFocusedKey(null)}
                      style={[
                        styles.m3uApplyBtn,
                        focusedKey === 'm3uApply' && styles.focusWhite,
                      ]}
                    >
                      <Text style={styles.m3uApplyText}>加载 M3U</Text>
                    </Pressable>
                  </View>
                </ScrollView>
              )}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
  fullscreenRoot: {
    flex: 1,
    backgroundColor: '#000',
  },
  pageWrap: {
    flex: 1,
    paddingHorizontal: 28,
    paddingBottom: 18,
  },
  headingWrap: {
    paddingTop: 10,
    paddingBottom: 10,
    gap: 4,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: ICE_COLORS.gray[100],
    maxWidth: '38%',
  },
  headingSuffix: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
  },
  headingActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lineChips: {
    flexDirection: 'row',
    gap: 6,
  },
  lineChip: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  lineChipActive: {
    backgroundColor: ICE_COLORS.brand[500],
  },
  lineChipText: {
    fontSize: 12,
    color: ICE_COLORS.gray[300],
  },
  lineChipTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '600',
  },
  headingBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  headingBtnText: {
    fontSize: 13,
    color: ICE_COLORS.gray[200],
    fontWeight: '500',
  },
  programSummary: {
    fontSize: 12,
    color: ICE_COLORS.gray[400],
  },
  splitRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 20,
    minHeight: 0,
  },
  leftCol: {
    flex: 1,
    minWidth: 0,
  },
  videoBox: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
    position: 'relative',
  },
  fullscreenBox: {
    flex: 1,
    backgroundColor: '#000',
    position: 'relative',
  },
  fsExitPill: {
    position: 'absolute',
    top: 20,
    left: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 14, 17, 0.78)',
    borderWidth: 1.5,
    borderColor: ICE_COLORS.borderMedium,
  },
  fsExitText: {
    color: ICE_COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
  stateOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(13, 14, 17, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  errorIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(244, 63, 94, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  stateSub: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
    textAlign: 'center',
  },
  overlayBtnRow: {
    marginTop: 6,
    flexDirection: 'row',
    gap: 10,
  },
  overlayPrimaryBtn: {
    height: 38,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[500],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  overlayPrimaryText: {
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  overlaySecondaryBtn: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  overlaySecondaryText: {
    fontSize: 13,
    color: ICE_COLORS.gray[200],
  },
  rightPanel: {
    width: 340,
    borderRadius: 12,
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  tabBar: {
    height: 48,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: ICE_COLORS.borderSubtle,
  },
  tabBtn: {
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 2,
  },
  tabBtnFocused: {
    backgroundColor: ICE_COLORS.glass06,
  },
  tabText: {
    fontSize: 15,
    fontWeight: '500',
    color: ICE_COLORS.gray[400],
  },
  tabTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '600',
  },
  tabUnderline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    borderRadius: 2,
    backgroundColor: ICE_COLORS.brand[400],
  },
  tabContent: {
    flex: 1,
    minHeight: 0,
  },
  searchWrap: {
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  searchBox: {
    height: 36,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.gray[800],
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  searchInput: {
    flex: 1,
    color: ICE_COLORS.gray[100],
    fontSize: 13,
    paddingVertical: 0,
  },
  groupBarWrap: {
    borderBottomWidth: 1,
    borderBottomColor: ICE_COLORS.borderSubtle,
    paddingVertical: 10,
  },
  groupBar: {
    paddingHorizontal: 12,
    gap: 6,
  },
  groupPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  groupPillActive: {
    backgroundColor: ICE_COLORS.glass10,
  },
  groupPillText: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
  },
  groupPillTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '600',
  },
  groupPillCount: {
    fontSize: 11,
    color: ICE_COLORS.gray[500],
  },
  listScroll: {
    flex: 1,
  },
  channelListBody: {
    padding: 8,
    paddingBottom: 72,
    gap: 2,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  channelRowActive: {
    backgroundColor: 'rgba(95, 168, 216, 0.14)',
  },
  logoBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.gray[800],
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 4,
  },
  logoBoxLg: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.gray[800],
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 5,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  channelInfo: {
    flex: 1,
    minWidth: 0,
  },
  channelName: {
    fontSize: 13,
    fontWeight: '500',
    color: ICE_COLORS.gray[100],
  },
  channelNameActive: {
    color: ICE_COLORS.brand[300],
    fontWeight: '600',
  },
  channelSub: {
    marginTop: 2,
    fontSize: 11,
    color: ICE_COLORS.gray[400],
  },
  rowStarBtn: {
    padding: 6,
  },
  epgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: ICE_COLORS.borderSubtle,
  },
  epgBody: {
    padding: 12,
    gap: 8,
  },
  epgEmpty: {
    alignItems: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  epgCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.gray[800],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
    gap: 4,
  },
  epgCardActive: {
    backgroundColor: 'rgba(61, 141, 198, 0.18)',
    borderColor: 'rgba(61, 141, 198, 0.35)',
  },
  epgTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  epgTime: {
    fontSize: 11,
    color: ICE_COLORS.gray[400],
  },
  epgTimeActive: {
    color: ICE_COLORS.brand[300],
    fontWeight: '600',
  },
  epgTimeEnd: {
    fontSize: 11,
    color: ICE_COLORS.gray[500],
  },
  epgTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: ICE_COLORS.gray[100],
  },
  epgNowRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  epgNowText: {
    fontSize: 11,
    fontWeight: '600',
    color: ICE_COLORS.brand[400],
  },
  sourcesBody: {
    padding: 12,
    gap: 10,
  },
  sourceCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.glass06,
    borderWidth: 1.5,
    borderColor: 'transparent',
    gap: 4,
  },
  sourceCardActive: {
    backgroundColor: ICE_COLORS.brandTint,
    borderColor: ICE_COLORS.brand[500],
  },
  sourceCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sourceCardName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.gray[100],
  },
  originTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: ICE_COLORS.glass10,
  },
  originTagText: {
    fontSize: 10,
    fontWeight: '600',
    color: ICE_COLORS.gray[300],
  },
  m3uEditor: {
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: ICE_COLORS.borderSubtle,
    gap: 8,
  },
  m3uLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: ICE_COLORS.gray[400],
  },
  m3uInput: {
    height: 38,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.gray[800],
    paddingHorizontal: 10,
    color: ICE_COLORS.gray[100],
    fontSize: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  m3uApplyBtn: {
    height: 36,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[500],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  m3uApplyText: {
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.white,
  },
  mutedText: {
    fontSize: 13,
    color: ICE_COLORS.gray[500],
    textAlign: 'center',
    paddingVertical: 24,
  },
  focusBrand: {
    borderColor: ICE_COLORS.brand[400],
  },
  focusWhite: {
    borderColor: ICE_COLORS.white,
  },
});
