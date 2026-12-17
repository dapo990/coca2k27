'use client';

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Bookmark,
  Check,
  ChevronLeft,
  Layers,
  Loader2,
  Lock,
  Search,
  Server,
} from 'lucide-react';
import { BatchDownloadPanel } from '@/components/BatchDownloadPanel';
import { DownloadButton } from '@/components/DownloadButton';
import { ImdbBadge } from '@/components/ImdbBadge';
import { PlaylistMenu } from '@/components/PlaylistMenu';
import { useStore } from '@/components/StoreProvider';
import { VideoPlayer } from '@/components/VideoPlayer';
import { pickBestSourceMatch, sortSourceMatchesByBestQuality } from '@/lib/qualityRank';
import { buildCanonicalKey } from '@/lib/sources/aggregator';
import {
  deleteEpisodeProgress,
  getEpisodeProgress,
  saveEpisodeProgress,
} from '@/lib/storage';
import {
  areSameEpisode,
  findBestHistoryForMovie,
  normalizeEpisodeWatchKey,
  resolveResumeSeconds,
} from '@/lib/watchUtils';
import type { EpisodeItem, SourceDetailMatch, UnifiedMovieDetail } from '@/lib/types';

function normalizeEpKey(ep: EpisodeItem): string {
  const raw = (ep.slug || ep.name || '').toLowerCase();
  const numMatch = /(\d+)/.exec(raw);
  if (numMatch) return `num:${Number(numMatch[1])}`;
  return raw.replace(/[^a-z0-9]+/g, '');
}

function findMatchingEpisode(
  episodes: EpisodeItem[],
  targetSlug: string | null,
  targetName?: string
): EpisodeItem | null {
  if (episodes.length === 0) return null;
  if (targetSlug) {
    const exact = episodes.find(
      (e) => e.slug.toLowerCase() === targetSlug.toLowerCase()
    );
    if (exact) return exact;
    const numKey = /(\d+)/.exec(targetSlug)?.[1];
    if (numKey) {
      const byNum = episodes.find((e) => normalizeEpKey(e) === `num:${Number(numKey)}`);
      if (byNum) return byNum;
    }
  }
  if (targetName) {
    const tKey = normalizeEpKey({ name: targetName, slug: targetName });
    const byName = episodes.find((e) => normalizeEpKey(e) === tKey);
    if (byName) return byName;
  }
  return episodes[0];
}

