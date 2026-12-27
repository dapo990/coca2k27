import type { UnifiedMovie, WatchedEpisodesMap, WatchHistoryEntry } from './types';

function normalizeTitleForHistory(raw?: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

export function normalizeEpisodeWatchKey(
  ep: { slug?: string; name?: string },
  isSingleEpisode = false
): string {
  if (isSingleEpisode) return 'full';
  const raw = String(ep.slug || ep.name || 'full')
    .toLowerCase()
    .trim()
    .replace(/\b(?:2160p|1440p|1080p|720p|480p|360p|4k|2k)\b/gi, ' ');
  const numMatch = /(\d+)/.exec(raw);
  if (numMatch) {
    return `num:${Number(numMatch[1])}`;
  }
  const clean = raw.replace(/[^a-z0-9]+/g, '');
  if (!clean || clean.includes('full')) {
    return 'full';
  }
  return clean;
}

export function areSameEpisode(
  a?: { slug?: string; name?: string } | null,
  b?: { slug?: string; name?: string } | null,
  isSingleEpisode = false
): boolean {
  if (!a || !b) return false;
  if (isSingleEpisode) return true;
  return normalizeEpisodeWatchKey(a) === normalizeEpisodeWatchKey(b);
}

export function resolveResumeSeconds(
  candidateSec: number,
  durationSec?: number
): number {
  if (!Number.isFinite(candidateSec) || candidateSec <= 3) {
    return 0;
  }
  if (
    typeof durationSec === 'number' &&
    Number.isFinite(durationSec) &&
    durationSec > 0 &&
    candidateSec >= durationSec * 0.96
  ) {
    return 0;
  }
  return candidateSec;
}

export function parseClockToSeconds(input: string): number | null {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return null;

  const minMatch = /^(\d+)\s*[mp]$/.exec(raw);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    return Number.isFinite(mins) && mins >= 0 ? mins * 60 : null;
  }

  const secMatch = /^(\d+)\s*s$/.exec(raw);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    return Number.isFinite(secs) && secs >= 0 ? secs : null;
  }

  if (/^\d+$/.test(raw)) {
    const secs = Number(raw);
    return Number.isFinite(secs) && secs >= 0 ? secs : null;
  }

  const parts = raw.split(':');
  if (parts.length !== 2 && parts.length !== 3) {
    return null;
  }
  if (parts.some((p) => !/^\d+$/.test(p.trim()))) {
    return null;
  }

  const nums = parts.map((p) => Number(p.trim()));
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60 || m < 0 || s < 0) return null;
    return m * 60 + s;
  }

  const [h, m, s] = nums;
  if (m >= 60 || s >= 60 || h < 0 || m < 0 || s < 0) return null;
  return h * 3600 + m * 60 + s;
}

