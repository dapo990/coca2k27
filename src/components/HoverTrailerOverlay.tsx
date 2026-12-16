'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Check,
  ExternalLink,
  Info,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ImdbBadge } from './ImdbBadge';
import { buildWatchHref } from './MovieCard';
import { useStore } from './StoreProvider';
import { buildYouTubeHeroPreviewUrl } from '@/lib/youtube';
import type { UnifiedMovie, UnifiedMovieDetail } from '@/lib/types';

export function HoverTrailerOverlay({
  movie,
  detail,
  onClose,
}: {
  movie: UnifiedMovie | null;
  detail: UnifiedMovieDetail | null | undefined;
  onClose: () => void;
}) {
  const { isFavorite, toggleFavorite, openQuickView, isAdmin } = useStore();
  const [muted, setMuted] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setMuted(true);
  }, [movie?.canonicalKey]);

  useEffect(() => {
    if (!movie) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [movie, onClose]);

  if (!movie) return null;

  const previewUrl = buildYouTubeHeroPreviewUrl(detail?.movie.trailerUrl);
  const backdrop = detail?.movie.thumbUrl || movie.thumbUrl || movie.posterUrl;
  const fav = isFavorite(movie.canonicalKey, movie.primarySlug);
  const genres = detail?.movie.categories.slice(0, 4) || [];
  const synopsis = detail?.movie.content || '';
  const youtubeSearchHref = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${movie.name} trailer`
  )}`;

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    const win = iframeRef.current?.contentWindow;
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

  return (
    <div
      data-hover-trailer-stage="true"
      data-hover-trailer-movie={movie.name}
      role="dialog"
      aria-modal="true"
      aria-label={`Trailer ${movie.name}`}
      className="fixed inset-0 z-[45] h-[100dvh] overflow-y-auto bg-[#07080B]"
    >
      {previewUrl ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <iframe
            ref={iframeRef}
            key={previewUrl}
            src={previewUrl}
            title={`Trailer ${movie.name}`}
            allow="autoplay; encrypted-media; picture-in-picture"
            className="h-full w-full scale-[1.18] border-0 opacity-90"
          />
        </div>
      ) : backdrop ? (
        <img
          src={backdrop}
          alt={movie.name}
          className="hover-cinema-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
      ) : null}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07080B] via-[#07080B]/75 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07080B] via-transparent to-[#07080B]/50" />

      <div className="relative mx-auto flex h-full max-w-7xl flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cinema-gold/40 bg-cinema-bg/85 px-3 py-1.5 text-xs font-semibold text-cinema-gold backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Đang xem trước trailer (giữ chuột 5s)</span>
            </span>

            {detail === undefined && !previewUrl && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cinema-border bg-cinema-surface/85 px-3 py-1.5 text-xs text-cinema-muted backdrop-blur-md">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cinema-gold" />
                <span>Đang tải trailer...</span>
              </span>
            )}

            {detail !== undefined && !previewUrl && (
              <span className="inline-flex items-center gap-2 rounded-full border border-cinema-border bg-cinema-surface/85 px-3 py-1.5 text-xs text-cinema-muted backdrop-blur-md">
                <span>Phim chưa có trailer YouTube</span>
                <a
                  href={youtubeSearchHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-cinema-gold hover:underline"
                >
                  <span>Tìm trailer trên YouTube</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trailer và quay lại trang chủ"
            className="inline-flex items-center gap-1.5 rounded-full border border-cinema-border bg-cinema-bg/85 px-4 py-2 text-xs font-semibold text-cinema-text backdrop-blur-md hover:border-cinema-gold hover:text-cinema-gold transition-colors"
          >
            <X className="h-4 w-4" />
            <span>Quay lại (Esc)</span>
          </button>
        </div>

        <div className="max-w-2xl space-y-4 pb-safe">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <ImdbBadge
              imdbId={detail?.movie.imdbId ?? movie.imdbId}
              imdbScore={detail?.movie.imdbScore ?? movie.imdbScore}
              imdbVotes={detail?.movie.imdbVotes ?? movie.imdbVotes}
              tmdbScore={detail?.movie.tmdbScore ?? movie.tmdbScore}
              size="md"
              asLink
            />
            {movie.quality && (
              <span className="rounded-md bg-cinema-gold px-2 py-0.5 font-mono font-bold text-cinema-bg">
                {movie.quality}
              </span>
            )}
            {movie.year && (
              <span className="rounded-md border border-cinema-border bg-cinema-surface/80 px-2 py-0.5 font-mono text-cinema-text">
                {movie.year}
              </span>
            )}
            {movie.episodeCurrent && (
              <span className="rounded-md border border-cinema-border bg-cinema-surface/80 px-2 py-0.5 text-cinema-text">
                {movie.episodeCurrent}
              </span>
            )}
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-md border border-cinema-gold/40 bg-cinema-gold/10 px-2 py-0.5 text-cinema-gold">
                <Layers className="h-3.5 w-3.5" />
                {movie.sources.map((s) => s.sourceName).join(' + ')}
              </span>
            )}
          </div>

          <div>
            <h2 className="text-3xl font-bold tracking-tight text-cinema-text sm:text-5xl leading-tight">
              {movie.name}
            </h2>
            <p className="mt-1.5 text-sm text-cinema-muted sm:text-base">
              {movie.originName}
              {movie.time ? ` · ${movie.time}` : ''}
              {movie.lang ? ` · ${movie.lang}` : ''}
            </p>
          </div>

          {genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {genres.map((g) => (
                <Link
                  key={g.slug}
                  href={`/browse/${encodeURIComponent(`the-loai:${g.slug}`)}`}
                  onClick={onClose}
                  className="rounded-lg border border-cinema-border/80 bg-cinema-surface/75 px-2.5 py-1 text-xs text-cinema-text hover:border-cinema-gold hover:text-cinema-gold transition-colors"
                >
                  {g.name}
                </Link>
              ))}
            </div>
          )}

          {synopsis && (
            <p className="line-clamp-3 max-w-xl text-sm leading-relaxed text-cinema-text/85">
              {synopsis}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href={buildWatchHref(movie)}
              onClick={onClose}
              className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-5 py-2.5 text-sm font-bold text-cinema-bg shadow-lg shadow-cinema-gold/15 hover:bg-cinema-goldHover transition-colors"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Xem ngay</span>
            </Link>

            {previewUrl && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Bật tiếng trailer' : 'Tắt tiếng trailer'}
                className="inline-flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-surface/85 px-4 py-2.5 text-sm font-semibold text-cinema-text hover:border-cinema-gold/60 transition-colors"
              >
                {muted ? (
                  <>
                    <VolumeX className="h-4 w-4 text-cinema-muted" />
                    <span>Bật tiếng</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4 text-cinema-gold" />
                    <span>Tắt tiếng</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => openQuickView(movie)}
              className="inline-flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-surface/85 px-4 py-2.5 text-sm font-semibold text-cinema-text hover:border-cinema-gold/60 transition-colors"
            >
              <Info className="h-4 w-4 text-cinema-gold" />
              <span>Chi tiết nhanh</span>
            </button>

            <button
              type="button"
              onClick={() =>
                toggleFavorite({
                  canonicalKey: movie.canonicalKey,
                  sourceId: movie.primarySourceId,
                  slug: movie.primarySlug,
                  name: movie.name,
                  originName: movie.originName,
                  posterUrl: movie.posterUrl,
                  thumbUrl: movie.thumbUrl,
                  year: movie.year,
                  quality: movie.quality,
                  episodeCurrent: movie.episodeCurrent,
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
      </div>
    </div>
  );
}
