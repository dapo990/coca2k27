'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  buildBackupPayload,
  clearEpisodeProgress,
  loadFavorites,
  loadHistory,
  loadPlayerPrefs,
  loadPlaylists,
  loadSkipConfig,
  loadSources,
  loadWatchedMap,
  parseAndValidateBackupJson,
  saveFavorites,
  saveHistory,
  savePlayerPrefs,
  savePlaylists,
  saveSkipConfig,
  saveSources,
  saveWatchedMap,
} from '@/lib/storage';
import {
  DEFAULT_PLAYER_PREFS,
  DEFAULT_PLAYLISTS,
  DEFAULT_SOURCES,
} from '@/lib/sources/defaults';
import type {
  FavoriteEntry,
  PlayerPrefs,
  PublicUser,
  ShowSkipConfigMap,
  ShowSkipRule,
  SiteSettings,
  SourceAdapterType,
  SourceConfig,
  SourceHealthResult,
  StorageBackendMode,
  UnifiedMovie,
  UserCloudData,
  UserPlaylist,
  WatchedEpisodesMap,
  WatchHistoryEntry,
} from '@/lib/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type AccountSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface RegisterResult {
  pendingApproval: boolean;
  message: string;
  user: PublicUser | null;
}

export interface VercelMetricsAlert {
  totalProxyBytes: number;
  segmentBytes: number;
  month: string;
  updatedAt: number;
}

interface StoreContextValue {
  hydrated: boolean;
  user: PublicUser | null;
  setCurrentUser: (next: PublicUser | null) => void;
  isAdmin: boolean;
  authLoading: boolean;
  storageMode: StorageBackendMode;
  syncStatus: AccountSyncStatus;
  isAuthModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  isUsersDrawerOpen: boolean;
  setUsersDrawerOpen: (open: boolean) => void;
  pendingUsersCount: number;
  refreshPendingUsersCount: () => Promise<void>;
  vercelMetricsAlert: VercelMetricsAlert | null;
  refreshVercelMetricsAlert: () => Promise<void>;
  siteSettings: SiteSettings;
  updateSiteSettings: (patch: Partial<SiteSettings>) => Promise<SiteSettings>;
  login: (username: string, password: string) => Promise<PublicUser>;
  register: (input: {
    username: string;
    password: string;
    displayName?: string;
  }) => Promise<RegisterResult>;
  logout: () => Promise<void>;
  sources: SourceConfig[];
  history: WatchHistoryEntry[];
  favorites: FavoriteEntry[];
  prefs: PlayerPrefs;
  healthMap: Record<string, SourceHealthResult>;
  isCheckingHealth: boolean;
  isSourcesDrawerOpen: boolean;
  setSourcesDrawerOpen: (open: boolean) => void;
  quickViewMovie: UnifiedMovie | null;
  openQuickView: (movie: UnifiedMovie) => void;
  closeQuickView: () => void;
  canInstallPwa: boolean;
  promptInstallPwa: () => Promise<void>;
  toggleSource: (id: string) => void;
  moveSourcePriority: (id: string, direction: 'up' | 'down') => void;
  updateSource: (id: string, patch: Partial<SourceConfig>) => void;
  addCustomSource: (input: {
    name: string;
    baseUrl: string;
    imageCdn?: string;
    adapter: SourceAdapterType;
    supportsHls: boolean;
  }) => void;
  removeSource: (id: string) => void;
  resetSourcesToDefault: () => void;
  checkAllSourcesHealth: (overrideSources?: SourceConfig[]) => Promise<void>;
  upsertHistory: (entry: WatchHistoryEntry) => void;
  removeHistoryItem: (canonicalKey: string) => void;
  clearHistory: () => void;
  toggleFavorite: (entry: Omit<FavoriteEntry, 'addedAt'>) => boolean;
  isFavorite: (canonicalKey: string, slug?: string) => boolean;
  updatePrefs: (patch: Partial<PlayerPrefs>) => void;
  watchedMap: WatchedEpisodesMap;
  markEpisodeWatched: (canonicalKey: string, epKey: string, watched?: boolean) => void;
  markEpisodesUpTo: (canonicalKey: string, epKeys: string[]) => void;
  isEpisodeWatched: (canonicalKey: string, epKey: string) => boolean;
  getWatchedCount: (canonicalKey: string) => number;
  playlists: UserPlaylist[];
  createPlaylist: (name: string) => UserPlaylist | null;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  toggleMovieInPlaylist: (
    playlistId: string,
    movie: Omit<FavoriteEntry, 'addedAt'>
  ) => boolean;
  getMoviePlaylistIds: (canonicalKey: string, slug?: string) => string[];
  skipConfig: ShowSkipConfigMap;
  getShowSkipRule: (canonicalKey: string) => ShowSkipRule;
  setShowSkipRule: (canonicalKey: string, rule: ShowSkipRule) => void;
  exportBackup: () => string;
  importBackup: (rawJson: string, mode: 'merge' | 'replace') => {
    sourcesCount: number;
    historyCount: number;
    favoritesCount: number;
  };
}

