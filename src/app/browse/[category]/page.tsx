'use client';

import React, { Suspense, use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Filter, Layers, Loader2, X } from 'lucide-react';
import { MovieCard } from '@/components/MovieCard';
import { useStore } from '@/components/StoreProvider';
import { findHomeCollectionSection, HOME_COLLECTION_SECTIONS } from '@/lib/homeDiscovery';
import {
  MOVIE_COUNTRIES,
  MOVIE_GENRES,
  MOVIE_TYPES,
  MOVIE_YEARS,
  SORT_OPTIONS,
} from '@/lib/taxonomy';
import type { CatalogFilters, SourceStatus, UnifiedMovie } from '@/lib/types';

function formatTitle(category: string, filters: CatalogFilters): string {
  if (category.startsWith('bo-suu-tap:')) {
    const colId = category.slice('bo-suu-tap:'.length);
    return findHomeCollectionSection(colId)?.title || 'Bộ sưu tập tuyển chọn';
  }
  const typeLabel = MOVIE_TYPES.find((t) => t.slug === category)?.name;
  if (typeLabel) return typeLabel;
  if (category.startsWith('the-loai:')) {
    const slug = category.slice('the-loai:'.length);
    return `Thể loại: ${MOVIE_GENRES.find((g) => g.slug === slug)?.name || slug}`;
  }
  if (category.startsWith('quoc-gia:')) {
    const slug = category.slice('quoc-gia:'.length);
    return `Quốc gia: ${MOVIE_COUNTRIES.find((c) => c.slug === slug)?.name || slug}`;
  }
  if (category.startsWith('nam:')) {
    return `Phim năm ${category.slice('nam:'.length)}`;
  }
  if (filters.genre) {
    return `Thể loại: ${MOVIE_GENRES.find((g) => g.slug === filters.genre)?.name || filters.genre}`;
  }
  return category;
}

