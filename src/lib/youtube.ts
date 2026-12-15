const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    return seg && YT_ID_RE.test(seg) ? seg : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YT_ID_RE.test(vParam)) {
      return vParam;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (
      (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') &&
      parts[1] &&
      YT_ID_RE.test(parts[1])
    ) {
      return parts[1];
    }
  }

  return null;
}

export function extractYouTubeEmbedUrl(rawUrl: string | undefined | null): string | null {
  const id = extractYouTubeVideoId(rawUrl);
  if (!id) return null;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
}

export function buildYouTubeHeroPreviewUrl(rawUrl: string | undefined | null): string | null {
  const id = extractYouTubeVideoId(rawUrl);
  if (!id) return null;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1&loop=1&playlist=${id}`;
}

export function pickRandomTrailerCandidate<T extends { index: number }>(
  candidates: T[],
  excludeIndex?: number,
  rng: () => number = Math.random
): T | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const pool =
    excludeIndex !== undefined
      ? candidates.filter((c) => c.index !== excludeIndex)
      : candidates;
  const effectivePool = pool.length > 0 ? pool : candidates;
  const idx = Math.min(
    effectivePool.length - 1,
    Math.max(0, Math.floor(rng() * effectivePool.length))
  );
  return effectivePool[idx];
}
