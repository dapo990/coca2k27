import { kvDelete, kvGetHashNumbers, kvGetJson, kvIncrementFields, kvSetJson } from './db';
import type { VercelTrafficMetrics } from '@/lib/types';

export type TrafficCategory =
  | 'segment'
  | 'hls'
  | 'subtitle'
  | 'resolve'
  | 'tts'
  | 'translate';

const METRICS_KEY_PREFIX = 'phimgop:metrics:vercel:';
const META_UPDATED_SUFFIX = ':updated';

export function getCurrentMetricsMonth(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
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

export async function recordVercelTraffic(
  category: TrafficCategory,
  bytes: number,
  month = getCurrentMetricsMonth()
): Promise<void> {
  try {
    const safeBytes = Math.max(0, Math.round(bytes || 0));
    const key = metricsKey(month);
    const deltas: Record<string, number> = {
      [`${category}Requests`]: 1,
      [`${category}Bytes`]: safeBytes,
    };
    await kvIncrementFields(key, deltas);
    await kvSetJson(`${key}${META_UPDATED_SUFFIX}`, Date.now());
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
  const ttsRequests = h.ttsRequests || 0;
  const ttsBytes = h.ttsBytes || 0;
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
    ttsRequests,
    ttsBytes,
    translateRequests,
    translateBytes,
    totalProxyBytes:
      segmentBytes +
      hlsBytes +
      subtitleBytes +
      resolveBytes +
      ttsBytes +
      translateBytes,
    totalProxyRequests:
      segmentRequests +
      hlsRequests +
      subtitleRequests +
      resolveRequests +
      ttsRequests +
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
