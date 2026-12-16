import type { EpisodeItem, MovieSourceRef, SourceDetailMatch } from './types';

const HIGH_MASTER_PATTERN = /\b(BLURAY|BLU-RAY|BDRIP|REMUX|IMAX)\b/;

export function parseQualityRank(quality?: string): number {
  const normalized = String(quality || '').trim().toUpperCase();
  if (!normalized) return 50;
  if (/\bTRAILER\b|SẮP\s*CHIẾU|SAP\s*CHIEU/.test(normalized)) return 0;
  if (/\b(HDTS|HDCAM|CAM|TS|TC)\b/.test(normalized)) return 15;
  const hasHighMaster = HIGH_MASTER_PATTERN.test(normalized);
  if (/\b(4K|2160P?|UHD)\b/.test(normalized)) return hasHighMaster ? 105 : 100;
  if (/\b(2K|1440P?)\b/.test(normalized)) return 90;
  if (/\b(FHD|FULL\s*HD|1080P?)\b/.test(normalized)) return hasHighMaster ? 85 : 80;
  if (/\b(BLURAY|BLU-RAY|REMUX|WEB-?DL)\b/.test(normalized)) return 80;
  if (/\b(HD|720P?)\b/.test(normalized)) return hasHighMaster ? 70 : 65;
  if (/\b(SD|480P?|360P?)\b/.test(normalized)) return 40;
  return 50;
}

export function parseQualityFromResolution(resolution?: string): string | undefined {
  if (!resolution) return undefined;
  const m = /(\d+)\s*[x×]\s*(\d+)/i.exec(resolution);
  if (!m) return undefined;
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined;
  if (width >= 3200 || height >= 1600) return '4K';
  if (width >= 2200 || height >= 1200) return '2K';
  if (width >= 1700 || height >= 900) return '1080p';
  if (width >= 1100 || height >= 500) return '720p';
  if (width > 0 || height > 0) return '480p';
  return undefined;
}

export function parseQualityFromReleaseTitle(title?: string): string | undefined {
  if (!title) return undefined;
  const t = title.toUpperCase();
  const hasHighMaster = HIGH_MASTER_PATTERN.test(t);
  if (/(?:^|[\s._([\-])(2160P|4K|UHD)(?:$|[\s._)\]\-])/i.test(t)) {
    return hasHighMaster ? '4K BluRay' : '4K';
  }
  if (/(?:^|[\s._([\-])(1440P|2K)(?:$|[\s._)\]\-])/i.test(t)) {
    return '2K';
  }
  if (/(?:^|[\s._([\-])(1080P|FHD)(?:$|[\s._)\]\-])/i.test(t)) {
    return hasHighMaster ? '1080p BluRay' : '1080p';
  }
  if (/(?:^|[\s._([\-])720P(?:$|[\s._)\]\-])/i.test(t)) {
    return hasHighMaster ? '720p BluRay' : '720p';
  }
  if (/(?:^|[\s._([\-])(480P|360P)(?:$|[\s._)\]\-])/i.test(t)) {
    return '480p';
  }
  if (/(?:^|[\s._([\-])(HDTS|HDCAM|CAM|TS)(?:$|[\s._)\]\-])/i.test(t)) {
    return 'CAM';
  }
  return undefined;
}

export function scoreMovieSourceRef(
  ref: Pick<MovieSourceRef, 'quality' | 'supportsHls'>,
  priority?: number
): number {
  return (
    parseQualityRank(ref.quality) * 100 +
    (ref.supportsHls ? 600 : 0) +
    Math.max(0, 20 - (priority ?? 10))
  );
}

function normalizeEpNumKey(raw: string): string {
  const lower = raw.trim().toLowerCase();
  const numMatch = /(\d+)/.exec(lower);
  if (numMatch) return `num:${Number(numMatch[1])}`;
  return lower.replace(/[^a-z0-9]+/g, '');
}

