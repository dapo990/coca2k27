'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Check, Film, Info, Play } from 'lucide-react';
import { ImdbBadge } from './ImdbBadge';
import { useStore } from './StoreProvider';
import { resolveMovieWatchBadge } from '@/lib/watchUtils';
import type { UnifiedMovie } from '@/lib/types';

export function buildWatchHref(movie: {
  primarySourceId: string;
  primarySlug: string;
  name: string;
  originName?: string;
  year?: number;
  episodeSlug?: string;
}): string {
  const params = new URLSearchParams();
  if (movie.name) params.set('title', movie.name);
  if (movie.originName) params.set('origin', movie.originName);
  if (movie.year) params.set('year', String(movie.year));
  if (movie.episodeSlug) params.set('ep', movie.episodeSlug);
  const qs = params.toString();
  return `/watch/${encodeURIComponent(movie.primarySourceId)}/${encodeURIComponent(
    movie.primarySlug
  )}${qs ? `?${qs}` : ''}`;
}

export function MovieCard({
  movie,
  onHoverStart,
  onHoverEnd,
  isHoverCountdownActive = false,
  hoverDelayMs = 5000,
}: {
  movie: UnifiedMovie;
  onHoverStart?: (movie: UnifiedMovie) => void;
  onHoverEnd?: (movie: UnifiedMovie) => void;
  isHoverCountdownActive?: boolean;
  hoverDelayMs?: number;
}) {
  const { openQuickView, isAdmin, history, watchedMap } = useStore();
  const watchBadge = useMemo(
    () => resolveMovieWatchBadge(movie, history, watchedMap),
    [movie, history, watchedMap]
  );
  const href = buildWatchHref({
    ...movie,
    episodeSlug: watchBadge?.resumeEpisodeSlug,
  });
  const poster = movie.posterUrl || movie.thumbUrl;

  return (
    <Link
      href={href}
      data-movie-card="true"
      onMouseEnter={() => onHoverStart?.(movie)}
      onMouseLeave={() => onHoverEnd?.(movie)}
      onClick={() => onHoverEnd?.(movie)}
      className="group relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-cinema-border/70 bg-cinema-surface transition-all duration-200 hover:-translate-y-1 hover:border-cinema-gold/60 hover:shadow-xl hover:shadow-black/40"
    >
      <div className="relative aspect-[2/3] w-full shrink-0 overflow-hidden bg-cinema-elevated">
        {poster ? (
          <img
            src={poster}
            alt={movie.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-cinema-muted">
            <Film className="h-10 w-10 opacity-40" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-cinema-bg via-transparent to-black/30 opacity-85" />

        <div className="absolute left-2 top-2 right-10 flex flex-wrap gap-1">
          <ImdbBadge
            imdbId={movie.imdbId}
            imdbScore={movie.imdbScore}
            imdbVotes={movie.imdbVotes}
            tmdbScore={movie.tmdbScore}
            size="sm"
          />
          {movie.quality && (
            <span className="rounded bg-cinema-bg/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cinema-gold backdrop-blur-sm">
              {movie.quality}
            </span>
          )}
          {movie.episodeCurrent && (
            <span className="rounded bg-cinema-bg/85 px-1.5 py-0.5 text-[10px] font-medium text-cinema-text backdrop-blur-sm">
              {movie.episodeCurrent}
            </span>
          )}
        </div>

        {isAdmin && movie.sources.length > 0 && (
          <div
            className={`absolute left-2 right-2 flex flex-wrap gap-1 ${
              watchBadge ? 'bottom-8' : 'bottom-2'
            }`}
          >
            {movie.sources.map((src) => (
              <span
                key={src.sourceId}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm ${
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
            <div className="px-2">
              <span
                data-watch-badge-label="true"
                className={`inline-flex max-w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow backdrop-blur-sm ${
                  watchBadge.status === 'watched'
                    ? 'bg-emerald-500/90 text-cinema-bg'
                    : 'border border-cinema-gold/50 bg-cinema-bg/90 text-cinema-gold'
                }`}
              >
                {watchBadge.status === 'watched' && <Check className="h-3 w-3 shrink-0" />}
                <span className="truncate">{watchBadge.label}</span>
              </span>
            </div>
            {!isHoverCountdownActive && (
              <div className="h-1.5 w-full bg-black/75">
                <div
                  data-watch-progress-bar="true"
                  className={`h-full transition-all ${
                    watchBadge.status === 'watched' ? 'bg-emerald-400' : 'bg-cinema-gold'
                  }`}
                  style={{ width: `${watchBadge.progressPct}%` }}
                />
              </div>
            )}
          </div>
        )}

        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cinema-gold text-cinema-bg shadow-lg">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openQuickView(movie);
          }}
          aria-label={`Xem nhanh ${movie.name}`}
          title="Xem nhanh"
          className="absolute right-2 top-2 z-10 rounded-lg bg-cinema-bg/85 p-1.5 text-cinema-text opacity-90 sm:opacity-0 backdrop-blur-sm transition-opacity hover:text-cinema-gold group-hover:opacity-100 focus:opacity-100"
        >
          <Info className="h-3.5 w-3.5" />
        </button>

        {isHoverCountdownActive && (
          <>
            <span
              data-hover-countdown="true"
              className="pointer-events-none absolute inset-x-2 top-9 z-10 truncate rounded-full border border-cinema-gold/50 bg-cinema-bg/90 px-2 py-0.5 text-center text-[10px] font-semibold text-cinema-gold shadow backdrop-blur-sm"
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

      <div className="flex h-[96px] shrink-0 flex-col justify-between overflow-hidden p-2.5">
        <div>
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-cinema-text group-hover:text-cinema-gold transition-colors">
            {movie.name}
          </h3>
          <p className="mt-0.5 line-clamp-1 min-h-[1rem] text-xs text-cinema-muted">
            {movie.originName || '\u00A0'}
          </p>
        </div>
        <div className="mt-auto flex items-center justify-between pt-1.5 text-[11px] text-cinema-muted">
          <span className="font-mono">{movie.year || '—'}</span>
          {isAdmin && movie.sources.length > 1 && (
            <span className="text-cinema-gold font-medium">
              {movie.sources.length} nguồn
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
