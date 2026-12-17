'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Check,
  FastForward,
  Languages,
  Layers,
  Loader2,
  Maximize,
  Minimize,
  PictureInPicture2,
  RefreshCw,
  Rewind,
  RotateCcw,
  Shield,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { pickHighestHlsLevel } from '@/lib/qualityRank';
import {
  createSmartHlsLoaderClass,
  normalizeWorkerHlsBase,
  normalizeWorkerSegmentBase,
  normalizeWorkerSubtitleBase,
} from '@/lib/hlsTransport';
import { shiftVttTimestamps, srtToVtt } from '@/lib/subtitles';
import {
  DEFAULT_SUBTITLE_STYLE,
  SUBTITLE_FONT_OPTIONS,
  buildSubtitleCueCssVars,
  buildSubtitlePreviewCss,
  normalizeSubtitleStyle,
} from '@/lib/subtitleStyle';
import {
  type TranslateProvider,
  buildVttFromTranslatedLines,
  parseVttCues,
  translateVttWithGoogle,
} from '@/lib/subtitleTranslate';
import {
  BUFFER_SECONDS_OPTIONS,
  computeHlsBufferConfig,
  normalizeBufferSeconds,
  parseClockToSeconds,
  resolveResumeSeconds,
  shouldTriggerOutroSkip,
} from '@/lib/watchUtils';
import { useStore } from './StoreProvider';
import type {
  EpisodeItem,
  SubtitleEdgeStyle,
  SubtitleFontKey,
  SubtitleStylePrefs,
} from '@/lib/types';