const StoreContext = createContext<StoreContextValue | null>(null);

function mergeCloudWithLocal(
  cloud: UserCloudData,
  local: {
    history: WatchHistoryEntry[];
    favorites: FavoriteEntry[];
    watchedMap: WatchedEpisodesMap;
    playlists: UserPlaylist[];
    skipConfig: ShowSkipConfigMap;
    prefs: PlayerPrefs;
  }
): UserCloudData {
  const histMap = new Map<string, WatchHistoryEntry>();
  for (const h of [...local.history, ...(cloud.history || [])]) {
    if (!h?.canonicalKey) continue;
    const prev = histMap.get(h.canonicalKey);
    if (!prev || h.updatedAt >= prev.updatedAt) {
      histMap.set(h.canonicalKey, h);
    }
  }
  const mergedHistory = Array.from(histMap.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 120);

  const favMap = new Map<string, FavoriteEntry>();
  for (const f of [...local.favorites, ...(cloud.favorites || [])]) {
    if (!f?.canonicalKey) continue;
    if (!favMap.has(f.canonicalKey)) favMap.set(f.canonicalKey, f);
  }
  const mergedFavorites = Array.from(favMap.values()).sort((a, b) => b.addedAt - a.addedAt);

  const mergedWatched: WatchedEpisodesMap = { ...local.watchedMap };
  for (const [k, eps] of Object.entries(cloud.watchedEpisodes || {})) {
    mergedWatched[k] = Array.from(new Set([...(mergedWatched[k] || []), ...(eps || [])]));
  }

  const plMap = new Map<string, UserPlaylist>(
    (local.playlists || DEFAULT_PLAYLISTS).map((p) => [p.id, { ...p, items: [...p.items] }])
  );
  for (const cp of cloud.playlists || []) {
    const existing = plMap.get(cp.id);
    if (!existing) {
      plMap.set(cp.id, cp);
    } else {
      const seen = new Set(existing.items.map((i) => i.canonicalKey));
      for (const item of cp.items || []) {
        if (!seen.has(item.canonicalKey)) {
          existing.items.push(item);
          seen.add(item.canonicalKey);
        }
      }
    }
  }
  const mergedPlaylists = Array.from(plMap.values());

  return {
    history: mergedHistory,
    favorites: mergedFavorites,
    watchedEpisodes: mergedWatched,
    playlists: mergedPlaylists.length > 0 ? mergedPlaylists : DEFAULT_PLAYLISTS,
    skipConfig: { ...local.skipConfig, ...(cloud.skipConfig || {}) },
    prefs: { ...DEFAULT_PLAYER_PREFS, ...local.prefs, ...(cloud.prefs || {}) },
    updatedAt: Math.max(cloud.updatedAt || 0, Date.now()),
  };
}