function BrowseContent({ category }: { category: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hydrated, isAdmin, sources } = useStore();

  const initialGenre =
    searchParams.get('genre') ||
    (category.startsWith('the-loai:') ? category.slice('the-loai:'.length) : '');
  const initialCountry =
    searchParams.get('country') ||
    (category.startsWith('quoc-gia:') ? category.slice('quoc-gia:'.length) : '');
  const initialYear =
    searchParams.get('year') ||
    (category.startsWith('nam:') ? category.slice('nam:'.length) : '');
  const initialSort =
    (searchParams.get('sort') as CatalogFilters['sortField']) || 'modified.time';

  const [genre, setGenre] = useState(initialGenre);
  const [country, setCountry] = useState(initialCountry);
  const [year, setYear] = useState(initialYear);
  const [sortField, setSortField] = useState<NonNullable<CatalogFilters['sortField']>>(initialSort);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<UnifiedMovie[]>([]);
  const [statuses, setStatuses] = useState<SourceStatus[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setGenre(
      searchParams.get('genre') ||
        (category.startsWith('the-loai:') ? category.slice('the-loai:'.length) : '')
    );
    setCountry(
      searchParams.get('country') ||
        (category.startsWith('quoc-gia:') ? category.slice('quoc-gia:'.length) : '')
    );
    setYear(
      searchParams.get('year') ||
        (category.startsWith('nam:') ? category.slice('nam:'.length) : '')
    );
    setSortField(
      (searchParams.get('sort') as CatalogFilters['sortField']) || 'modified.time'
    );
    setPage(1);
  }, [category, searchParams]);

  const updateUrlParams = (next: {
    targetCategory?: string;
    genre?: string;
    country?: string;
    year?: string;
    sortField?: string;
  }) => {
    const cat = next.targetCategory ?? category;
    const g = next.genre ?? genre;
    const c = next.country ?? country;
    const y = next.year ?? year;
    const s = next.sortField ?? sortField;

    const params = new URLSearchParams();
    if (g && cat !== `the-loai:${g}`) params.set('genre', g);
    if (c && cat !== `quoc-gia:${c}`) params.set('country', c);
    if (y && cat !== `nam:${y}`) params.set('year', y);
    if (s && s !== 'modified.time') params.set('sort', s);

    const qs = params.toString();
    router.replace(`/browse/${encodeURIComponent(cat)}${qs ? `?${qs}` : ''}`);
  };

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const filters: CatalogFilters = {};
        if (genre) filters.genre = genre;
        if (country) filters.country = country;
        if (year) filters.year = Number(year);
        if (sortField !== 'modified.time') {
          filters.sortField = sortField;
          filters.sortType = 'desc';
        }

        const res = await fetch('/api/catalog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sources,
            category,
            page,
            merge: true,
            filters: Object.keys(filters).length > 0 ? filters : undefined,
          }),
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            items?: UnifiedMovie[];
            sourceStatuses?: SourceStatus[];
            hasMore?: boolean;
          };
          setItems(data.items || []);
          setStatuses(data.sourceStatuses || []);
          setHasMore(Boolean(data.hasMore));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [hydrated, sources, category, page, genre, country, year, sortField]);

  const collectionId = category.startsWith('bo-suu-tap:')
    ? category.slice('bo-suu-tap:'.length)
    : '';
  const collectionSection = collectionId
    ? findHomeCollectionSection(collectionId)
    : undefined;
  const isCollectionBrowse = Boolean(collectionSection);

  const hasActiveFilter = isCollectionBrowse
    ? Boolean(year || sortField !== 'modified.time')
    : Boolean(genre || country || year || sortField !== 'modified.time');
  const activeTypeValue = MOVIE_TYPES.some((t) => t.slug === category)
    ? category
    : 'moi-cap-nhat';
  const resetHref = isCollectionBrowse
    ? `/browse/${encodeURIComponent(category)}`
    : `/browse/${encodeURIComponent(activeTypeValue)}`;

  return (
    <div
      className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 pb-16"
      data-collection-browse={isCollectionBrowse ? 'true' : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {collectionSection?.badge && (
            <span className="rounded-md border border-cinema-gold/40 bg-cinema-gold/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-cinema-gold">
              {collectionSection.badge}
            </span>
          )}
          <h1 className="text-2xl font-bold text-cinema-text">
            {formatTitle(category, { genre, country, year: year ? Number(year) : undefined })}
          </h1>
        </div>
        <span className="font-mono text-xs text-cinema-muted">
          Trang {page} · {items.length} phim
        </span>
      </div>

      {/* Multi-axis filter bar */}
      <div className="rounded-2xl border border-cinema-border bg-cinema-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cinema-text">
            <Filter className="h-4 w-4 text-cinema-gold" />
            <span>Bộ lọc đa chiều</span>
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setGenre('');
                setCountry('');
                setYear('');
                setSortField('modified.time');
                setPage(1);
                router.replace(resetHref);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-cinema-crimson/40 bg-cinema-crimson/10 px-2.5 py-1 text-xs font-medium text-cinema-crimson hover:bg-cinema-crimson/20"
            >
              <X className="h-3.5 w-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>

        <div
          className={`grid grid-cols-2 gap-2.5 ${
            isCollectionBrowse ? 'sm:grid-cols-2 max-w-md' : 'sm:grid-cols-5'
          }`}
        >
          {!isCollectionBrowse && (
            <>
              <select
                aria-label="Định dạng phim"
                value={activeTypeValue}
                onChange={(e) => {
                  setPage(1);
                  updateUrlParams({ targetCategory: e.target.value });
                }}
                className="rounded-xl border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
              >
                {MOVIE_TYPES.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Thể loại phim"
                value={genre}
                onChange={(e) => {
                  const val = e.target.value;
                  setGenre(val);
                  setPage(1);
                  updateUrlParams({ genre: val });
                }}
                className="rounded-xl border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
              >
                <option value="">Tất cả thể loại</option>
                {MOVIE_GENRES.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Quốc gia"
                value={country}
                onChange={(e) => {
                  const val = e.target.value;
                  setCountry(val);
                  setPage(1);
                  updateUrlParams({ country: val });
                }}
                className="rounded-xl border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
              >
                <option value="">Tất cả quốc gia</option>
                {MOVIE_COUNTRIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </>
          )}

          <select
            aria-label="Năm phát hành"
            value={year}
            onChange={(e) => {
              const val = e.target.value;
              setYear(val);
              setPage(1);
              updateUrlParams({ year: val });
            }}
            className="rounded-xl border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
          >
            <option value="">Tất cả năm</option>
            {MOVIE_YEARS.map((y) => (
              <option key={y} value={String(y)}>
                Năm {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Sắp xếp"
            value={sortField}
            onChange={(e) => {
              const val = e.target.value as NonNullable<CatalogFilters['sortField']>;
              setSortField(val);
              setPage(1);
              updateUrlParams({ sortField: val });
            }}
            className="col-span-2 sm:col-span-1 rounded-xl border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Sắp xếp: {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Quick collection / genre chips */}
        {isCollectionBrowse ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {HOME_COLLECTION_SECTIONS.map((sec) => {
              const active = collectionSection?.id === sec.id;
              return (
                <Link
                  key={sec.id}
                  href={sec.href}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-cinema-gold bg-cinema-gold text-cinema-bg font-bold'
                      : 'border-cinema-border bg-cinema-bg text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text'
                  }`}
                >
                  {sec.shortLabel}
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {MOVIE_GENRES.map((g) => {
              const active = genre === g.slug;
              return (
                <button
                  key={g.slug}
                  type="button"
                  onClick={() => {
                    const nextVal = active ? '' : g.slug;
                    setGenre(nextVal);
                    setPage(1);
                    updateUrlParams({ genre: nextVal });
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-cinema-gold bg-cinema-gold text-cinema-bg font-bold'
                      : 'border-cinema-border bg-cinema-bg text-cinema-muted hover:border-cinema-gold/60 hover:text-cinema-text'
                  }`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Per-source status strip (Admin only) */}
      {isAdmin && statuses.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-cinema-muted">
            <Layers className="h-3.5 w-3.5 text-cinema-gold" />
            Nguồn kết quả:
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
              <span>{st.ok ? `${st.count} · ${st.latencyMs}ms` : 'Lỗi'}</span>
            </span>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[280px] items-center justify-center gap-3 text-sm text-cinema-muted">
          <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
          <span>Đang lọc &amp; gộp phim đa nguồn...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center space-y-3">
          <p className="text-sm text-cinema-muted">
            Không có phim nào khớp bộ lọc ở trang này.
          </p>
          {hasActiveFilter && (
            <Link
              href={resetHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cinema-gold px-4 py-2 text-xs font-bold text-cinema-bg"
            >
              Đặt lại bộ lọc
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((movie) => (
            <MovieCard key={movie.canonicalKey} movie={movie} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-center gap-3 pt-4">
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1 || loading}
          className="inline-flex items-center gap-1 rounded-xl border border-cinema-border bg-cinema-surface px-4 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          Trang trước
        </button>
        <span className="font-mono text-xs text-cinema-muted">Trang {page}</span>
        <button
          type="button"
          onClick={() => setPage((p) => p + 1)}
          disabled={!hasMore || loading}
          className="inline-flex items-center gap-1 rounded-xl border border-cinema-border bg-cinema-surface px-4 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold disabled:opacity-40"
        >
          Trang sau
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function BrowsePage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const resolvedParams = use(params);
  const category = decodeURIComponent(resolvedParams.category);

  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-[50vh] max-w-7xl items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
        </div>
      }
    >
      <BrowseContent category={category} />
    </Suspense>
  );
}