interface VideoPlayerProps {
  episode: EpisodeItem | null;
  sourceName: string;
  initialTime?: number;
  episodeSyncKey?: string;
  hasPrevEpisode?: boolean;
  hasNextEpisode: boolean;
  isWatched?: boolean;
  introSec?: number;
  outroSec?: number;
  hlsAlternativeSourceName?: string;
  onSwitchToHlsSource?: () => void;
  onSaveSkipRule?: (rule: { introSec: number; outroSec: number }) => void;
  onMarkWatched?: () => void;
  onToggleWatched?: () => void;
  onResolvedStream?: (m3u8Url: string | null) => void;
  onLiveTimeChange?: (currentTime: number, duration: number) => void;
  onProgress: (currentTime: number, duration: number) => void;
  onPrevEpisode?: () => void;
  onNextEpisode: () => void;
  onSwitchSourceSuggestion?: () => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function VideoPlayer({
  episode,
  sourceName,
  initialTime = 0,
  episodeSyncKey,
  hasPrevEpisode = false,
  hasNextEpisode,
  isWatched = false,
  introSec = 85,
  outroSec = 0,
  hlsAlternativeSourceName,
  onSwitchToHlsSource,
  onSaveSkipRule,
  onMarkWatched,
  onToggleWatched,
  onResolvedStream,
  onLiveTimeChange,
  onProgress,
  onPrevEpisode,
  onNextEpisode,
  onSwitchSourceSuggestion,
}: VideoPlayerProps) {
  const { prefs, updatePrefs, siteSettings } = useStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSavedRef = useRef<number>(0);
  const watchedMarkedRef = useRef<boolean>(false);
  const outroTriggeredRef = useRef<boolean>(false);

  // Refs prevent HLS re-initialization on progress/prefs updates while keeping exact live position across streams
  const initialTimeRef = useRef<number>(initialTime);
  const liveTimeRef = useRef<number>(initialTime);
  const lastInitialTimePropRef = useRef<number>(initialTime);
  const resumePromptRef = useRef<number | null>(null);
  const introSecRef = useRef<number>(introSec);
  const prefsRef = useRef(prefs);
  const onProgressRef = useRef(onProgress);
  const onLiveTimeChangeRef = useRef(onLiveTimeChange);
  const lastEpisodeSyncKeyRef = useRef<string | undefined>(episodeSyncKey);

  if (lastEpisodeSyncKeyRef.current !== episodeSyncKey) {
    lastEpisodeSyncKeyRef.current = episodeSyncKey;
    lastInitialTimePropRef.current = initialTime || 0;
    liveTimeRef.current = initialTime || 0;
  } else if (lastInitialTimePropRef.current !== (initialTime || 0)) {
    lastInitialTimePropRef.current = initialTime || 0;
    liveTimeRef.current = initialTime || 0;
  }

  initialTimeRef.current = initialTime;
  introSecRef.current = introSec;
  prefsRef.current = prefs;
  onProgressRef.current = onProgress;
  onLiveTimeChangeRef.current = onLiveTimeChange;

  const [mode, setMode] = useState<'hls' | 'embed'>('hls');
  const [embedSyncedSec, setEmbedSyncedSec] = useState<number>(() =>
    Math.max(0, Math.floor(liveTimeRef.current || 0))
  );
  const [editingEmbedTime, setEditingEmbedTime] = useState<boolean>(false);
  const [embedTimeDraft, setEmbedTimeDraft] = useState<string>('');
  const [embedTimeError, setEmbedTimeError] = useState<string | null>(null);
  const [segmentDelivery, setSegmentDelivery] = useState<
    'direct' | 'worker-proxy' | 'proxy-fallback' | 'proxy-forced'
  >(() => (prefs.forceProxySegments ? 'proxy-forced' : 'direct'));
  const [allowVercelProxyForEp, setAllowVercelProxyForEp] = useState<boolean>(false);
  const [zeroVercelEmbedActive, setZeroVercelEmbedActive] = useState<boolean>(false);
  const [resolvedM3u8, setResolvedM3u8] = useState<string | null>(null);
  const [resolvingStream, setResolvingStream] = useState<boolean>(false);
  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const pseudoFullscreenRef = useRef(false);
  pseudoFullscreenRef.current = pseudoFullscreen;
  const isFullscreen = isNativeFullscreen || pseudoFullscreen;
  const [resumePromptSec, setResumePromptSec] = useState<number | null>(() => {
    const s = resolveResumeSeconds(initialTime || 0);
    return s > 0 ? s : null;
  });
  resumePromptRef.current = resumePromptSec;
  const [embedHintBanner, setEmbedHintBanner] = useState<string | null>(null);
  const [skipBanner, setSkipBanner] = useState<{ fromTime: number; toTime: number } | null>(null);
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [autoNextReason, setAutoNextReason] = useState<'ended' | 'outro'>('ended');
  const [lightsOff, setLightsOff] = useState(false);

  const [showSkipBar, setShowSkipBar] = useState(false);
  const [draftIntroSec, setDraftIntroSec] = useState<number>(introSec);
  const [draftOutroSec, setDraftOutroSec] = useState<number>(outroSec);

  const subInputRef = useRef<HTMLInputElement>(null);
  const translatedLinesCacheRef = useRef<
    Map<
      string,
      {
        translatedTexts: string[];
        translatedCount: number;
        partial: boolean;
        provider: TranslateProvider;
        skipped: boolean;
      }
    >
  >(new Map());
  const [showSubBar, setShowSubBar] = useState(false);
  const [subName, setSubName] = useState<string>('');
  const [baseVtt, setBaseVtt] = useState<string>('');
  const [translatedLines, setTranslatedLines] = useState<string[] | null>(null);
  const [translateMeta, setTranslateMeta] = useState<{
    count: number;
    partial: boolean;
    provider: TranslateProvider;
    skipped: boolean;
  } | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [translatingSub, setTranslatingSub] = useState<boolean>(false);
  const [translateSubProgress, setTranslateSubProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [subOffsetSec, setSubOffsetSec] = useState<number>(0);
  const [subEnabled, setSubEnabled] = useState<boolean>(true);
  const [showSubStylePanel, setShowSubStylePanel] = useState<boolean>(false);
  const [vttBlobUrl, setVttBlobUrl] = useState<string | null>(null);
  const subtitleStyle = normalizeSubtitleStyle(prefs.subtitleStyle);
  const updateSubtitleStyle = (patch: Partial<SubtitleStylePrefs>) => {
    updatePrefs({
      subtitleStyle: normalizeSubtitleStyle({ ...subtitleStyle, ...patch }),
    });
  };

  const activeM3u8 = episode?.linkM3u8 || resolvedM3u8;
  const hasM3u8 = Boolean(activeM3u8);
  const hasEmbed = Boolean(episode?.linkEmbed);
  const externalWorkerSegmentBase = normalizeWorkerSegmentBase(siteSettings.segmentProxyUrl);
  const externalWorkerHlsBase = normalizeWorkerHlsBase(siteSettings.segmentProxyUrl);
  const externalWorkerSubtitleBase = normalizeWorkerSubtitleBase(siteSettings.segmentProxyUrl);
  const saveVercelNoProxy =
    (siteSettings.playbackStrategy ?? 'save-vercel') === 'save-vercel' &&
    !externalWorkerSegmentBase;

  useEffect(() => {
    setDraftIntroSec(introSec);
    setDraftOutroSec(outroSec);
  }, [introSec, outroSec]);

  useEffect(() => {
    setAllowVercelProxyForEp(false);
    setZeroVercelEmbedActive(false);
    setEditingEmbedTime(false);
    setEmbedTimeError(null);
  }, [episode?.slug, episode?.linkM3u8, episode?.linkEmbed, sourceName]);

  useEffect(() => {
    setEmbedSyncedSec(Math.max(0, Math.floor(liveTimeRef.current || 0)));
    const savedSec = resolveResumeSeconds(liveTimeRef.current || initialTime || 0);
    const promptVal = savedSec > 0 ? savedSec : null;
    resumePromptRef.current = promptVal;
    setResumePromptSec(promptVal);
    if (mode !== 'embed') {
      setEditingEmbedTime(false);
      setEmbedTimeError(null);
      setEmbedHintBanner(null);
    }
  }, [mode, episode?.slug, episode?.linkM3u8, episode?.linkEmbed, sourceName, episodeSyncKey, initialTime]);

  useEffect(() => {
    setErrorMsg(null);
    setAutoNextCountdown(null);
    setSkipBanner(null);
    watchedMarkedRef.current = false;
    outroTriggeredRef.current = false;

    if (episode?.linkM3u8) {
      setResolvedM3u8(null);
      setZeroVercelEmbedActive(false);
      setResolvingStream(false);
      onResolvedStream?.(episode.linkM3u8);
      setMode('hls');
      return;
    }

    setResolvedM3u8(null);
    onResolvedStream?.(null);

    if (episode?.linkEmbed && episode.linkEmbed.includes('streamvsmov')) {
      // Zero-Vercel Bandwidth mode without external Worker: skip /api/resolve-stream + /api/proxy/segment for CORS-blocked embed streams
      if (saveVercelNoProxy && !prefs.forceProxySegments && !allowVercelProxyForEp) {
        setResolvingStream(false);
        setZeroVercelEmbedActive(true);
        setMode('embed');
        return;
      }

      setZeroVercelEmbedActive(false);
      let cancelled = false;
      setResolvingStream(true);
      setMode('hls');

      fetch('/api/resolve-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ embedUrl: episode.linkEmbed }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          async (
            data: {
              m3u8Url?: string | null;
              subtitles?: { name: string; url: string; lang: string }[];
            } | null
          ) => {
            if (cancelled) return;
            if (data?.m3u8Url) {
              setResolvedM3u8(data.m3u8Url);
              setResolvingStream(false);
              onResolvedStream?.(data.m3u8Url);
              setMode('hls');

              const firstSub =
                data.subtitles?.find((s) => s.lang?.toLowerCase().includes('vie')) ||
                data.subtitles?.[0];
              if (firstSub?.url) {
                try {
                  const encodedSubUrl = encodeURIComponent(firstSub.url);
                  let subRes: Response | null = null;
                  if (externalWorkerSubtitleBase) {
                    subRes = await fetch(`${externalWorkerSubtitleBase}?url=${encodedSubUrl}`).catch(
                      () => null
                    );
                  }
                  if (!subRes || !subRes.ok) {
                    subRes = await fetch(`/api/proxy/subtitle?url=${encodedSubUrl}`);
                  }
                  if (!cancelled && subRes.ok) {
                    const vttText = await subRes.text();
                    setBaseVtt(vttText);
                    setSubName(`${sourceName} · ${firstSub.lang || 'Vietsub'}`);
                    setSubOffsetSec(0);
                    setSubEnabled(true);
                  }
                } catch {
                  // Ignore auto subtitle fetch errors
                }
              }
            } else {
              setMode('embed');
            }
          }
        )
        .catch(() => {
          if (!cancelled) setMode('embed');
        })
        .finally(() => {
          if (!cancelled) setResolvingStream(false);
        });

      return () => {
        cancelled = true;
      };
    }

    setResolvingStream(false);
    setZeroVercelEmbedActive(false);
    if (episode?.linkEmbed) {
      setMode('embed');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    episode?.slug,
    episode?.linkM3u8,
    episode?.linkEmbed,
    sourceName,
    saveVercelNoProxy,
    prefs.forceProxySegments,
    allowVercelProxyForEp,
  ]);

  // Flush live playback position when leaving/hiding tab so cross-source reloads never lose recent seconds
  useEffect(() => {
    const flushCurrentProgress = () => {
      if (resumePromptRef.current !== null) return;
      const video = videoRef.current;
      if (!video) return;
      const t = Number.isFinite(video.currentTime) ? video.currentTime : liveTimeRef.current;
      const d = Number.isFinite(video.duration) ? video.duration : 0;
      if (t > 3 && d > 0) {
        liveTimeRef.current = t;
        onLiveTimeChangeRef.current?.(t, d);
        onProgressRef.current(t, d);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushCurrentProgress();
    };
    window.addEventListener('pagehide', flushCurrentProgress);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushCurrentProgress);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Sync playbackRate / volume / muted imperatively without re-initializing hls.js
  useEffect(() => {
    const video = videoRef.current;
    if (!video || mode !== 'hls') return;
    if (video.playbackRate !== (prefs.playbackRate || 1)) {
      video.playbackRate = prefs.playbackRate || 1;
    }
    if (Math.abs(video.volume - (prefs.volume ?? 1)) > 0.01) {
      video.volume = prefs.volume ?? 1;
    }
    if (video.muted !== Boolean(prefs.muted)) {
      video.muted = Boolean(prefs.muted);
    }
  }, [mode, prefs.playbackRate, prefs.volume, prefs.muted]);

  // Sync HLS pre-buffer settings imperatively without re-initializing hls.js
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || mode !== 'hls') return;
    const cfg = computeHlsBufferConfig(prefs.bufferSeconds);
    hls.config.maxBufferLength = cfg.maxBufferLength;
    hls.config.maxBufferSize = cfg.maxBufferSize;
    hls.config.maxMaxBufferLength = cfg.maxMaxBufferLength;
  }, [mode, prefs.bufferSeconds]);

  useEffect(() => {
    if (resolvingStream || mode !== 'hls' || !activeM3u8) return;
    const video = videoRef.current;
    if (!video) return;

    setErrorMsg(null);
    setLevels([]);
    setCurrentLevel(-1);

    const useFullProxy = Boolean(prefs.forceProxySegments);
    const useServerSegmentProxyInManifest = useFullProxy && !externalWorkerSegmentBase;
    const stripFlag = prefs.stripAds ? '1' : '0';
    const vercelHlsSrc = `/api/proxy/hls?url=${encodeURIComponent(activeM3u8)}&stripAds=${stripFlag}&proxySegments=${
      useServerSegmentProxyInManifest ? '1' : '0'
    }`;
    const workerHlsSrc = externalWorkerHlsBase
      ? `${externalWorkerHlsBase}?url=${encodeURIComponent(activeM3u8)}&stripAds=${stripFlag}&proxySegments=0`
      : null;
    const streamSrc = prefs.proxyHls ? workerHlsSrc || vercelHlsSrc : activeM3u8;

    setSegmentDelivery(
      prefs.proxyHls && useFullProxy
        ? externalWorkerSegmentBase
          ? 'worker-proxy'
          : 'proxy-forced'
        : 'direct'
    );

    // Save-only: never auto-jump to saved timestamp; ask the user via prompt overlay instead
    const savedAtLoad = resolveResumeSeconds(liveTimeRef.current);
    const promptVal = savedAtLoad > 0 ? savedAtLoad : null;
    resumePromptRef.current = promptVal;
    setResumePromptSec(promptVal);

    let appliedSettings = false;
    const applyPlaybackSettings = () => {
      if (appliedSettings) return;
      appliedSettings = true;
      const intro = introSecRef.current;
      const currentPrefs = prefsRef.current;

      if (
        resumePromptRef.current === null &&
        liveTimeRef.current <= 3 &&
        currentPrefs.autoSkipIntro &&
        intro > 0 &&
        (!video.duration || intro < video.duration - 10)
      ) {
        const fromTime = video.currentTime || 0;
        video.currentTime = intro;
        liveTimeRef.current = intro;
        onLiveTimeChangeRef.current?.(intro, video.duration || 0);
        setSkipBanner({ fromTime, toTime: intro });
      }
      video.playbackRate = currentPrefs.playbackRate || 1;
      video.volume = currentPrefs.volume ?? 1;
      video.muted = Boolean(currentPrefs.muted);
    };

    if (Hls.isSupported()) {
      const effectiveSegmentProxyBase = externalWorkerSegmentBase || '/api/proxy/segment';
      const allowVercelOrWorkerFallback =
        Boolean(externalWorkerSegmentBase) ||
        !saveVercelNoProxy ||
        allowVercelProxyForEp ||
        !hasEmbed;

      const hlsLoader =
        prefs.proxyHls && (!useFullProxy || Boolean(externalWorkerSegmentBase))
          ? createSmartHlsLoaderClass(Hls.DefaultConfig.loader, {
              state: {
                useProxyFallback: useFullProxy && Boolean(externalWorkerSegmentBase),
              },
              segmentProxyBase: effectiveSegmentProxyBase,
              allowProxyFallback: allowVercelOrWorkerFallback,
              onFallbackToProxy: () =>
                setSegmentDelivery(
                  externalWorkerSegmentBase ? 'worker-proxy' : 'proxy-fallback'
                ),
              onDirectBlocked: () => {
                if (hasEmbed) {
                  setZeroVercelEmbedActive(true);
                  setMode('embed');
                }
              },
            })
          : undefined;
      const bufCfg = computeHlsBufferConfig(prefsRef.current.bufferSeconds);
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: bufCfg.maxBufferLength,
        maxBufferSize: bufCfg.maxBufferSize,
        maxMaxBufferLength: bufCfg.maxMaxBufferLength,
        ...(hlsLoader ? { loader: hlsLoader } : {}),
      });
      hlsRef.current = hls;

      hls.loadSource(streamSrc);
      hls.attachMedia(video);
      let fellBackFromWorkerHls = false;

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const parsedLevels = hls.levels.map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)}kbps`,
        }));
        setLevels(parsedLevels);
        const bestIdx = pickHighestHlsLevel(hls.levels);
        if (bestIdx >= 0 && parsedLevels.length > 1) {
          hls.startLevel = bestIdx;
          hls.currentLevel = bestIdx;
          setCurrentLevel(bestIdx);
        }
        applyPlaybackSettings();
        video.play().catch(() => {
          // Autoplay may be blocked by browser policy until user interacts
        });
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          if (
            data.type === Hls.ErrorTypes.NETWORK_ERROR &&
            prefs.proxyHls &&
            workerHlsSrc &&
            !fellBackFromWorkerHls &&
            (data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR ||
              data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT)
          ) {
            fellBackFromWorkerHls = true;
            hls.loadSource(vercelHlsSrc);
            return;
          }
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            setErrorMsg('Không tải được luồng HLS từ nguồn này.');
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setErrorMsg('Trình phát gặp lỗi khi giải mã video.');
          }
        }
      });

      return () => {
        if (
          resumePromptRef.current === null &&
          Number.isFinite(video.currentTime) &&
          video.currentTime > 3
        ) {
          liveTimeRef.current = video.currentTime;
          onLiveTimeChangeRef.current?.(video.currentTime, video.duration || 0);
          if (Number.isFinite(video.duration) && video.duration > 0) {
            onProgressRef.current(video.currentTime, video.duration);
          }
        }
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      let fellBackNative = false;
      let fellBackNativeWorkerHls = false;
      const nativeUseWorkerProxy =
        prefs.proxyHls && Boolean(externalWorkerSegmentBase);
      const nativeWorkerHlsUrl =
        nativeUseWorkerProxy && externalWorkerHlsBase
          ? `${externalWorkerHlsBase}?url=${encodeURIComponent(activeM3u8)}&stripAds=${stripFlag}&proxySegments=1`
          : null;
      const nativeVercelHlsUrl = `/api/proxy/hls?url=${encodeURIComponent(
        activeM3u8
      )}&stripAds=${stripFlag}&proxySegments=1`;
      if (nativeUseWorkerProxy) {
        setSegmentDelivery('worker-proxy');
        video.src = nativeWorkerHlsUrl || nativeVercelHlsUrl;
      } else {
        video.src = streamSrc;
      }
      const onLoaded = () => {
        applyPlaybackSettings();
        video.play().catch(() => {});
      };
      const onNativeError = () => {
        if (nativeWorkerHlsUrl && !fellBackNativeWorkerHls) {
          fellBackNativeWorkerHls = true;
          video.src = nativeVercelHlsUrl;
          return;
        }
        if (fellBackNative) return;
        fellBackNative = true;
        if (saveVercelNoProxy && !allowVercelProxyForEp && hasEmbed) {
          setZeroVercelEmbedActive(true);
          setMode('embed');
          return;
        }
        if (prefs.proxyHls && !nativeUseWorkerProxy && !useFullProxy) {
          setSegmentDelivery(
            externalWorkerSegmentBase ? 'worker-proxy' : 'proxy-fallback'
          );
          video.src = nativeVercelHlsUrl;
        }
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onNativeError);
      return () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onNativeError);
        if (
          resumePromptRef.current === null &&
          Number.isFinite(video.currentTime) &&
          video.currentTime > 3
        ) {
          liveTimeRef.current = video.currentTime;
          onLiveTimeChangeRef.current?.(video.currentTime, video.duration || 0);
          if (Number.isFinite(video.duration) && video.duration > 0) {
            onProgressRef.current(video.currentTime, video.duration);
          }
        }
      };
    }

    setErrorMsg('Trình duyệt không hỗ trợ phát HLS.');
  }, [
    resolvingStream,
    mode,
    activeM3u8,
    prefs.proxyHls,
    prefs.forceProxySegments,
    prefs.stripAds,
    externalWorkerSegmentBase,
    externalWorkerHlsBase,
    saveVercelNoProxy,
    allowVercelProxyForEp,
    hasEmbed,
  ]);

  const parsedBaseCues = useMemo(
    () => (baseVtt ? parseVttCues(baseVtt) : []),
    [baseVtt]
  );

  // Format single-language or bilingual VTT instantly without re-querying any translation API
  const translatedVtt = useMemo(() => {
    if (!baseVtt || !translatedLines || parsedBaseCues.length === 0) return '';
    return buildVttFromTranslatedLines(
      parsedBaseCues,
      translatedLines,
      Boolean(prefs.bilingualSub)
    );
  }, [baseVtt, parsedBaseCues, translatedLines, prefs.bilingualSub]);

  const translateSubStatus = useMemo(() => {
    if (!baseVtt) return null;
    if (prefs.autoTranslateSub === false) return 'Đang tắt Google Dịch';
    if (translatingSub) return 'Đang dịch phụ đề trực tiếp bằng Google Dịch...';
    if (translateError) return `Lỗi Google Dịch: ${translateError}`;
    if (!translateMeta) return null;
    if (translateMeta.skipped) return 'Phụ đề gốc đã là Tiếng Việt';
    const providerLabel =
      translateMeta.provider === 'mymemory' ? 'Dịch dự phòng' : 'Google Dịch';
    const langTag = `${prefs.translateSubTarget === 'en' ? 'EN' : 'VI'}${
      prefs.bilingualSub ? ' · Song ngữ' : ''
    }`;
    const vercelTag =
      translateMeta.provider === 'google-proxy' ? 'qua máy chủ' : '0 B Vercel';
    if (translateMeta.partial) {
      return `${providerLabel} (${langTag}): đã dịch ${translateMeta.count} câu (tạm dừng do giới hạn · ${vercelTag})`;
    }
    return `${providerLabel} (${langTag}): ${translateMeta.count} câu (${vercelTag})`;
  }, [
    baseVtt,
    prefs.autoTranslateSub,
    prefs.translateSubTarget,
    prefs.bilingualSub,
    translatingSub,
    translateError,
    translateMeta,
  ]);

  // Live auto-translate subtitle track cleanly with cache + 3-tier resilient fallback
  useEffect(() => {
    const enabled = prefs.autoTranslateSub !== false;
    if (!baseVtt || !enabled) {
      setTranslatedLines(null);
      setTranslateMeta(null);
      setTranslateError(null);
      setTranslatingSub(false);
      setTranslateSubProgress(null);
      return;
    }

    const targetLang = prefs.translateSubTarget === 'en' ? 'en' : 'vi';
    const cacheKey = `${baseVtt.length}:${baseVtt.slice(0, 80)}:${baseVtt.slice(
      -80
    )}::${targetLang}`;
    const cached = translatedLinesCacheRef.current.get(cacheKey);
    if (cached) {
      setTranslateError(null);
      setTranslatingSub(false);
      setTranslateSubProgress(null);
      setTranslatedLines(cached.skipped ? null : cached.translatedTexts);
      setTranslateMeta({
        count: cached.translatedCount,
        partial: cached.partial,
        provider: cached.provider,
        skipped: cached.skipped,
      });
      return;
    }

    const controller = new AbortController();
    setTranslatingSub(true);
    setTranslateError(null);
    setTranslateSubProgress(null);
    setTranslateMeta(null);

    translateVttWithGoogle(baseVtt, {
      targetLang,
      bilingual: false,
      force: targetLang !== 'vi',
      signal: controller.signal,
      onProgress: (done, total) => {
        if (!controller.signal.aborted) {
          setTranslateSubProgress({ done, total });
        }
      },
      onPartialVtt: (_partialVtt, done, total, partialTexts, provider) => {
        if (!controller.signal.aborted && partialTexts) {
          setTranslatedLines(partialTexts);
          setTranslateSubProgress({ done, total });
          if (provider) {
            setTranslateMeta({
              count: done,
              partial: true,
              provider,
              skipped: false,
            });
          }
        }
      },
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        translatedLinesCacheRef.current.set(cacheKey, {
          translatedTexts: result.translatedTexts,
          translatedCount: result.translatedCount,
          partial: result.partial,
          provider: result.provider,
          skipped: result.skippedAlreadyTarget,
        });
        if (result.skippedAlreadyTarget) {
          setTranslatedLines(null);
          setTranslateMeta({
            count: 0,
            partial: false,
            provider: result.provider,
            skipped: true,
          });
        } else {
          setTranslatedLines(result.translatedTexts);
          setTranslateMeta({
            count: result.translatedCount,
            partial: result.partial,
            provider: result.provider,
            skipped: false,
          });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || (err as Error)?.name === 'AbortError') return;
        setTranslatedLines(null);
        setTranslateMeta(null);
        setTranslateError(
          err instanceof Error ? err.message : 'Không dịch được phụ đề'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setTranslatingSub(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [baseVtt, prefs.autoTranslateSub, prefs.translateSubTarget]);

  // Rebuild shifted VTT blob URL whenever baseVtt / translatedVtt / offset changes
  useEffect(() => {
    const effectiveVtt =
      prefs.autoTranslateSub !== false && translatedVtt ? translatedVtt : baseVtt;
    if (!effectiveVtt) {
      setVttBlobUrl(null);
      return;
    }
    const shifted = shiftVttTimestamps(effectiveVtt, subOffsetSec);
    const blob = new Blob([shifted], { type: 'text/vtt;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setVttBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [baseVtt, translatedVtt, prefs.autoTranslateSub, subOffsetSec]);

  // Sync HTML5 video textTracks mode with subEnabled toggle
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks || video.textTracks.length === 0) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = subEnabled ? 'showing' : 'hidden';
    }
  }, [subEnabled, vttBlobUrl]);

  const handleSubtitleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const vtt = srtToVtt(text);
      setBaseVtt(vtt);
      setSubName(file.name);
      setSubOffsetSec(0);
      setSubEnabled(true);
      setShowSubBar(true);
    } finally {
      e.target.value = '';
    }
  };

  // Auto-hide embed hint & skip toasts after 6s
  useEffect(() => {
    if (!embedHintBanner) return;
    const t = setTimeout(() => setEmbedHintBanner(null), 6000);
    return () => clearTimeout(t);
  }, [embedHintBanner]);

  useEffect(() => {
    if (!skipBanner) return;
    const t = setTimeout(() => setSkipBanner(null), 6000);
    return () => clearTimeout(t);
  }, [skipBanner]);

  const handleContinueFromSaved = () => {
    const target = resumePromptSec;
    if (!target || target <= 0) return;
    resumePromptRef.current = null;
    setResumePromptSec(null);
    liveTimeRef.current = target;
    setEmbedSyncedSec(Math.floor(target));

    if (mode === 'hls' && videoRef.current) {
      const video = videoRef.current;
      video.currentTime = target;
      video.play().catch(() => {});
      onLiveTimeChangeRef.current?.(
        target,
        Number.isFinite(video.duration) ? video.duration : 0
      );
      if (Number.isFinite(video.duration) && video.duration > 0) {
        onProgressRef.current(target, video.duration);
      }
      return;
    }

    onLiveTimeChangeRef.current?.(target, 0);
    setEmbedHintBanner(
      `Kéo thanh tua trong khung Embed tới ${formatClock(target)} để xem tiếp.`
    );
  };

  const handleRestartFromBeginning = () => {
    resumePromptRef.current = null;
    setResumePromptSec(null);
    setEmbedHintBanner(null);
    liveTimeRef.current = 0;
    setEmbedSyncedSec(0);
    const video = videoRef.current;
    if (mode === 'hls' && video) {
      video.currentTime = 0;
      video.play().catch(() => {});
    }
    const dur = video && Number.isFinite(video.duration) ? video.duration : 0;
    onLiveTimeChangeRef.current?.(0, dur);
    onProgressRef.current(0, dur);
  };

  const handleSkipIntroNow = () => {
    const video = videoRef.current;
    if (!video || introSec <= 0) return;
    const fromTime = video.currentTime || 0;
    const rawTarget = fromTime < introSec ? introSec : fromTime + introSec;
    const maxTime = video.duration ? Math.max(0, video.duration - 2) : rawTarget;
    const targetTime = Math.min(rawTarget, maxTime);
    video.currentTime = targetTime;
    setSkipBanner({ fromTime, toTime: targetTime });
  };

  // Countdown for auto-next episode
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      setAutoNextCountdown(null);
      onNextEpisode();
      return;
    }
    const t = setTimeout(() => setAutoNextCountdown((v) => (v !== null ? v - 1 : null)), 1000);
    return () => clearTimeout(t);
  }, [autoNextCountdown, onNextEpisode]);

  // Keyboard shortcuts when watching HLS
  useEffect(() => {
    if (mode !== 'hls') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const video = videoRef.current;
      if (!video) return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          if (video.paused) video.play().catch(() => {});
          else video.pause();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          video.currentTime = Math.max(0, video.currentTime - 10);
          break;
        case 'ArrowRight':
          e.preventDefault();
          video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10);
          break;
        case 'm':
        case 'M':
          video.muted = !video.muted;
          updatePrefs({ muted: video.muted });
          break;
        case 'f':
        case 'F':
          void handleToggleFullscreen();
          break;
        case 's':
        case 'S':
          if (introSec > 0) {
            e.preventDefault();
            const fromTime = video.currentTime || 0;
            const rawTarget = fromTime < introSec ? introSec : fromTime + introSec;
            const maxTime = video.duration ? Math.max(0, video.duration - 2) : rawTarget;
            const targetTime = Math.min(rawTarget, maxTime);
            video.currentTime = targetTime;
            setSkipBanner({ fromTime, toTime: targetTime });
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, updatePrefs, introSec]);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;

    // Do not overwrite saved watch position with early 00:0x ticks while user hasn't chosen Continue / Restart
    if (resumePromptRef.current !== null) {
      return;
    }
    if (Number.isFinite(video.currentTime)) {
      liveTimeRef.current = video.currentTime;
      onLiveTimeChangeRef.current?.(
        video.currentTime,
        Number.isFinite(video.duration) ? video.duration : 0
      );
    }
    if (!video.duration) return;

    if (!watchedMarkedRef.current && video.currentTime / video.duration >= 0.85) {
      watchedMarkedRef.current = true;
      onMarkWatched?.();
    }

    if (
      hasNextEpisode &&
      prefs.autoNext &&
      !outroTriggeredRef.current &&
      shouldTriggerOutroSkip(video.currentTime, video.duration, outroSec)
    ) {
      outroTriggeredRef.current = true;
      setAutoNextReason('outro');
      setAutoNextCountdown(5);
    }

    const now = Date.now();
    if (now - lastSavedRef.current >= 4500) {
      lastSavedRef.current = now;
      onProgress(video.currentTime, video.duration);
    }
  };

  const handlePauseOrSeek = () => {
    const video = videoRef.current;
    if (!video) return;
    if (resumePromptRef.current !== null) {
      // If user explicitly scrubs to a meaningful spot (>10s), treat that as answering the prompt
      if (Number.isFinite(video.currentTime) && video.currentTime > 10) {
        resumePromptRef.current = null;
        setResumePromptSec(null);
      } else {
        return;
      }
    }
    if (Number.isFinite(video.currentTime)) {
      liveTimeRef.current = video.currentTime;
      onLiveTimeChangeRef.current?.(
        video.currentTime,
        Number.isFinite(video.duration) ? video.duration : 0
      );
    }
    if (!video.duration) return;
    lastSavedRef.current = Date.now();
    onProgress(video.currentTime, video.duration);
  };

  const handleEnded = () => {
    const video = videoRef.current;
    if (video && video.duration) {
      if (!watchedMarkedRef.current) {
        watchedMarkedRef.current = true;
        onMarkWatched?.();
      }
      onProgress(video.duration, video.duration);
    }
    if (hasNextEpisode && prefs.autoNext) {
      setAutoNextReason('ended');
      setAutoNextCountdown(5);
    }
  };

  const applyManualEmbedTime = (nextSec: number) => {
    const cleanSec = Math.max(0, Math.floor(nextSec));
    resumePromptRef.current = null;
    setResumePromptSec(null);
    liveTimeRef.current = cleanSec;
    setEmbedSyncedSec(cleanSec);
    setEditingEmbedTime(false);
    setEmbedTimeError(null);
    onLiveTimeChangeRef.current?.(cleanSec, 0);
    onProgressRef.current(cleanSec, 0);
  };

  const handleSubmitManualEmbedTime = () => {
    const parsed = parseClockToSeconds(embedTimeDraft);
    if (parsed === null) {
      setEmbedTimeError('Nhập dạng mm:ss, h:mm:ss (vd 18:45) hoặc 25p');
      return;
    }
    applyManualEmbedTime(parsed);
  };

  const handleLevelChange = (levelIdx: number) => {
    setCurrentLevel(levelIdx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIdx;
    }
  };

  const handlePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP unsupported errors
    }
  };

  useEffect(() => {
    const syncFullscreenState = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = document.fullscreenElement || doc.webkitFullscreenElement || null;
      const active = Boolean(fsEl);
      setIsNativeFullscreen(active);
      if (active) setPseudoFullscreen(false);
    };
    syncFullscreenState();
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
    };
  }, []);

  useEffect(() => {
    if (!pseudoFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPseudoFullscreen(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onEscape);
    };
  }, [pseudoFullscreen]);

  const handleToggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const fsEl = document.fullscreenElement || doc.webkitFullscreenElement || null;
    if (fsEl || pseudoFullscreenRef.current) {
      setPseudoFullscreen(false);
      if (fsEl) {
        const exitCall = document.exitFullscreen
          ? document.exitFullscreen()
          : doc.webkitExitFullscreen?.();
        void Promise.resolve(exitCall).catch(() => {});
      }
      return;
    }

    const el = containerRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    const reqCall = el?.requestFullscreen
      ? el.requestFullscreen()
      : el?.webkitRequestFullscreen?.();
    if (reqCall !== undefined) {
      const safeReq = Promise.resolve(reqCall).catch(() => {});
      await Promise.race([
        safeReq,
        new Promise<void>((resolve) => setTimeout(resolve, 250)),
      ]);
    }

    const activeAfter = Boolean(
      document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement
    );
    if (!activeAfter) {
      setPseudoFullscreen(true);
    }
  };

  if (!episode) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-2xl border border-cinema-border bg-cinema-surface text-sm text-cinema-muted">
        Chưa có tập phim nào từ server này.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {lightsOff && (
        <div
          onClick={() => setLightsOff(false)}
          className="fixed inset-0 z-30 bg-black/90 transition-opacity"
        />
      )}

      <div
        ref={containerRef}
        data-fullscreen-active={isFullscreen ? 'true' : 'false'}
        className={`relative overflow-hidden border border-cinema-border bg-black shadow-2xl ${
          pseudoFullscreen
            ? 'fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center rounded-none border-0'
            : isNativeFullscreen
              ? 'flex h-full w-full items-center justify-center rounded-none border-0'
              : 'rounded-2xl'
        } ${lightsOff && !pseudoFullscreen ? 'z-40' : ''}`}
      >
        <div className={`relative w-full ${isFullscreen ? 'h-full' : 'aspect-video'}`}>
          {isFullscreen && (
            <button
              type="button"
              data-exit-fullscreen-btn="true"
              onClick={() => {
                void handleToggleFullscreen();
              }}
              aria-label="Thu nhỏ"
              className="absolute right-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition-colors hover:border-cinema-gold hover:bg-black/90 hover:text-cinema-gold"
            >
              <Minimize className="h-3.5 w-3.5" />
              <span>Thu nhỏ</span>
            </button>
          )}
          {resolvingStream ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-black text-xs text-cinema-muted">
              <Loader2 className="h-7 w-7 animate-spin text-cinema-gold" />
              <span>Đang tách luồng HLS sạch quảng cáo từ {sourceName}...</span>
            </div>
          ) : mode === 'hls' && activeM3u8 ? (
            <video
              ref={videoRef}
              controls
              playsInline
              style={buildSubtitleCueCssVars(subtitleStyle) as React.CSSProperties}
              onTimeUpdate={handleTimeUpdate}
              onPause={handlePauseOrSeek}
              onSeeked={handlePauseOrSeek}
              onEnded={handleEnded}
              className="h-full w-full bg-black"
            >
              {vttBlobUrl && (
                <track
                  key={vttBlobUrl}
                  kind="subtitles"
                  label={subName || 'Phụ đề ngoài'}
                  srcLang="vi"
                  src={vttBlobUrl}
                  default
                />
              )}
            </video>
          ) : episode.linkEmbed ? (
            <iframe
              key={`${episode.linkEmbed}-${prefs.sandboxEmbed}`}
              src={episode.linkEmbed}
              allowFullScreen
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              referrerPolicy="origin"
              sandbox={
                prefs.sandboxEmbed
                  ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
                  : undefined
              }
              className="h-full w-full border-0 bg-black"
              title={`Phát ${episode.name}`}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-cinema-muted">
              Tập này không có link phát hợp lệ.
            </div>
          )}

          {resumePromptSec !== null && (
            <div
              data-resume-prompt="true"
              className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-cinema-gold/50 bg-cinema-bg/95 px-3.5 py-2.5 text-xs text-cinema-text shadow-xl backdrop-blur-md"
            >
              <span>
                Đã xem tới{' '}
                <strong className="font-mono text-cinema-gold">
                  {formatClock(resumePromptSec)}
                </strong>
              </span>
              <button
                type="button"
                data-resume-continue-btn="true"
                onClick={handleContinueFromSaved}
                className="inline-flex items-center gap-1 rounded-lg bg-cinema-gold px-2.5 py-1 text-[11px] font-bold text-cinema-bg hover:bg-cinema-goldHover transition-colors"
              >
                Tiếp tục ({formatClock(resumePromptSec)})
              </button>
              <button
                type="button"
                data-resume-restart-btn="true"
                onClick={handleRestartFromBeginning}
                className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-elevated px-2.5 py-1 text-[11px] font-medium text-cinema-text hover:border-cinema-gold hover:text-cinema-gold transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Xem từ đầu
              </button>
              <button
                type="button"
                aria-label="Đóng thông báo xem tiếp"
                onClick={() => {
                  resumePromptRef.current = null;
                  setResumePromptSec(null);
                }}
                className="ml-0.5 rounded p-0.5 text-cinema-muted hover:text-cinema-text"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {embedHintBanner && (
            <div className="absolute left-3 top-3 z-20 flex items-center gap-2 rounded-xl border border-cinema-gold/40 bg-cinema-bg/95 px-3.5 py-2 text-xs text-cinema-gold shadow-lg backdrop-blur-md">
              <span>{embedHintBanner}</span>
            </div>
          )}

          {skipBanner && (
            <div className="absolute left-3 bottom-14 z-20 flex items-center gap-3 rounded-xl border border-cinema-gold/40 bg-cinema-bg/90 px-3 py-2 text-xs text-cinema-text shadow-lg backdrop-blur-md">
              <span>
                Đã nhảy qua Intro →{' '}
                <strong className="font-mono text-cinema-gold">{formatClock(skipBanner.toTime)}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) videoRef.current.currentTime = skipBanner.fromTime;
                  setSkipBanner(null);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-cinema-elevated px-2 py-1 text-[11px] font-medium text-cinema-text hover:text-cinema-gold"
              >
                <RotateCcw className="h-3 w-3" />
                Hoàn tác
              </button>
            </div>
          )}

          {autoNextCountdown !== null && (
            <div className="absolute bottom-14 right-4 z-20 flex items-center gap-3 rounded-xl border border-cinema-gold/50 bg-cinema-bg/95 px-4 py-2.5 text-xs shadow-xl backdrop-blur-md">
              <span>
                {autoNextReason === 'outro' ? 'Sắp vào Outro — tập tiếp sau ' : 'Tập tiếp theo sau '}
                <strong className="font-mono text-cinema-gold">{autoNextCountdown}s</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAutoNextCountdown(null);
                  onNextEpisode();
                }}
                className="rounded-lg bg-cinema-gold px-2.5 py-1 font-bold text-cinema-bg"
              >
                Chuyển ngay
              </button>
              <button
                type="button"
                onClick={() => setAutoNextCountdown(null)}
                className="text-cinema-muted hover:text-cinema-text"
              >
                Hủy
              </button>
            </div>
          )}

          {errorMsg && mode === 'hls' && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-cinema-bg/95 p-6 text-center">
              <AlertTriangle className="h-10 w-10 text-cinema-crimson" />
              <p className="text-sm font-medium text-cinema-text">{errorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hasEmbed && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setMode('embed');
                    }}
                    className="rounded-xl bg-cinema-gold px-4 py-2 text-xs font-bold text-cinema-bg"
                  >
                    Chuyển sang Embed sạch
                  </button>
                )}
                {onSwitchSourceSuggestion && (
                  <button
                    type="button"
                    onClick={onSwitchSourceSuggestion}
                    className="rounded-xl border border-cinema-border bg-cinema-surface px-4 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold"
                  >
                    Đổi server khác
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Player Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cinema-border bg-cinema-surface px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-cinema-text">
            {sourceName} · {episode.name}
          </span>

          {hasM3u8 && hasEmbed && (
            <div className="inline-flex rounded-lg border border-cinema-border bg-cinema-bg p-0.5">
              <button
                type="button"
                onClick={() => setMode('hls')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  mode === 'hls'
                    ? 'bg-cinema-gold text-cinema-bg'
                    : 'text-cinema-muted hover:text-cinema-text'
                }`}
              >
                HLS Trực tiếp
              </button>
              <button
                type="button"
                onClick={() => setMode('embed')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  mode === 'embed'
                    ? 'bg-cinema-gold text-cinema-bg'
                    : 'text-cinema-muted hover:text-cinema-text'
                }`}
              >
                Embed
              </button>
            </div>
          )}

          {mode === 'hls' && (
            <>
              <button
                type="button"
                onClick={() => updatePrefs({ stripAds: !prefs.stripAds })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                  prefs.stripAds
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-cinema-border text-cinema-muted'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Lọc QC HLS
              </button>

              <button
                type="button"
                data-hls-delivery={segmentDelivery}
                onClick={() =>
                  updatePrefs({
                    proxyHls: true,
                    forceProxySegments: !prefs.forceProxySegments,
                  })
                }
                title={
                  segmentDelivery === 'worker-proxy'
                    ? 'Đang tải phân đoạn video qua Cloudflare Worker ngoài (0 MB Fast Origin Transfer trên Vercel).'
                    : segmentDelivery === 'proxy-forced'
                      ? 'Đang ép toàn bộ video đi qua Vercel Proxy. Bấm để chuyển sang tải trực tiếp tiết kiệm băng thông.'
                      : segmentDelivery === 'proxy-fallback'
                        ? 'Nguồn này chặn tải trực tiếp nên đã tự động chuyển sang Vercel Proxy. Bấm để ép Proxy cố định.'
                        : 'Chỉ lọc quảng cáo .m3u8 qua server; video tải thẳng từ CDN gốc để đạt 0 MB Fast Origin Transfer trên Vercel.'
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium transition-colors ${
                  segmentDelivery === 'direct' || segmentDelivery === 'worker-proxy'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-cinema-gold/40 bg-cinema-gold/10 text-cinema-gold'
                }`}
              >
                <RefreshCw className="h-3 w-3" />
                {segmentDelivery === 'worker-proxy'
                  ? 'Worker · 0 MB Vercel'
                  : segmentDelivery === 'proxy-forced'
                    ? 'Ép Proxy Vercel'
                    : segmentDelivery === 'proxy-fallback'
                      ? 'Proxy Vercel tự động'
                      : 'Trực tiếp · 0 MB Vercel'}
              </button>

              <button
                type="button"
                onClick={() => setShowSubBar((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                  baseVtt || showSubBar
                    ? 'border-cinema-gold/60 bg-cinema-gold/15 text-cinema-gold'
                    : 'border-cinema-border text-cinema-muted hover:text-cinema-text'
                }`}
              >
                <Subtitles className="h-3.5 w-3.5" />
                Phụ đề
              </button>

              <button
                type="button"
                data-google-translate-btn="true"
                onClick={() =>
                  updatePrefs({ autoTranslateSub: prefs.autoTranslateSub === false })
                }
                title="Google tự động dịch trực tiếp phụ đề nước ngoài sang Tiếng Việt/English trên trình duyệt (0 B qua Vercel)."
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium transition-colors ${
                  prefs.autoTranslateSub !== false
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-cinema-border text-cinema-muted hover:text-cinema-text'
                }`}
              >
                {translatingSub ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span>
                  {translatingSub && translateSubProgress?.total
                    ? `Đang dịch ${Math.round(
                        (translateSubProgress.done / translateSubProgress.total) * 100
                      )}%`
                    : 'Google Dịch'}
                </span>
              </button>

              {introSec > 0 && (
                <button
                  type="button"
                  onClick={handleSkipIntroNow}
                  title="Phím tắt S"
                  className="inline-flex items-center gap-1 rounded-lg border border-cinema-gold/50 bg-cinema-gold/10 px-2.5 py-1 font-semibold text-cinema-gold hover:bg-cinema-gold hover:text-cinema-bg transition-colors"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>Bỏ qua Intro (+{introSec}s)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSkipBar((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                  showSkipBar || prefs.autoSkipIntro || outroSec > 0
                    ? 'border-cinema-gold/60 bg-cinema-gold/15 text-cinema-gold'
                    : 'border-cinema-border text-cinema-muted hover:text-cinema-text'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Intro / Outro</span>
              </button>
            </>
          )}

          {mode === 'embed' && (
            <>
              <button
                type="button"
                onClick={() => updatePrefs({ sandboxEmbed: !prefs.sandboxEmbed })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                  prefs.sandboxEmbed
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-cinema-crimson/40 bg-cinema-crimson/10 text-cinema-crimson'
                }`}
                title="Bật để chặn hoàn toàn popup quảng cáo trong iframe; tắt nếu player yêu cầu mở toàn quyền"
              >
                <Shield className="h-3.5 w-3.5" />
                {prefs.sandboxEmbed ? 'Đang chặn popup iframe' : 'Iframe mở rộng'}
              </button>

              <button
                type="button"
                data-embed-time-btn="true"
                data-embed-resume-time={Math.floor(embedSyncedSec)}
                onClick={() => {
                  const baseSec = Math.max(0, Math.floor(liveTimeRef.current || embedSyncedSec));
                  setEmbedTimeDraft(formatClock(baseSec));
                  setEmbedTimeError(null);
                  setEditingEmbedTime((v) => !v);
                }}
                title="Player Embed chặn tự đọc thời gian phát. Bấm để cập nhật mốc đang xem (đồng bộ sang lịch sử & HLS)."
                className="inline-flex items-center gap-1.5 rounded-lg border border-cinema-gold/40 bg-cinema-gold/10 px-2.5 py-1 font-mono text-cinema-gold hover:bg-cinema-gold/20 transition-colors"
              >
                <span>Mốc đang xem: {formatClock(embedSyncedSec)}</span>
                <span className="font-sans text-[10px] opacity-80">✎ Sửa</span>
              </button>

              {zeroVercelEmbedActive && (
                <>
                  <span
                    data-zero-vercel-embed="true"
                    title="Đang phát Embed sạch để không tốn 10 GB Fast Origin Transfer của Vercel."
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-400"
                  >
                    0 MB Vercel · Embed sạch
                  </span>
                  {episode.linkEmbed?.includes('streamvsmov') && (
                    <button
                      type="button"
                      onClick={() => setAllowVercelProxyForEp(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cinema-gold/40 bg-cinema-gold/10 px-2.5 py-1 font-medium text-cinema-gold hover:bg-cinema-gold hover:text-cinema-bg transition-colors"
                      title="Chuyển tập này sang HLS sạch QC + tua Intro/Outro (sẽ dùng Vercel Proxy nếu chưa gắn Cloudflare Worker)."
                    >
                      <RefreshCw className="h-3 w-3" />
                      Bật HLS (Proxy)
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'hls' && levels.length > 1 && (
            <select
              value={currentLevel}
              onChange={(e) => handleLevelChange(Number(e.target.value))}
              aria-label="Chất lượng video"
              className="rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text focus:outline-none"
            >
              <option value={-1}>Tự động</option>
              {levels.map((l) => (
                <option key={l.index} value={l.index}>
                  {l.label}
                </option>
              ))}
            </select>
          )}

          {mode === 'hls' && levels.length === 1 && (
            <span className="rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-gold">
              {levels[0].label}
            </span>
          )}

          {mode === 'hls' && (
            <select
              value={prefs.playbackRate}
              onChange={(e) => {
                const rate = Number(e.target.value);
                updatePrefs({ playbackRate: rate });
                if (videoRef.current) videoRef.current.playbackRate = rate;
              }}
              aria-label="Tốc độ phát"
              className="rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text focus:outline-none"
            >
              {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>
          )}

          {mode === 'hls' && (
            <select
              data-buffer-select="true"
              value={normalizeBufferSeconds(prefs.bufferSeconds)}
              onChange={(e) =>
                updatePrefs({
                  bufferSeconds: normalizeBufferSeconds(Number(e.target.value)),
                })
              }
              aria-label="Số giây tải trước"
              title="Số giây phim được tải trước vào bộ nhớ đệm để tránh giật lag"
              className="rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text focus:outline-none"
            >
              {BUFFER_SECONDS_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  Đệm {sec}s
                </option>
              ))}
            </select>
          )}

          {mode === 'hls' && (
            <button
              type="button"
              onClick={() => {
                const nextMuted = !prefs.muted;
                updatePrefs({ muted: nextMuted });
                if (videoRef.current) videoRef.current.muted = nextMuted;
              }}
              aria-label="Tắt/Bật tiếng"
              className="rounded-lg border border-cinema-border bg-cinema-bg p-1.5 text-cinema-muted hover:text-cinema-text"
            >
              {prefs.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          )}

          {mode === 'hls' && (
            <button
              type="button"
              onClick={handlePiP}
              aria-label="Picture in Picture"
              className="rounded-lg border border-cinema-border bg-cinema-bg p-1.5 text-cinema-muted hover:text-cinema-text"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
            </button>
          )}

          {hasPrevEpisode && onPrevEpisode && (
            <button
              type="button"
              onClick={onPrevEpisode}
              className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-cinema-text hover:border-cinema-gold"
            >
              <Rewind className="h-3.5 w-3.5 text-cinema-gold" />
              <span>Tập trước</span>
            </button>
          )}

          {hasNextEpisode && (
            <button
              type="button"
              onClick={onNextEpisode}
              className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-cinema-text hover:border-cinema-gold"
            >
              <FastForward className="h-3.5 w-3.5 text-cinema-gold" />
              <span>Tập tiếp</span>
            </button>
          )}

          {onToggleWatched && (
            <button
              type="button"
              onClick={onToggleWatched}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                isWatched
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-cinema-border bg-cinema-bg text-cinema-muted hover:text-cinema-text'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isWatched ? 'Đã xem' : 'Đánh dấu xem'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setLightsOff((v) => !v)}
            className={`rounded-lg border px-2.5 py-1 ${
              lightsOff
                ? 'border-cinema-gold bg-cinema-gold text-cinema-bg font-semibold'
                : 'border-cinema-border bg-cinema-bg text-cinema-muted hover:text-cinema-text'
            }`}
          >
            {lightsOff ? 'Bật đèn' : 'Tắt đèn'}
          </button>

          <button
            type="button"
            data-fullscreen-toggle-btn="true"
            onClick={() => {
              void handleToggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
              isFullscreen
                ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
                : 'border-cinema-border bg-cinema-bg text-cinema-muted hover:text-cinema-text'
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize className="h-3.5 w-3.5" />
                <span>Thu nhỏ</span>
              </>
            ) : (
              <Maximize className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Inline Manual Embed Timestamp Editor */}
      {mode === 'embed' && editingEmbedTime && (
        <div
          data-embed-time-editor="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cinema-gold/40 bg-cinema-surface px-3.5 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-cinema-text">
              Đồng bộ mốc Embed sang HLS &amp; lịch sử:
            </span>
            <input
              type="text"
              data-embed-time-input="true"
              value={embedTimeDraft}
              onChange={(e) => {
                setEmbedTimeDraft(e.target.value);
                if (embedTimeError) setEmbedTimeError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmitManualEmbedTime();
                } else if (e.key === 'Escape') {
                  setEditingEmbedTime(false);
                  setEmbedTimeError(null);
                }
              }}
              placeholder="mm:ss hoặc h:mm:ss"
              className="w-28 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 font-mono text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSubmitManualEmbedTime}
              className="rounded-lg bg-cinema-gold px-3 py-1 font-bold text-cinema-bg hover:bg-cinema-goldHover"
            >
              Lưu mốc
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingEmbedTime(false);
                setEmbedTimeError(null);
              }}
              className="rounded-lg border border-cinema-border px-2.5 py-1 text-cinema-muted hover:text-cinema-text"
            >
              Hủy
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: '-1p', delta: -60 },
              { label: '+1p', delta: 60 },
              { label: '+5p', delta: 300 },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => applyManualEmbedTime((liveTimeRef.current || 0) + item.delta)}
                className="rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-[11px] text-cinema-text hover:border-cinema-gold hover:text-cinema-gold"
              >
                {item.label}
              </button>
            ))}
          </div>

          {embedTimeError && (
            <p className="w-full text-[11px] text-cinema-crimson">{embedTimeError}</p>
          )}
        </div>
      )}

      {/* Embed Limitations Notice + 1-Click Switch to Ad-Free HLS Source */}
      {mode === 'embed' && !resolvingStream && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cinema-border/80 bg-cinema-surface/70 px-3.5 py-2.5 text-xs">
          <p className="text-cinema-muted">
            <strong className="text-cinema-text">{sourceName}</strong> đang dùng trình phát Embed bên thứ ba (có thể có quảng cáo hoặc không hỗ trợ tua Intro/Outro và chọn chất lượng từ app).
          </p>
          {hlsAlternativeSourceName && onSwitchToHlsSource && (
            <button
              type="button"
              onClick={onSwitchToHlsSource}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cinema-gold px-3 py-1.5 font-bold text-cinema-bg hover:bg-cinema-goldHover shrink-0"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Chuyển sang {hlsAlternativeSourceName} (HLS sạch QC + đủ trợ năng)</span>
            </button>
          )}
        </div>
      )}

      {/* External Subtitle Bar (.srt / .vtt) */}
      {mode === 'hls' && showSubBar && (
        <div className="space-y-3 rounded-xl border border-cinema-border bg-cinema-surface px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={subInputRef}
                type="file"
                accept=".srt,.vtt,text/vtt,application/x-subrip"
                onChange={handleSubtitleFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cinema-gold px-3 py-1.5 font-bold text-cinema-bg hover:bg-cinema-goldHover"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Nạp .srt / .vtt</span>
              </button>

              <button
                type="button"
                data-subtitle-style-toggle="true"
                onClick={() => setShowSubStylePanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium ${
                  showSubStylePanel
                    ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
                    : 'border-cinema-border bg-cinema-bg text-cinema-text hover:border-cinema-gold'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Kiểu chữ</span>
              </button>

              {baseVtt ? (
                <>
                  <span className="max-w-[180px] truncate font-mono text-cinema-text">
                    {subName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubEnabled((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 font-medium ${
                      subEnabled
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                        : 'border-cinema-border text-cinema-muted'
                    }`}
                  >
                    {subEnabled ? 'Đang bật' : 'Đang ẩn'}
                  </button>
                </>
              ) : (
                <span className="text-cinema-muted">
                  Chọn file phụ đề `.srt` hoặc `.vtt` từ máy để hiển thị lên video.
                </span>
              )}
            </div>

            {baseVtt && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1">
                  <span className="text-cinema-muted">Độ trễ:</span>
                  <button
                    type="button"
                    onClick={() => setSubOffsetSec((v) => Number((v - 0.5).toFixed(1)))}
                    className="rounded px-1.5 py-0.5 font-mono hover:bg-cinema-elevated text-cinema-text"
                  >
                    -0.5s
                  </button>
                  <span className="min-w-[44px] text-center font-mono text-cinema-gold">
                    {subOffsetSec > 0 ? `+${subOffsetSec.toFixed(1)}s` : `${subOffsetSec.toFixed(1)}s`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubOffsetSec((v) => Number((v + 0.5).toFixed(1)))}
                    className="rounded px-1.5 py-0.5 font-mono hover:bg-cinema-elevated text-cinema-text"
                  >
                    +0.5s
                  </button>
                  {subOffsetSec !== 0 && (
                    <button
                      type="button"
                      onClick={() => setSubOffsetSec(0)}
                      className="ml-1 text-[11px] text-cinema-muted hover:text-cinema-text"
                    >
                      0s
                    </button>
                  )}
                </div>

                <select
                  value={prefs.translateSubTarget === 'en' ? 'en' : 'vi'}
                  onChange={(e) =>
                    updatePrefs({
                      autoTranslateSub: true,
                      translateSubTarget: e.target.value as 'vi' | 'en',
                    })
                  }
                  aria-label="Ngôn ngữ Google Dịch phụ đề"
                  className="rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 text-xs text-cinema-text focus:outline-none"
                >
                  <option value="vi">Google Dịch → Tiếng Việt</option>
                  <option value="en">Google Dịch → English</option>
                </select>

                <button
                  type="button"
                  data-bilingual-sub-btn="true"
                  onClick={() =>
                    updatePrefs({
                      autoTranslateSub: true,
                      bilingualSub: !prefs.bilingualSub,
                    })
                  }
                  className={`rounded-lg border px-2.5 py-1 font-medium ${
                    prefs.bilingualSub
                      ? 'border-cinema-gold/60 bg-cinema-gold/15 text-cinema-gold'
                      : 'border-cinema-border text-cinema-muted hover:text-cinema-text'
                  }`}
                >
                  {prefs.bilingualSub ? 'Song ngữ: Bật' : 'Song ngữ'}
                </button>

                {translateSubStatus && (
                  <span
                    data-google-translate-status="true"
                    className="text-[11px] font-medium text-emerald-400"
                  >
                    {translateSubStatus}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setBaseVtt('');
                    setTranslatedLines(null);
                    setTranslateMeta(null);
                    setTranslateError(null);
                    setSubName('');
                    setSubOffsetSec(0);
                  }}
                  aria-label="Xóa phụ đề"
                  className="inline-flex items-center gap-1 rounded-lg border border-cinema-crimson/40 bg-cinema-crimson/10 px-2 py-1 text-cinema-crimson hover:bg-cinema-crimson/20"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Xóa</span>
                </button>
              </div>
            )}
          </div>

          {showSubStylePanel && (
            <div
              data-subtitle-style-panel="true"
              className="space-y-3 border-t border-cinema-border/80 pt-3"
            >
              {/* Live preview strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cinema-border/70 bg-gradient-to-b from-slate-900 via-black to-slate-950 px-3 py-3">
                <div className="flex min-w-0 flex-1 items-center justify-center">
                  <span
                    data-subtitle-style-preview="true"
                    style={buildSubtitlePreviewCss(subtitleStyle)}
                    className="inline-block rounded px-2 py-0.5 text-center leading-snug"
                  >
                    Phụ đề mẫu · Subtitle preview
                  </span>
                </div>
                <button
                  type="button"
                  data-subtitle-style-reset="true"
                  onClick={() => updatePrefs({ subtitleStyle: DEFAULT_SUBTITLE_STYLE })}
                  className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-[11px] text-cinema-muted hover:border-cinema-gold hover:text-cinema-text"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Mặc định</span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {/* Độ lớn */}
                <div className="space-y-1.5 rounded-lg border border-cinema-border/70 bg-cinema-bg/60 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-cinema-muted">Độ lớn</span>
                    <span className="font-mono font-semibold text-cinema-gold">
                      {subtitleStyle.fontSizePx}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={44}
                    step={1}
                    value={subtitleStyle.fontSizePx}
                    onChange={(e) =>
                      updateSubtitleStyle({ fontSizePx: Number(e.target.value) })
                    }
                    aria-label="Độ lớn phụ đề"
                    className="w-full accent-cinema-gold"
                  />
                  <div className="flex flex-wrap gap-1">
                    {[15, 18, 24, 32].map((px) => (
                      <button
                        key={px}
                        type="button"
                        onClick={() => updateSubtitleStyle({ fontSizePx: px })}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                          subtitleStyle.fontSizePx === px
                            ? 'border-cinema-gold bg-cinema-gold text-cinema-bg font-bold'
                            : 'border-cinema-border text-cinema-muted hover:text-cinema-text'
                        }`}
                      >
                        {px}px
                      </button>
                    ))}
                  </div>
                </div>

                {/* Font chữ & Định dạng (B / I / U) */}
                <div className="space-y-2 rounded-lg border border-cinema-border/70 bg-cinema-bg/60 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cinema-muted">Font</span>
                    <select
                      value={subtitleStyle.fontFamily}
                      onChange={(e) =>
                        updateSubtitleStyle({
                          fontFamily: e.target.value as SubtitleFontKey,
                        })
                      }
                      aria-label="Font chữ phụ đề"
                      className="min-w-0 flex-1 rounded-lg border border-cinema-border bg-cinema-surface px-2 py-1 text-xs text-cinema-text focus:outline-none"
                    >
                      {SUBTITLE_FONT_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cinema-muted">Kiểu chữ</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-sub-bold-btn="true"
                        aria-pressed={subtitleStyle.bold}
                        aria-label="In đậm phụ đề"
                        onClick={() =>
                          updateSubtitleStyle({ bold: !subtitleStyle.bold })
                        }
                        className={`min-w-[34px] rounded-lg border px-2 py-1 font-bold ${
                          subtitleStyle.bold
                            ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                            : 'border-cinema-border bg-cinema-surface text-cinema-text'
                        }`}
                      >
                        B
                      </button>
                      <button
                        type="button"
                        data-sub-italic-btn="true"
                        aria-pressed={subtitleStyle.italic}
                        aria-label="In nghiêng phụ đề"
                        onClick={() =>
                          updateSubtitleStyle({ italic: !subtitleStyle.italic })
                        }
                        className={`min-w-[34px] rounded-lg border px-2 py-1 italic font-serif ${
                          subtitleStyle.italic
                            ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                            : 'border-cinema-border bg-cinema-surface text-cinema-text'
                        }`}
                      >
                        I
                      </button>
                      <button
                        type="button"
                        data-sub-underline-btn="true"
                        aria-pressed={subtitleStyle.underline}
                        aria-label="Gạch chân phụ đề"
                        onClick={() =>
                          updateSubtitleStyle({ underline: !subtitleStyle.underline })
                        }
                        className={`min-w-[34px] rounded-lg border px-2 py-1 underline ${
                          subtitleStyle.underline
                            ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                            : 'border-cinema-border bg-cinema-surface text-cinema-text'
                        }`}
                      >
                        U
                      </button>
                    </div>
                  </div>
                </div>

                {/* Màu chữ */}
                <div className="space-y-2 rounded-lg border border-cinema-border/70 bg-cinema-bg/60 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cinema-muted">Màu chữ</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={subtitleStyle.color}
                        onChange={(e) => updateSubtitleStyle({ color: e.target.value })}
                        aria-label="Màu chữ phụ đề"
                        className="h-6 w-8 cursor-pointer rounded border border-cinema-border bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] text-cinema-text">
                        {subtitleStyle.color}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['#f8fafc', '#facc15', '#38bdf8', '#4ade80', '#f472b6', '#fb923c'].map(
                      (hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateSubtitleStyle({ color: hex })}
                          aria-label={`Chọn màu chữ ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`h-5 w-5 rounded-full border ${
                            subtitleStyle.color === hex
                              ? 'ring-2 ring-cinema-gold border-white'
                              : 'border-white/30'
                          }`}
                        />
                      )
                    )}
                  </div>
                </div>

                {/* Màu nền & Độ mờ nền */}
                <div className="space-y-1.5 rounded-lg border border-cinema-border/70 bg-cinema-bg/60 p-2.5 sm:col-span-2 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-cinema-muted">Nền chữ</span>
                      <input
                        type="color"
                        value={subtitleStyle.backgroundColor}
                        onChange={(e) =>
                          updateSubtitleStyle({ backgroundColor: e.target.value })
                        }
                        aria-label="Màu nền phụ đề"
                        className="h-6 w-8 cursor-pointer rounded border border-cinema-border bg-transparent p-0"
                      />
                      {['#0d0e12', '#1e293b', '#450a0a', '#ffffff'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateSubtitleStyle({ backgroundColor: hex })}
                          aria-label={`Chọn màu nền ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`h-5 w-5 rounded-full border ${
                            subtitleStyle.backgroundColor === hex
                              ? 'ring-2 ring-cinema-gold border-white'
                              : 'border-white/30'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-mono text-[11px] text-cinema-gold">
                      Độ mờ nền: {subtitleStyle.backgroundOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={subtitleStyle.backgroundOpacity}
                    onChange={(e) =>
                      updateSubtitleStyle({ backgroundOpacity: Number(e.target.value) })
                    }
                    aria-label="Độ mờ nền phụ đề"
                    className="w-full accent-cinema-gold"
                  />
                </div>

                {/* Viền chữ & Màu viền */}
                <div className="space-y-2 rounded-lg border border-cinema-border/70 bg-cinema-bg/60 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cinema-muted">Viền chữ</span>
                    <select
                      value={subtitleStyle.edgeStyle}
                      onChange={(e) =>
                        updateSubtitleStyle({
                          edgeStyle: e.target.value as SubtitleEdgeStyle,
                        })
                      }
                      aria-label="Kiểu viền phụ đề"
                      className="min-w-0 flex-1 rounded-lg border border-cinema-border bg-cinema-surface px-2 py-1 text-xs text-cinema-text focus:outline-none"
                    >
                      <option value="none">Không viền</option>
                      <option value="shadow">Đổ bóng</option>
                      <option value="thin">Viền mỏng</option>
                      <option value="thick">Viền đậm</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={subtitleStyle.edgeColor}
                        onChange={(e) =>
                          updateSubtitleStyle({ edgeColor: e.target.value })
                        }
                        aria-label="Màu viền phụ đề"
                        className="h-6 w-8 cursor-pointer rounded border border-cinema-border bg-transparent p-0"
                      />
                      <span className="text-[11px] text-cinema-muted">Màu viền</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['#000000', '#ffffff', '#facc15', '#ef4444', '#3b82f6'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateSubtitleStyle({ edgeColor: hex })}
                          aria-label={`Chọn màu viền ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`h-5 w-5 rounded-full border ${
                            subtitleStyle.edgeColor === hex
                              ? 'ring-2 ring-cinema-gold border-white'
                              : 'border-white/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Intro / Outro Skip Settings Bar */}
      {mode === 'hls' && showSkipBar && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border bg-cinema-surface px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-medium text-cinema-text cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.autoSkipIntro}
                onChange={(e) => updatePrefs({ autoSkipIntro: e.target.checked })}
                className="accent-cinema-gold"
              />
              <span>Tự nhảy Intro khi bắt đầu tập</span>
            </label>

            <div className="flex items-center gap-1.5">
              <span className="text-cinema-muted">Intro (giây):</span>
              <input
                type="number"
                min={0}
                max={600}
                value={draftIntroSec}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setDraftIntroSec(val);
                  onSaveSkipRule?.({ introSec: val, outroSec: draftOutroSec });
                }}
                aria-label="Số giây Intro"
                className="w-16 rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-cinema-muted">Outro cuối (giây):</span>
              <input
                type="number"
                min={0}
                max={600}
                value={draftOutroSec}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setDraftOutroSec(val);
                  onSaveSkipRule?.({ introSec: draftIntroSec, outroSec: val });
                }}
                aria-label="Số giây Outro"
                className="w-16 rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-cinema-muted">Mốc nhanh Intro:</span>
            {[0, 60, 85, 90, 105, 120].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  setDraftIntroSec(sec);
                  onSaveSkipRule?.({ introSec: sec, outroSec: draftOutroSec });
                }}
                className={`rounded-lg border px-2 py-1 font-mono ${
                  draftIntroSec === sec
                    ? 'border-cinema-gold bg-cinema-gold text-cinema-bg font-bold'
                    : 'border-cinema-border bg-cinema-bg text-cinema-muted hover:text-cinema-text'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