export default function WatchPage({
  params,
}: {
  params: Promise<{ source: string; slug: string }>;
}) {
  const resolvedParams = use(params);
  const searchParams = useSearchParams();
  const primarySourceId = decodeURIComponent(resolvedParams.source);
  const slug = decodeURIComponent(resolvedParams.slug);

  const hintTitle = searchParams.get('title') || undefined;
  const hintOrigin = searchParams.get('origin') || undefined;
  const hintYear = searchParams.get('year') ? Number(searchParams.get('year')) : undefined;
  const requestedEp = searchParams.get('ep');

  const {
    hydrated,
    authLoading,
    user,
    setAuthModalOpen,
    isAdmin,
    sources,
    siteSettings,
    history,
    prefs,
    upsertHistory,
    isFavorite,
    toggleFavorite,
    isEpisodeWatched,
    markEpisodeWatched,
    markEpisodesUpTo,
    getWatchedCount,
    getShowSkipRule,
    setShowSkipRule,
  } = useStore();

  const [detail, setDetail] = useState<UnifiedMovieDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeSourceId, setActiveSourceId] = useState<string>(primarySourceId);
  const [activeServerIdx, setActiveServerIdx] = useState<number>(0);
  const [activeEpSlug, setActiveEpSlug] = useState<string>(requestedEp || '');
  const [carryTimestamp, setCarryTimestamp] = useState<number>(0);
  const liveTimeRef = useRef<number>(0);
  const [resolvedHlsUrl, setResolvedHlsUrl] = useState<string | null>(null);
  const [epFilter, setEpFilter] = useState('');
  const [epWatchFilter, setEpWatchFilter] = useState<'all' | 'unwatched'>('all');

  const hasExternalWorker = Boolean(siteSettings.segmentProxyUrl?.trim());
  const preferDirectHls =
    (siteSettings.playbackStrategy ?? 'save-vercel') === 'save-vercel' &&
    !hasExternalWorker;

  useEffect(() => {
    if (!hydrated || authLoading) return;
    if (!user) {
      setDetail(null);
      setLoading(false);
      return;
    }
    let cancelled = false;

    async function loadDetail() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/movie', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sources,
            primarySourceId,
            slug,
            title: hintTitle,
            originName: hintOrigin,
            year: hintYear,
          }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || 'Không tìm thấy thông tin phim');
        }
        const data = (await res.json()) as UnifiedMovieDetail;
        if (cancelled) return;
        setDetail(data);

        const cKey = buildCanonicalKey({
          name: data.movie.name,
          originName: data.movie.originName,
          year: data.movie.year,
        });
        const saved = findBestHistoryForMovie(history, {
          canonicalKey: cKey,
          slug,
          name: data.movie.name,
          originName: data.movie.originName,
          matchSlugs: data.matches.map((m) => m.slug),
        });
        const targetEpSlug = requestedEp || saved?.episodeSlug || null;

        // Default to the best-quality playable source match (prioritizing direct HLS when saving Vercel bandwidth)
        const initialMatch =
          pickBestSourceMatch(data.matches, { targetEpSlug, preferDirectHls }) ||
          data.matches.find((m) => m.servers.length > 0) ||
          data.matches[0];

        if (initialMatch) {
          setActiveSourceId(initialMatch.sourceId);
          setActiveServerIdx(0);
          const firstServer = initialMatch.servers[0];

          const chosenEp =
            (requestedEp &&
              findMatchingEpisode(firstServer?.episodes || [], requestedEp)) ||
            (saved &&
              findMatchingEpisode(
                firstServer?.episodes || [],
                saved.episodeSlug,
                saved.episodeName
              )) ||
            firstServer?.episodes[0] ||
            null;

          if (chosenEp) {
            setActiveEpSlug(chosenEp.slug);
            const isSingleEp = (firstServer?.episodes.length || 0) <= 1;
            const chosenEpKey = normalizeEpisodeWatchKey(chosenEp, isSingleEp);
            const epProgress = getEpisodeProgress(cKey, chosenEpKey);
            const savedMatchesEp =
              saved &&
              areSameEpisode(
                { slug: saved.episodeSlug, name: saved.episodeName },
                chosenEp,
                isSingleEp
              )
                ? saved
                : undefined;

            let bestResume = 0;
            if (liveTimeRef.current > 3) {
              bestResume = liveTimeRef.current;
            } else if (savedMatchesEp && epProgress) {
              bestResume =
                epProgress.updatedAt > (savedMatchesEp.updatedAt || 0)
                  ? resolveResumeSeconds(epProgress.currentTime, epProgress.duration)
                  : resolveResumeSeconds(savedMatchesEp.currentTime, savedMatchesEp.duration);
            } else if (savedMatchesEp) {
              bestResume = resolveResumeSeconds(
                savedMatchesEp.currentTime,
                savedMatchesEp.duration
              );
            } else if (epProgress) {
              bestResume = resolveResumeSeconds(epProgress.currentTime, epProgress.duration);
            }

            if (bestResume > 3) {
              liveTimeRef.current = bestResume;
              setCarryTimestamp(bestResume);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải dữ liệu phim');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDetail();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, authLoading, user?.id, primarySourceId, slug, isAdmin, preferDirectHls]);

  const sortedMatches: SourceDetailMatch[] = useMemo(() => {
    if (!detail) return [];
    return sortSourceMatchesByBestQuality(detail.matches, undefined, {
      targetEpSlug: activeEpSlug || requestedEp || null,
      preferDirectHls,
    });
  }, [detail, activeEpSlug, requestedEp, preferDirectHls]);

  const activeMatch: SourceDetailMatch | undefined = useMemo(() => {
    if (!detail) return undefined;
    return (
      sortedMatches.find((m) => m.sourceId === activeSourceId) || sortedMatches[0]
    );
  }, [detail, sortedMatches, activeSourceId]);

  const activeServer = activeMatch?.servers[activeServerIdx] || activeMatch?.servers[0];

  const activeEpisode: EpisodeItem | null = useMemo(() => {
    if (!activeServer) return null;
    return findMatchingEpisode(activeServer.episodes, activeEpSlug || null);
  }, [activeServer, activeEpSlug]);

  const resolveEpisodeM3u8 = useCallback(
    (targetEp: EpisodeItem): { url: string; sourceName?: string } | null => {
      if (targetEp.linkM3u8) {
        return { url: targetEp.linkM3u8, sourceName: undefined };
      }
      if (!detail) return null;
      for (const match of detail.matches) {
        for (const srv of match.servers) {
          const ep = findMatchingEpisode(srv.episodes, targetEp.slug, targetEp.name);
          if (ep?.linkM3u8) {
            return { url: ep.linkM3u8, sourceName: match.sourceName };
          }
        }
      }
      return null;
    },
    [detail]
  );

  const crossSourceM3u8 = useMemo(() => {
    if (!activeEpisode) return null;
    return resolveEpisodeM3u8(activeEpisode);
  }, [activeEpisode, resolveEpisodeM3u8]);

  const canonicalKey = useMemo(() => {
    if (!detail) return `${primarySourceId}:${slug}`;
    return buildCanonicalKey({
      name: detail.movie.name,
      originName: detail.movie.originName,
      year: detail.movie.year,
    });
  }, [detail, primarySourceId, slug]);

  const handleProgress = useCallback(
    (currentTime: number, duration: number) => {
      if (!detail || !activeMatch || !activeEpisode || !activeServer) return;
      liveTimeRef.current = currentTime;
      const isSingleEp = (activeServer.episodes.length || 0) <= 1;
      const epKey = normalizeEpisodeWatchKey(activeEpisode, isSingleEp);
      let effectiveDuration = duration;
      if (!effectiveDuration || effectiveDuration <= 0) {
        const existingHist = findBestHistoryForMovie(history, {
          canonicalKey,
          slug,
          name: detail.movie.name,
          originName: detail.movie.originName,
          matchSlugs: detail.matches.map((m) => m.slug),
        });
        if (existingHist?.duration && existingHist.duration > 0) {
          effectiveDuration = existingHist.duration;
        }
      }
      if (epKey) {
        if (currentTime > 0) {
          saveEpisodeProgress(canonicalKey, epKey, currentTime, effectiveDuration);
        } else {
          deleteEpisodeProgress(canonicalKey, epKey);
        }
      }
      upsertHistory({
        canonicalKey,
        sourceId: primarySourceId,
        slug: detail.primarySlug,
        name: detail.movie.name,
        originName: detail.movie.originName,
        posterUrl: detail.movie.posterUrl,
        thumbUrl: detail.movie.thumbUrl,
        episodeSlug: activeEpisode.slug,
        episodeName: activeEpisode.name,
        serverName: `${activeMatch.sourceName} · ${activeServer.serverName}`,
        currentTime,
        duration: effectiveDuration,
        updatedAt: Date.now(),
        year: detail.movie.year,
      });
    },
    [
      detail,
      activeMatch,
      activeEpisode,
      activeServer,
      canonicalKey,
      primarySourceId,
      history,
      slug,
      upsertHistory,
    ]
  );

  const resolveSavedTimeForEpisode = useCallback(
    (ep: EpisodeItem, totalEpCount = 1): number => {
      const isSingleEp = totalEpCount <= 1;
      const epKey = normalizeEpisodeWatchKey(ep, isSingleEp);
      const localEp = getEpisodeProgress(canonicalKey, epKey);
      const saved = detail
        ? findBestHistoryForMovie(history, {
            canonicalKey,
            slug,
            name: detail.movie.name,
            originName: detail.movie.originName,
            matchSlugs: detail.matches.map((m) => m.slug),
          })
        : undefined;
      const historyTime =
        saved &&
        areSameEpisode(
          { slug: saved.episodeSlug, name: saved.episodeName },
          ep,
          isSingleEp
        )
          ? resolveResumeSeconds(saved.currentTime, saved.duration)
          : 0;
      const localTime = localEp
        ? resolveResumeSeconds(localEp.currentTime, localEp.duration)
        : 0;
      if (historyTime > 0 && localTime > 0) {
        return (localEp?.updatedAt || 0) > (saved?.updatedAt || 0)
          ? localTime
          : historyTime;
      }
      return localTime || historyTime || 0;
    },
    [canonicalKey, detail, history, slug]
  );

  const handleSwitchSource = (match: SourceDetailMatch) => {
    const currentSec = liveTimeRef.current;
    setCarryTimestamp(currentSec);
    if (activeEpisode && currentSec > 3) {
      const isSingleEp = (activeServer?.episodes.length || 0) <= 1;
      saveEpisodeProgress(
        canonicalKey,
        normalizeEpisodeWatchKey(activeEpisode, isSingleEp),
        currentSec,
        0
      );
    }
    setResolvedHlsUrl(null);
    setActiveSourceId(match.sourceId);
    setActiveServerIdx(0);
    const nextServer = match.servers[0];
    if (nextServer) {
      const matchedEp = findMatchingEpisode(
        nextServer.episodes,
        activeEpisode?.slug || activeEpSlug,
        activeEpisode?.name
      );
      if (matchedEp) {
        setActiveEpSlug(matchedEp.slug);
      }
    }
  };

  const handleSwitchServer = (srvIdx: number) => {
    if (!activeMatch) return;
    const currentSec = liveTimeRef.current;
    setCarryTimestamp(currentSec);
    if (activeEpisode && currentSec > 3) {
      const isSingleEp = (activeServer?.episodes.length || 0) <= 1;
      saveEpisodeProgress(
        canonicalKey,
        normalizeEpisodeWatchKey(activeEpisode, isSingleEp),
        currentSec,
        0
      );
    }
    setResolvedHlsUrl(null);
    setActiveServerIdx(srvIdx);
    const nextServer = activeMatch.servers[srvIdx];
    if (nextServer) {
      const matchedEp = findMatchingEpisode(
        nextServer.episodes,
        activeEpisode?.slug || activeEpSlug,
        activeEpisode?.name
      );
      if (matchedEp) {
        setActiveEpSlug(matchedEp.slug);
      }
    }
  };

  const handleSelectEpisode = (ep: EpisodeItem) => {
    const savedSec = resolveSavedTimeForEpisode(ep, activeServer?.episodes.length || 1);
    liveTimeRef.current = savedSec;
    setCarryTimestamp(savedSec);
    setResolvedHlsUrl(null);
    setActiveEpSlug(ep.slug);
  };

  const currentEpIndex = activeServer && activeEpisode
    ? activeServer.episodes.findIndex((e) => e.slug === activeEpisode.slug)
    : -1;
  const hasPrevEpisode = Boolean(activeServer) && currentEpIndex > 0;
  const hasNextEpisode =
    Boolean(activeServer) &&
    currentEpIndex >= 0 &&
    currentEpIndex < activeServer!.episodes.length - 1;

  const handlePrevEpisode = useCallback(() => {
    if (!activeServer || currentEpIndex <= 0) return;
    const prevEp = activeServer.episodes[currentEpIndex - 1];
    if (prevEp) {
      const savedSec = resolveSavedTimeForEpisode(prevEp, activeServer.episodes.length);
      liveTimeRef.current = savedSec;
      setCarryTimestamp(savedSec);
      setResolvedHlsUrl(null);
      setActiveEpSlug(prevEp.slug);
    }
  }, [activeServer, currentEpIndex, resolveSavedTimeForEpisode]);

  const handleNextEpisode = useCallback(() => {
    if (!activeServer || currentEpIndex < 0) return;
    const nextEp = activeServer.episodes[currentEpIndex + 1];
    if (nextEp) {
      const savedSec = resolveSavedTimeForEpisode(nextEp, activeServer.episodes.length);
      liveTimeRef.current = savedSec;
      setCarryTimestamp(savedSec);
      setResolvedHlsUrl(null);
      setActiveEpSlug(nextEp.slug);
    }
  }, [activeServer, currentEpIndex, resolveSavedTimeForEpisode]);

  const filteredEpisodes = useMemo(() => {
    if (!activeServer) return [];
    const q = epFilter.trim().toLowerCase();
    return activeServer.episodes.filter((e) => {
      if (q && !e.name.toLowerCase().includes(q) && !e.slug.toLowerCase().includes(q)) {
        return false;
      }
      if (epWatchFilter === 'unwatched') {
        const epKey = normalizeEpisodeWatchKey(e);
        if (isEpisodeWatched(canonicalKey, epKey)) return false;
      }
      return true;
    });
  }, [activeServer, epFilter, epWatchFilter, isEpisodeWatched, canonicalKey]);

  if (!authLoading && !user) {
    return (
      <div
        data-watch-auth-gate="true"
        className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center space-y-5"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-cinema-gold/40 bg-cinema-gold/10 text-cinema-gold">
          <Lock className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-cinema-text sm:text-2xl">
            Cần đăng nhập để xem phim
          </h1>
          <p className="max-w-md text-sm text-cinema-muted">
            Chỉ tài khoản đã được <strong className="text-cinema-gold">Admin xác nhận</strong> mới có thể xem phim và đồng bộ lịch sử xem.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-5 py-2.5 text-sm font-bold text-cinema-bg hover:bg-cinema-goldHover transition-colors"
          >
            <Lock className="h-4 w-4" />
            <span>Đăng nhập / Tạo tài khoản</span>
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-surface px-4 py-2.5 text-sm font-medium text-cinema-text hover:border-cinema-gold"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Về trang chủ</span>
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center px-4">
        <div className="flex items-center gap-3 text-sm text-cinema-muted">
          <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
          <span>Đang tải phim &amp; đối chiếu các nguồn phát...</span>
        </div>
      </div>
    );
  }

  if (errorMsg || !detail) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <p className="text-lg font-bold text-cinema-crimson">
          {errorMsg || 'Không tải được phim'}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-4 py-2 text-sm font-bold text-cinema-bg"
        >
          <ChevronLeft className="h-4 w-4" />
          Về trang chủ
        </Link>
      </div>
    );
  }

  const fav = isFavorite(canonicalKey, detail.primarySlug);
  const skipRule = getShowSkipRule(canonicalKey);
  const watchedCount = getWatchedCount(canonicalKey);
  const isSingleEpisodeMovie = (activeServer?.episodes.length || 0) <= 1;
  const activeEpKey = activeEpisode
    ? normalizeEpisodeWatchKey(activeEpisode, isSingleEpisodeMovie)
    : '';
  const activeEpWatched = activeEpKey ? isEpisodeWatched(canonicalKey, activeEpKey) : false;
  const activeMatchIndex = Math.max(
    0,
    detail?.matches.findIndex((m) => m.sourceId === activeMatch?.sourceId) ?? 0
  );
  const getMatchLabel = (match: { sourceName: string }, idx: number) =>
    isAdmin ? match.sourceName : `Server ${idx + 1}`;
  const activeDisplayLabel = activeMatch
    ? getMatchLabel(activeMatch, activeMatchIndex)
    : 'Server 1';
  const hlsAlternativeIdx = detail.matches.findIndex(
    (m) => m.sourceId !== activeMatch?.sourceId && m.supportsHls && m.servers.length > 0
  );
  const hlsAlternative = hlsAlternativeIdx >= 0 ? detail.matches[hlsAlternativeIdx] : undefined;
  const hlsAlternativeLabel = hlsAlternative
    ? getMatchLabel(hlsAlternative, hlsAlternativeIdx)
    : undefined;
  const effectiveDownloadUrl = resolvedHlsUrl || crossSourceM3u8?.url;
  const effectiveDownloadSource = resolvedHlsUrl ? undefined : crossSourceM3u8?.sourceName;

  const movieSummaryEntry = {
    canonicalKey,
    sourceId: primarySourceId,
    slug: detail.primarySlug,
    name: detail.movie.name,
    originName: detail.movie.originName,
    posterUrl: detail.movie.posterUrl,
    thumbUrl: detail.movie.thumbUrl,
    year: detail.movie.year,
    quality: detail.movie.quality,
    episodeCurrent: detail.movie.episodeCurrent,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6 pb-16">
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-cinema-muted">
            <Link href="/" className="hover:text-cinema-gold">
              Trang chủ
            </Link>
            <span>/</span>
            <span className="truncate text-cinema-text">{detail.movie.name}</span>
            <ImdbBadge
              imdbId={detail.movie.imdbId}
              imdbScore={detail.movie.imdbScore}
              imdbVotes={detail.movie.imdbVotes}
              tmdbScore={detail.movie.tmdbScore}
              size="md"
              asLink
            />
          </div>
          <h1 className="mt-1 text-xl font-bold text-cinema-text sm:text-2xl">
            {detail.movie.name}
            {activeEpisode ? (
              <span className="ml-2 text-base font-medium text-cinema-gold">
                — {activeEpisode.name}
              </span>
            ) : null}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleFavorite(movieSummaryEntry)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              fav
                ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
                : 'border-cinema-border bg-cinema-surface text-cinema-text hover:border-cinema-gold/60'
            }`}
          >
            {fav ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            <span>{fav ? 'Đã lưu yêu thích' : 'Lưu yêu thích'}</span>
          </button>

          <PlaylistMenu movie={movieSummaryEntry} />
        </div>
      </div>

      {/* Main Player */}
      <VideoPlayer
        episode={activeEpisode}
        sourceName={activeDisplayLabel}
        initialTime={carryTimestamp}
        episodeSyncKey={`${canonicalKey}::${activeEpKey}`}
        hasPrevEpisode={hasPrevEpisode}
        hasNextEpisode={hasNextEpisode}
        isWatched={activeEpWatched}
        introSec={skipRule.introSec}
        outroSec={skipRule.outroSec}
        hlsAlternativeSourceName={hlsAlternativeLabel}
        onSwitchToHlsSource={
          hlsAlternative ? () => handleSwitchSource(hlsAlternative) : undefined
        }
        onSaveSkipRule={(rule) => setShowSkipRule(canonicalKey, rule)}
        onMarkWatched={() => {
          if (activeEpKey) markEpisodeWatched(canonicalKey, activeEpKey, true);
        }}
        onToggleWatched={() => {
          if (activeEpKey) markEpisodeWatched(canonicalKey, activeEpKey, !activeEpWatched);
        }}
        onResolvedStream={(url) => setResolvedHlsUrl(url)}
        onLiveTimeChange={(sec) => {
          liveTimeRef.current = sec;
          if (sec <= 1) {
            setCarryTimestamp(0);
            if (activeEpKey) {
              deleteEpisodeProgress(canonicalKey, activeEpKey);
            }
          }
        }}
        onProgress={handleProgress}
        onPrevEpisode={handlePrevEpisode}
        onNextEpisode={handleNextEpisode}
        onSwitchSourceSuggestion={() => {
          const other = detail.matches.find((m) => m.sourceId !== activeMatch?.sourceId);
          if (other) handleSwitchSource(other);
        }}
      />

      {/* Multi-Source & Server Switcher */}
      <div className="rounded-2xl border border-cinema-border bg-cinema-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-cinema-text">
            <Layers className="h-4 w-4 text-cinema-gold" />
            <span>
              {isAdmin
                ? `Chuyển nguồn phát (${detail.matches.length} nguồn có phim này)`
                : `Đổi server phát (${detail.matches.length} server)`}
            </span>
          </div>
          <span className="text-xs text-cinema-muted">
            {isAdmin
              ? 'Đổi nguồn tự động giữ nguyên tập & mốc phút đang xem'
              : 'Đổi server tự động giữ nguyên tập & mốc phút đang xem'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {sortedMatches.map((match, idx) => {
            const isSelected = match.sourceId === activeMatch?.sourceId;
            const isBestSource = idx === 0;
            const epCount = match.servers[0]?.episodes.length || 0;
            const hasHls = match.servers.some((s) => s.episodes.some((e) => Boolean(e.linkM3u8)));
            return (
              <button
                key={match.sourceId}
                type="button"
                data-active-source={isSelected ? 'true' : 'false'}
                data-best-source={isBestSource ? 'true' : 'false'}
                data-source-quality={match.quality || ''}
                onClick={() => handleSwitchSource(match)}
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  isSelected
                    ? 'border-cinema-gold bg-cinema-gold text-cinema-bg shadow-sm'
                    : 'border-cinema-border bg-cinema-elevated text-cinema-text hover:border-cinema-gold/60'
                }`}
              >
                <span>{getMatchLabel(match, idx)}</span>
                {isBestSource && detail.matches.length > 1 && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      isSelected
                        ? 'bg-cinema-bg text-cinema-gold'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    Tốt nhất
                  </span>
                )}
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    isSelected
                      ? 'bg-cinema-bg/20 text-cinema-bg'
                      : match.supportsHls || hasHls
                      ? 'bg-cinema-gold/15 text-cinema-gold'
                      : 'bg-cinema-bg text-cinema-muted'
                  }`}
                >
                  {match.quality ? `${match.quality} · ` : ''}
                  {match.supportsHls || hasHls ? 'HLS' : 'Embed'} · {epCount} tập
                </span>
              </button>
            );
          })}
        </div>

        {activeMatch && activeMatch.servers.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-cinema-border/60 pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cinema-muted">
              <Server className="h-3.5 w-3.5" />
              Nhóm ({activeDisplayLabel}):
            </span>
            {activeMatch.servers.map((srv, idx) => (
              <button
                key={srv.serverName}
                type="button"
                onClick={() => handleSwitchServer(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  idx === activeServerIdx
                    ? 'bg-cinema-gold/20 text-cinema-gold border border-cinema-gold/50'
                    : 'bg-cinema-bg text-cinema-muted hover:text-cinema-text border border-cinema-border'
                }`}
              >
                {srv.serverName} ({srv.episodes.length})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Episode Downloader */}
      <DownloadButton
        m3u8Url={effectiveDownloadUrl}
        fallbackSourceName={effectiveDownloadSource}
        movieTitle={detail.movie.name}
        episodeName={activeEpisode?.name || 'Full'}
        stripAds={prefs.stripAds}
      />

      {activeServer && activeServer.episodes.length > 1 && (
        <BatchDownloadPanel
          movieTitle={detail.movie.name}
          episodes={activeServer.episodes}
          resolveEpisodeM3u8={resolveEpisodeM3u8}
          stripAds={prefs.stripAds}
        />
      )}

      {/* Episodes Grid */}
      {activeServer && (
        <section className="rounded-2xl border border-cinema-border bg-cinema-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-cinema-text">
                Danh sách tập ({activeServer.episodes.length})
              </h2>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-400">
                Đã xem {watchedCount}/{activeServer.episodes.length} tập
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeEpisode && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      markEpisodeWatched(canonicalKey, activeEpKey, !activeEpWatched)
                    }
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      activeEpWatched
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                        : 'border-cinema-border bg-cinema-bg text-cinema-text hover:border-cinema-gold/60'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{activeEpWatched ? 'Bỏ đã xem' : 'Đánh dấu đã xem'}</span>
                  </button>

                  {currentEpIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const upToKeys = activeServer.episodes
                          .slice(0, currentEpIndex + 1)
                          .map((e) => normalizeEpisodeWatchKey(e));
                        markEpisodesUpTo(canonicalKey, upToKeys);
                      }}
                      className="rounded-xl border border-cinema-border bg-cinema-bg px-3 py-1.5 text-xs font-medium text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text"
                    >
                      Đánh dấu tới tập này
                    </button>
                  )}
                </>
              )}

              <div className="inline-flex rounded-xl border border-cinema-border bg-cinema-bg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setEpWatchFilter('all')}
                  className={`rounded-lg px-2.5 py-1 font-medium ${
                    epWatchFilter === 'all'
                      ? 'bg-cinema-gold text-cinema-bg font-bold'
                      : 'text-cinema-muted hover:text-cinema-text'
                  }`}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setEpWatchFilter('unwatched')}
                  className={`rounded-lg px-2.5 py-1 font-medium ${
                    epWatchFilter === 'unwatched'
                      ? 'bg-cinema-gold text-cinema-bg font-bold'
                      : 'text-cinema-muted hover:text-cinema-text'
                  }`}
                >
                  Chưa xem
                </button>
              </div>

              {activeServer.episodes.length > 12 && (
                <div className="relative w-full sm:w-48">
                  <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-cinema-muted" />
                  <input
                    type="text"
                    value={epFilter}
                    onChange={(e) => setEpFilter(e.target.value)}
                    placeholder="Tìm số tập..."
                    className="w-full rounded-xl border border-cinema-border bg-cinema-bg py-1.5 pl-8 pr-3 text-base sm:text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {filteredEpisodes.map((ep) => {
              const isActive = activeEpisode?.slug === ep.slug;
              const isWatched = isEpisodeWatched(canonicalKey, normalizeEpisodeWatchKey(ep));
              return (
                <button
                  key={`${ep.slug}-${ep.name}`}
                  type="button"
                  onClick={() => handleSelectEpisode(ep)}
                  className={`flex items-center justify-center gap-1 truncate rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                      : isWatched
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-cinema-gold/60'
                      : 'border-cinema-border bg-cinema-bg text-cinema-text hover:border-cinema-gold/60 hover:text-cinema-gold'
                  }`}
                >
                  {isWatched && !isActive && <Check className="h-3 w-3 shrink-0" />}
                  <span className="truncate">{ep.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Movie Metadata */}
      <section className="grid grid-cols-1 gap-6 rounded-2xl border border-cinema-border bg-cinema-surface p-5 md:grid-cols-[180px_1fr]">
        {(detail.movie.posterUrl || detail.movie.thumbUrl) && (
          <img
            src={detail.movie.posterUrl || detail.movie.thumbUrl}
            alt={detail.movie.name}
            className="aspect-[2/3] w-44 rounded-xl object-cover bg-cinema-elevated mx-auto md:mx-0"
          />
        )}

        <div className="space-y-3">
          <div>
            <h2 className="text-xl font-bold text-cinema-text">{detail.movie.name}</h2>
            <p className="text-sm text-cinema-muted">{detail.movie.originName}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <ImdbBadge
              imdbId={detail.movie.imdbId}
              imdbScore={detail.movie.imdbScore}
              imdbVotes={detail.movie.imdbVotes}
              tmdbScore={detail.movie.tmdbScore}
              size="md"
              asLink
            />
            {detail.movie.year && (
              <span className="rounded-md bg-cinema-elevated px-2.5 py-1 font-mono text-cinema-text">
                {detail.movie.year}
              </span>
            )}
            {detail.movie.quality && (
              <span className="rounded-md bg-cinema-gold/15 px-2.5 py-1 font-mono font-semibold text-cinema-gold">
                {detail.movie.quality}
              </span>
            )}
            {detail.movie.lang && (
              <span className="rounded-md bg-cinema-elevated px-2.5 py-1 text-cinema-text">
                {detail.movie.lang}
              </span>
            )}
            {detail.movie.time && (
              <span className="rounded-md bg-cinema-elevated px-2.5 py-1 text-cinema-muted">
                {detail.movie.time}
              </span>
            )}
            {detail.movie.episodeCurrent && (
              <span className="rounded-md bg-cinema-elevated px-2.5 py-1 text-cinema-text">
                {detail.movie.episodeCurrent}
              </span>
            )}
          </div>

          {detail.movie.categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-cinema-muted">Thể loại:</span>
              {detail.movie.categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/browse/${encodeURIComponent(`the-loai:${cat.slug}`)}`}
                  className="rounded-md border border-cinema-border bg-cinema-bg px-2 py-0.5 text-cinema-text hover:border-cinema-gold hover:text-cinema-gold"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          )}

          {detail.movie.countries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-cinema-muted">Quốc gia:</span>
              {detail.movie.countries.map((c) => (
                <Link
                  key={c.slug}
                  href={`/browse/${encodeURIComponent(`quoc-gia:${c.slug}`)}`}
                  className="rounded-md border border-cinema-border bg-cinema-bg px-2 py-0.5 text-cinema-text hover:border-cinema-gold hover:text-cinema-gold"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}

          {detail.movie.actors.length > 0 && (
            <p className="text-xs text-cinema-muted">
              <span className="text-cinema-text font-medium">Diễn viên: </span>
              {detail.movie.actors.join(', ')}
            </p>
          )}

          {detail.movie.content && (
            <p className="max-w-3xl text-sm leading-relaxed text-cinema-muted">
              {detail.movie.content}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
