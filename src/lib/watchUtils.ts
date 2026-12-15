export function normalizeEpisodeWatchKey(ep: { slug?: string; name?: string }): string {
  const raw = String(ep.slug || ep.name || 'full').toLowerCase().trim();
  const numMatch = /(\d+)/.exec(raw);
  if (numMatch) {
    return `num:${Number(numMatch[1])}`;
  }
  const clean = raw.replace(/[^a-z0-9]+/g, '');
  return clean || 'full';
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