export function findBestHistoryForMovie(
  history: readonly WatchHistoryEntry[],
  target: {
    canonicalKey: string;
    slug: string;
    name?: string;
    originName?: string;
    matchSlugs?: string[];
  }
): WatchHistoryEntry | undefined {
  if (!Array.isArray(history) || history.length === 0) return undefined;

  const slugSet = new Set(
    [target.slug, ...(target.matchSlugs || [])]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const normOrigin = normalizeTitleForHistory(target.originName);
  const normName = normalizeTitleForHistory(target.name);

  let best: WatchHistoryEntry | undefined;
  let bestScore = -1;

  for (const item of history) {
    let tierScore = 0;
    if (item.canonicalKey && item.canonicalKey === target.canonicalKey) {
      tierScore = 3;
    } else if (item.slug && slugSet.has(item.slug.trim().toLowerCase())) {
      tierScore = 2;
    } else {
      const itemOrigin = normalizeTitleForHistory(item.originName);
      const itemName = normalizeTitleForHistory(item.name);
      if (
        (normOrigin && (itemOrigin === normOrigin || itemName === normOrigin)) ||
        (normName && (itemName === normName || itemOrigin === normName))
      ) {
        tierScore = 1;
      }
    }

    if (tierScore === 0) continue;
    const score = tierScore * 1_000_000_000_000 + (item.updatedAt || 0);
    if (!best || score > bestScore) {
      best = item;
      bestScore = score;
    }
  }

  return best;
}

export function shouldTriggerOutroSkip(
  currentTime: number,
  duration: number,
  outroSec: number
): boolean {
  if (!Number.isFinite(currentTime) || !Number.isFinite(duration)) return false;
  if (outroSec <= 0) return false;
  if (duration <= outroSec + 30) return false;
  return currentTime >= duration - outroSec;
}

export const BUFFER_SECONDS_OPTIONS = [15, 30, 45, 60, 90, 120, 180] as const;

export function normalizeBufferSeconds(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 45;
  return Math.min(180, Math.max(15, Math.round(raw)));
}

export function computeHlsBufferConfig(bufferSeconds?: number): {
  maxBufferLength: number;
  maxBufferSize: number;
  maxMaxBufferLength: number;
} {
  const maxBufferLength = normalizeBufferSeconds(bufferSeconds);
  const maxBufferSize = Math.max(60, Math.round(maxBufferLength * 1.5)) * 1_000_000;
  const maxMaxBufferLength = Math.max(600, maxBufferLength * 2);
  return { maxBufferLength, maxBufferSize, maxMaxBufferLength };
}

export interface MovieWatchBadgeInfo {
  status: 'watching' | 'watched';
  progressPct: number;
  label: string;
  episodeLabel?: string;
  isSeries: boolean;
  resumeEpisodeSlug?: string;
}

function extractEpisodeNumber(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = String(raw)
    .toLowerCase()
    .trim()
    .replace(/\b(?:2160p|1440p|1080p|720p|480p|360p|4k|2k)\b/gi, ' ');
  if (!cleaned || cleaned === 'full' || cleaned.includes('full')) {
    return null;
  }
  const numKeyMatch = /^num:(\d+)$/.exec(cleaned);
  if (numKeyMatch) {
    const n = Number(numKeyMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const match = /(?:tap|tập|ep|episode)?[\s._:-]*(\d{1,4})\b/.exec(cleaned);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function extractTotalEpisodeCount(
  episodeTotal?: string,
  episodeCurrent?: string
): number | null {
  if (episodeTotal) {
    const match = /(\d{1,4})/.exec(String(episodeTotal));
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n >= 2) return n;
    }
  }
  if (episodeCurrent) {
    const slashMatch = /\d{1,4}\s*\/\s*(\d{1,4})/.exec(String(episodeCurrent));
    if (slashMatch) {
      const n = Number(slashMatch[1]);
      if (Number.isFinite(n) && n >= 2) return n;
    }
  }
  return null;
}

function isMovieSeriesForBadge(
  movie: Pick<UnifiedMovie, 'type' | 'episodeCurrent'> & { episodeTotal?: string },
  entry: WatchHistoryEntry | undefined,
  watchedKeys: readonly string[]
): boolean {
  const typeNorm = String(movie.type || '').toLowerCase();
  if (typeNorm === 'series' || typeNorm === 'tvshows') return true;
  if (extractTotalEpisodeCount(movie.episodeTotal, movie.episodeCurrent) !== null) {
    return true;
  }
  if (
    movie.episodeCurrent &&
    /tập\s*\d+|hoàn\s*tất\s*\(\d+\/\d+\)/i.test(movie.episodeCurrent)
  ) {
    return true;
  }
  if (watchedKeys.length >= 2) return true;
  if (watchedKeys.some((k) => /^num:\d+$/i.test(k))) return true;
  if (entry && extractEpisodeNumber(entry.episodeName || entry.episodeSlug) !== null) {
    return true;
  }
  return false;
}

export function resolveMovieWatchBadge(
  movie: Pick<
    UnifiedMovie,
    | 'canonicalKey'
    | 'primarySlug'
    | 'name'
    | 'originName'
    | 'type'
    | 'episodeCurrent'
    | 'sources'
  > & { episodeTotal?: string },
  history: readonly WatchHistoryEntry[],
  watchedMap: WatchedEpisodesMap
): MovieWatchBadgeInfo | null {
  const entry = findBestHistoryForMovie(history, {
    canonicalKey: movie.canonicalKey,
    slug: movie.primarySlug,
    name: movie.name,
    originName: movie.originName,
    matchSlugs: (movie.sources || []).map((s) => s.slug),
  });

  const mergedKeySet = new Set<string>();
  const directKeys = watchedMap?.[movie.canonicalKey];
  if (Array.isArray(directKeys)) {
    for (const k of directKeys) if (k) mergedKeySet.add(k);
  }
  if (entry && entry.canonicalKey && entry.canonicalKey !== movie.canonicalKey) {
    const altKeys = watchedMap?.[entry.canonicalKey];
    if (Array.isArray(altKeys)) {
      for (const k of altKeys) if (k) mergedKeySet.add(k);
    }
  }
  const watchedKeys = Array.from(mergedKeySet);

  const hasProgress = Boolean(entry && entry.currentTime > 3);
  const rawPct =
    entry && Number.isFinite(entry.duration) && entry.duration > 0
      ? Math.round((entry.currentTime / entry.duration) * 100)
      : 0;
  const isEntryFinished = Boolean(entry && rawPct >= 92);

  if (!hasProgress && !isEntryFinished && watchedKeys.length === 0) {
    return null;
  }

  const isSeries = isMovieSeriesForBadge(movie, entry, watchedKeys);

  if (!isSeries) {
    if (watchedKeys.length > 0 || isEntryFinished) {
      return {
        status: 'watched',
        progressPct: 100,
        label: 'Đã xem',
        isSeries: false,
      };
    }
    if (entry && entry.currentTime > 3) {
      const hasDuration = Number.isFinite(entry.duration) && entry.duration > 0;
      const progressPct = hasDuration ? Math.min(99, Math.max(4, rawPct)) : 25;
      return {
        status: 'watching',
        progressPct,
        label: hasDuration ? `Đang xem · ${progressPct}%` : 'Đang xem',
        isSeries: false,
        resumeEpisodeSlug: entry.episodeSlug,
      };
    }
    return null;
  }

  const activeEpNum = entry
    ? extractEpisodeNumber(entry.episodeName || entry.episodeSlug)
    : null;
  let maxWatchedEpNum = 0;
  for (const k of watchedKeys) {
    const n = extractEpisodeNumber(k);
    if (n && n > maxWatchedEpNum) maxWatchedEpNum = n;
  }
  const entryEpKey = entry
    ? normalizeEpisodeWatchKey({ slug: entry.episodeSlug, name: entry.episodeName })
    : '';
  const isActiveEpFinished = Boolean(
    entry && (isEntryFinished || (entryEpKey && watchedKeys.includes(entryEpKey)))
  );

  if (entry && !isActiveEpFinished && entry.currentTime > 3) {
    const epLabel = activeEpNum
      ? `Tập ${activeEpNum}`
      : entry.episodeName?.trim() || undefined;
    const hasDuration = Number.isFinite(entry.duration) && entry.duration > 0;
    const progressPct = hasDuration ? Math.min(99, Math.max(4, rawPct)) : 25;
    const label = epLabel
      ? hasDuration
        ? `${epLabel} · ${progressPct}%`
        : `Đang xem ${epLabel}`
      : `Đang xem · ${progressPct}%`;
    return {
      status: 'watching',
      progressPct,
      label,
      episodeLabel: epLabel,
      isSeries: true,
      resumeEpisodeSlug: entry.episodeSlug,
    };
  }

  const bestEpNum = Math.max(maxWatchedEpNum, activeEpNum || 0);
  const totalEps = extractTotalEpisodeCount(movie.episodeTotal, movie.episodeCurrent);
  if (bestEpNum > 0 && totalEps && bestEpNum < totalEps) {
    const progressPct = Math.min(99, Math.max(6, Math.round((bestEpNum / totalEps) * 100)));
    return {
      status: 'watched',
      progressPct,
      label: `Đã xem Tập ${bestEpNum}/${totalEps}`,
      episodeLabel: `Tập ${bestEpNum}`,
      isSeries: true,
      resumeEpisodeSlug: entry?.episodeSlug,
    };
  }

  const epLabel =
    bestEpNum > 0
      ? `Tập ${bestEpNum}`
      : watchedKeys.length > 0
        ? `${watchedKeys.length} tập`
        : undefined;
  return {
    status: 'watched',
    progressPct: 100,
    label: epLabel ? `Đã xem · ${epLabel}` : 'Đã xem',
    episodeLabel: epLabel,
    isSeries: true,
    resumeEpisodeSlug: entry?.episodeSlug,
  };
}
