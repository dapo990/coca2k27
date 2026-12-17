import {
  DEFAULT_PLAYER_PREFS,
  DEFAULT_PLAYLISTS,
  DEFAULT_SOURCES,
} from './sources/defaults';
import type {
  BackupPayloadV1,
  FavoriteEntry,
  PlayerPrefs,
  ShowSkipConfigMap,
  SourceConfig,
  UserPlaylist,
  WatchedEpisodesMap,
  WatchHistoryEntry,
} from './types';

const KEYS = {
  sources: 'phimgop:v1:sources',
  history: 'phimgop:v1:history',
  favorites: 'phimgop:v1:favorites',
  prefs: 'phimgop:v1:prefs',
  watched: 'phimgop:v1:watched',
  playlists: 'phimgop:v1:playlists',
  skipConfig: 'phimgop:v1:skipConfig',
  episodeProgress: 'phimgop_ep_progress_v1',
} as const;

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readJson<T>(key: string, fallback: T): T {
  if (!hasStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSources(): SourceConfig[] {
  const saved = readJson<SourceConfig[] | null>(KEYS.sources, null);
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_SOURCES;
  }
  // Ensure built-in sources are present and built-in capabilities stay current
  const byId = new Map(saved.map((s) => [s.id, s]));
  for (const def of DEFAULT_SOURCES) {
    const existing = byId.get(def.id);
    if (!existing) {
      byId.set(def.id, def);
    } else if (def.id === 'phim4k' && !existing.supportsHls) {
      byId.set(def.id, { ...existing, supportsHls: true });
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.priority - b.priority);
}

export function saveSources(sources: SourceConfig[]): void {
  writeJson(KEYS.sources, sources);
}

export function loadHistory(): WatchHistoryEntry[] {
  const saved = readJson<WatchHistoryEntry[]>(KEYS.history, []);
  if (!Array.isArray(saved)) return [];
  return saved.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 120);
}

export function saveHistory(history: WatchHistoryEntry[]): void {
  writeJson(KEYS.history, history.slice(0, 120));
}

export function loadFavorites(): FavoriteEntry[] {
  const saved = readJson<FavoriteEntry[]>(KEYS.favorites, []);
  if (!Array.isArray(saved)) return [];
  return saved.sort((a, b) => b.addedAt - a.addedAt);
}

export function saveFavorites(favorites: FavoriteEntry[]): void {
  writeJson(KEYS.favorites, favorites);
}

export function loadPlayerPrefs(): PlayerPrefs {
  const saved = readJson<Partial<PlayerPrefs>>(KEYS.prefs, {});
  return { ...DEFAULT_PLAYER_PREFS, ...saved };
}

export function savePlayerPrefs(prefs: PlayerPrefs): void {
  writeJson(KEYS.prefs, prefs);
}

export function loadWatchedMap(): WatchedEpisodesMap {
  const saved = readJson<WatchedEpisodesMap>(KEYS.watched, {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  return saved;
}

export function saveWatchedMap(map: WatchedEpisodesMap): void {
  writeJson(KEYS.watched, map);
}

export function loadPlaylists(): UserPlaylist[] {
  const saved = readJson<UserPlaylist[] | null>(KEYS.playlists, null);
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_PLAYLISTS;
  }
  return saved.filter(
    (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.items)
  );
}

export function savePlaylists(playlists: UserPlaylist[]): void {
  writeJson(KEYS.playlists, playlists);
}

export function loadSkipConfig(): ShowSkipConfigMap {
  const saved = readJson<ShowSkipConfigMap>(KEYS.skipConfig, {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  return saved;
}

export function saveSkipConfig(config: ShowSkipConfigMap): void {
  writeJson(KEYS.skipConfig, config);
}

export interface EpisodeProgressRecord {
  currentTime: number;
  duration: number;
  updatedAt: number;
}

type EpisodeProgressMap = Record<string, EpisodeProgressRecord>;

function buildEpisodeProgressKey(canonicalKey: string, epKey: string): string {
  return `${canonicalKey}::${epKey}`;
}

export function getEpisodeProgress(
  canonicalKey: string,
  epKey: string
): EpisodeProgressRecord | null {
  if (!canonicalKey || !epKey) return null;
  const map = readJson<EpisodeProgressMap>(KEYS.episodeProgress, {});
  if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
  const entry = map[buildEpisodeProgressKey(canonicalKey, epKey)];
  if (!entry || typeof entry !== 'object' || !Number.isFinite(entry.currentTime)) {
    return null;
  }
  return entry;
}

export function saveEpisodeProgress(
  canonicalKey: string,
  epKey: string,
  currentTime: number,
  duration: number
): void {
  if (!canonicalKey || !epKey || !Number.isFinite(currentTime) || currentTime < 1) {
    return;
  }
  const rawMap = readJson<EpisodeProgressMap>(KEYS.episodeProgress, {});
  const map: EpisodeProgressMap =
    rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap) ? { ...rawMap } : {};

  map[buildEpisodeProgressKey(canonicalKey, epKey)] = {
    currentTime,
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    updatedAt: Date.now(),
  };

  const entries = Object.entries(map)
    .sort(([, a], [, b]) => (b?.updatedAt || 0) - (a?.updatedAt || 0))
    .slice(0, 150);

  writeJson(KEYS.episodeProgress, Object.fromEntries(entries));
}

export function clearEpisodeProgress(): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(KEYS.episodeProgress);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function deleteEpisodeProgress(canonicalKey: string, epKey: string): void {
  if (!canonicalKey || !epKey || !hasStorage()) return;
  const rawMap = readJson<EpisodeProgressMap>(KEYS.episodeProgress, {});
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return;
  const key = buildEpisodeProgressKey(canonicalKey, epKey);
  if (key in rawMap) {
    const next = { ...rawMap };
    delete next[key];
    writeJson(KEYS.episodeProgress, next);
  }
}

export function buildBackupPayload(data: {
  sources: SourceConfig[];
  history: WatchHistoryEntry[];
  favorites: FavoriteEntry[];
  prefs: PlayerPrefs;
  watchedEpisodes?: WatchedEpisodesMap;
  playlists?: UserPlaylist[];
  skipConfig?: ShowSkipConfigMap;
}): BackupPayloadV1 {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    sources: data.sources,
    history: data.history,
    favorites: data.favorites,
    prefs: data.prefs,
    watchedEpisodes: data.watchedEpisodes,
    playlists: data.playlists,
    skipConfig: data.skipConfig,
  };
}

export function parseAndValidateBackupJson(rawText: string): BackupPayloadV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File JSON không đúng định dạng');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Dữ liệu sao lưu không hợp lệ');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error('Phiên bản sao lưu không được hỗ trợ');
  }

  if (!Array.isArray(obj.sources) || !Array.isArray(obj.history) || !Array.isArray(obj.favorites)) {
    throw new Error('Thiếu dữ liệu nguồn, lịch sử hoặc yêu thích trong bản sao lưu');
  }

  const validSources = obj.sources.filter(
    (s): s is SourceConfig =>
      Boolean(s) &&
      typeof s === 'object' &&
      typeof (s as SourceConfig).id === 'string' &&
      typeof (s as SourceConfig).name === 'string' &&
      typeof (s as SourceConfig).baseUrl === 'string' &&
      ((s as SourceConfig).adapter === 'ophim-v1' ||
        (s as SourceConfig).adapter === 'nguonc-v1' ||
        (s as SourceConfig).adapter === 'vsmov-v1')
  );

  const validHistory = obj.history.filter(
    (h): h is WatchHistoryEntry =>
      Boolean(h) &&
      typeof h === 'object' &&
      typeof (h as WatchHistoryEntry).canonicalKey === 'string' &&
      typeof (h as WatchHistoryEntry).slug === 'string' &&
      typeof (h as WatchHistoryEntry).episodeSlug === 'string'
  );

  const validFavorites = obj.favorites.filter(
    (f): f is FavoriteEntry =>
      Boolean(f) &&
      typeof f === 'object' &&
      typeof (f as FavoriteEntry).canonicalKey === 'string' &&
      typeof (f as FavoriteEntry).slug === 'string'
  );

  const prefs =
    obj.prefs && typeof obj.prefs === 'object'
      ? { ...DEFAULT_PLAYER_PREFS, ...(obj.prefs as Partial<PlayerPrefs>) }
      : { ...DEFAULT_PLAYER_PREFS };

  const watchedEpisodes: WatchedEpisodesMap = {};
  if (obj.watchedEpisodes && typeof obj.watchedEpisodes === 'object' && !Array.isArray(obj.watchedEpisodes)) {
    for (const [k, v] of Object.entries(obj.watchedEpisodes as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        watchedEpisodes[k] = v.filter((x): x is string => typeof x === 'string');
      }
    }
  }

  const playlists: UserPlaylist[] = Array.isArray(obj.playlists)
    ? obj.playlists.filter(
        (p): p is UserPlaylist =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as UserPlaylist).id === 'string' &&
          typeof (p as UserPlaylist).name === 'string' &&
          Array.isArray((p as UserPlaylist).items)
      )
    : [];

  const skipConfig: ShowSkipConfigMap = {};
  if (obj.skipConfig && typeof obj.skipConfig === 'object' && !Array.isArray(obj.skipConfig)) {
    for (const [k, v] of Object.entries(obj.skipConfig as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        const rule = v as { introSec?: unknown; outroSec?: unknown };
        skipConfig[k] = {
          introSec: typeof rule.introSec === 'number' ? Math.max(0, rule.introSec) : 0,
          outroSec: typeof rule.outroSec === 'number' ? Math.max(0, rule.outroSec) : 0,
        };
      }
    }
  }

  return {
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    sources: validSources.length > 0 ? validSources : DEFAULT_SOURCES,
    history: validHistory,
    favorites: validFavorites,
    prefs,
    watchedEpisodes,
    playlists,
    skipConfig,
  };
}
