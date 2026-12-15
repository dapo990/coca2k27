'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, Layers, Loader2, Play, Trash2 } from 'lucide-react';
import { HeroBanner } from '@/components/HeroBanner';
import { MovieCard } from '@/components/MovieCard';
import { useStore } from '@/components/StoreProvider';
import { TopTrendingRail } from '@/components/TopTrendingRail';
import { selectTopTrending } from '@/lib/trending';
import type { SourceStatus, UnifiedMovie } from '@/lib/types';

interface SectionConfig {
  id: string;
  title: string;
  href: string;
  category: string;
}

const HOME_SECTIONS: SectionConfig[] = [
  { id: 'moi-cap-nhat', title: 'Mới cập nhật đa nguồn', href: '/browse/moi-cap-nhat', category: 'moi-cap-nhat' },
  { id: 'phim-bo', title: 'Phim bộ nổi bật', href: '/browse/phim-bo', category: 'phim-bo' },
  { id: 'phim-le', title: 'Phim lẻ tuyển chọn', href: '/browse/phim-le', category: 'phim-le' },
  { id: 'hoat-hinh', title: 'Hoạt hình & Anime', href: '/browse/hoat-hinh', category: 'hoat-hinh' },
];

function formatShortTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function HomePage() {
  const { hydrated, sources, history, removeHistoryItem, setSourcesDrawerOpen } = useStore();
  const [sectionsData, setSectionsData] = useState<Record<string, UnifiedMovie[]>>({});
  const [statuses, setStatuses] = useState<SourceStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const enabledSignature = sources
    .filter((s) => s.enabled)
    .map((s) => `${s.id}:${s.priority}:${s.baseUrl}`)
    .join('|');

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    async function loadHome() {
      setLoading(true);
      try {
        const responses = await Promise.all(
          HOME_SECTIONS.map(async (sec) => {
            const res = await fetch('/api/catalog', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sources,
                category: sec.category,
                page: 1,
                merge: true,
              }),
            });
            const json = (await res.json()) as {
              items?: UnifiedMovie[];
              sourceStatuses?: SourceStatus[];
            };
            return { id: sec.id, items: json.items || [], statuses: json.sourceStatuses || [] };
          })
        );

        if (cancelled) return;
        const map: Record<string, UnifiedMovie[]> = {};
        for (const r of responses) {
          map[r.id] = r.items;
        }
        setSectionsData(map);
        setStatuses(responses[0]?.statuses || []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadHome();
    return () => {
      cancelled = true;
    };
  }, [hydrated, enabledSignature, sources]);

  const heroMovies = sectionsData['moi-cap-nhat'] || [];
  const topTrending = selectTopTrending(
    [
      sectionsData['moi-cap-nhat'] || [],
      sectionsData['phim-bo'] || [],
      sectionsData['phim-le'] || [],
      sectionsData['hoat-hinh'] || [],
    ],
    10
  );

  return (
    <div className="pb-16">
      {loading && heroMovies.length === 0 ? (
        <div className="mx-auto flex min-h-[380px] max-w-7xl items-center justify-center px-4">
          <div className="flex items-center gap-3 text-sm text-cinema-muted">
            <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
            <span>Đang gộp danh sách phim từ các nguồn...</span>
          </div>
        </div>
      ) : (
        <HeroBanner movies={heroMovies} />
      )}

      <div className="mx-auto max-w-7xl space-y-10 px-4 pt-8 sm:px-6">
        {/* Source status strip */}
        {statuses.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border/70 bg-cinema-surface/70 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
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
            </div>
            <button
              type="button"
              onClick={() => setSourcesDrawerOpen(true)}
              className="text-cinema-gold hover:underline font-medium"
            >
              Cấu hình nguồn
            </button>
          </div>
        )}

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
        {topTrending.length > 0 && <TopTrendingRail movies={topTrending} />}

        {/* Multi-source Catalog Sections */}
        {HOME_SECTIONS.map((sec) => {
          const items = (sectionsData[sec.id] || []).slice(0, 12);
          return (
            <section key={sec.id} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-cinema-text sm:text-xl">
                  {sec.title}
                </h2>
                <Link
                  href={sec.href}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cinema-muted hover:text-cinema-gold"
                >
                  <span>Xem thêm</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>

              {loading && items.length === 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-[2/3] animate-pulse rounded-xl bg-cinema-surface"
                    />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-xl border border-cinema-border bg-cinema-surface/50 p-6 text-sm text-cinema-muted">
                  Chưa tải được phim cho mục này. Kiểm tra lại cấu hình nguồn phim.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {items.map((movie) => (
                    <MovieCard key={movie.canonicalKey} movie={movie} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
