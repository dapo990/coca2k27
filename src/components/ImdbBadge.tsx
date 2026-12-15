'use client';

import React from 'react';
import { ExternalLink, Star } from 'lucide-react';
import { normalizeImdbId, resolveDisplayRating } from '@/lib/ratings';

export function ImdbBadge({
  imdbId,
  imdbScore,
  imdbVotes,
  tmdbScore,
  size = 'sm',
  asLink = false,
}: {
  imdbId?: string;
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
  size?: 'sm' | 'md';
  asLink?: boolean;
}) {
  const rating = resolveDisplayRating({ imdbId, imdbScore, imdbVotes, tmdbScore });
  const cleanImdbId = normalizeImdbId(imdbId);
  const fallbackHref = cleanImdbId ? `https://www.imdb.com/title/${cleanImdbId}/` : undefined;

  if (!rating) {
    if (size === 'md' && asLink && fallbackHref) {
      return (
        <a
          href={fallbackHref}
          target="_blank"
          rel="noopener noreferrer"
          data-imdb-badge="true"
          className="inline-flex items-center gap-1 rounded-md border border-[#F5C518]/45 bg-[#F5C518]/15 px-2 py-0.5 text-xs font-bold text-[#F5C518] hover:bg-[#F5C518]/25 transition-colors"
        >
          <span>IMDb</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      );
    }
    return null;
  }

  const isImdb = rating.label === 'IMDb';
  const badgeNode =
    size === 'sm' ? (
      <span
        data-imdb-badge="true"
        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-sm backdrop-blur-sm ${
          isImdb
            ? 'bg-[#F5C518] text-[#0D0E12]'
            : 'border border-amber-400/50 bg-cinema-bg/90 text-amber-300'
        }`}
      >
        {isImdb ? (
          <span>IMDb {rating.formatted}</span>
        ) : (
          <>
            <Star className="h-2.5 w-2.5 fill-current" />
            <span>{rating.formatted}</span>
          </>
        )}
      </span>
    ) : (
      <span
        data-imdb-badge="true"
        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
          isImdb
            ? 'bg-[#F5C518] text-[#0D0E12]'
            : 'border border-amber-400/45 bg-amber-400/15 text-amber-300'
        }`}
      >
        {isImdb ? (
          <span>IMDb</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide opacity-90">
            <Star className="h-3 w-3 fill-current" />
            TMDB
          </span>
        )}
        <span>{rating.formatted}</span>
        {rating.votesText && (
          <span className="text-[10px] font-medium opacity-75">({rating.votesText})</span>
        )}
        {asLink && rating.imdbUrl && <ExternalLink className="h-3 w-3 opacity-80" />}
      </span>
    );

  if (asLink && rating.imdbUrl) {
    return (
      <a
        href={rating.imdbUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex transition-opacity hover:opacity-90"
      >
        {badgeNode}
      </a>
    );
  }

  return badgeNode;
}