function reloadToHome() {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/' && !window.location.search) {
    window.location.reload();
  } else {
    window.location.assign('/');
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [storageMode, setStorageMode] = useState<StorageBackendMode>('file');
  const [syncStatus, setSyncStatus] = useState<AccountSyncStatus>('local');
  const [isAuthModalOpen, setAuthModalOpen] = useState(false);

  const [sources, setSources] = useState<SourceConfig[]>(DEFAULT_SOURCES);
  const [history, setHistory] = useState<WatchHistoryEntry[]>([]);
  const [favorites, setFavorites] = useState<FavoriteEntry[]>([]);
  const [prefs, setPrefs] = useState<PlayerPrefs>(DEFAULT_PLAYER_PREFS);
  const [watchedMap, setWatchedMap] = useState<WatchedEpisodesMap>({});
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(DEFAULT_PLAYLISTS);
  const [skipConfig, setSkipConfig] = useState<ShowSkipConfigMap>({});
  const [healthMap, setHealthMap] = useState<Record<string, SourceHealthResult>>({});
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isSourcesDrawerOpen, setSourcesDrawerOpen] = useState(false);
  const [isUsersDrawerOpen, setUsersDrawerOpen] = useState(false);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);
  const [vercelMetricsAlert, setVercelMetricsAlert] =
    useState<VercelMetricsAlert | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    homeRowSort: 'random',
    playbackStrategy: 'save-vercel',
    segmentProxyUrl: '',
  });
  const [quickViewMovie, setQuickViewMovie] = useState<UnifiedMovie | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const skipNextAutoSyncRef = useRef(true);
  const userRef = useRef<PublicUser | null>(null);
  userRef.current = user;
  const latestDataRef = useRef<UserCloudData>({
    history: [],
    favorites: [],
    watchedEpisodes: {},
    playlists: DEFAULT_PLAYLISTS,
    skipConfig: {},
    prefs: DEFAULT_PLAYER_PREFS,
    updatedAt: 0,
  });
  latestDataRef.current = {
    history,
    favorites,
    watchedEpisodes: watchedMap,
    playlists,
    skipConfig,
    prefs,
    updatedAt: Date.now(),
  };

  const isAdmin = user?.role === 'admin';

  const applyCloudSnapshot = useCallback((snapshot: UserCloudData) => {
    skipNextAutoSyncRef.current = true;
    setHistory(snapshot.history);
    saveHistory(snapshot.history);
    setFavorites(snapshot.favorites);
    saveFavorites(snapshot.favorites);
    setWatchedMap(snapshot.watchedEpisodes);
    saveWatchedMap(snapshot.watchedEpisodes);
    setPlaylists(snapshot.playlists);
    savePlaylists(snapshot.playlists);
    setSkipConfig(snapshot.skipConfig);
    saveSkipConfig(snapshot.skipConfig);
    setPrefs(snapshot.prefs);
    savePlayerPrefs(snapshot.prefs);
  }, []);

  const loadAdminGlobalSources = useCallback(async () => {
    try {
      const res = await fetch('/api/sources/global', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { sources?: SourceConfig[] };
        if (Array.isArray(json.sources) && json.sources.length > 0) {
          setSources(json.sources);
          saveSources(json.sources);
        }
      }
    } catch {
      // Keep local sources fallback
    }
  }, []);

  const refreshPendingUsersCount = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { pendingCount?: number };
        setPendingUsersCount(typeof json.pendingCount === 'number' ? json.pendingCount : 0);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshVercelMetricsAlert = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/metrics', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as {
        metrics?: {
          totalProxyBytes?: number;
          segmentBytes?: number;
          month?: string;
          updatedAt?: number;
        };
      };
      if (json.metrics) {
        setVercelMetricsAlert({
          totalProxyBytes: Number(json.metrics.totalProxyBytes || 0),
          segmentBytes: Number(json.metrics.segmentBytes || 0),
          month: String(json.metrics.month || ''),
          updatedAt: Number(json.metrics.updatedAt || 0),
        });
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setPendingUsersCount(0);
      setVercelMetricsAlert(null);
      return;
    }
    refreshPendingUsersCount();
    void refreshVercelMetricsAlert();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void refreshVercelMetricsAlert();
    }, 300_000);
    return () => clearInterval(timer);
  }, [isAdmin, refreshPendingUsersCount, refreshVercelMetricsAlert]);

  useEffect(() => {
    const localHist = loadHistory();
    const localFav = loadFavorites();
    const localPrefs = loadPlayerPrefs();
    const localWatched = loadWatchedMap();
    const localPlaylists = loadPlaylists();
    const localSkip = loadSkipConfig();

    setSources(loadSources());
    setHistory(localHist);
    setFavorites(localFav);
    setPrefs(localPrefs);
    setWatchedMap(localWatched);
    setPlaylists(localPlaylists);
    setSkipConfig(localSkip);
    setHydrated(true);

    let cancelled = false;
    (async () => {
      try {
        const [meRes, settingsRes] = await Promise.all([
          fetch('/api/auth/me', { cache: 'no-store' }),
          fetch('/api/settings', { cache: 'no-store' }).catch(() => null),
        ]);
        if (!cancelled && settingsRes && settingsRes.ok) {
          const settingsJson = (await settingsRes.json().catch(() => ({}))) as {
            settings?: SiteSettings;
          };
          if (settingsJson.settings) {
            setSiteSettings(settingsJson.settings);
          }
        }
        if (!meRes.ok) return;
        const meJson = (await meRes.json()) as {
          user?: PublicUser | null;
          storageMode?: StorageBackendMode;
        };
        if (cancelled) return;
        if (meJson.storageMode) setStorageMode(meJson.storageMode);

        if (meJson.user) {
          setUser(meJson.user);
          const dataRes = await fetch('/api/user/data', { cache: 'no-store' });
          if (!cancelled && dataRes.ok) {
            const dataJson = (await dataRes.json()) as { data?: UserCloudData };
            if (dataJson.data) {
              const merged = mergeCloudWithLocal(dataJson.data, {
                history: localHist,
                favorites: localFav,
                watchedMap: localWatched,
                playlists: localPlaylists,
                skipConfig: localSkip,
                prefs: localPrefs,
              });
              applyCloudSnapshot(merged);
              setSyncStatus('synced');
            }
          }
          if (!cancelled && meJson.user.role === 'admin') {
            await loadAdminGlobalSources();
          }
        }
      } catch {
        // Offline / local fallback cleanly
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    })();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [applyCloudSnapshot, loadAdminGlobalSources]);

  // Auto-sync user data whenever logged in & user state changes
  useEffect(() => {
    if (!hydrated || !user) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    const timer = setTimeout(async () => {
      setSyncStatus('syncing');
      try {
        const payload: UserCloudData = {
          history,
          favorites,
          watchedEpisodes: watchedMap,
          playlists,
          skipConfig,
          prefs,
          updatedAt: Date.now(),
        };
        const res = await fetch('/api/user/data', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: payload }),
        });
        setSyncStatus(res.ok ? 'synced' : 'error');
      } catch {
        setSyncStatus('error');
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [hydrated, user, history, favorites, watchedMap, playlists, skipConfig, prefs]);

  const login = useCallback(
    async (username: string, password: string): Promise<PublicUser> => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        user?: PublicUser;
        data?: UserCloudData;
        storageMode?: StorageBackendMode;
        error?: string;
      };
      if (!res.ok || !json.user) {
        throw new Error(json.error || 'Đăng nhập thất bại');
      }

      if (json.storageMode) setStorageMode(json.storageMode);
      setUser(json.user);
      if (json.data) {
        const hasLocalData =
          history.length > 0 ||
          favorites.length > 0 ||
          Object.keys(watchedMap).length > 0 ||
          playlists.some((p) => p.items.length > 0) ||
          Object.keys(skipConfig).length > 0;
        const merged = mergeCloudWithLocal(json.data, {
          history,
          favorites,
          watchedMap,
          playlists,
          skipConfig,
          prefs,
        });
        applyCloudSnapshot(merged);
        if (hasLocalData) {
          await fetch('/api/user/data', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: merged }),
          }).catch(() => {});
        }
        setSyncStatus('synced');
      }
      if (json.user.role === 'admin') {
        await loadAdminGlobalSources();
      }
      setAuthModalOpen(false);
      reloadToHome();
      return json.user;
    },
    [
      history,
      favorites,
      watchedMap,
      playlists,
      skipConfig,
      prefs,
      applyCloudSnapshot,
      loadAdminGlobalSources,
    ]
  );

  const register = useCallback(
    async (input: {
      username: string;
      password: string;
      displayName?: string;
    }): Promise<RegisterResult> => {
      const initialData: UserCloudData = {
        history,
        favorites,
        watchedEpisodes: watchedMap,
        playlists,
        skipConfig,
        prefs,
        updatedAt: Date.now(),
      };

      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: input.username,
          password: input.password,
          displayName: input.displayName,
          initialData,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        user?: PublicUser | null;
        pendingApproval?: boolean;
        message?: string;
        data?: UserCloudData;
        storageMode?: StorageBackendMode;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Tạo tài khoản thất bại');
      }

      if (json.storageMode) setStorageMode(json.storageMode);

      if (json.pendingApproval || !json.user) {
        return {
          pendingApproval: true,
          message:
            json.message ||
            'Đăng ký thành công! Tài khoản đang chờ Admin xác nhận trước khi có thể đăng nhập và xem phim.',
          user: null,
        };
      }

      setUser(json.user);
      if (json.data) {
        applyCloudSnapshot(json.data);
      }
      setSyncStatus('synced');
      if (json.user.role === 'admin') {
        await loadAdminGlobalSources();
      }
      setAuthModalOpen(false);
      reloadToHome();
      return {
        pendingApproval: false,
        message: '',
        user: json.user,
      };
    },
    [
      history,
      favorites,
      watchedMap,
      playlists,
      skipConfig,
      prefs,
      applyCloudSnapshot,
      loadAdminGlobalSources,
    ]
  );

  const logout = useCallback(async () => {
    if (userRef.current) {
      try {
        await fetch('/api/user/data', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            data: { ...latestDataRef.current, updatedAt: Date.now() },
          }),
        });
      } catch {
        // Ignore network error during pre-logout flush
      }
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network error on logout
    }
    skipNextAutoSyncRef.current = true;
    setUser(null);
    setSourcesDrawerOpen(false);
    setUsersDrawerOpen(false);
    setPendingUsersCount(0);
    setHistory([]);
    saveHistory([]);
    setFavorites([]);
    saveFavorites([]);
    setWatchedMap({});
    saveWatchedMap({});
    setPlaylists(DEFAULT_PLAYLISTS);
    savePlaylists(DEFAULT_PLAYLISTS);
    setSkipConfig({});
    saveSkipConfig({});
    clearEpisodeProgress();
    setSources(DEFAULT_SOURCES);
    saveSources(DEFAULT_SOURCES);
    setSyncStatus('local');
    reloadToHome();
  }, []);

  const openQuickView = useCallback((movie: UnifiedMovie) => {
    setQuickViewMovie(movie);
  }, []);

  const closeQuickView = useCallback(() => {
    setQuickViewMovie(null);
  }, []);

  const promptInstallPwa = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    try {
      await deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
    } finally {
      setDeferredInstallPrompt(null);
    }
  }, [deferredInstallPrompt]);

  const persistSources = useCallback((next: SourceConfig[]) => {
    const normalized = [...next]
      .sort((a, b) => a.priority - b.priority)
      .map((s, idx) => ({ ...s, priority: idx + 1 }));
    setSources(normalized);
    saveSources(normalized);
    if (userRef.current?.role === 'admin') {
      fetch('/api/sources/global', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sources: normalized }),
      }).catch(() => {});
    }
  }, []);

  const toggleSource = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      persistSources(sources.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
    },
    [isAdmin, sources, persistSources]
  );

  const moveSourcePriority = useCallback(
    (id: string, direction: 'up' | 'down') => {
      if (!isAdmin) return;
      const sorted = [...sources].sort((a, b) => a.priority - b.priority);
      const idx = sorted.findIndex((s) => s.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= sorted.length) return;
      const copy = [...sorted];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      persistSources(copy.map((s, i) => ({ ...s, priority: i + 1 })));
    },
    [isAdmin, sources, persistSources]
  );

  const updateSource = useCallback(
    (id: string, patch: Partial<SourceConfig>) => {
      if (!isAdmin) return;
      persistSources(sources.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    [isAdmin, sources, persistSources]
  );

  const addCustomSource = useCallback(
    (input: {
      name: string;
      baseUrl: string;
      imageCdn?: string;
      adapter: SourceAdapterType;
      supportsHls: boolean;
    }) => {
      if (!isAdmin) return;
      const cleanId =
        'custom-' +
        input.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') +
        '-' +
        Date.now().toString(36).slice(-4);
      const next: SourceConfig = {
        id: cleanId,
        name: input.name.trim(),
        baseUrl: input.baseUrl.trim().replace(/\/+$/, ''),
        imageCdn: input.imageCdn?.trim() ? input.imageCdn.trim().replace(/\/+$/, '') : undefined,
        adapter: input.adapter,
        enabled: true,
        builtIn: false,
        priority: sources.length + 1,
        supportsHls: input.supportsHls,
      };
      persistSources([...sources, next]);
    },
    [isAdmin, sources, persistSources]
  );

  const removeSource = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      persistSources(sources.filter((s) => s.id !== id || s.builtIn));
    },
    [isAdmin, sources, persistSources]
  );

  const resetSourcesToDefault = useCallback(() => {
    if (!isAdmin) return;
    persistSources(DEFAULT_SOURCES);
  }, [isAdmin, persistSources]);

  const checkAllSourcesHealth = useCallback(
    async (overrideSources?: SourceConfig[]) => {
      if (!isAdmin) return;
      setIsCheckingHealth(true);
      try {
        const res = await fetch('/api/sources/health', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sources: overrideSources || sources }),
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: Record<string, SourceHealthResult> };
          if (data.results) {
            setHealthMap((prev) => ({ ...prev, ...data.results }));
          }
        }
      } finally {
        setIsCheckingHealth(false);
      }
    },
    [isAdmin, sources]
  );

  const upsertHistory = useCallback((entry: WatchHistoryEntry) => {
    setHistory((prev) => {
      const filtered = prev.filter(
        (h) => h.canonicalKey !== entry.canonicalKey && h.slug !== entry.slug
      );
      const next = [entry, ...filtered].slice(0, 120);
      saveHistory(next);
      return next;
    });
  }, []);

  const removeHistoryItem = useCallback((canonicalKey: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.canonicalKey !== canonicalKey);
      saveHistory(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  const isFavorite = useCallback(
    (canonicalKey: string, slug?: string) => {
      return favorites.some(
        (f) => f.canonicalKey === canonicalKey || (slug ? f.slug === slug : false)
      );
    },
    [favorites]
  );

  const toggleFavorite = useCallback((entry: Omit<FavoriteEntry, 'addedAt'>) => {
    let added = false;
    setFavorites((prev) => {
      const exists = prev.some(
        (f) => f.canonicalKey === entry.canonicalKey || f.slug === entry.slug
      );
      const next = exists
        ? prev.filter((f) => f.canonicalKey !== entry.canonicalKey && f.slug !== entry.slug)
        : [{ ...entry, addedAt: Date.now() }, ...prev];
      added = !exists;
      saveFavorites(next);
      return next;
    });
    return added;
  }, []);

  const updatePrefs = useCallback((patch: Partial<PlayerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePlayerPrefs(next);
      return next;
    });
  }, []);

  const markEpisodeWatched = useCallback(
    (canonicalKey: string, epKey: string, watched = true) => {
      setWatchedMap((prev) => {
        const current = new Set(prev[canonicalKey] || []);
        if (watched) current.add(epKey);
        else current.delete(epKey);
        const next = { ...prev, [canonicalKey]: Array.from(current) };
        saveWatchedMap(next);
        return next;
      });
    },
    []
  );

  const markEpisodesUpTo = useCallback((canonicalKey: string, epKeys: string[]) => {
    setWatchedMap((prev) => {
      const current = new Set(prev[canonicalKey] || []);
      for (const k of epKeys) current.add(k);
      const next = { ...prev, [canonicalKey]: Array.from(current) };
      saveWatchedMap(next);
      return next;
    });
  }, []);

  const isEpisodeWatched = useCallback(
    (canonicalKey: string, epKey: string) => {
      return (watchedMap[canonicalKey] || []).includes(epKey);
    },
    [watchedMap]
  );

  const getWatchedCount = useCallback(
    (canonicalKey: string) => {
      return (watchedMap[canonicalKey] || []).length;
    },
    [watchedMap]
  );

  const createPlaylist = useCallback((name: string): UserPlaylist | null => {
    const clean = name.trim();
    if (!clean) return null;
    const created: UserPlaylist = {
      id: 'pl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
      name: clean,
      createdAt: Date.now(),
      items: [],
    };
    setPlaylists((prev) => {
      const next = [...prev, created];
      savePlaylists(next);
      return next;
    });
    return created;
  }, []);

  const renamePlaylist = useCallback((id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPlaylists((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, name: clean } : p));
      savePlaylists(next);
      return next;
    });
  }, []);

  const deletePlaylist = useCallback((id: string) => {
    setPlaylists((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((p) => p.id !== id);
      savePlaylists(next);
      return next;
    });
  }, []);

  const toggleMovieInPlaylist = useCallback(
    (playlistId: string, movie: Omit<FavoriteEntry, 'addedAt'>) => {
      let added = false;
      setPlaylists((prev) => {
        const next = prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = pl.items.some(
            (i) => i.canonicalKey === movie.canonicalKey || i.slug === movie.slug
          );
          added = !exists;
          return {
            ...pl,
            items: exists
              ? pl.items.filter(
                  (i) => i.canonicalKey !== movie.canonicalKey && i.slug !== movie.slug
                )
              : [{ ...movie, addedAt: Date.now() }, ...pl.items],
          };
        });
        savePlaylists(next);
        return next;
      });
      return added;
    },
    []
  );

  const getMoviePlaylistIds = useCallback(
    (canonicalKey: string, slug?: string) => {
      return playlists
        .filter((pl) =>
          pl.items.some(
            (i) => i.canonicalKey === canonicalKey || (slug ? i.slug === slug : false)
          )
        )
        .map((pl) => pl.id);
    },
    [playlists]
  );

  const getShowSkipRule = useCallback(
    (canonicalKey: string): ShowSkipRule => {
      const custom = skipConfig[canonicalKey];
      if (custom) return custom;
      return {
        introSec: prefs.skipIntroSeconds ?? 85,
        outroSec: prefs.autoSkipOutroSeconds ?? 0,
      };
    },
    [skipConfig, prefs.skipIntroSeconds, prefs.autoSkipOutroSeconds]
  );

  const setShowSkipRule = useCallback((canonicalKey: string, rule: ShowSkipRule) => {
    const cleanRule: ShowSkipRule = {
      introSec: Math.max(0, Math.round(rule.introSec)),
      outroSec: Math.max(0, Math.round(rule.outroSec)),
    };
    setSkipConfig((prev) => {
      const next = { ...prev, [canonicalKey]: cleanRule };
      saveSkipConfig(next);
      return next;
    });
  }, []);

  const updateSiteSettings = useCallback(
    async (patch: Partial<SiteSettings>): Promise<SiteSettings> => {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = (await res.json().catch(() => ({}))) as {
        settings?: SiteSettings;
        error?: string;
      };
      if (!res.ok || !json.settings) {
        throw new Error(json.error || 'Không lưu được cài đặt trang chủ');
      }
      setSiteSettings(json.settings);
      return json.settings;
    },
    []
  );

  const exportBackup = useCallback(() => {
    const payload = buildBackupPayload({
      sources: isAdmin ? sources : [],
      history,
      favorites,
      prefs,
      watchedEpisodes: watchedMap,
      playlists,
      skipConfig,
    });
    return JSON.stringify(payload, null, 2);
  }, [isAdmin, sources, history, favorites, prefs, watchedMap, playlists, skipConfig]);

  const importBackup = useCallback(
    (rawJson: string, mode: 'merge' | 'replace') => {
      const parsed = parseAndValidateBackupJson(rawJson);

      if (mode === 'replace') {
        if (isAdmin) {
          persistSources(parsed.sources);
        }
        setHistory(parsed.history);
        saveHistory(parsed.history);
        setFavorites(parsed.favorites);
        saveFavorites(parsed.favorites);
        setPrefs(parsed.prefs);
        savePlayerPrefs(parsed.prefs);
        const nextWatched = parsed.watchedEpisodes || {};
        setWatchedMap(nextWatched);
        saveWatchedMap(nextWatched);
        const nextPlaylists =
          parsed.playlists && parsed.playlists.length > 0
            ? parsed.playlists
            : DEFAULT_PLAYLISTS;
        setPlaylists(nextPlaylists);
        savePlaylists(nextPlaylists);
        const nextSkip = parsed.skipConfig || {};
        setSkipConfig(nextSkip);
        saveSkipConfig(nextSkip);
        return {
          sourcesCount: isAdmin ? parsed.sources.length : 0,
          historyCount: parsed.history.length,
          favoritesCount: parsed.favorites.length,
        };
      }

      // Merge mode
      let nextSourcesCount = 0;
      if (isAdmin) {
        const mergedSourcesMap = new Map(sources.map((s) => [s.id, s]));
        for (const s of parsed.sources) {
          if (!mergedSourcesMap.has(s.id)) {
            mergedSourcesMap.set(s.id, s);
          }
        }
        const nextSources = Array.from(mergedSourcesMap.values());
        persistSources(nextSources);
        nextSourcesCount = nextSources.length;
      }

      const mergedHistMap = new Map<string, WatchHistoryEntry>();
      for (const h of [...history, ...parsed.history]) {
        const existing = mergedHistMap.get(h.canonicalKey);
        if (!existing || h.updatedAt > existing.updatedAt) {
          mergedHistMap.set(h.canonicalKey, h);
        }
      }
      const nextHistory = Array.from(mergedHistMap.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 120);
      setHistory(nextHistory);
      saveHistory(nextHistory);

      const mergedFavMap = new Map<string, FavoriteEntry>();
      for (const f of [...favorites, ...parsed.favorites]) {
        if (!mergedFavMap.has(f.canonicalKey)) {
          mergedFavMap.set(f.canonicalKey, f);
        }
      }
      const nextFavorites = Array.from(mergedFavMap.values()).sort(
        (a, b) => b.addedAt - a.addedAt
      );
      setFavorites(nextFavorites);
      saveFavorites(nextFavorites);

      if (parsed.watchedEpisodes) {
        const mergedWatched: WatchedEpisodesMap = { ...watchedMap };
        for (const [k, eps] of Object.entries(parsed.watchedEpisodes)) {
          mergedWatched[k] = Array.from(new Set([...(mergedWatched[k] || []), ...eps]));
        }
        setWatchedMap(mergedWatched);
        saveWatchedMap(mergedWatched);
      }

      if (parsed.playlists && parsed.playlists.length > 0) {
        const plMap = new Map(playlists.map((p) => [p.id, { ...p, items: [...p.items] }]));
        for (const incomingPl of parsed.playlists) {
          const existing = plMap.get(incomingPl.id);
          if (!existing) {
            plMap.set(incomingPl.id, incomingPl);
          } else {
            const seenKeys = new Set(existing.items.map((i) => i.canonicalKey));
            for (const item of incomingPl.items) {
              if (!seenKeys.has(item.canonicalKey)) {
                existing.items.push(item);
                seenKeys.add(item.canonicalKey);
              }
            }
          }
        }
        const nextPlaylists = Array.from(plMap.values());
        setPlaylists(nextPlaylists);
        savePlaylists(nextPlaylists);
      }

      if (parsed.skipConfig) {
        const mergedSkip = { ...skipConfig, ...parsed.skipConfig };
        setSkipConfig(mergedSkip);
        saveSkipConfig(mergedSkip);
      }

      return {
        sourcesCount: nextSourcesCount,
        historyCount: nextHistory.length,
        favoritesCount: nextFavorites.length,
      };
    },
    [isAdmin, sources, history, favorites, watchedMap, playlists, skipConfig, persistSources]
  );

  return (
    <StoreContext.Provider
      value={{
        hydrated,
        user,
        setCurrentUser: setUser,
        isAdmin,
        authLoading,
        storageMode,
        syncStatus,
        isAuthModalOpen,
        setAuthModalOpen,
        isUsersDrawerOpen,
        setUsersDrawerOpen,
        pendingUsersCount,
        refreshPendingUsersCount,
        vercelMetricsAlert,
        refreshVercelMetricsAlert,
        siteSettings,
        updateSiteSettings,
        login,
        register,
        logout,
        sources,
        history,
        favorites,
        prefs,
        healthMap,
        isCheckingHealth,
        isSourcesDrawerOpen,
        setSourcesDrawerOpen,
        quickViewMovie,
        openQuickView,
        closeQuickView,
        canInstallPwa: Boolean(deferredInstallPrompt),
        promptInstallPwa,
        toggleSource,
        moveSourcePriority,
        updateSource,
        addCustomSource,
        removeSource,
        resetSourcesToDefault,
        checkAllSourcesHealth,
        upsertHistory,
        removeHistoryItem,
        clearHistory,
        toggleFavorite,
        isFavorite,
        updatePrefs,
        watchedMap,
        markEpisodeWatched,
        markEpisodesUpTo,
        isEpisodeWatched,
        getWatchedCount,
        playlists,
        createPlaylist,
        renamePlaylist,
        deletePlaylist,
        toggleMovieInPlaylist,
        getMoviePlaylistIds,
        skipConfig,
        getShowSkipRule,
        setShowSkipRule,
        exportBackup,
        importBackup,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore phải được dùng trong StoreProvider');
  }
  return ctx;
}
