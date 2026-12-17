import { kvDelete, kvGetHashNumbers, kvGetJson, kvIncrementFields, kvSetJson } from './db';
import type {
  DailyTrafficPoint,
  TrafficHistorySummary,
  VercelTrafficMetrics,
} from '@/lib/types';

export type TrafficCategory =
  | 'segment'
  | 'hls'
  | 'subtitle'
  | 'resolve'
  | 'translate';

const METRICS_KEY_PREFIX = 'phimgop:metrics:vercel:';
const DAILY_METRICS_KEY_PREFIX = 'phimgop:metrics:vercel:daily:';
const META_UPDATED_SUFFIX = ':updated';
const VN_UTC_OFFSET_MS = 7 * 3600_000;

export function getCurrentMetricsMonth(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getCurrentMetricsDay(date = new Date()): string {
  const vnDate = new Date(date.getTime() + VN_UTC_OFFSET_MS);
  const year = vnDate.getUTCFullYear();
  const month = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRecentMetricsDays(days: number, now = new Date()): string[] {
  const safeDays = Math.min(31, Math.max(1, Math.floor(days || 14)));
  const out: string[] = [];
  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getTime() - i * 86_400_000);
    out.push(getCurrentMetricsDay(dt));
  }
  return out;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

function metricsKey(month: string): string {
  return `${METRICS_KEY_PREFIX}${month}`;
}

function dailyMetricsKey(day: string): string {
  return `${DAILY_METRICS_KEY_PREFIX}${day}`;
}

export async function recordVercelTraffic(
  category: TrafficCategory,
  bytes: number,
  month = getCurrentMetricsMonth(),
  day = getCurrentMetricsDay()
): Promise<void> {
  try {
    const safeBytes = Math.max(0, Math.round(bytes || 0));
    const key = metricsKey(month);
    const dKey = dailyMetricsKey(day);
    const deltas: Record<string, number> = {
      [`${category}Requests`]: 1,
      [`${category}Bytes`]: safeBytes,
    };
    await Promise.all([
      kvIncrementFields(key, deltas),
      kvIncrementFields(dKey, deltas),
      kvSetJson(`${key}${META_UPDATED_SUFFIX}`, Date.now()),
    ]);
  } catch {
    // Metrics must never disrupt streaming responses
  }
}

export async function getMonthlyVercelTraffic(
  month = getCurrentMetricsMonth()
): Promise<VercelTrafficMetrics> {
  const key = metricsKey(month);
  const [rawHash, updatedAtRaw] = await Promise.all([
    kvGetHashNumbers(key).catch(() => ({})),
    kvGetJson<number>(`${key}${META_UPDATED_SUFFIX}`).catch(() => null),
  ]);

  const h = rawHash as Record<string, number>;
  const segmentRequests = h.segmentRequests || 0;
  const segmentBytes = h.segmentBytes || 0;
  const hlsRequests = h.hlsRequests || 0;
  const hlsBytes = h.hlsBytes || 0;
  const subtitleRequests = h.subtitleRequests || 0;
  const subtitleBytes = h.subtitleBytes || 0;
  const resolveRequests = h.resolveRequests || 0;
  const resolveBytes = h.resolveBytes || 0;
  const translateRequests = h.translateRequests || 0;
  const translateBytes = h.translateBytes || 0;

  let updatedAt = 0;
  if (typeof updatedAtRaw === 'number' && Number.isFinite(updatedAtRaw)) {
    updatedAt = updatedAtRaw;
  }

  return {
    month,
    segmentRequests,
    segmentBytes,
    hlsRequests,
    hlsBytes,
    subtitleRequests,
    subtitleBytes,
    resolveRequests,
    resolveBytes,
    translateRequests,
    translateBytes,
    totalProxyBytes:
      segmentBytes +
      hlsBytes +
      subtitleBytes +
      resolveBytes +
      translateBytes,
    totalProxyRequests:
      segmentRequests +
      hlsRequests +
      subtitleRequests +
      resolveRequests +
      translateRequests,
    updatedAt,
  };
}

export async function resetMonthlyVercelTraffic(
  month = getCurrentMetricsMonth()
): Promise<VercelTrafficMetrics> {
  const key = metricsKey(month);
  await Promise.all([
    kvDelete(key),
    kvDelete(`${key}${META_UPDATED_SUFFIX}`),
  ]);
  return getMonthlyVercelTraffic(month);
}

export async function resetDailyVercelTraffic(
  day = getCurrentMetricsDay()
): Promise<void> {
  await kvDelete(dailyMetricsKey(day));
}

export async function getDailyVercelTrafficHistory(
  days = 14,
  now = new Date()
): Promise<{
  points: DailyTrafficPoint[];
  summary: TrafficHistorySummary;
}> {
  const dayList = getRecentMetricsDays(days, now);
  const rawList: Record<string, number>[] = await Promise.all(
    dayList.map((d) =>
      kvGetHashNumbers(dailyMetricsKey(d)).catch((): Record<string, number> => ({}))
    )
  );

  let cumulativeBytes = 0;
  let totalRequests = 0;
  let peakDate: string | null = null;
  let peakBytes = 0;

  const points: DailyTrafficPoint[] = dayList.map((date, idx) => {
    const h = rawList[idx] as Record<string, number>;
    const segmentRequests = h.segmentRequests || 0;
    const segmentBytes = h.segmentBytes || 0;
    const hlsRequests = h.hlsRequests || 0;
    const hlsBytes = h.hlsBytes || 0;
    const subtitleRequests = h.subtitleRequests || 0;
    const subtitleBytes = h.subtitleBytes || 0;
    const resolveRequests = h.resolveRequests || 0;
    const resolveBytes = h.resolveBytes || 0;
    const translateRequests = h.translateRequests || 0;
    const translateBytes = h.translateBytes || 0;

    const totalProxyBytes =
      segmentBytes +
      hlsBytes +
      subtitleBytes +
      resolveBytes +
      translateBytes;
    const totalProxyRequests =
      segmentRequests +
      hlsRequests +
      subtitleRequests +
      resolveRequests +
      translateRequests;

    cumulativeBytes += totalProxyBytes;
    totalRequests += totalProxyRequests;
    if (totalProxyBytes > peakBytes) {
      peakBytes = totalProxyBytes;
      peakDate = date;
    }

    const prevBytes = idx > 0
      ? ((rawList[idx - 1].segmentBytes || 0) +
          (rawList[idx - 1].hlsBytes || 0) +
          (rawList[idx - 1].subtitleBytes || 0) +
          (rawList[idx - 1].resolveBytes || 0) +
          (rawList[idx - 1].translateBytes || 0))
      : 0;
    const deltaBytes = idx === 0 ? 0 : totalProxyBytes - prevBytes;

    return {
      date,
      segmentRequests,
      segmentBytes,
      hlsRequests,
      hlsBytes,
      subtitleRequests,
      subtitleBytes,
      resolveRequests,
      resolveBytes,
      translateRequests,
      translateBytes,
      totalProxyBytes,
      totalProxyRequests,
      deltaBytes,
      cumulativeBytes,
    };
  });

  const todayPoint = points[points.length - 1];
  const yesterdayPoint = points.length >= 2 ? points[points.length - 2] : undefined;
  const todayBytes = todayPoint ? todayPoint.totalProxyBytes : 0;
  const yesterdayBytes = yesterdayPoint ? yesterdayPoint.totalProxyBytes : 0;

  return {
    points,
    summary: {
      days: dayList.length,
      totalBytes: cumulativeBytes,
      totalRequests,
      avgDailyBytes: dayList.length > 0 ? Math.round(cumulativeBytes / dayList.length) : 0,
      peakDate,
      peakBytes,
      todayBytes,
      yesterdayBytes,
      todayDeltaBytes: todayBytes - yesterdayBytes,
    },
  };
}
