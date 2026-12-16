'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Check,
  Film,
  Info,
  Layers,
  Play,
  Shuffle,
  Snowflake,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ImdbBadge } from './ImdbBadge';
import { buildWatchHref } from './MovieCard';
import { useStore } from './StoreProvider';
import { TrailerModal } from './TrailerModal';
import {
  buildYouTubeHeroPreviewUrl,
  extractYouTubeEmbedUrl,
  pickRandomTrailerCandidate,
} from '@/lib/youtube';
import type { UnifiedMovie, UnifiedMovieDetail } from '@/lib/types';

const HERO_IDLE_MS = 6000;
const HERO_TRAILER_ROTATE_MS = 45_000;

export function HeroBanner({
  movies,
  paused = false,
}: {
  movies: UnifiedMovie[];
  paused?: boolean;
}) {
  const featured = useMemo(() => movies.slice(0, 8), [movies]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [trailerEmbed, setTrailerEmbed] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, UnifiedMovieDetail | null>>({});
  const inflightRef = useRef<Set<string>>(new Set());

  const [isBgTrailerPlaying, setIsBgTrailerPlaying] = useState(false);
  const [bgMuted, setBgMuted] = useState(true);
  const bgIframeRef = useRef<HTMLIFrameElement>(null);

  const {
    hydrated,
    isAdmin,
    sources,
    prefs,
    updatePrefs,
    isFavorite,
    toggleFavorite,
    openQuickView,
    quickViewMovie,
    isSourcesDrawerOpen,
  } = useStore();

  const current = featured[activeIdx] || featured[0];
  const currentKey = current ? `${current.primarySourceId}:${current.primarySlug}` : '';

  const fetchMovieDetail = useCallback(
    (movie: UnifiedMovie) => {
      const key = `${movie.primarySourceId}:${movie.primarySlug}`;
      if (key in detailCache || inflightRef.current.has(key)) return;

      inflightRef.current.add(key);
      fetch('/api/movie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sources,
          primarySourceId: movie.primarySourceId,
          slug: movie.primarySlug,
          title: movie.name,
          originName: movie.originName,
          year: movie.year,
          previewOnly: true,
        }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<UnifiedMovieDetail>) : null))
        .then((data) => {
          setDetailCache((prev) => ({ ...prev, [key]: data }));
        })
        .catch(() => {
          setDetailCache((prev) => ({ ...prev, [key]: null }));
        })
        .finally(() => {
          inflightRef.current.delete(key);
        });
    },
    [detailCache, sources]
  );

  // Fetch active movie detail immediately
  useEffect(() => {
    if (current) fetchMovieDetail(current);
  }, [current, fetchMovieDetail]);

  // Background prefetch remaining featured movies to discover YouTube trailer candidates
  useEffect(() => {
    if (featured.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      featured.forEach((m, idx) => {
        setTimeout(() => {
          if (!cancelled) fetchMovieDetail(m);
        }, idx * 280);
      });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [featured, fetchMovieDetail]);

  const trailerCandidates = useMemo(() => {
    const out: { index: number; previewUrl: string }[] = [];
    featured.forEach((m, idx) => {
      const key = `${m.primarySourceId}:${m.primarySlug}`;
      const det = detailCache[key];
      const previewUrl = buildYouTubeHeroPreviewUrl(det?.movie.trailerUrl);
      if (previewUrl) {
        out.push({ index: idx, previewUrl });
      }
    });
    return out;
  }, [featured, detailCache]);

  const blockedByOverlay = Boolean(
    paused || trailerEmbed || quickViewMovie || isSourcesDrawerOpen
  );

  // Stop background trailer if disabled or modal/drawer opened
  useEffect(() => {
    if (!prefs.autoPlayHeroTrailer || blockedByOverlay) {
      setIsBgTrailerPlaying(false);
    }
  }, [prefs.autoPlayHeroTrailer, blockedByOverlay]);

  // Regular slide rotation when idle trailer is NOT playing
  useEffect(() => {
    if (featured.length <= 1 || hovered || blockedByOverlay || isBgTrailerPlaying) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % featured.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [featured.length, hovered, blockedByOverlay, isBgTrailerPlaying]);

  // Netflix-style idle detection: after HERO_IDLE_MS with no input, play a random trailer
  useEffect(() => {
    if (
      !prefs.autoPlayHeroTrailer ||
      blockedByOverlay ||
      isBgTrailerPlaying ||
      trailerCandidates.length === 0
    ) {
      return;
    }

    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const startRandomBgTrailer = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof window !== 'undefined' && window.scrollY > 260) return;
      const chosen = pickRandomTrailerCandidate(trailerCandidates, activeIdx);
      if (chosen) {
        setActiveIdx(chosen.index);
        setBgMuted(true);
        setIsBgTrailerPlaying(true);
      }
    };

    const scheduleIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(startRandomBgTrailer, HERO_IDLE_MS);
    };

    scheduleIdle();

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'keydown',
      'wheel',
      'touchstart',
      'pointerdown',
    ];
    events.forEach((ev) => window.addEventListener(ev, scheduleIdle, { passive: true }));

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, scheduleIdle));
    };
  }, [
    prefs.autoPlayHeroTrailer,
    blockedByOverlay,
    isBgTrailerPlaying,
    trailerCandidates,
    activeIdx,
  ]);

  // Stop background trailer if user scrolls down past hero or leaves tab
  useEffect(() => {
    if (!isBgTrailerPlaying) return;
    const onScroll = () => {
      if (window.scrollY > 300) {
        setIsBgTrailerPlaying(false);
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        setIsBgTrailerPlaying(false);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isBgTrailerPlaying]);

  // Continuous random trailer rotation while idle trailer is playing
  useEffect(() => {
    if (!isBgTrailerPlaying || trailerCandidates.length <= 1) return;
    const timer = setInterval(() => {
      const next = pickRandomTrailerCandidate(trailerCandidates, activeIdx);
      if (next) {
        setActiveIdx(next.index);
        setBgMuted(true);
      }
    }, HERO_TRAILER_ROTATE_MS);
    return () => clearInterval(timer);
  }, [isBgTrailerPlaying, trailerCandidates, activeIdx]);

  const handleToggleBgMute = () => {
    const nextMuted = !bgMuted;
    setBgMuted(nextMuted);
    const win = bgIframeRef.current?.contentWindow;
    if (win) {
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: nextMuted ? 'mute' : 'unMute',
          args: [],
        }),
        '*'
      );
    }
  };

  const handleNextRandomTrailer = () => {
    const next = pickRandomTrailerCandidate(trailerCandidates, activeIdx);
    if (next) {
      setActiveIdx(next.index);
      setBgMuted(true);
      setIsBgTrailerPlaying(true);
    }
  };

  if (!current) return null;

  const detail = detailCache[currentKey];
  const backdrop = detail?.movie.thumbUrl || current.thumbUrl || current.posterUrl;
  const fav = isFavorite(current.canonicalKey, current.primarySlug);
  const youtubeEmbed = extractYouTubeEmbedUrl(detail?.movie.trailerUrl);
  const bgPreviewUrl = buildYouTubeHeroPreviewUrl(detail?.movie.trailerUrl);
  const genres = detail?.movie.categories.slice(0, 4) || [];
  const synopsis = detail?.movie.content || '';

  return (
    <section
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative overflow-hidden border-b border-cinema-border/60 bg-cinema-bg"
    >
      {backdrop && (
        <img
          src={backdrop}
          alt={current.name}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 transition-opacity duration-500"
        />
      )}

      {isBgTrailerPlaying && bgPreviewUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <iframe
            ref={bgIframeRef}
            key={bgPreviewUrl}
            src={bgPreviewUrl}
            title={`Trailer nền ${current.name}`}
            allow="autoplay; encrypted-media; picture-in-picture"
            className="h-full w-full scale-[1.35] border-0 opacity-85 transition-opacity duration-700"
          />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-cinema-bg via-cinema-bg/85 to-cinema-bg/20" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-cinema-bg via-cinema-bg/35 to-cinema-bg/40" />

      <div className="relative mx-auto min-h-[380px] sm:min-h-[540px] max-w-7xl px-4 py-6 sm:px-6 sm:py-10 flex flex-col justify-between gap-5 sm:gap-6">
        {/* Top-right Netflix-style idle trailer controls */}
        <div
          className={`flex flex-wrap items-center gap-2 ${
            hydrated && prefs.christmasTheme ? 'justify-between' : 'justify-end'
          }`}
        >
          {hydrated && prefs.christmasTheme && (
            <span
              data-christmas-badge="true"
              className="inline-flex items-center gap-1.5 rounded-full border border-cinema-crimson/45 bg-cinema-crimson/15 px-3 py-1.5 text-xs font-medium text-cinema-gold backdrop-blur-md"
            >
              <Snowflake className="h-3.5 w-3.5 text-cinema-gold" />
              <span>Giáng sinh an lành · Phim hay mùa lễ hội</span>
            </span>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isBgTrailerPlaying && bgPreviewUrl ? (
            <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-cinema-gold/40 bg-cinema-bg/85 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
              <span className="inline-flex items-center gap-1.5 pr-1 font-medium text-cinema-gold">
                <span className="h-2 w-2 animate-pulse rounded-full bg-cinema-gold" />
                Đang phát trailer tự động
              </span>

              <button
                type="button"
                onClick={handleToggleBgMute}
                aria-label={bgMuted ? 'Bật tiếng trailer' : 'Tắt tiếng trailer'}
                className="inline-flex items-center gap-1 rounded-full border border-cinema-border bg-cinema-surface px-2.5 py-1 text-cinema-text hover:border-cinema-gold"
              >
                {bgMuted ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-cinema-muted" />
                    <span>Bật tiếng</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-cinema-gold" />
                    <span>Tắt tiếng</span>
                  </>
                )}
              </button>

              {trailerCandidates.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextRandomTrailer}
                  className="inline-flex items-center gap-1 rounded-full border border-cinema-border bg-cinema-surface px-2.5 py-1 text-cinema-text hover:border-cinema-gold"
                >
                  <Shuffle className="h-3.5 w-3.5 text-cinema-gold" />
                  <span>Trailer khác</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsBgTrailerPlaying(false)}
                className="inline-flex items-center gap-1 rounded-full border border-cinema-border bg-cinema-surface px-2.5 py-1 text-cinema-muted hover:text-cinema-text"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Dừng</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => updatePrefs({ autoPlayHeroTrailer: !prefs.autoPlayHeroTrailer })}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-colors ${
              prefs.autoPlayHeroTrailer
                ? 'border-cinema-border bg-cinema-bg/75 text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text'
                : 'border-cinema-crimson/40 bg-cinema-crimson/10 text-cinema-crimson'
            }`}
          >
            {prefs.autoPlayHeroTrailer ? 'Tự phát trailer: Bật' : 'Tự phát trailer: Tắt'}
          </button>
          </div>
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <ImdbBadge
                imdbId={detail?.movie.imdbId ?? current.imdbId}
                imdbScore={detail?.movie.imdbScore ?? current.imdbScore}
                imdbVotes={detail?.movie.imdbVotes ?? current.imdbVotes}
                tmdbScore={detail?.movie.tmdbScore ?? current.tmdbScore}
                size="md"
                asLink
              />
              {current.quality && (
                <span className="rounded-md bg-cinema-gold px-2 py-0.5 font-mono font-bold text-cinema-bg">
                  {current.quality}
                </span>
              )}
              {current.year && (
                <span className="rounded-md border border-cinema-border bg-cinema-surface/80 px-2 py-0.5 font-mono text-cinema-text">
                  {current.year}
                </span>
              )}
              {current.episodeCurrent && (
                <span className="rounded-md border border-cinema-border bg-cinema-surface/80 px-2 py-0.5 text-cinema-text">
                  {current.episodeCurrent}
                </span>
              )}
              {isAdmin && (
                <span className="inline-flex items-center gap-1 rounded-md border border-cinema-gold/40 bg-cinema-gold/10 px-2 py-0.5 text-cinema-gold">
                  <Layers className="h-3.5 w-3.5" />
                  {current.sources.map((s) => s.sourceName).join(' + ')}
                </span>
              )}
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-cinema-text sm:text-5xl leading-tight">
                {current.name}
              </h1>
              <p className="mt-1.5 text-sm text-cinema-muted sm:text-base">
                {current.originName}
                {current.time ? ` · ${current.time}` : ''}
                {current.lang ? ` · ${current.lang}` : ''}
              </p>
            </div>

            {genres.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {genres.map((g) => (
                  <Link
                    key={g.slug}
                    href={`/browse/${encodeURIComponent(`the-loai:${g.slug}`)}`}
                    className="rounded-lg border border-cinema-border/80 bg-cinema-surface/75 px-2.5 py-1 text-xs text-cinema-text hover:border-cinema-gold hover:text-cinema-gold transition-colors"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            )}

            {synopsis && (
              <p className="line-clamp-2 sm:line-clamp-3 max-w-xl text-xs sm:text-sm leading-relaxed text-cinema-text/85">
                {synopsis}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={buildWatchHref(current)}
                className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-5 py-2.5 text-sm font-bold text-cinema-bg shadow-lg shadow-cinema-gold/15 hover:bg-cinema-goldHover transition-colors"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Xem ngay</span>
              </Link>

              {youtubeEmbed && (
                <button
                  type="button"
                  onClick={() => {
                    setIsBgTrailerPlaying(false);
                    setTrailerEmbed(youtubeEmbed);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-surface/85 px-4 py-2.5 text-sm font-semibold text-cinema-text hover:border-cinema-gold/60 transition-colors"
                >
                  <Film className="h-4 w-4 text-cinema-gold" />
                  <span>Xem trailer</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openQuickView(current)}
                className="inline-flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-surface/85 px-4 py-2.5 text-sm font-semibold text-cinema-text hover:border-cinema-gold/60 transition-colors"
              >
                <Info className="h-4 w-4 text-cinema-gold" />
                <span>Chi tiết nhanh</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  toggleFavorite({
                    canonicalKey: current.canonicalKey,
                    sourceId: current.primarySourceId,
                    slug: current.primarySlug,
                    name: current.name,
                    originName: current.originName,
                    posterUrl: current.posterUrl,
                    thumbUrl: current.thumbUrl,
                    year: current.year,
                    quality: current.quality,
                    episodeCurrent: current.episodeCurrent,
                  })
                }
                aria-label={fav ? 'Bỏ yêu thích' : 'Lưu yêu thích'}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                  fav
                    ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
                    : 'border-cinema-border bg-cinema-surface/85 text-cinema-text hover:border-cinema-gold/50'
                }`}
              >
                {fav ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                <span>{fav ? 'Đã lưu' : 'Yêu thích'}</span>
              </button>
            </div>
          </div>

          {featured.length > 1 && (
            <div className="no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto pb-1 self-start lg:self-end flex-nowrap sm:flex-wrap">
              {featured.map((item, idx) => (
                <button
                  key={item.canonicalKey}
                  type="button"
                  onClick={() => {
                    setIsBgTrailerPlaying(false);
                    setActiveIdx(idx);
                  }}
                  aria-label={`Chọn phim ${item.name}`}
                  className={`group relative shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                    idx === activeIdx
                      ? 'border-cinema-gold scale-105 shadow-lg shadow-cinema-gold/20'
                      : 'border-white/15 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={item.posterUrl || item.thumbUrl}
                    alt={item.name}
                    className="h-14 w-10 sm:h-18 sm:w-12 object-cover bg-cinema-elevated"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <TrailerModal
        title={current.name}
        embedUrl={trailerEmbed}
        onClose={() => setTrailerEmbed(null)}
      />
    </section>
  );
}
