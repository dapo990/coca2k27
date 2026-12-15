'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  buildBackupPayload,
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
  ShowSkipConfigMap,
  ShowSkipRule,
  SourceAdapterType,
  SourceConfig,
  SourceHealthResult,
  UnifiedMovie,
  UserPlaylist,
  WatchedEpisodesMap,
  WatchHistoryEntry,
} from '@/lib/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface StoreContextValue {
  hydrated: boolean;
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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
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
  const [quickViewMovie, setQuickViewMovie] = useState<UnifiedMovie | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    setSources(loadSources());
    setHistory(loadHistory());
    setFavorites(loadFavorites());
    setPrefs(loadPlayerPrefs());
    setWatchedMap(loadWatchedMap());
    setPlaylists(loadPlaylists());
    setSkipConfig(loadSkipConfig());
    setHydrated(true);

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
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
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
  }, []);

  const toggleSource = useCallback(
    (id: string) => {
      persistSources(sources.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
    },
    [sources, persistSources]
  );

  const moveSourcePriority = useCallback(
    (id: string, direction: 'up' | 'down') => {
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
    [sources, persistSources]
  );

  const updateSource = useCallback(
    (id: string, patch: Partial<SourceConfig>) => {
      persistSources(sources.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    [sources, persistSources]
  );

  const addCustomSource = useCallback(
    (input: {
      name: string;
      baseUrl: string;
      imageCdn?: string;
      adapter: SourceAdapterType;
      supportsHls: boolean;
    }) => {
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
    [sources, persistSources]
  );

  const removeSource = useCallback(
    (id: string) => {
      persistSources(sources.filter((s) => s.id !== id || s.builtIn));
    },
    [sources, persistSources]
  );

  const resetSourcesToDefault = useCallback(() => {
    persistSources(DEFAULT_SOURCES);
  }, [persistSources]);

  const checkAllSourcesHealth = useCallback(
    async (overrideSources?: SourceConfig[]) => {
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
    [sources]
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

  const exportBackup = useCallback(() => {
    const payload = buildBackupPayload({
      sources,
      history,
      favorites,
      prefs,
      watchedEpisodes: watchedMap,
      playlists,
      skipConfig,
    });
    return JSON.stringify(payload, null, 2);
  }, [sources, history, favorites, prefs, watchedMap, playlists, skipConfig]);

  const importBackup = useCallback(
    (rawJson: string, mode: 'merge' | 'replace') => {
      const parsed = parseAndValidateBackupJson(rawJson);

      if (mode === 'replace') {
        persistSources(parsed.sources);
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
          sourcesCount: parsed.sources.length,
          historyCount: parsed.history.length,
          favoritesCount: parsed.favorites.length,
        };
      }

      // Merge mode
      const mergedSourcesMap = new Map(sources.map((s) => [s.id, s]));
      for (const s of parsed.sources) {
        if (!mergedSourcesMap.has(s.id)) {
          mergedSourcesMap.set(s.id, s);
        }
      }
      const nextSources = Array.from(mergedSourcesMap.values());
      persistSources(nextSources);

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
        sourcesCount: nextSources.length,
        historyCount: nextHistory.length,
        favoritesCount: nextFavorites.length,
      };
    },
    [sources, history, favorites, watchedMap, playlists, skipConfig, persistSources]
  );

  return (
    <StoreContext.Provider
      value={{
        hydrated,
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
