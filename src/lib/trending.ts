import type { UnifiedMovie } from './types';

export function selectTopTrending(lists: UnifiedMovie[][], limit = 10): UnifiedMovie[] {
  const seen = new Map<string, { movie: UnifiedMovie; score: number }>();

  lists.forEach((list, listIdx) => {
    list.forEach((movie, itemIdx) => {
      if (!movie?.canonicalKey) return;
      const hasPoster = Boolean(movie.posterUrl || movie.thumbUrl);
      const sourceBonus = movie.sources.length * 100;
      const hlsBonus = movie.sources.some((s) => s.supportsHls) ? 20 : 0;
      const recencyBonus = movie.year && movie.year >= 2025 ? 15 : movie.year && movie.year >= 2022 ? 5 : 0;
      const positionBonus = Math.max(0, 30 - itemIdx) + (listIdx === 0 ? 10 : 0);
      const score = (hasPoster ? 1000 : 0) + sourceBonus + hlsBonus + recencyBonus + positionBonus;

      const existing = seen.get(movie.canonicalKey);
      if (!existing || score > existing.score) {
        seen.set(movie.canonicalKey, { movie, score });
      }
    });
  });

  return Array.from(seen.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.movie);
}
