'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Check, Film, Layers, Loader2, Lock, Play, X } from 'lucide-react';
import { ImdbBadge } from './ImdbBadge';
import { buildWatchHref } from './MovieCard';
import { PlaylistMenu } from './PlaylistMenu';
import { useStore } from './StoreProvider';
import { TrailerModal } from './TrailerModal';
import { extractYouTubeEmbedUrl } from '@/lib/youtube';
import type { UnifiedMovieDetail } from '@/lib/types';

export function QuickViewModal() {
  const {
    quickViewMovie,
    closeQuickView,
    user,
    setAuthModalOpen,
    isAdmin,
    sources,
    isFavorite,
    toggleFavorite,
  } = useStore();

  const [detail, setDetail] = useState<UnifiedMovieDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [trailerEmbed, setTrailerEmbed] = useState<string | null>(null);

  useEffect(() => {
    if (!quickViewMovie) {
      setDetail(null);
      setTrailerEmbed(null);
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !trailerEmbed) {
        closeQuickView();
      }
    };
    window.addEventListener('keydown', onKey);

    let cancelled = false;
    setLoading(true);
    setDetail(null);

    fetch('/api/movie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sources,
        primarySourceId: quickViewMovie.primarySourceId,
        slug: quickViewMovie.primarySlug,
        title: quickViewMovie.name,
        originName: quickViewMovie.originName,
        year: quickViewMovie.year,
        previewOnly: !user,
      }),
    })
      .then((res) => (res.ok ? (res.json() as Promise<UnifiedMovieDetail>) : null))
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [quickViewMovie, sources, user, closeQuickView, trailerEmbed]);

  if (!quickViewMovie) return null;

  const backdrop = detail?.movie.thumbUrl || quickViewMovie.thumbUrl || quickViewMovie.posterUrl;
  const poster = detail?.movie.posterUrl || quickViewMovie.posterUrl || quickViewMovie.thumbUrl;
  const fav = isFavorite(quickViewMovie.canonicalKey, quickViewMovie.primarySlug);
  const youtubeEmbed = extractYouTubeEmbedUrl(detail?.movie.trailerUrl);
  const watchHref = buildWatchHref(quickViewMovie);

  return (
    <div
      onClick={closeQuickView}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Xem nhanh ${quickViewMovie.name}`}
        className="pb-safe relative w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-cinema-border bg-cinema-surface shadow-2xl"
      >
        <div className="relative h-48 sm:h-56 w-full overflow-hidden bg-cinema-elevated">
          {backdrop && (
            <img
              src={backdrop}
              alt={quickViewMovie.name}
              className="h-full w-full object-cover opacity-60"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-cinema-surface via-cinema-surface/40 to-transparent" />
          <button
            type="button"
            onClick={closeQuickView}
            aria-label="Đóng xem nhanh"
            className="absolute right-3 top-3 rounded-xl bg-cinema-bg/80 p-2 text-cinema-text hover:text-cinema-gold"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pb-6 -mt-14 relative z-10 space-y-4">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
            {poster && (
              <img
                src={poster}
                alt={quickViewMovie.name}
                className="h-36 w-24 shrink-0 rounded-xl border border-cinema-border object-cover shadow-lg bg-cinema-elevated"
              />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <h2 className="text-xl font-bold text-cinema-text">
                {detail?.movie.name || quickViewMovie.name}
              </h2>
              <p className="text-xs text-cinema-muted">
                {detail?.movie.originName || quickViewMovie.originName}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <ImdbBadge
                  imdbId={detail?.movie.imdbId ?? quickViewMovie.imdbId}
                  imdbScore={detail?.movie.imdbScore ?? quickViewMovie.imdbScore}
                  imdbVotes={detail?.movie.imdbVotes ?? quickViewMovie.imdbVotes}
                  tmdbScore={detail?.movie.tmdbScore ?? quickViewMovie.tmdbScore}
                  size="md"
                  asLink
                />
                {(detail?.movie.quality || quickViewMovie.quality) && (
                  <span className="rounded bg-cinema-gold px-2 py-0.5 font-mono font-bold text-cinema-bg">
                    {detail?.movie.quality || quickViewMovie.quality}
                  </span>
                )}
                {(detail?.movie.year || quickViewMovie.year) && (
                  <span className="rounded bg-cinema-bg px-2 py-0.5 font-mono text-cinema-text">
                    {detail?.movie.year || quickViewMovie.year}
                  </span>
                )}
                {(detail?.movie.episodeCurrent || quickViewMovie.episodeCurrent) && (
                  <span className="rounded bg-cinema-bg px-2 py-0.5 text-cinema-text">
                    {detail?.movie.episodeCurrent || quickViewMovie.episodeCurrent}
                  </span>
                )}
                {(detail?.movie.time || quickViewMovie.time) && (
                  <span className="rounded bg-cinema-bg px-2 py-0.5 text-cinema-muted">
                    {detail?.movie.time || quickViewMovie.time}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user ? (
              <Link
                href={watchHref}
                onClick={closeQuickView}
                className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-5 py-2.5 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Xem ngay</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeQuickView();
                  setAuthModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-5 py-2.5 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover"
              >
                <Lock className="h-4 w-4" />
                <span>Đăng nhập để xem</span>
              </button>
            )}

            {youtubeEmbed && (
              <button
                type="button"
                onClick={() => setTrailerEmbed(youtubeEmbed)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-bg px-4 py-2.5 text-xs font-semibold text-cinema-text hover:border-cinema-gold/60"
              >
                <Film className="h-4 w-4 text-cinema-gold" />
                <span>Xem trailer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                toggleFavorite({
                  canonicalKey: quickViewMovie.canonicalKey,
                  sourceId: quickViewMovie.primarySourceId,
                  slug: quickViewMovie.primarySlug,
                  name: quickViewMovie.name,
                  originName: quickViewMovie.originName,
                  posterUrl: quickViewMovie.posterUrl,
                  thumbUrl: quickViewMovie.thumbUrl,
                  year: quickViewMovie.year,
                  quality: quickViewMovie.quality,
                  episodeCurrent: quickViewMovie.episodeCurrent,
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                fav
                  ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
                  : 'border-cinema-border bg-cinema-bg text-cinema-text hover:border-cinema-gold/60'
              }`}
            >
              {fav ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              <span>{fav ? 'Đã lưu' : 'Yêu thích'}</span>
            </button>

            <PlaylistMenu
              compact
              movie={{
                canonicalKey: quickViewMovie.canonicalKey,
                sourceId: quickViewMovie.primarySourceId,
                slug: quickViewMovie.primarySlug,
                name: quickViewMovie.name,
                originName: quickViewMovie.originName,
                posterUrl: quickViewMovie.posterUrl,
                thumbUrl: quickViewMovie.thumbUrl,
                year: quickViewMovie.year,
                quality: quickViewMovie.quality,
                episodeCurrent: quickViewMovie.episodeCurrent,
              }}
            />
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-cinema-muted">
              <Loader2 className="h-4 w-4 animate-spin text-cinema-gold" />
              <span>Đang tải chi tiết &amp; đối chiếu các nguồn phát...</span>
            </div>
          ) : detail ? (
            <div className="space-y-3 border-t border-cinema-border/60 pt-3 text-xs">
              {isAdmin && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-cinema-muted">
                    <Layers className="h-3.5 w-3.5 text-cinema-gold" />
                    Nguồn khả dụng:
                  </span>
                  {detail.matches.map((m) => (
                    <span
                      key={m.sourceId}
                      className={`rounded-md px-2 py-0.5 font-medium ${
                        m.supportsHls
                          ? 'bg-cinema-gold/15 text-cinema-gold'
                          : 'bg-cinema-bg text-cinema-text'
                      }`}
                    >
                      {m.sourceName} ({m.servers[0]?.episodes.length || 0} tập)
                    </span>
                  ))}
                </div>
              )}

              {detail.movie.categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {detail.movie.categories.map((cat) => (
                    <Link
                      key={cat.slug}
                      href={`/browse/${encodeURIComponent(`the-loai:${cat.slug}`)}`}
                      onClick={closeQuickView}
                      className="rounded-md border border-cinema-border bg-cinema-bg px-2 py-0.5 text-cinema-muted hover:text-cinema-gold"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              )}

              {detail.movie.actors.length > 0 && (
                <p className="text-cinema-muted">
                  <span className="font-medium text-cinema-text">Diễn viên: </span>
                  {detail.movie.actors.slice(0, 8).join(', ')}
                </p>
              )}

              {detail.movie.content && (
                <p className="text-sm leading-relaxed text-cinema-muted">
                  {detail.movie.content}
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <TrailerModal
        title={quickViewMovie.name}
        embedUrl={trailerEmbed}
        onClose={() => setTrailerEmbed(null)}
      />
    </div>
  );
}
