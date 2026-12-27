'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { Check, ChevronLeft, ChevronRight, Flame, Info, Play } from 'lucide-react';
import { ImdbBadge } from './ImdbBadge';
import { buildWatchHref } from './MovieCard';
import { useStore } from './StoreProvider';
import { resolveMovieWatchBadge } from '@/lib/watchUtils';
import type { UnifiedMovie } from '@/lib/types';

export function TopTrendingRail({
  movies,
  onMovieHoverStart,
  onMovieHoverEnd,
  hoverCountdownKey = null,
  hoverDelayMs = 5000,
}: {
  movies: UnifiedMovie[];
  onMovieHoverStart?: (movie: UnifiedMovie) => void;
  onMovieHoverEnd?: (movie: UnifiedMovie) => void;
  hoverCountdownKey?: string | null;
  hoverDelayMs?: number;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const { openQuickView, isAdmin, history, watchedMap } = useStore();

  if (movies.length === 0) return null;

  const scrollRail = (direction: 'left' | 'right') => {
    const el = railRef.current;
    if (!el) return;
    const delta = Math.round(el.clientWidth * 0.75);
    el.scrollBy({
      left: direction === 'left' ? -delta : delta,
      behavior: 'smooth',
    });
  };

  return (
    <section data-home-row="top-trending" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame className="h-5 w-5 text-cinema-gold" />
          <h2 className="text-lg font-bold text-cinema-text sm:text-xl">
            Top 10 thịnh hành
          </h2>
        </div>

        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollRail('left')}
            aria-label="Cuộn trái Top 10"
            className="rounded-xl border border-cinema-border bg-cinema-surface p-2 text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollRail('right')}
            aria-label="Cuộn phải Top 10"
            className="rounded-xl border border-cinema-border bg-cinema-surface p-2 text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={railRef}
        className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
      >
        {movies.map((movie, idx) => {
          const watchBadge = resolveMovieWatchBadge(movie, history, watchedMap);
          const href = buildWatchHref({
            ...movie,
            episodeSlug: watchBadge?.resumeEpisodeSlug,
          });
          const poster = movie.posterUrl || movie.thumbUrl;
          const rank = idx + 1;
          const isCountingDown = hoverCountdownKey === movie.canonicalKey;

          return (
            <div
              key={`top-${movie.canonicalKey}`}
              data-movie-key={movie.canonicalKey}
              onMouseEnter={() => onMovieHoverStart?.(movie)}
              onMouseLeave={() => onMovieHoverEnd?.(movie)}
              onClick={() => onMovieHoverEnd?.(movie)}
              className="group relative flex shrink-0 snap-start items-end gap-1.5"
            >
              <span
                aria-hidden="true"
                className="min-w-[26px] sm:min-w-[42px] shrink-0 select-none text-right font-mono text-4xl sm:text-6xl font-black leading-none tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-cinema-gold via-cinema-gold/70 to-cinema-surface/20 pr-0.5"
              >
                {rank}
              </span>

              <div
                data-movie-card="true"
                className="relative flex w-[122px] sm:w-[170px] shrink-0 flex-col overflow-hidden rounded-xl border border-cinema-border/80 bg-cinema-surface transition-all duration-200 group-hover:-translate-y-1 group-hover:border-cinema-gold/60"
              >
                <Link href={href} className="block">
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-cinema-elevated">
                    {poster && (
                      <img
                        src={poster}
                        alt={movie.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-cinema-bg via-transparent to-black/25" />

                    <div className="absolute left-1.5 top-1.5 right-8 flex flex-wrap gap-1">
                      <ImdbBadge
                        imdbId={movie.imdbId}
                        imdbScore={movie.imdbScore}
                        imdbVotes={movie.imdbVotes}
                        tmdbScore={movie.tmdbScore}
                        size="sm"
                      />
                      {movie.quality && (
                        <span className="rounded bg-cinema-bg/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cinema-gold">
                          {movie.quality}
                        </span>
                      )}
                    </div>

                    {isAdmin && (
                      <div
                        className={`absolute left-1.5 right-1.5 flex flex-wrap gap-1 ${
                          watchBadge ? 'bottom-8' : 'bottom-1.5'
                        }`}
                      >
                        {movie.sources.slice(0, 2).map((src) => (
                          <span
                            key={src.sourceId}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              src.supportsHls
                                ? 'bg-cinema-gold/90 text-cinema-bg'
                                : 'bg-cinema-elevated/90 text-cinema-text'
                            }`}
                          >
                            {src.sourceName}
                          </span>
                        ))}
                      </div>
                    )}

                    {watchBadge && (
                      <div
                        data-watch-status={watchBadge.status}
                        className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] flex flex-col gap-1"
                      >
                        <div className="px-1.5">
                          <span
                            data-watch-badge-label="true"
                            className={`inline-flex max-w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow backdrop-blur-sm ${
                              watchBadge.status === 'watched'
                                ? 'bg-emerald-500/90 text-cinema-bg'
                                : 'border border-cinema-gold/50 bg-cinema-bg/90 text-cinema-gold'
                            }`}
                          >
                            {watchBadge.status === 'watched' && (
                              <Check className="h-3 w-3 shrink-0" />
                            )}
                            <span className="truncate">{watchBadge.label}</span>
                          </span>
                        </div>
                        {!isCountingDown && (
                          <div className="h-1.5 w-full bg-black/75">
                            <div
                              data-watch-progress-bar="true"
                              className={`h-full transition-all ${
                                watchBadge.status === 'watched'
                                  ? 'bg-emerald-400'
                                  : 'bg-cinema-gold'
                              }`}
                              style={{ width: `${watchBadge.progressPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cinema-gold text-cinema-bg shadow-lg">
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </span>
                    </div>

                    {isCountingDown && (
                      <>
                        <span
                          data-hover-countdown="true"
                          className="pointer-events-none absolute inset-x-1.5 top-8 z-10 truncate rounded-full border border-cinema-gold/50 bg-cinema-bg/90 px-2 py-0.5 text-center text-[10px] font-semibold text-cinema-gold shadow backdrop-blur-sm"
                        >
                          Giữ 5s xem trailer...
                        </span>
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1 bg-black/50">
                          <div
                            key={movie.canonicalKey}
                            className="hover-trailer-progress-bar h-full w-full bg-cinema-gold"
                            style={{ animationDuration: `${hoverDelayMs}ms` }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={() => openQuickView(movie)}
                  aria-label={`Xem nhanh ${movie.name}`}
                  className="absolute right-1.5 top-1.5 z-10 rounded-lg bg-cinema-bg/85 p-1.5 text-cinema-text opacity-90 sm:opacity-0 transition-opacity hover:text-cinema-gold group-hover:opacity-100 focus:opacity-100"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>

                <Link href={href} className="flex h-[54px] shrink-0 flex-col justify-between p-2">
                  <h3 className="line-clamp-1 text-xs font-semibold text-cinema-text group-hover:text-cinema-gold">
                    {movie.name}
                  </h3>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-cinema-muted">
                    {movie.episodeCurrent || movie.year || '—'}
                  </p>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
