export interface SnowflakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  symbol: 'dot' | 'flake';
}

export const CHRISTMAS_BULB_COLORS = [
  '#E05A47',
  '#F5B841',
  '#34D399',
  '#93C5FD',
] as const;

export function generateSnowflakes(count = 28): SnowflakeSpec[] {
  const safeCount = Math.max(0, Math.floor(count));
  const flakes: SnowflakeSpec[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const isFlake = i % 4 === 0;
    const leftPct = Number((2 + ((i * 37 + 11) % 96)).toFixed(2));
    const sizePx = isFlake ? 10 + (i % 5) : 3 + (i % 5);
    const durationSec = Number((9 + ((i * 3.1) % 10)).toFixed(2));
    const delaySec = Number((-((i * 2.7) % 18)).toFixed(2));
    const driftPx = ((i * 19) % 57) - 28;
    const opacity = Number((0.25 + ((i * 7) % 44) / 100).toFixed(2));

    flakes.push({
      id: i,
      leftPct,
      sizePx,
      durationSec,
      delaySec,
      driftPx,
      opacity,
      symbol: isFlake ? 'flake' : 'dot',
    });
  }

  return flakes;
}

export function shouldShowSnowfall(
  christmasTheme: boolean,
  pathname: string | null | undefined
): boolean {
  if (!christmasTheme) return false;
  return !(pathname || '').startsWith('/watch/');
}
