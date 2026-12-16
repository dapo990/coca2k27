import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SOURCES } from '@/lib/sources/defaults';
import type { SourceConfig, StorageBackendMode } from '@/lib/types';

const GLOBAL_SOURCES_KEY = 'phimgop:global:sources';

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

export async function getGlobalSources(): Promise<SourceConfig[]> {
  try {
    const saved = await kvGetJson<SourceConfig[]>(GLOBAL_SOURCES_KEY);
    if (Array.isArray(saved) && saved.length > 0) {
      return saved;
    }
  } catch {
    // Fallback cleanly to defaults
  }
  return DEFAULT_SOURCES;
}

export async function saveGlobalSources(sources: SourceConfig[]): Promise<SourceConfig[]> {
  const normalized = [...sources]
    .sort((a, b) => a.priority - b.priority)
    .map((s, idx) => ({ ...s, priority: idx + 1 }));
  await kvSetJson(GLOBAL_SOURCES_KEY, normalized);
  return normalized;
}
