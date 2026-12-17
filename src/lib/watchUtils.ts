import type { WatchHistoryEntry } from './types';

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
