'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, Layers, Loader2, Play, Shuffle, Trash2 } from 'lucide-react';
import { HeroBanner } from '@/components/HeroBanner';
import { HoverTrailerOverlay } from '@/components/HoverTrailerOverlay';
import { NetflixMovieRow } from '@/components/NetflixMovieRow';
import { useStore } from '@/components/StoreProvider';
import { TopTrendingRail } from '@/components/TopTrendingRail';
import {
  allocateUniqueHomeRows,
  buildSearchKeywordsForSection,
  curateCollectionMovies,
  dedupeMoviesByKey,
  HOME_SECTIONS,
  HOVER_PREFETCH_DELAY_MS,
  HOVER_TRAILER_DELAY_MS,
  pickRandomCatalogPage,
  shuffleMovies,
  type HomeBadgeTone,
  type HomeSectionDef,
} from '@/lib/homeDiscovery';

const HOME_PILL_STYLES: Record<HomeBadgeTone, { pill: string; dot: string }> = {
  marvel: {
    pill: 'border-[#E50914]/50 bg-[#E50914]/15 text-white hover:bg-[#E50914]/30',
    dot: 'bg-[#E50914]',
  },
  dc: {
    pill: 'border-[#0476F2]/50 bg-[#0476F2]/15 text-sky-100 hover:bg-[#0476F2]/30',
    dot: 'bg-[#0476F2]',
  },
  ghibli: {
    pill: 'border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25',
    dot: 'bg-sky-400',
  },
  pixar: {
    pill: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25',
    dot: 'bg-cyan-400',
  },
  dreamworks: {
    pill: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25',
    dot: 'bg-indigo-400',
  },
  a24: {
    pill: 'border-zinc-300/50 bg-zinc-100/10 text-zinc-100 hover:bg-zinc-100/20',
    dot: 'bg-zinc-200',
  },
  imdb: {
    pill: 'border-cinema-gold/50 bg-cinema-gold/15 text-cinema-gold hover:bg-cinema-gold/25',
    dot: 'bg-cinema-gold',
  },
  oscar: {
    pill: 'border-cinema-gold/50 bg-cinema-gold/15 text-cinema-gold hover:bg-cinema-gold/25',
    dot: 'bg-cinema-gold',
  },
  awards: {
    pill: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25',
    dot: 'bg-emerald-400',
  },
  tvb: {
    pill: 'border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25',
    dot: 'bg-rose-400',
  },
};
import type {
  HomeRowSortMode,
  SourceStatus,
  UnifiedMovie,
  UnifiedMovieDetail,
} from '@/lib/types';

const HOME_SORT_LABELS: Record<HomeRowSortMode, string> = {
  random: 'Ngẫu nhiên',
  imdb: 'Điểm IMDb cao nhất',
  year: 'Năm mới nhất',
  name: 'Tên phim A–Z',
};

function formatShortTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function HomePage() {
  const {
    hydrated,
    user,
    isAdmin,
    setAuthModalOpen,
    sources,
    siteSettings,
    history,
    removeHistoryItem,
    setSourcesDrawerOpen,
    quickViewMovie,
    isSourcesDrawerOpen,
  } = useStore();

  const [sectionsData, setSectionsData] = useState<Record<string, UnifiedMovie[]>>({});
  const [loadingSections, setLoadingSections] = useState<Record<string, boolean>>({});
  const [statuses, setStatuses] = useState<SourceStatus[]>([]);
  const [shuffleNonce, setShuffleNonce] = useState(0);

  const [hoverTarget, setHoverTarget] = useState<UnifiedMovie | null>(null);
  const [spotlightMovie, setSpotlightMovie] = useState<UnifiedMovie | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, UnifiedMovieDetail | null>>({});

  const requestedRef = useRef<Set<string>>(new Set());
  const generationRef = useRef(0);
  const inflightRef = useRef<Set<string>>(new Set());
  const hoverPrefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverLaunchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimers = useCallback(() => {
    if (hoverPrefetchTimerRef.current) {
      clearTimeout(hoverPrefetchTimerRef.current);
      hoverPrefetchTimerRef.current = null;
    }
    if (hoverLaunchTimerRef.current) {
      clearTimeout(hoverLaunchTimerRef.current);
      hoverLaunchTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearHoverTimers, [clearHoverTimers]);

  const ensureMovieDetail = useCallback(
    (movie: UnifiedMovie) => {
      const key = `${movie.primarySourceId}:${movie.primarySlug}`;
      if (key in detailCache || inflightRef.current.has(key)) return;

      inflightRef.current.add(key);
      fetch('/api/movie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sources,
          primarySourceId: movie.primarySourceId,
          slug: movie.primarySlug,
          title: movie.name,
          originName: movie.originName,
          year: movie.year,
          previewOnly: true,
        }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<UnifiedMovieDetail>) : null))
        .then((data) => {
          setDetailCache((prev) => ({ ...prev, [key]: data }));
        })
        .catch(() => {
          setDetailCache((prev) => ({ ...prev, [key]: null }));
        })
        .finally(() => {
          inflightRef.current.delete(key);
        });
    },
    [detailCache, sources]
  );

  const handleMovieHoverStart = useCallback(
    (movie: UnifiedMovie) => {
      if (spotlightMovie || quickViewMovie || isSourcesDrawerOpen) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia &&
        !window.matchMedia('(hover: hover) and (pointer: fine)').matches
      ) {
        return;
      }
      clearHoverTimers();
      setHoverTarget(movie);

      hoverPrefetchTimerRef.current = setTimeout(() => {
        ensureMovieDetail(movie);
      }, HOVER_PREFETCH_DELAY_MS);

      hoverLaunchTimerRef.current = setTimeout(() => {
        ensureMovieDetail(movie);
        setSpotlightMovie(movie);
        setHoverTarget(null);
      }, HOVER_TRAILER_DELAY_MS);
    },
    [spotlightMovie, quickViewMovie, isSourcesDrawerOpen, clearHoverTimers, ensureMovieDetail]
  );

  const handleMovieHoverEnd = useCallback(
    (movie?: UnifiedMovie) => {
      clearHoverTimers();
      setHoverTarget((prev) => {
        if (!prev) return null;
        if (!movie || prev.canonicalKey === movie.canonicalKey) return null;
        return prev;
      });
    },
    [clearHoverTimers]
  );

  const loadSection = useCallback(
    async (section: HomeSectionDef, gen: number) => {
      if (requestedRef.current.has(section.id)) return;
      requestedRef.current.add(section.id);
      setLoadingSections((prev) => ({ ...prev, [section.id]: true }));

      try {
        let items: UnifiedMovie[] = [];
        let latestStatuses: SourceStatus[] | undefined;
        let shouldRandomizeOrder = true;

        if (section.kind === 'catalog') {
          const randomPage = pickRandomCatalogPage(section.maxRandomPage);
          const res = await fetch('/api/catalog', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sources,
              category: section.category,
              page: randomPage,
              merge: true,
            }),
          });
          let json = (await res.json()) as {
            items?: UnifiedMovie[];
            sourceStatuses?: SourceStatus[];
          };
          items = json.items || [];
          latestStatuses = json.sourceStatuses;

          const minCatalogPool = section.id === 'moi-cap-nhat' ? 30 : 22;
          if (items.length === 0 && randomPage !== 1) {
            const fallbackRes = await fetch('/api/catalog', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sources,
                category: section.category,
                page: 1,
                merge: true,
              }),
            });
            const fallbackJson = (await fallbackRes.json()) as {
              items?: UnifiedMovie[];
              sourceStatuses?: SourceStatus[];
            };
            items = fallbackJson.items || items;
            latestStatuses = latestStatuses || fallbackJson.sourceStatuses;
          } else if (items.length < minCatalogPool) {
            const fallbackPage =
              randomPage < section.maxRandomPage
                ? randomPage + 1
                : randomPage > 1
                  ? randomPage - 1
                  : 2;
            if (fallbackPage !== randomPage) {
              const fallbackRes = await fetch('/api/catalog', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sources,
                  category: section.category,
                  page: fallbackPage,
                  merge: true,
                }),
              });
              const fallbackJson = (await fallbackRes.json()) as {
                items?: UnifiedMovie[];
                sourceStatuses?: SourceStatus[];
              };
              const fallbackItems = fallbackJson.items || [];
              items = dedupeMoviesByKey([items, fallbackItems]);
              latestStatuses = latestStatuses || fallbackJson.sourceStatuses;
            }
          }
        } else {
          const pickedKeywords = buildSearchKeywordsForSection(section);
          const searchLists: UnifiedMovie[][] = [];
          const chunkSize = 6;
          for (let i = 0; i < pickedKeywords.length; i += chunkSize) {
            const chunk = pickedKeywords.slice(i, i + chunkSize);
            const chunkResponses = await Promise.all(
              chunk.map(async (keyword) => {
                const res = await fetch('/api/search', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    sources,
                    keyword,
                    page: 1,
                    merge: true,
                  }),
                });
                const json = (await res.json()) as { items?: UnifiedMovie[] };
                return json.items || [];
              })
            );
            searchLists.push(...chunkResponses);
          }
          const merged = dedupeMoviesByKey(searchLists);
          items = curateCollectionMovies(section.collectionFilter, merged);
          shouldRandomizeOrder = false;
        }

        if (generationRef.current !== gen) return;

        setSectionsData((prev) => ({
          ...prev,
          [section.id]: shouldRandomizeOrder ? shuffleMovies(items) : items,
        }));
        if (section.id === 'moi-cap-nhat' && latestStatuses) {
          setStatuses(latestStatuses);
        }
      } catch {
        if (generationRef.current === gen) {
          setSectionsData((prev) => ({ ...prev, [section.id]: prev[section.id] || [] }));
        }
      } finally {
        if (generationRef.current === gen) {
          setLoadingSections((prev) => ({ ...prev, [section.id]: false }));
        }
      }
    },
    [sources]
  );

  const handleSectionVisible = useCallback(
    (sectionId: string) => {
      const target = HOME_SECTIONS.find((s) => s.id === sectionId);
      if (!target) return;
      loadSection(target, generationRef.current);
    },
    [loadSection]
  );

  const handleQuickJump = useCallback(
    (sectionId: string) => {
      handleSectionVisible(sectionId);
      const target = document.getElementById(`row-${sectionId}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [handleSectionVisible]
  );

  const enabledSignature = sources
    .filter((s) => s.enabled)
    .map((s) => `${s.id}:${s.priority}:${s.baseUrl}`)
    .join('|');

  useEffect(() => {
    if (!hydrated) return;

    generationRef.current += 1;
    const currentGen = generationRef.current;
    requestedRef.current.clear();
    setSectionsData({});
    setLoadingSections({});

    const eagerSections = HOME_SECTIONS.filter((s) => s.eager);
    eagerSections.forEach((sec) => {
      loadSection(sec, currentGen);
    });
  }, [hydrated, enabledSignature, shuffleNonce, loadSection]);

  const heroMovies = useMemo(() => sectionsData['moi-cap-nhat'] || [], [sectionsData]);
  const isInitialHeroLoading =
    (sectionsData['moi-cap-nhat'] === undefined || loadingSections['moi-cap-nhat']) &&
    heroMovies.length === 0;
  const isAnyEagerLoading = HOME_SECTIONS.some(
    (s) => s.eager && loadingSections[s.id]
  );

  const { topTrending, rowsById } = useMemo(
    () => allocateUniqueHomeRows(sectionsData, siteSettings.homeRowSort),
    [sectionsData, siteSettings.homeRowSort]
  );

  const spotlightKey = spotlightMovie
    ? `${spotlightMovie.primarySourceId}:${spotlightMovie.primarySlug}`
    : '';

  return (
    <>
      <div
        data-home-catalog-hidden={spotlightMovie ? 'true' : 'false'}
        aria-hidden={Boolean(spotlightMovie)}
        className={`pb-16 transition-all duration-500 ${
          spotlightMovie
            ? 'pointer-events-none select-none opacity-0 scale-[0.98]'
            : 'opacity-100 scale-100'
        }`}
      >
        {isInitialHeroLoading ? (
          <div className="mx-auto flex min-h-[380px] max-w-7xl items-center justify-center px-4">
            <div className="flex items-center gap-3 text-sm text-cinema-muted">
              <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
              <span>Đang gộp danh sách phim từ các nguồn...</span>
            </div>
          </div>
        ) : (
          <HeroBanner movies={heroMovies} paused={Boolean(spotlightMovie)} />
        )}

        <div className="mx-auto max-w-7xl space-y-6 sm:space-y-8 px-3 pt-4 sm:px-6 sm:pt-6">
          {/* Discovery & Admin Source Status Strip */}
          {(isAdmin ? statuses.length > 0 : !isInitialHeroLoading) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border/70 bg-cinema-surface/70 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && statuses.length > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-medium text-cinema-muted">
                      <Layers className="h-3.5 w-3.5 text-cinema-gold" />
                      Nguồn đang gộp:
                    </span>
                    {statuses.map((st) => (
                      <span
                        key={st.sourceId}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono ${
                          st.ok
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-cinema-crimson/10 text-cinema-crimson'
                        }`}
                      >
                        <span>{st.sourceName}</span>
                        <span>{st.ok ? `${st.latencyMs}ms` : 'Lỗi'}</span>
                      </span>
                    ))}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-cinema-muted">
                    <Layers className="h-3.5 w-3.5 text-cinema-gold" />
                    Kho phim chọn lọc — tự động chuyển server khi cần
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {siteSettings.homeRowSort !== 'random' && (
                  <span
                    data-home-sort-badge={siteSettings.homeRowSort}
                    className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-[11px] font-medium text-cinema-muted"
                  >
                    Sắp xếp: <strong className="text-cinema-gold">{HOME_SORT_LABELS[siteSettings.homeRowSort]}</strong>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearHoverTimers();
                    setHoverTarget(null);
                    setShuffleNonce((n) => n + 1);
                  }}
                  disabled={isAnyEagerLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cinema-gold/40 bg-cinema-gold/10 px-2.5 py-1 text-xs font-semibold text-cinema-gold hover:bg-cinema-gold/20 disabled:opacity-50 transition-colors"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Đổi phim ngẫu nhiên</span>
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setSourcesDrawerOpen(true)}
                    className="text-cinema-gold hover:underline font-medium"
                  >
                    Cấu hình nguồn
                  </button>
                ) : !user ? (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="text-cinema-gold hover:underline font-medium"
                  >
                    Đăng nhập lưu lịch sử
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {/* Netflix Quick-Jump Category Pills */}
          <nav
            aria-label="Khám phá nhanh các mục phim"
            data-home-quick-pills="true"
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
          >
            {HOME_SECTIONS.map((sec) => {
              const toneStyle = sec.badgeTone ? HOME_PILL_STYLES[sec.badgeTone] : null;
              return (
                <button
                  key={`pill-${sec.id}`}
                  type="button"
                  onClick={() => handleQuickJump(sec.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    toneStyle
                      ? toneStyle.pill
                      : 'border-cinema-border bg-cinema-surface/80 text-cinema-text hover:border-cinema-gold/60 hover:text-cinema-gold'
                  }`}
                >
                  {toneStyle && <span className={`h-1.5 w-1.5 rounded-full ${toneStyle.dot}`} />}
                  <span>{sec.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Continue Watching Rail */}
          {history.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-cinema-gold" />
                  <h2 className="text-lg font-bold text-cinema-text sm:text-xl">
                    Tiếp tục xem
                  </h2>
                </div>
                <Link
                  href="/library"
                  className="inline-flex items-center gap-1 text-xs font-medium text-cinema-muted hover:text-cinema-gold"
                >
                  <span>Xem tất cả</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {history.slice(0, 4).map((entry) => {
                  const pct =
                    entry.duration > 0
                      ? Math.min(100, Math.round((entry.currentTime / entry.duration) * 100))
                      : 0;
                  const href = `/watch/${encodeURIComponent(entry.sourceId)}/${encodeURIComponent(
                    entry.slug
                  )}?ep=${encodeURIComponent(entry.episodeSlug)}&title=${encodeURIComponent(
                    entry.name
                  )}&origin=${encodeURIComponent(entry.originName)}`;

                  return (
                    <div
                      key={entry.canonicalKey}
                      className="group relative flex overflow-hidden rounded-xl border border-cinema-border bg-cinema-surface hover:border-cinema-gold/60 transition-colors"
                    >
                      <Link href={href} className="flex flex-1 min-w-0 gap-3 p-2.5">
                        <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-cinema-elevated">
                          {(entry.posterUrl || entry.thumbUrl) && (
                            <img
                              src={entry.posterUrl || entry.thumbUrl}
                              alt={entry.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Play className="h-5 w-5 fill-cinema-gold text-cinema-gold" />
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                          <div>
                            <h3 className="truncate text-sm font-semibold text-cinema-text group-hover:text-cinema-gold">
                              {entry.name}
                            </h3>
                            <p className="mt-0.5 truncate text-xs text-cinema-muted">
                              {entry.episodeName} · {formatShortTime(entry.currentTime)}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-cinema-bg">
                              <div
                                className="h-full bg-cinema-gold"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeHistoryItem(entry.canonicalKey)}
                        aria-label={`Xóa ${entry.name} khỏi lịch sử`}
                        className="self-start p-2 text-cinema-muted/60 hover:text-cinema-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Top 10 Trending Rail */}
          {topTrending.length > 0 && (
            <TopTrendingRail
              movies={topTrending}
              onMovieHoverStart={handleMovieHoverStart}
              onMovieHoverEnd={handleMovieHoverEnd}
              hoverCountdownKey={hoverTarget?.canonicalKey || null}
              hoverDelayMs={HOVER_TRAILER_DELAY_MS}
            />
          )}

          {/* Netflix-style 39 Themed Horizontal Movie Rows */}
          <div className="space-y-8 sm:space-y-10">
            {HOME_SECTIONS.map((sec) => (
              <NetflixMovieRow
                key={sec.id}
                section={sec}
                movies={rowsById[sec.id]}
                loading={Boolean(loadingSections[sec.id])}
                onVisible={handleSectionVisible}
                onMovieHoverStart={handleMovieHoverStart}
                onMovieHoverEnd={handleMovieHoverEnd}
                hoverCountdownKey={hoverTarget?.canonicalKey || null}
                hoverDelayMs={HOVER_TRAILER_DELAY_MS}
              />
            ))}
          </div>
        </div>
      </div>

      <HoverTrailerOverlay
        movie={spotlightMovie}
        detail={spotlightKey ? detailCache[spotlightKey] : undefined}
        onClose={() => setSpotlightMovie(null)}
      />
    </>
  );
}
