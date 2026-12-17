import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SOURCES } from '@/lib/sources/defaults';
import type {
  HomeRowSortMode,
  PlaybackStrategy,
  SiteSettings,
  SourceConfig,
  StorageBackendMode,
} from '@/lib/types';

const GLOBAL_SOURCES_KEY = 'phimgop:global:sources';
const GLOBAL_SETTINGS_KEY = 'phimgop:global:settings';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  homeRowSort: 'random',
  playbackStrategy: 'save-vercel',
  segmentProxyUrl: '',
};

const VALID_HOME_SORTS = new Set<HomeRowSortMode>([
  'random',
  'imdb',
  'year',
  'name',
]);

const VALID_PLAYBACK_STRATEGIES = new Set<PlaybackStrategy>([
  'save-vercel',
  'best-quality',
]);

export function sanitizeSegmentProxyUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '').replace(/\/segment$/i, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

export function sanitizeSiteSettings(raw: unknown): SiteSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mode =
    typeof obj.homeRowSort === 'string' &&
    VALID_HOME_SORTS.has(obj.homeRowSort as HomeRowSortMode)
      ? (obj.homeRowSort as HomeRowSortMode)
      : DEFAULT_SITE_SETTINGS.homeRowSort;
  const strategy =
    typeof obj.playbackStrategy === 'string' &&
    VALID_PLAYBACK_STRATEGIES.has(obj.playbackStrategy as PlaybackStrategy)
      ? (obj.playbackStrategy as PlaybackStrategy)
      : DEFAULT_SITE_SETTINGS.playbackStrategy;
  const segmentProxyUrl = sanitizeSegmentProxyUrl(obj.segmentProxyUrl);
  return {
    homeRowSort: mode,
    playbackStrategy: strategy,
    segmentProxyUrl,
  };
}

function getRedisCreds(): { url: string; token: string } | null {
  const kvUrl = process.env.KV_REST_API_URL?.trim();
  const kvToken = process.env.KV_REST_API_TOKEN?.trim();
  if (kvUrl && kvToken) return { url: kvUrl.replace(/\/+$/, ''), token: kvToken };

  const upUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upUrl && upToken) return { url: upUrl.replace(/\/+$/, ''), token: upToken };

  return null;
}

export function getStorageMode(): StorageBackendMode {
  if (getRedisCreds()) return 'redis';
  if (process.env.VERCEL || process.env.VERCEL_ENV) return 'ephemeral';
  return 'file';
}

function getLocalDbFilePath(): string {
  const baseDir =
    process.env.VERCEL || process.env.VERCEL_ENV
      ? path.join('/tmp', 'phimgop-data')
      : path.join(process.cwd(), '.data');
  return path.join(baseDir, 'phimgop-db.json');
}

let writeQueue: Promise<void> = Promise.resolve();

async function readLocalDb(): Promise<Record<string, string>> {
  const filePath = getLocalDbFilePath();
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
    return {};
  } catch {
    return {};
  }
}

