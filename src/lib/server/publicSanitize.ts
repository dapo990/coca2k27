import type {
  SourceConfig,
  UnifiedMovie,
  UnifiedMovieDetail,
} from '@/lib/types';

function buildNeutralServerLabelMap(
  orderedSources: readonly SourceConfig[]
): Map<string, string> {
  const sorted = [...orderedSources].sort((a, b) => a.priority - b.priority);
  const map = new Map<string, string>();
  sorted.forEach((src, idx) => {
    map.set(src.id, `Server ${idx + 1}`);
  });
  return map;
}

export function sanitizeMoviesForPublic(
  items: readonly UnifiedMovie[],
  orderedSources: readonly SourceConfig[]
): UnifiedMovie[] {
  const labelMap = buildNeutralServerLabelMap(orderedSources);
  return items.map((movie) => ({
    ...movie,
    sources: movie.sources.map((src, idx) => ({
      ...src,
      sourceName: labelMap.get(src.sourceId) || `Server ${idx + 1}`,
    })),
  }));
}

export function sanitizeDetailForPublic(
  detail: UnifiedMovieDetail,
  orderedSources: readonly SourceConfig[]
): UnifiedMovieDetail {
  const labelMap = buildNeutralServerLabelMap(orderedSources);
  return {
    ...detail,
    matches: detail.matches.map((m, idx) => ({
      ...m,
      sourceName: labelMap.get(m.sourceId) || `Server ${idx + 1}`,
    })),
  };
}
