export function parseRatingScore(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0 || num > 10) return undefined;
  return Math.round(num * 10) / 10;
}

export function parseVoteCount(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num);
}

export function normalizeImdbId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const match = raw.match(/tt\d{5,12}/i);
  return match ? match[0].toLowerCase() : undefined;
}

export function formatCompactVotes(votes?: number): string | undefined {
  if (!votes || !Number.isFinite(votes) || votes <= 0) return undefined;
  if (votes >= 1_000_000) {
    return `${(votes / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (votes >= 1_000) {
    return `${(votes / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(votes));
}

export interface DisplayRating {
  score: number;
  formatted: string;
  label: 'IMDb' | 'TMDB';
  votesText?: string;
  imdbUrl?: string;
}

export function resolveDisplayRating(input: {
  imdbId?: string;
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
}): DisplayRating | null {
  const imdbId = normalizeImdbId(input.imdbId);
  const imdbUrl = imdbId ? `https://www.imdb.com/title/${imdbId}/` : undefined;
  const imdbScore = parseRatingScore(input.imdbScore);
  const tmdbScore = parseRatingScore(input.tmdbScore);
  const votesText = formatCompactVotes(input.imdbVotes);

  if (imdbScore !== undefined) {
    return {
      score: imdbScore,
      formatted: imdbScore.toFixed(1),
      label: 'IMDb',
      votesText,
      imdbUrl,
    };
  }

  if (tmdbScore !== undefined) {
    return {
      score: tmdbScore,
      formatted: tmdbScore.toFixed(1),
      label: 'TMDB',
      imdbUrl,
    };
  }

  return null;
}