async function writeLocalDb(data: Record<string, string>): Promise<void> {
  const filePath = getLocalDbFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

async function redisCommand<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const creds = getRedisCreds();
  if (!creds) return null;

  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Redis REST HTTP ${res.status}`);
  }

  const json = (await res.json()) as { result?: T; error?: string };
  if (json.error) {
    throw new Error(json.error);
  }
  return json.result ?? null;
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const creds = getRedisCreds();
  if (creds) {
    const raw = await redisCommand<string | null>(['GET', key]);
    if (!raw || typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  const db = await readLocalDb();
  const raw = db[key];
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function kvSetJson<T>(key: string, value: T): Promise<void> {
  const encoded = JSON.stringify(value);
  const creds = getRedisCreds();
  if (creds) {
    await redisCommand(['SET', key, encoded]);
    return;
  }

  const run = writeQueue.then(async () => {
    const db = await readLocalDb();
    db[key] = encoded;
    await writeLocalDb(db);
  });
  writeQueue = run.catch(() => {});
  await run;
}

export async function kvDelete(key: string): Promise<void> {
  const creds = getRedisCreds();
  if (creds) {
    await redisCommand(['DEL', key]);
    return;
  }

  const run = writeQueue.then(async () => {
    const db = await readLocalDb();
    if (key in db) {
      delete db[key];
      await writeLocalDb(db);
    }
  });
  writeQueue = run.catch(() => {});
  await run;
}

export async function kvIncrementFields(
  key: string,
  deltas: Record<string, number>
): Promise<void> {
  const entries = Object.entries(deltas).filter(
    ([, val]) => Number.isFinite(val) && Math.trunc(val) !== 0
  );
  if (entries.length === 0) return;

  const creds = getRedisCreds();
  if (creds) {
    await Promise.all(
      entries.map(([field, val]) =>
        redisCommand(['HINCRBY', key, field, Math.trunc(val)])
      )
    );
    return;
  }

  const run = writeQueue.then(async () => {
    const db = await readLocalDb();
    let current: Record<string, number> = {};
    if (db[key]) {
      try {
        const parsed = JSON.parse(db[key]) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          current = { ...(parsed as Record<string, number>) };
        }
      } catch {
        current = {};
      }
    }
    for (const [field, val] of entries) {
      const prev = typeof current[field] === 'number' ? current[field] : Number(current[field]) || 0;
      current[field] = prev + Math.trunc(val);
    }
    db[key] = JSON.stringify(current);
    await writeLocalDb(db);
  });
  writeQueue = run.catch(() => {});
  await run;
}

export async function kvGetHashNumbers(
  key: string
): Promise<Record<string, number>> {
  const creds = getRedisCreds();
  if (creds) {
    const raw = await redisCommand<string[] | null>(['HGETALL', key]);
    if (!Array.isArray(raw)) return {};
    const out: Record<string, number> = {};
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const field = String(raw[i]);
      const num = Number(raw[i + 1]);
      if (Number.isFinite(num)) out[field] = num;
    }
    return out;
  }

  const db = await readLocalDb();
  const raw = db[key];
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const num = Number(v);
      if (Number.isFinite(num)) out[k] = num;
    }
    return out;
  } catch {
    return {};
  }
}

export const GLOBAL_CONFIG_CACHE_TTL_MS = 60_000;

let globalSourcesCache: { value: SourceConfig[]; expiresAt: number } | null = null;
let siteSettingsCache: { value: SiteSettings; expiresAt: number } | null = null;

export function clearGlobalConfigCache(): void {
  globalSourcesCache = null;
  siteSettingsCache = null;
}

export async function getGlobalSources(): Promise<SourceConfig[]> {
  if (globalSourcesCache && Date.now() < globalSourcesCache.expiresAt) {
    return globalSourcesCache.value.map((s) => ({ ...s }));
  }
  let resolved: SourceConfig[] = DEFAULT_SOURCES;
  try {
    const saved = await kvGetJson<SourceConfig[]>(GLOBAL_SOURCES_KEY);
    if (Array.isArray(saved) && saved.length > 0) {
      resolved = saved;
    }
  } catch {
    // Fallback cleanly to defaults
  }
  const cloned = resolved.map((s) => ({ ...s }));
  globalSourcesCache = {
    value: cloned,
    expiresAt: Date.now() + GLOBAL_CONFIG_CACHE_TTL_MS,
  };
  return cloned.map((s) => ({ ...s }));
}

export async function saveGlobalSources(sources: SourceConfig[]): Promise<SourceConfig[]> {
  const normalized = [...sources]
    .sort((a, b) => a.priority - b.priority)
    .map((s, idx) => ({ ...s, priority: idx + 1 }));
  await kvSetJson(GLOBAL_SOURCES_KEY, normalized);
  globalSourcesCache = {
    value: normalized.map((s) => ({ ...s })),
    expiresAt: Date.now() + GLOBAL_CONFIG_CACHE_TTL_MS,
  };
  return normalized.map((s) => ({ ...s }));
}

export async function getSiteSettings(): Promise<SiteSettings> {
  if (siteSettingsCache && Date.now() < siteSettingsCache.expiresAt) {
    return { ...siteSettingsCache.value };
  }
  const envWorker = sanitizeSegmentProxyUrl(process.env.NEXT_PUBLIC_SEGMENT_PROXY_URL);
  let resolved: SiteSettings = {
    ...DEFAULT_SITE_SETTINGS,
    segmentProxyUrl: envWorker || '',
  };
  try {
    const saved = await kvGetJson<unknown>(GLOBAL_SETTINGS_KEY);
    if (saved) {
      const clean = sanitizeSiteSettings(saved);
      resolved =
        !clean.segmentProxyUrl && envWorker
          ? { ...clean, segmentProxyUrl: envWorker }
          : clean;
    }
  } catch {
    // Fallback cleanly to defaults
  }
  siteSettingsCache = {
    value: { ...resolved },
    expiresAt: Date.now() + GLOBAL_CONFIG_CACHE_TTL_MS,
  };
  return { ...resolved };
}

export async function saveSiteSettings(input: unknown): Promise<SiteSettings> {
  const current = await getSiteSettings();
  const patch =
    input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const clean = sanitizeSiteSettings({
    ...current,
    ...patch,
  });
  await kvSetJson(GLOBAL_SETTINGS_KEY, clean);
  siteSettingsCache = {
    value: { ...clean },
    expiresAt: Date.now() + GLOBAL_CONFIG_CACHE_TTL_MS,
  };
  return { ...clean };
}