function episodeMatchesTarget(
  ep: EpisodeItem,
  targetSlug?: string | null,
  targetName?: string
): boolean {
  if (targetSlug) {
    if (ep.slug.toLowerCase() === targetSlug.toLowerCase()) return true;
    const epKey = normalizeEpNumKey(ep.slug || ep.name);
    const tKey = normalizeEpNumKey(targetSlug);
    if (epKey && tKey && epKey === tKey) return true;
  }
  if (targetName) {
    const epKey = normalizeEpNumKey(ep.name || ep.slug);
    const tKey = normalizeEpNumKey(targetName);
    if (epKey && tKey && epKey === tKey) return true;
  }
  return false;
}

export function scoreSourceDetailMatch(
  match: SourceDetailMatch,
  options?: {
    priority?: number;
    targetEpSlug?: string | null;
    targetEpName?: string;
    preferDirectHls?: boolean;
  }
): number {
  let hasPlayable = false;
  let hasDirectM3u8 = false;
  let hasTargetEpisode = false;
  let maxEpCount = 0;

  for (const srv of match.servers) {
    if (srv.episodes.length > maxEpCount) {
      maxEpCount = srv.episodes.length;
    }
    for (const ep of srv.episodes) {
      if (ep.linkM3u8 || ep.linkEmbed) {
        hasPlayable = true;
      }
      if (ep.linkM3u8) {
        hasDirectM3u8 = true;
      }
      if (
        (options?.targetEpSlug || options?.targetEpName) &&
        episodeMatchesTarget(ep, options.targetEpSlug, options.targetEpName) &&
        (ep.linkM3u8 || ep.linkEmbed)
      ) {
        hasTargetEpisode = true;
      }
    }
  }

  if (!hasPlayable) return -1_000_000;

  return (
    parseQualityRank(match.quality) * 100 +
    (options?.preferDirectHls && hasDirectM3u8 ? 3000 : 0) +
    (match.supportsHls || hasDirectM3u8 ? 600 : 0) +
    (hasDirectM3u8 ? 150 : 0) +
    (hasTargetEpisode ? 500 : 0) +
    (match.bitrateKbps ? Math.min(Math.round(match.bitrateKbps / 100), 100) : 0) +
    Math.min(maxEpCount, 50) +
    Math.max(0, 20 - (options?.priority ?? 10)) +
    (match.latencyMs > 0 ? Math.max(0, 10 - Math.floor(match.latencyMs / 500)) : 0)
  );
}

export function sortSourceMatchesByBestQuality(
  matches: readonly SourceDetailMatch[],
  priorityMap?: Map<string, number>,
  options?: { targetEpSlug?: string | null; targetEpName?: string; preferDirectHls?: boolean }
): SourceDetailMatch[] {
  return [...matches].sort((a, b) => {
    const scoreA = scoreSourceDetailMatch(a, {
      priority: priorityMap?.get(a.sourceId),
      ...options,
    });
    const scoreB = scoreSourceDetailMatch(b, {
      priority: priorityMap?.get(b.sourceId),
      ...options,
    });
    return scoreB - scoreA;
  });
}

export function pickBestSourceMatch(
  matches: readonly SourceDetailMatch[],
  options?: {
    priorityMap?: Map<string, number>;
    targetEpSlug?: string | null;
    targetEpName?: string;
    preferDirectHls?: boolean;
  }
): SourceDetailMatch | undefined {
  const sorted = sortSourceMatchesByBestQuality(matches, options?.priorityMap, options);
  return sorted.find((m) => scoreSourceDetailMatch(m, options) > -1_000_000);
}

export function pickHighestHlsLevel(
  levels: readonly { height?: number; bitrate?: number }[]
): number {
  if (!Array.isArray(levels) || levels.length === 0) return -1;
  let bestIdx = 0;
  let bestHeight = levels[0]?.height || 0;
  let bestBitrate = levels[0]?.bitrate || 0;

  for (let i = 1; i < levels.length; i += 1) {
    const h = levels[i]?.height || 0;
    const br = levels[i]?.bitrate || 0;
    if (h > bestHeight || (h === bestHeight && br > bestBitrate)) {
      bestIdx = i;
      bestHeight = h;
      bestBitrate = br;
    }
  }
  return bestIdx;
}
