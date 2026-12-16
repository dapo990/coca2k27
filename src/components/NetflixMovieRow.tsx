'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MovieCard } from './MovieCard';
import {
  HOME_ROW_VISIBLE_LIMIT,
  type HomeBadgeTone,
  type HomeSectionDef,
} from '@/lib/homeDiscovery';
import type { UnifiedMovie } from '@/lib/types';

const BADGE_TONE_CLASSES: Record<HomeBadgeTone, string> = {
  marvel: 'bg-[#E50914] text-white',
  dc: 'bg-[#0476F2] text-white',
  ghibli: 'bg-sky-600 text-white',
  pixar: 'bg-cyan-400 text-[#0D0E12]',
  dreamworks: 'bg-indigo-500 text-white',
  a24: 'bg-zinc-100 text-[#0D0E12]',
  imdb: 'bg-[#F5C518] text-[#0D0E12]',
  oscar: 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-[#0D0E12]',
  awards: 'bg-gradient-to-r from-emerald-400 to-teal-300 text-[#0D0E12]',
  tvb: 'bg-gradient-to-r from-rose-600 via-red-600 to-amber-500 text-white',
};

export function NetflixMovieRow({
  section,
  movies,
  loading,
  onVisible,
  onMovieHoverStart,
  onMovieHoverEnd,
  hoverCountdownKey,
  hoverDelayMs,
}: {
  section: HomeSectionDef;
  movies: UnifiedMovie[] | undefined;
  loading: boolean;
  onVisible?: (sectionId: string) => void;
  onMovieHoverStart: (movie: UnifiedMovie) => void;
  onMovieHoverEnd: (movie: UnifiedMovie) => void;
  hoverCountdownKey: string | null;
  hoverDelayMs: number;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (movies !== undefined || loading || !onVisible) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      onVisible(section.id);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onVisible(section.id);
          observer.disconnect();
        }
      },
      { rootMargin: '450px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [movies, loading, onVisible, section.id]);

  const scrollRail = (direction: 'left' | 'right') => {
    const el = railRef.current;
    if (!el) return;
    const delta = Math.round(el.clientWidth * 0.75);
    el.scrollBy({
      left: direction === 'left' ? -delta : delta,
      behavior: 'smooth',
    });
  };

  const items = (movies || []).slice(0, HOME_ROW_VISIBLE_LIMIT);
  const showSkeleton = movies === undefined || (loading && items.length === 0);

  return (
    <section
      ref={sectionRef}
      id={`row-${section.id}`}
      data-home-row={section.id}
      className="space-y-3 scroll-mt-24"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {section.badge && (
            <span
              className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-black tracking-wider shadow-sm ${
                section.badgeTone ? BADGE_TONE_CLASSES[section.badgeTone] : 'bg-[#E50914] text-white'
              }`}
            >
              {section.badge}
            </span>
          )}
          <h2 className="truncate text-lg font-bold text-cinema-text sm:text-xl">
            {section.title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollRail('left')}
              aria-label={`Cuộn trái ${section.title}`}
              className="rounded-lg border border-cinema-border bg-cinema-surface p-1.5 text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail('right')}
              aria-label={`Cuộn phải ${section.title}`}
              className="rounded-lg border border-cinema-border bg-cinema-surface p-1.5 text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <Link
            href={section.href}
            className="inline-flex items-center gap-1 text-xs font-medium text-cinema-muted hover:text-cinema-gold"
          >
            <span>Xem thêm</span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {showSkeleton ? (
        <div className="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-2 pt-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="w-[138px] sm:w-[175px] md:w-[190px] shrink-0 overflow-hidden rounded-xl border border-cinema-border/40 bg-cinema-surface animate-pulse"
            >
              <div className="aspect-[2/3] w-full bg-cinema-elevated/80" />
              <div className="h-[96px] p-2.5" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-cinema-border bg-cinema-surface/50 p-5 text-sm text-cinema-muted">
          Chưa tải được phim cho mục này. Kiểm tra lại cấu hình nguồn phim.
        </div>
      ) : (
        <div
          ref={railRef}
          className="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-2 pt-1 snap-x snap-mandatory"
        >
          {items.map((movie) => (
            <div
              key={`${section.id}-${movie.canonicalKey}`}
              data-movie-key={movie.canonicalKey}
              className="w-[138px] sm:w-[175px] md:w-[190px] shrink-0 snap-start flex flex-col"
            >
              <MovieCard
                movie={movie}
                onHoverStart={onMovieHoverStart}
                onHoverEnd={onMovieHoverEnd}
                isHoverCountdownActive={hoverCountdownKey === movie.canonicalKey}
                hoverDelayMs={hoverDelayMs}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
