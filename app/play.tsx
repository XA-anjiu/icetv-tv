import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  HWEvent,
  ScrollView,
  StyleSheet,
  Text,
  useTVEventHandler,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { useRouter } from 'expo-router';
import { AVPlaybackStatus, ResizeMode, Video } from 'expo-av';
import { useKeepAwake } from 'expo-keep-awake';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Gauge,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  SkipBack,
  SkipForward,
  Zap,
} from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceCoverImage } from '@/components/ice/IceCoverImage';
import { IceFavoriteHeartButton } from '@/components/ice/IceFavoriteHeartButton';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { iceRemoteService } from '@/services/iceRemote';
import {
  fetchUnifiedDetail,
  normalizeTitle,
  searchAllSources,
} from '@/services/localSources';
import { recKey, SearchResult } from '@/services/iceTypes';
import { CHROME_UA } from '@/services/sources';
import { StreamSpeedResult, testStreamsBatch } from '@/services/speedTest';
import { useIceStore } from '@/stores/iceStore';

const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];
const SEEK_STEP_MS = 15000;

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function pickBestVariant(
  variants: SearchResult[],
  targetTitle: string,
  targetYear?: string,
): SearchResult | null {
  if (!variants.length) return null;
  const nt = normalizeTitle(targetTitle);
  const scored = variants
    .filter((v) => (v.episodes?.length || 0) > 0)
    .map((v) => {
      let score = 0;
      const vn = normalizeTitle(v.title);
      if (vn === nt) score += 100;
      else if (vn.includes(nt) || nt.includes(vn)) score += 50;
      if (targetYear && v.year === targetYear) score += 30;
      if (v.origin === 'icetv') score += 15;
      score += Math.min(10, v.episodes.length);
      return { v, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0]?.v || null;
}

export default function PlayScreen() {
  useKeepAwake();
  const router = useRouter();
  const videoRef = useRef<Video>(null);
  const isScreenFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const canPlayRef = useRef(true);
  canPlayRef.current = isScreenFocused && appActive;

  const activeVariant = useIceStore((s) => s.activeVariant);
  const activeGroup = useIceStore((s) => s.activeGroup);
  const activeEpisodeIndex = useIceStore((s) => s.activeEpisodeIndex);
  const playIntent = useIceStore((s) => s.playIntent);
  const disabledSources = useIceStore((s) => s.disabledSources);
  const records = useIceStore((s) => s.records);
  const favorites = useIceStore((s) => s.favorites);
  const saveRecord = useIceStore((s) => s.saveRecord);
  const toggleFavorite = useIceStore((s) => s.toggleFavorite);
  const setActiveMedia = useIceStore((s) => s.setActiveMedia);

  const [variant, setVariant] = useState<SearchResult | null>(activeVariant);
  const [availableSources, setAvailableSources] = useState<SearchResult[]>(
    activeGroup?.variants || (activeVariant ? [activeVariant] : []),
  );
  const [epIndex, setEpIndex] = useState(activeEpisodeIndex || 0);
  const [sourceSearching, setSourceSearching] = useState(false);
  const [searchStatus, setSearchStatus] = useState('');
  const [panelTab, setPanelTab] = useState<'main' | 'sources'>('main');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const userPausedRef = useRef(false);
  const [volume, setVolume] = useState(() => (iceRemoteService.getState().volume ?? 100) / 100);
  const [muted, setMuted] = useState(() => !!iceRemoteService.getState().muted);
  const [isBuffering, setIsBuffering] = useState(true);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [rateIndex, setRateIndex] = useState(1); // 1.0x
  const [showOverlayControls, setShowOverlayControls] = useState(true);
  const [seekHint, setSeekHint] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [speedMap, setSpeedMap] = useState<Record<string, StreamSpeedResult>>({});
  const [speedTesting, setSpeedTesting] = useState(false);
  const speedRunIdRef = useRef(0);
  const autoTestedKeyRef = useRef('');
  const failedSourcesRef = useRef<Set<string>>(new Set());
  const autoFallbackCountRef = useRef(0);
  const loadedCurrentUrlRef = useRef(false);
  const lastUiSecRef = useRef(-1);
  const lastUiDurSecRef = useRef(-1);
  const availableSourcesRef = useRef<SearchResult[]>(availableSources);
  availableSourcesRef.current = availableSources;
  const variantRef = useRef<SearchResult | null>(variant);
  variantRef.current = variant;

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaveRef = useRef(0);
  const resumedRef = useRef(false);
  const posRef = useRef(0);
  const durRef = useRef(0);
  const pickedInitialRef = useRef(!!activeVariant?.episodes?.length);

  const rate = SPEEDS[rateIndex];
  const displayTitle = variant?.title || playIntent?.title || '正在播放';
  const displayPoster = variant?.poster || playIntent?.poster || '';
  const eps = variant?.episodes || [];
  const currentUrl = eps[epIndex] || '';
  const recordKey = variant ? recKey(variant) : '';
  const isFav = recordKey ? !!favorites[recordKey] : false;

  // Sync local playback state whenever a new video/intent is pushed externally (e.g. from phone companion)
  useEffect(() => {
    failedSourcesRef.current.clear();
    autoFallbackCountRef.current = 0;
    setSpeedMap({});
    if (activeVariant) {
      setVariant(activeVariant);
      setAvailableSources(activeGroup?.variants || [activeVariant]);
      const maxIdx = Math.max(0, (activeVariant.episodes?.length || 1) - 1);
      setEpIndex(Math.max(0, Math.min(activeEpisodeIndex || 0, maxIdx)));
      pickedInitialRef.current = !!activeVariant.episodes?.length;
      setErrorMsg('');
    } else if (playIntent?.title) {
      setVariant(null);
      setAvailableSources([]);
      setEpIndex(0);
      pickedInitialRef.current = false;
      setErrorMsg('');
    }
  }, [activeVariant, activeGroup, activeEpisodeIndex, playIntent]);

  // 1. If opened with a variant lacking episodes (e.g. from source category / favorite), fetch detail
  useEffect(() => {
    if (!activeVariant || activeVariant.episodes?.length) return;
    let alive = true;
    setSourceSearching(true);
    setSearchStatus('正在获取剧集信息…');
    fetchUnifiedDetail(activeVariant.origin, activeVariant.source, activeVariant.id)
      .then((d) => {
        if (!alive) return;
        const merged: SearchResult = { ...activeVariant, ...d, origin: activeVariant.origin };
        setVariant(merged);
        setAvailableSources((prev) => {
          const rest = prev.filter(
            (x) => !(x.origin === merged.origin && x.source === merged.source && x.id === merged.id),
          );
          return [merged, ...rest];
        });
        pickedInitialRef.current = true;
      })
      .catch((e: any) => {
        if (alive) setErrorMsg(String(e?.message || e));
      })
      .finally(() => {
        if (alive) setSourceSearching(false);
      });
    return () => {
      alive = false;
    };
  }, [activeVariant]);

  // 2. If opened from Home/Hero/Channel with playIntent, OR to populate alternate sources in background
  useEffect(() => {
    const targetTitle = playIntent?.title || (activeGroup ? '' : activeVariant?.title || '');
    const targetYear = playIntent?.year || activeVariant?.year;
    if (!targetTitle) return;

    let aborted = false;
    setSourceSearching(true);
    setSearchStatus(`正在聚合「${targetTitle}」片源…`);

    searchAllSources(
      targetTitle,
      disabledSources,
      (partial) => {
        if (aborted) return;
        const flat = partial.groups.flatMap((g) => g.variants);
        setSearchStatus(
          `已查询 ${partial.doneCount}/${partial.totalTasks} 个源 · 找到 ${flat.length} 条线路`,
        );
        if (flat.length > 0) {
          setAvailableSources((prev) => {
            const seen = new Set<string>();
            const merged: SearchResult[] = [];
            for (const item of [...prev, ...flat]) {
              const k = `${item.origin}:${item.source}:${item.id}`;
              if (!seen.has(k) && (item.episodes?.length || 0) > 0) {
                seen.add(k);
                merged.push(item);
              }
            }
            return merged;
          });
          if (!pickedInitialRef.current) {
            const best = pickBestVariant(flat, targetTitle, targetYear);
            if (best) {
              pickedInitialRef.current = true;
              setVariant(best);
              const saved = records[recKey(best)];
              setEpIndex(saved ? Math.min(saved.index, best.episodes.length - 1) : 0);
            }
          }
        }
      },
      () => aborted,
    )
      .then((finalRes) => {
        if (aborted) return;
        const flat = finalRes.groups.flatMap((g) => g.variants);
        if (!pickedInitialRef.current) {
          const best = pickBestVariant(flat, targetTitle, targetYear);
          if (best) {
            pickedInitialRef.current = true;
            setVariant(best);
          } else {
            setErrorMsg(`未找到「${targetTitle}」的可播放片源`);
          }
        }
      })
      .finally(() => {
        if (!aborted) setSourceSearching(false);
      });

    return () => {
      aborted = true;
    };
  }, [playIntent?.title, playIntent?.year]);

  const persistProgress = useCallback(
    (posSec: number, durSec: number) => {
      if (!variant || !recordKey || !eps.length) return;
      saveRecord(recordKey, {
        title: variant.title,
        poster: variant.poster || displayPoster,
        source_name: variant.source_name,
        origin: variant.origin,
        source: variant.source,
        id: variant.id,
        year: variant.year,
        index: epIndex,
        total_episodes: eps.length,
        episodes: eps,
        time: Math.floor(posSec),
        duration: Math.floor(durSec),
      });
    },
    [variant, recordKey, eps, epIndex, displayPoster, saveRecord],
  );

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setShowOverlayControls(false);
    }, 5000);
  }, []);

  useEffect(() => {
    if (showOverlayControls) {
      scheduleHideControls();
    } else if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [showOverlayControls, scheduleHideControls]);

  useEffect(() => {
    resumedRef.current = false;
    loadedCurrentUrlRef.current = false;
    userPausedRef.current = false;
    setUserPaused(false);
    setIsBuffering(true);
    setErrorMsg('');
    setPositionMs(0);
    setDurationMs(0);
    posRef.current = 0;
    durRef.current = 0;

    if (!currentUrl) return;
    // Watchdog: if ExoPlayer stays stuck buffering > 14s without onLoad, auto-switch to next available source
    const watchdog = setTimeout(() => {
      if (loadedCurrentUrlRef.current || !canPlayRef.current) return;
      const curVar = variantRef.current;
      if (curVar) {
        const curK = `${curVar.origin}:${curVar.source}:${curVar.id}`;
        failedSourcesRef.current.add(curK);
        setSpeedMap((prev) => ({ ...prev, [curK]: { ok: false, latencyMs: 99999 } }));
      }
      if (autoFallbackCountRef.current < 5) {
        const nextSrc = availableSourcesRef.current.find(
          (s) =>
            (s.episodes?.length || 0) > 0 &&
            !failedSourcesRef.current.has(`${s.origin}:${s.source}:${s.id}`),
        );
        if (nextSrc) {
          autoFallbackCountRef.current += 1;
          Toast.show({
            type: 'info',
            text1: `当前源缓冲超时，自动切换：${nextSrc.source_name}`,
            visibilityTime: 2000,
          });
          setVariant(nextSrc);
          setEpIndex((idx) => Math.min(idx, Math.max(0, (nextSrc.episodes?.length || 1) - 1)));
          setErrorMsg('');
          return;
        }
      }
      setIsBuffering(false);
      setErrorMsg('视频缓冲超时，请点「测速换源」或切换其他源');
    }, 14000);

    return () => clearTimeout(watchdog);
  }, [currentUrl, retryTick, isScreenFocused, appActive]);

  const persistProgressRef = useRef(persistProgress);
  persistProgressRef.current = persistProgress;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      setAppActive(active);
      if (!active) {
        videoRef.current?.pauseAsync().catch(() => {});
        setIsPlaying(false);
        persistProgressRef.current(posRef.current / 1000, durRef.current / 1000);
      }
    });
    return () => {
      sub.remove();
      videoRef.current?.stopAsync().catch(() => {});
      videoRef.current?.unloadAsync().catch(() => {});
      persistProgressRef.current(posRef.current / 1000, durRef.current / 1000);
    };
  }, []);

  useEffect(() => {
    if (!isScreenFocused) {
      videoRef.current?.pauseAsync().catch(() => {});
      setIsPlaying(false);
      persistProgressRef.current(posRef.current / 1000, durRef.current / 1000);
    }
  }, [isScreenFocused]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (fullscreen) {
        setFullscreen(false);
        return true;
      }
      persistProgress(posRef.current / 1000, durRef.current / 1000);
      router.back();
      return true;
    });
    return () => sub.remove();
  }, [fullscreen, persistProgress, router]);

  const togglePlayPause = useCallback(async () => {
    try {
      if (isPlaying) {
        userPausedRef.current = true;
        setUserPaused(true);
        setIsBuffering(false);
        await videoRef.current?.pauseAsync();
        setIsPlaying(false);
      } else {
        userPausedRef.current = false;
        setUserPaused(false);
        await videoRef.current?.playAsync();
        setIsPlaying(true);
      }
    } catch {
      // ignore
    }
  }, [isPlaying]);

  const applyVolume = useCallback((pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const nextMuted = clamped === 0;
    setVolume(clamped / 100);
    setMuted(nextMuted);
    iceRemoteService.setVolumeState(clamped, nextMuted);
    setSeekHint(nextMuted ? '静音' : `音量 ${clamped}%`);
    if (seekHintTimerRef.current) clearTimeout(seekHintTimerRef.current);
    seekHintTimerRef.current = setTimeout(() => setSeekHint(''), 1500);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      const pct = Math.round(volume * 100);
      iceRemoteService.setVolumeState(pct, next);
      setSeekHint(next ? '已静音' : `音量 ${pct}%`);
      if (seekHintTimerRef.current) clearTimeout(seekHintTimerRef.current);
      seekHintTimerRef.current = setTimeout(() => setSeekHint(''), 1500);
      return next;
    });
  }, [volume]);

  const seekBy = useCallback(async (deltaMs: number) => {
    const rawTarget = Math.max(0, posRef.current + deltaMs);
    const target = durRef.current > 0 ? Math.min(durRef.current, rawTarget) : rawTarget;
    try {
      await videoRef.current?.setPositionAsync(target);
      posRef.current = target;
      lastUiSecRef.current = Math.floor(target / 1000);
      setPositionMs(target);
      setSeekHint(`${deltaMs > 0 ? '+' : ''}${Math.round(deltaMs / 1000)}s · ${formatTime(target)}`);
      if (seekHintTimerRef.current) clearTimeout(seekHintTimerRef.current);
      seekHintTimerRef.current = setTimeout(() => setSeekHint(''), 1500);
    } catch {
      // ignore
    }
  }, []);

  const handleTVEvent = useCallback(
    (evt: HWEvent) => {
      if (!fullscreen) return;
      if (showOverlayControls) {
        scheduleHideControls();
        return;
      }
      switch (evt.eventType) {
        case 'select':
        case 'playPause':
          togglePlayPause();
          setShowOverlayControls(true);
          break;
        case 'left':
          seekBy(-SEEK_STEP_MS);
          break;
        case 'right':
          seekBy(SEEK_STEP_MS);
          break;
        case 'up':
        case 'down':
        case 'menu':
          setShowOverlayControls(true);
          break;
      }
    },
    [fullscreen, showOverlayControls, scheduleHideControls, togglePlayPause, seekBy],
  );
  useTVEventHandler(handleTVEvent);

  const handleLoad = async () => {
    loadedCurrentUrlRef.current = true;
    setIsBuffering(false);
    setErrorMsg('');
    if (!resumedRef.current && recordKey) {
      resumedRef.current = true;
      const saved = records[recordKey];
      if (saved && saved.index === epIndex && saved.time > 10) {
        try {
          await videoRef.current?.setPositionAsync(saved.time * 1000);
          Toast.show({
            type: 'info',
            text1: `已恢复至 ${formatTime(saved.time * 1000)}`,
            visibilityTime: 2000,
          });
        } catch {
          // ignore
        }
      }
    }
    try {
      if (canPlayRef.current) {
        await videoRef.current?.playAsync();
        setIsPlaying(true);
      } else {
        await videoRef.current?.pauseAsync();
        setIsPlaying(false);
      }
    } catch {
      // ignore
    }
  };

  const handleStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    setIsPlaying((prev) => (prev === status.isPlaying ? prev : status.isPlaying));
    // ExoPlayer keeps status.isBuffering=true while pre-fetching HLS segments even when paused or smoothly playing!
    // Never show buffering overlay when user intentionally paused.
    const nextBuf = !userPausedRef.current && !status.isPlaying && Boolean(status.isBuffering);
    setIsBuffering((prev) => (prev === nextBuf ? prev : nextBuf));
    posRef.current = status.positionMillis || 0;
    durRef.current = status.durationMillis || 0;

    // Throttle UI re-renders to 1Hz (once per whole second) instead of 4Hz to keep Android TV JS thread snappy
    const sec = Math.floor(posRef.current / 1000);
    const durSec = Math.floor(durRef.current / 1000);
    if (sec !== lastUiSecRef.current) {
      lastUiSecRef.current = sec;
      setPositionMs(posRef.current);
    }
    if (durSec !== lastUiDurSecRef.current) {
      lastUiDurSecRef.current = durSec;
      setDurationMs(durRef.current);
    }

    const now = Date.now();
    if (now - lastSaveRef.current > 5000 && posRef.current > 0) {
      lastSaveRef.current = now;
      persistProgress(posRef.current / 1000, durRef.current / 1000);
    }

    if (status.didJustFinish && epIndex + 1 < eps.length) {
      persistProgress(posRef.current / 1000, durRef.current / 1000);
      const nextEpNum = epIndex + 2;
      setEpIndex((i) => Math.min(Math.max(0, eps.length - 1), i + 1));
      Toast.show({ type: 'info', text1: `自动播放第 ${nextEpNum} 集`, visibilityTime: 2000 });
    }
  };

  const switchSource = (next: SearchResult) => {
    const nextIdx = Math.min(epIndex, Math.max(0, (next.episodes?.length || 1) - 1));
    setVariant(next);
    setEpIndex(nextIdx);
    setErrorMsg('');
  };

  const handleToggleFav = () => {
    if (!variant || !recordKey) return;
    toggleFavorite(recordKey, {
      title: variant.title,
      poster: variant.poster || displayPoster,
      source_name: variant.source_name,
      origin: variant.origin,
      source: variant.source,
      id: variant.id,
      year: variant.year,
    });
  };

  const sourceKeyOf = (s: SearchResult) => `${s.origin}:${s.source}:${s.id}`;

  const runSourceSpeedTest = useCallback(
    async (isAuto = false) => {
      const list = availableSources.filter((s) => (s.episodes?.length || 0) > 0);
      if (list.length === 0) return;
      const runId = ++speedRunIdRef.current;
      setSpeedTesting(true);
      const maxTest = isAuto ? 8 : 12;
      if (!isAuto) {
        Toast.show({ type: 'info', text1: `正在极速测速 ${Math.min(list.length, maxTest)} 个片源…`, visibilityTime: 1600 });
      }
      const candidates = list.slice(0, maxTest).map((s) => ({
        key: sourceKeyOf(s),
        url: s.episodes[Math.min(epIndex, s.episodes.length - 1)] || s.episodes[0],
        src: s,
      }));
      const results = await testStreamsBatch(candidates, {
        concurrency: 6,
        timeoutMs: isAuto ? 3400 : 4200,
        isAborted: () => speedRunIdRef.current !== runId,
        onProgress: (k, r) => {
          if (speedRunIdRef.current === runId) {
            setSpeedMap((prev) => ({ ...prev, [k]: r }));
          }
        },
      });
      if (speedRunIdRef.current !== runId) return;
      setSpeedTesting(false);

      // Sort availableSources by fastest reachable first
      const sorted = [...availableSources].sort((a, b) => {
        const ra = results[sourceKeyOf(a)];
        const rb = results[sourceKeyOf(b)];
        const oa = ra?.ok ? 0 : 1;
        const ob = rb?.ok ? 0 : 1;
        if (oa !== ob) return oa - ob;
        return (ra?.latencyMs ?? 99999) - (rb?.latencyMs ?? 99999);
      });
      setAvailableSources(sorted);

      const fastest = sorted.find((s) => results[sourceKeyOf(s)]?.ok && !failedSourcesRef.current.has(sourceKeyOf(s)));
      if (!fastest) {
        if (!isAuto) {
          Toast.show({ type: 'error', text1: '测速完成，未找到更快可用源', visibilityTime: 2000 });
        }
        return;
      }
      const fastestRes = results[sourceKeyOf(fastest)];
      const curKey = variant ? sourceKeyOf(variant) : '';
      const curRes = curKey ? results[curKey] : undefined;
      const alreadySmoothlyPlaying = isPlaying && posRef.current > 2000 && !errorMsg;
      const shouldSwitch =
        !isAuto ||
        !variant ||
        !!errorMsg ||
        (!alreadySmoothlyPlaying && (!curRes?.ok || curRes.latencyMs - fastestRes.latencyMs >= 350));

      if (shouldSwitch && sourceKeyOf(fastest) !== curKey) {
        switchSource(fastest);
        Toast.show({
          type: 'success',
          text1: `已优选最快源：${fastest.source_name} (${fastestRes.latencyMs}ms)`,
          visibilityTime: 2000,
        });
      } else if (!isAuto) {
        Toast.show({
          type: 'info',
          text1: `当前源已是较快线路 (${curRes?.latencyMs || fastestRes.latencyMs}ms)`,
          visibilityTime: 1800,
        });
      }
    },
    [availableSources, epIndex, variant, isPlaying, errorMsg],
  );

  // Auto speed-test once per title when multiple sources are ready
  useEffect(() => {
    if (sourceSearching || availableSources.length < 2) return;
    const key = recordKey || `${displayTitle}:${playIntent?.year || ''}`;
    if (autoTestedKeyRef.current === key) return;
    autoTestedKeyRef.current = key;
    runSourceSpeedTest(true);
  }, [sourceSearching, availableSources.length, recordKey, displayTitle, playIntent?.year, runSourceSpeedTest]);

  // Listen to phone Wi-Fi remote player controls (subscribe ONCE per mount using ref to prevent 4Hz churn!)
  const remotePlayerHandlerRef = useRef<(action: any) => void>(() => {});
  remotePlayerHandlerRef.current = (action) => {
    if (action.type !== 'player') return;
    switch (action.cmd) {
      case 'togglePlay':
        togglePlayPause();
        break;
      case 'seekBack':
        seekBy(-SEEK_STEP_MS);
        break;
      case 'seekForward':
        seekBy(SEEK_STEP_MS);
        break;
      case 'seekTo': {
        const secNum = Number(action.value);
        if (!Number.isFinite(secNum) || secNum < 0) break;
        const rawTarget = Math.max(0, secNum * 1000);
        const targetMs = durRef.current > 0 ? Math.min(durRef.current, rawTarget) : rawTarget;
        videoRef.current?.setPositionAsync(targetMs).catch(() => {});
        posRef.current = targetMs;
        lastUiSecRef.current = Math.floor(targetMs / 1000);
        setPositionMs(targetMs);
        break;
      }
      case 'prevEp':
        setEpIndex((i) => Math.max(0, i - 1));
        break;
      case 'nextEp':
        setEpIndex((i) => Math.min(Math.max(0, eps.length - 1), i + 1));
        break;
      case 'selectEp': {
        const idx = Number(action.value);
        if (!Number.isNaN(idx) && idx >= 0 && idx < eps.length) {
          setEpIndex(idx);
        }
        break;
      }
      case 'selectSource': {
        const idx = Number(action.value);
        if (!Number.isNaN(idx) && idx >= 0 && idx < availableSources.length) {
          switchSource(availableSources[idx]);
        }
        break;
      }
      case 'setRate': {
        const targetRate = Number(action.value);
        const ri = SPEEDS.findIndex((s) => Math.abs(s - targetRate) < 0.05);
        if (ri >= 0) setRateIndex(ri);
        break;
      }
      case 'toggleFav':
        handleToggleFav();
        break;
      case 'fullscreen':
        setFullscreen((f) => !f);
        break;
      case 'speedTest':
        runSourceSpeedTest(false);
        break;
      case 'setVolume':
        applyVolume(Number(action.value ?? 100));
        break;
      case 'toggleMute':
        toggleMute();
        break;
    }
  };

  useEffect(() => {
    return iceRemoteService.subscribe((action) => remotePlayerHandlerRef.current(action));
  }, []);

  // Sync player state to phone companion web UI
  useEffect(() => {
    iceRemoteService.updatePlayerState({
      active: true,
      title: displayTitle,
      sourceName: variant?.source_name || '',
      epIndex,
      epCount: eps.length,
      isPlaying,
      positionSec: Math.floor(positionMs / 1000),
      durationSec: Math.floor(durationMs / 1000),
      rate,
      fullscreen,
      isFav,
      speedTesting,
      sources: availableSources.map((s, idx) => {
        const sp = speedMap[`${s.origin}:${s.source}:${s.id}`];
        return {
          index: idx,
          name: s.source_name || s.source,
          epCount: s.episodes?.length || 0,
          active: !!variant && s.source === variant.source && s.id === variant.id,
          latencyMs: sp?.ok ? sp.latencyMs : undefined,
          speedOk: sp ? sp.ok : undefined,
        };
      }),
    });
  }, [
    displayTitle,
    variant,
    epIndex,
    eps.length,
    isPlaying,
    positionMs,
    durationMs,
    rate,
    fullscreen,
    isFav,
    speedTesting,
    speedMap,
    availableSources,
  ]);

  const progressPct = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;
  const tags = useMemo(
    () =>
      String(variant?.type_name || '')
        .split(/[\/,，]/)
        .map((s) => s.trim())
        .filter(Boolean),
    [variant?.type_name],
  );
  const metaLine = [variant?.year, variant?.area, variant?.remarks].filter(Boolean).join(' · ');

  const playerBox = (
    <View style={fullscreen ? styles.fullscreenBox : styles.videoBox}>
      {!!currentUrl && (
        <Pressable
          focusable={false}
          style={StyleSheet.absoluteFill}
          onPress={() => setShowOverlayControls((s) => !s)}
        >
          <Video
            key={`${currentUrl}-${retryTick}`}
            ref={videoRef}
            source={{ uri: currentUrl, headers: { 'User-Agent': CHROME_UA } }}
            style={StyleSheet.absoluteFill}
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay={isScreenFocused && appActive && !userPaused}
            volume={volume}
            isMuted={muted}
            rate={rate}
            onLoad={handleLoad}
            onPlaybackStatusUpdate={handleStatusUpdate}
            onError={(err) => {
              setIsBuffering(false);
              if (variant) {
                const curK = sourceKeyOf(variant);
                failedSourcesRef.current.add(curK);
                setSpeedMap((prev) => ({ ...prev, [curK]: { ok: false, latencyMs: 99999 } }));
              }
              if (autoFallbackCountRef.current < 4) {
                const nextFallback = availableSources.find(
                  (s) =>
                    (s.episodes?.length || 0) > 0 &&
                    !failedSourcesRef.current.has(sourceKeyOf(s)),
                );
                if (nextFallback) {
                  autoFallbackCountRef.current += 1;
                  Toast.show({
                    type: 'info',
                    text1: `当前源播放失败，自动切换：${nextFallback.source_name}`,
                    visibilityTime: 1800,
                  });
                  switchSource(nextFallback);
                  return;
                }
              }
              setErrorMsg(String(err || '媒体加载失败，请点「测速换源」切换其他线路'));
            }}
          />
        </Pressable>
      )}

      {/* IceTV PlayerStateOverlay: Searching / Buffering (never shown when user intentionally paused) */}
      {(!currentUrl || (isBuffering && !userPaused)) && !errorMsg && (
        <View pointerEvents="none" style={styles.stateOverlay}>
          <ActivityIndicator size="large" color={ICE_COLORS.brand[400]} />
          <Text style={styles.stateTitle}>
            {!currentUrl ? '正在匹配最佳播放源…' : '正在缓冲视频…'}
          </Text>
          {!!searchStatus && !currentUrl && (
            <Text style={styles.stateSub}>{searchStatus}</Text>
          )}
        </View>
      )}

      {/* Clean Pause Badge (when user paused, show clean pause indicator instead of buffering spinner) */}
      {!!currentUrl && userPaused && !errorMsg && (
        <View pointerEvents="none" style={styles.seekToast}>
          <Text style={styles.seekToastText}>⏸ 已暂停</Text>
        </View>
      )}

      {/* Seek Toast */}
      {!!seekHint && (
        <View pointerEvents="none" style={styles.seekToast}>
          <Text style={styles.seekToastText}>{seekHint}</Text>
        </View>
      )}

      {/* IceTV PlaybackErrorOverlay */}
      {!!errorMsg && (
        <View style={styles.stateOverlay}>
          <View style={styles.errorIconCircle}>
            <AlertTriangle size={22} color={ICE_COLORS.rose400} />
          </View>
          <Text style={styles.stateTitle}>播放出错</Text>
          <Text style={styles.stateSub} numberOfLines={2}>
            {errorMsg}
          </Text>
          <View style={styles.overlayBtnRow}>
            {!!currentUrl && (
              <Pressable
                onPress={() => {
                  setErrorMsg('');
                  setRetryTick((t) => t + 1);
                }}
                onFocus={() => setFocusedKey('retry')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.overlayPrimaryBtn, focusedKey === 'retry' && styles.focusWhite]}
              >
                <RefreshCw size={14} color={ICE_COLORS.white} />
                <Text style={styles.overlayPrimaryText}>继续尝试</Text>
              </Pressable>
            )}
            {availableSources.length > 1 && (
              <Pressable
                onPress={() => {
                  setFullscreen(false);
                  setPanelCollapsed(false);
                  setPanelTab('sources');
                }}
                onFocus={() => setFocusedKey('pickSrc')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.overlaySecondaryBtn, focusedKey === 'pickSrc' && styles.focusBrand]}
              >
                <ArrowLeftRight size={14} color={ICE_COLORS.gray[200]} />
                <Text style={styles.overlaySecondaryText}>选择其他源</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Player Controls Bar */}
      {showOverlayControls && !!currentUrl && !errorMsg && (
        <View style={styles.controlsBar}>
          <View style={styles.progressRow}>
            <Text style={styles.timeText}>{formatTime(positionMs)}</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>
            <Text style={styles.timeText}>{formatTime(durationMs)}</Text>
          </View>

          <View style={styles.ctrlRow}>
            <View style={styles.ctrlGroup}>
              <Pressable
                onPress={togglePlayPause}
                onFocus={() => setFocusedKey('playPause')}
                onBlur={() => setFocusedKey(null)}
                hasTVPreferredFocus={fullscreen}
                style={[styles.ctrlPrimary, focusedKey === 'playPause' && styles.focusWhite]}
              >
                {isPlaying ? (
                  <Pause size={16} color={ICE_COLORS.white} />
                ) : (
                  <Play size={16} color={ICE_COLORS.white} fill={ICE_COLORS.white} />
                )}
              </Pressable>

              <Pressable
                onPress={() => seekBy(-SEEK_STEP_MS)}
                onFocus={() => setFocusedKey('rw')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.ctrlBtn, focusedKey === 'rw' && styles.focusBrand]}
              >
                <Rewind size={14} color={ICE_COLORS.gray[200]} />
                <Text style={styles.ctrlText}>-15s</Text>
              </Pressable>

              <Pressable
                onPress={() => seekBy(SEEK_STEP_MS)}
                onFocus={() => setFocusedKey('ff')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.ctrlBtn, focusedKey === 'ff' && styles.focusBrand]}
              >
                <FastForward size={14} color={ICE_COLORS.gray[200]} />
                <Text style={styles.ctrlText}>+15s</Text>
              </Pressable>

              {epIndex > 0 && (
                <Pressable
                  onPress={() => setEpIndex((i) => Math.max(0, i - 1))}
                  onFocus={() => setFocusedKey('prev')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.ctrlBtn, focusedKey === 'prev' && styles.focusBrand]}
                >
                  <SkipBack size={14} color={ICE_COLORS.gray[200]} />
                </Pressable>
              )}

              {epIndex + 1 < eps.length && (
                <Pressable
                  onPress={() => setEpIndex((i) => Math.min(eps.length - 1, i + 1))}
                  onFocus={() => setFocusedKey('next')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.ctrlBtn, focusedKey === 'next' && styles.focusBrand]}
                >
                  <SkipForward size={14} color={ICE_COLORS.gray[200]} />
                </Pressable>
              )}
            </View>

            <View style={styles.ctrlGroup}>
              <Pressable
                onPress={() => setRateIndex((i) => (i + 1) % SPEEDS.length)}
                onFocus={() => setFocusedKey('speed')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.ctrlBtn, focusedKey === 'speed' && styles.focusBrand]}
              >
                <Gauge size={14} color={ICE_COLORS.gray[200]} />
                <Text style={styles.ctrlText}>{rate}x</Text>
              </Pressable>

              <Pressable
                onPress={() => setFullscreen((f) => !f)}
                onFocus={() => setFocusedKey('fs')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.ctrlBtn, focusedKey === 'fs' && styles.focusBrand]}
              >
                {fullscreen ? (
                  <Minimize2 size={14} color={ICE_COLORS.white} />
                ) : (
                  <Maximize2 size={14} color={ICE_COLORS.white} />
                )}
                <Text style={styles.ctrlText}>{fullscreen ? '退出全屏' : '全屏'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );

  // Keep <Video> mounted in the EXACT same React tree position across fullscreen toggles
  // so entering/exiting fullscreen NEVER unmounts ExoPlayer or restarts playback from 00:00!
  return (
    <View style={[styles.screen, fullscreen && styles.fullscreenRoot]}>
      {!fullscreen && <IceTopNav activeKey="home" />}

      <View style={[styles.pageWrap, fullscreen && { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }]}>
        {/* IceTV PlayerPageLayout Heading Bar */}
        {!fullscreen && (
        <View style={styles.headingBar}>
          <Pressable
            onPress={() => {
              persistProgress(posRef.current / 1000, durRef.current / 1000);
              router.back();
            }}
            onFocus={() => setFocusedKey('back')}
            onBlur={() => setFocusedKey(null)}
            style={[styles.backIconBtn, focusedKey === 'back' && styles.focusBrand]}
          >
            <ArrowLeft size={18} color={ICE_COLORS.gray[300]} />
          </Pressable>

          <Text style={styles.headingTitle} numberOfLines={1}>
            {displayTitle}
          </Text>

          {!!variant && (
            <Text style={styles.headingSuffix} numberOfLines={1}>
              {eps.length > 0 ? `第 ${epIndex + 1} 集` : ''}
              {variant.source_name ? ` · ${variant.source_name}` : ''}
            </Text>
          )}

          <View style={styles.headingActions}>
            {!!variant && (
              <IceFavoriteHeartButton favorited={isFav} onToggle={handleToggleFav} />
            )}
            <Pressable
              disabled={speedTesting || availableSources.length === 0}
              onPress={() => runSourceSpeedTest(false)}
              onFocus={() => setFocusedKey('topSpeed')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.headingBtn, focusedKey === 'topSpeed' && styles.focusBrand]}
            >
              {speedTesting ? (
                <ActivityIndicator size="small" color={ICE_COLORS.brand[300]} />
              ) : (
                <Zap size={15} color={ICE_COLORS.brand[300]} />
              )}
              <Text style={styles.headingBtnText}>{speedTesting ? '测速中' : '测速换源'}</Text>
            </Pressable>
            <Pressable
              onPress={() => setFullscreen(true)}
              onFocus={() => setFocusedKey('topFs')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.headingBtn, focusedKey === 'topFs' && styles.focusBrand]}
            >
              <Maximize2 size={15} color={ICE_COLORS.gray[200]} />
              <Text style={styles.headingBtnText}>全屏</Text>
            </Pressable>
            <Pressable
              onPress={() => setPanelCollapsed((c) => !c)}
              onFocus={() => setFocusedKey('collapse')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.headingBtn, focusedKey === 'collapse' && styles.focusBrand]}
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
        )}

        {/* Two-column Split: Left Video + Right IceTV EpisodeSelector Panel */}
        <View style={[styles.splitRow, fullscreen && { gap: 0 }]}>
          <View style={styles.leftCol}>{playerBox}</View>

          {!fullscreen && !panelCollapsed && (
            <View style={styles.rightPanel}>
              {/* PlayerPanelTabBar */}
              <View style={styles.tabBar}>
                <Pressable
                  onPress={() => setPanelTab('main')}
                  onFocus={() => setFocusedKey('tabMain')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.tabBtn, focusedKey === 'tabMain' && styles.tabBtnFocused]}
                >
                  <Text style={[styles.tabText, panelTab === 'main' && styles.tabTextActive]}>
                    简介与选集
                    {eps.length > 0 ? (
                      <Text style={styles.tabCount}> {eps.length}</Text>
                    ) : null}
                  </Text>
                  {panelTab === 'main' && <View style={styles.tabUnderline} />}
                </Pressable>

                <Pressable
                  onPress={() => setPanelTab('sources')}
                  onFocus={() => setFocusedKey('tabSources')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.tabBtn, focusedKey === 'tabSources' && styles.tabBtnFocused]}
                >
                  <Text style={[styles.tabText, panelTab === 'sources' && styles.tabTextActive]}>
                    换源
                    <Text style={styles.tabCount}> {availableSources.length}</Text>
                  </Text>
                  {panelTab === 'sources' && <View style={styles.tabUnderline} />}
                </Pressable>

                {sourceSearching && (
                  <ActivityIndicator
                    size="small"
                    color={ICE_COLORS.brand[400]}
                    style={styles.tabSpinner}
                  />
                )}
              </View>

              {/* Tab Content: Info FIRST, then Episodes */}
              {panelTab === 'main' ? (
                <ScrollView
                  style={styles.panelScroll}
                  contentContainerStyle={styles.panelBody}
                  showsVerticalScrollIndicator={false}
                >
                  {/* 1. 简介 InfoTab Section FIRST */}
                  <View style={styles.infoRow}>
                    <View style={styles.infoCoverBox}>
                      <IceCoverImage
                        url={displayPoster}
                        title={displayTitle}
                        size="card"
                        style={styles.infoCover}
                      />
                    </View>
                    <View style={styles.infoCol}>
                      <Text style={styles.infoTitle} numberOfLines={2}>
                        {displayTitle}
                      </Text>
                      {!!metaLine && (
                        <Text style={styles.infoMeta} numberOfLines={1}>
                          {metaLine}
                        </Text>
                      )}
                      {tags.length > 0 && (
                        <View style={styles.tagWrap}>
                          {tags.slice(0, 4).map((t) => (
                            <View key={t} style={styles.tagChip}>
                              <Text style={styles.tagText}>{t}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                  {!!variant?.desc && (
                    <Text style={styles.infoDesc} numberOfLines={4}>
                      {variant.desc}
                    </Text>
                  )}

                  <View style={styles.infoDivider} />

                  {/* 2. 选集 Episodes Grid BELOW */}
                  <View style={styles.epSectionHead}>
                    <Text style={styles.epSectionTitle}>选集</Text>
                    {eps.length > 0 && (
                      <Text style={styles.epSectionCount}>共 {eps.length} 集</Text>
                    )}
                  </View>
                  {eps.length > 0 ? (
                    <View style={styles.epGrid}>
                      {eps.map((_, i) => {
                        const active = i === epIndex;
                        const fk = `ep-${i}`;
                        return (
                          <Pressable
                            key={i}
                            onPress={() => setEpIndex(i)}
                            onFocus={() => setFocusedKey(fk)}
                            onBlur={() => setFocusedKey(null)}
                            style={[
                              styles.epBtn,
                              active && styles.epBtnActive,
                              focusedKey === fk && styles.focusBrand,
                            ]}
                          >
                            <Text style={[styles.epText, active && styles.epTextActive]}>
                              {i + 1}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.mutedText}>
                      {sourceSearching ? searchStatus : '暂无剧集'}
                    </Text>
                  )}
                </ScrollView>
              ) : (
                <ScrollView
                  style={styles.panelScroll}
                  contentContainerStyle={styles.panelBody}
                  showsVerticalScrollIndicator={false}
                >
                  {availableSources.length === 0 ? (
                    <Text style={styles.mutedText}>
                      {sourceSearching ? searchStatus : '没有其他可用源'}
                    </Text>
                  ) : (
                    <View style={styles.sourceList}>
                      <Pressable
                        disabled={speedTesting}
                        onPress={() => runSourceSpeedTest(false)}
                        onFocus={() => setFocusedKey('panelSpeed')}
                        onBlur={() => setFocusedKey(null)}
                        style={[
                          styles.sourceRow,
                          { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
                          focusedKey === 'panelSpeed' && styles.focusBrand,
                        ]}
                      >
                        {speedTesting ? (
                          <ActivityIndicator size="small" color={ICE_COLORS.brand[300]} />
                        ) : (
                          <Zap size={14} color={ICE_COLORS.brand[300]} />
                        )}
                        <Text style={[styles.sourceName, { color: ICE_COLORS.brand[300] }]}>
                          {speedTesting ? '正在测速所有片源…' : '一键测速并切换最快源'}
                        </Text>
                      </Pressable>
                      {availableSources.map((src) => {
                        const selected =
                          variant &&
                          src.origin === variant.origin &&
                          src.source === variant.source &&
                          String(src.id) === String(variant.id);
                        const fk = `src-${src.origin}-${src.source}-${src.id}`;
                        const sp = speedMap[`${src.origin}:${src.source}:${src.id}`];
                        return (
                          <Pressable
                            key={fk}
                            onPress={() => switchSource(src)}
                            onFocus={() => setFocusedKey(fk)}
                            onBlur={() => setFocusedKey(null)}
                            style={[
                              styles.sourceRow,
                              selected && styles.sourceRowActive,
                              focusedKey === fk && styles.focusBrand,
                            ]}
                          >
                            <View style={styles.sourceRowTop}>
                              <Text
                                style={[
                                  styles.sourceName,
                                  selected && styles.sourceNameActive,
                                ]}
                                numberOfLines={1}
                              >
                                {src.source_name}
                              </Text>
                              {sp && (
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: '700',
                                    color: !sp.ok
                                      ? ICE_COLORS.rose400
                                      : sp.latencyMs < 600
                                        ? ICE_COLORS.emerald400
                                        : sp.latencyMs < 1500
                                          ? ICE_COLORS.brand[300]
                                          : ICE_COLORS.amber300,
                                  }}
                                >
                                  {sp.ok ? `${sp.latencyMs}ms` : '不可用'}
                                </Text>
                              )}
                              <View
                                style={[
                                  styles.originBadge,
                                  src.origin === 'icetv' && styles.originBadgeIce,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.originText,
                                    src.origin === 'icetv' && styles.originTextIce,
                                  ]}
                                >
                                  {src.origin === 'icetv' ? 'IceTV' : '本地'}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.sourceSub} numberOfLines={1}>
                              {src.title} · {src.episodes?.length || 0} 集
                              {src.remarks ? ` · ${src.remarks}` : ''}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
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
  headingBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ICE_COLORS.glass06,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  headingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: ICE_COLORS.gray[100],
    maxWidth: '40%',
  },
  headingSuffix: {
    fontSize: 13,
    color: ICE_COLORS.gray[400],
    flexShrink: 1,
  },
  headingActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headingBtn: {
    height: 36,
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
    maxWidth: 380,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  overlaySecondaryText: {
    fontSize: 13,
    color: ICE_COLORS.gray[200],
  },
  seekToast: {
    position: 'absolute',
    top: '44%',
    alignSelf: 'center',
    backgroundColor: 'rgba(13, 14, 17, 0.88)',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ICE_COLORS.brand[400],
  },
  seekToastText: {
    color: ICE_COLORS.white,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  controlsBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: 'rgba(13, 14, 17, 0.82)',
    gap: 10,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timeText: {
    fontSize: 11,
    color: ICE_COLORS.gray[300],
    fontVariant: ['tabular-nums'],
    minWidth: 42,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass15,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: ICE_COLORS.brand[500],
  },
  ctrlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ctrlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctrlPrimary: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[500],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  ctrlBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  ctrlText: {
    fontSize: 12,
    color: ICE_COLORS.gray[100],
    fontWeight: '500',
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
  tabCount: {
    fontSize: 12,
    fontWeight: '400',
    color: ICE_COLORS.gray[500],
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
  tabSpinner: {
    marginLeft: 'auto',
    alignSelf: 'center',
  },
  panelScroll: {
    flex: 1,
  },
  panelBody: {
    padding: 16,
  },
  epSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  epSectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: ICE_COLORS.gray[100],
  },
  epSectionCount: {
    fontSize: 12,
    color: ICE_COLORS.gray[500],
  },
  epGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  epBtn: {
    minWidth: 46,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 6,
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
    fontSize: 12,
    fontWeight: '500',
    color: ICE_COLORS.gray[300],
    fontVariant: ['tabular-nums'],
  },
  epTextActive: {
    color: ICE_COLORS.white,
    fontWeight: '700',
  },
  infoDivider: {
    height: 1,
    backgroundColor: ICE_COLORS.borderSubtle,
    marginVertical: 16,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 12,
  },
  infoCoverBox: {
    width: 78,
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: ICE_COLORS.gray[800],
  },
  infoCover: {
    width: '100%',
    height: '100%',
  },
  infoCol: {
    flex: 1,
    gap: 4,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: ICE_COLORS.gray[50],
  },
  infoMeta: {
    fontSize: 12,
    color: ICE_COLORS.gray[400],
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  tagChip: {
    borderRadius: 4,
    backgroundColor: ICE_COLORS.glass06,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagText: {
    fontSize: 11,
    color: ICE_COLORS.gray[400],
  },
  infoDesc: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 20,
    color: ICE_COLORS.gray[400],
  },
  sourceList: {
    gap: 8,
  },
  sourceRow: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.glass06,
    borderWidth: 1.5,
    borderColor: 'transparent',
    gap: 4,
  },
  sourceRowActive: {
    backgroundColor: ICE_COLORS.brandTint,
    borderColor: ICE_COLORS.brand[500],
  },
  sourceRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sourceName: {
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.gray[200],
    flex: 1,
  },
  sourceNameActive: {
    color: ICE_COLORS.white,
  },
  originBadge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: ICE_COLORS.glass10,
  },
  originBadgeIce: {
    backgroundColor: 'rgba(61, 141, 198, 0.35)',
  },
  originText: {
    fontSize: 10,
    fontWeight: '600',
    color: ICE_COLORS.gray[300],
  },
  originTextIce: {
    color: ICE_COLORS.brand[200],
  },
  sourceSub: {
    fontSize: 11,
    color: ICE_COLORS.gray[400],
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
