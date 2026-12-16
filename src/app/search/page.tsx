'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Layers, Loader2, Search, X } from 'lucide-react';
import { MovieCard } from '@/components/MovieCard';
import { useStore } from '@/components/StoreProvider';
import { buildRelatedSearchChips, POPULAR_SEARCH_CHIPS } from '@/lib/searchSuggestions';
import type { SourceStatus, UnifiedMovie } from '@/lib/types';

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const { hydrated, isAdmin, sources } = useStore();

  const [inputValue, setInputValue] = useState(initialQuery);
  const [activeKeyword, setActiveKeyword] = useState(initialQuery);
  const [mergeDuplicates, setMergeDuplicates] = useState(true);
  const [selectedSourceFilter, setSelectedSourceFilter] = useState<string>('all');
  const [results, setResults] = useState<UnifiedMovie[]>([]);
  const [statuses, setStatuses] = useState<SourceStatus[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInputValue(initialQuery);
    setActiveKeyword(initialQuery);
  }, [initialQuery]);

  // Live debounced search as user types on desktop/mobile
  useEffect(() => {
    const trimmed = inputValue.trim();
    const timer = setTimeout(() => {
      if (trimmed.length >= 2 || trimmed.length === 0) {
        setActiveKeyword(trimmed);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [inputValue]);

  useEffect(() => {
    const kw = activeKeyword.trim();
    if (!hydrated || kw.length < 2) {
      if (kw.length === 0) {
        setResults([]);
        setStatuses([]);
      }
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    async function runSearch() {
      setLoading(true);
      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sources,
            keyword: kw,
            page: 1,
            merge: mergeDuplicates,
          }),
          signal: controller.signal,
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            items?: UnifiedMovie[];
            sourceStatuses?: SourceStatus[];
          };
          setResults(data.items || []);
          setStatuses(data.sourceStatuses || []);
        }
      } catch {
        // Ignore aborted searches
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    runSearch();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [hydrated, activeKeyword, mergeDuplicates, sources]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputValue.trim();
    if (!q) return;
    setActiveKeyword(q);
    router.replace(`/search?q=${encodeURIComponent(q)}`);
  };

  const handleChipClick = (chip: string) => {
    setInputValue(chip);
    setActiveKeyword(chip);
    setSelectedSourceFilter('all');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('phimgop:search-sync', { detail: chip }));
    }
    router.replace(`/search?q=${encodeURIComponent(chip)}`);
  };

  const displayedResults =
    selectedSourceFilter === 'all'
      ? results
      : results.filter((m) => m.sources.some((s) => s.sourceId === selectedSourceFilter));

  const relatedChips = useMemo(
    () => buildRelatedSearchChips(activeKeyword, results, 8),
    [activeKeyword, results]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-3 sm:px-6 py-6 sm:py-8 pb-16">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-bold text-cinema-text">
            {activeKeyword.trim().length >= 2
              ? `Kết quả tìm kiếm cho “${activeKeyword.trim()}”`
              : 'Tìm kiếm phim đa nguồn'}
          </h1>
          {activeKeyword.trim().length >= 2 && (
            <span className="text-xs font-mono text-cinema-gold">
              {displayedResults.length} phim khớp
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:hidden">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 sm:top-3 h-4 w-4 text-cinema-muted" />
            <input
              type="search"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Nhập tên phim, nhân vật, thể loại..."
              className="w-full rounded-xl border border-cinema-border bg-black/60 py-2.5 pl-10 pr-10 text-base sm:text-sm text-cinema-text focus:border-cinema-gold focus:outline-none focus:ring-1 focus:ring-cinema-gold"
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => {
                  setInputValue('');
                  setActiveKeyword('');
                  setResults([]);
                  router.replace('/search');
                }}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-3 top-3 sm:top-2.5 text-cinema-muted hover:text-cinema-text"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="rounded-xl bg-cinema-gold px-6 py-2.5 text-sm font-bold text-cinema-bg hover:bg-cinema-goldHover transition-colors"
          >
            Tìm kiếm
          </button>
        </form>

        {/* Netflix-style Related Exploration Chips */}
        <div
          data-search-page-chips="true"
          className="flex flex-wrap items-center gap-2 text-xs"
        >
          <span className="text-cinema-muted font-medium">
            {activeKeyword.trim().length >= 2
              ? 'Khám phá các nội dung liên quan đến:'
              : 'Tìm kiếm phổ biến:'}
          </span>
          {(activeKeyword.trim().length >= 2 ? relatedChips : POPULAR_SEARCH_CHIPS).map(
            (chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleChipClick(chip)}
                className="rounded-full border border-cinema-border bg-cinema-surface/80 px-3 py-1 text-cinema-text hover:border-cinema-gold hover:text-cinema-gold transition-colors"
              >
                {chip}
              </button>
            )
          )}
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border bg-cinema-surface/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedSourceFilter('all')}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  selectedSourceFilter === 'all'
                    ? 'bg-cinema-gold text-cinema-bg'
                    : 'bg-cinema-bg text-cinema-muted hover:text-cinema-text'
                }`}
              >
                Tất cả ({results.length})
              </button>
              {statuses.map((st) => (
                <button
                  key={st.sourceId}
                  type="button"
                  onClick={() => setSelectedSourceFilter(st.sourceId)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium ${
                    selectedSourceFilter === st.sourceId
                      ? 'bg-cinema-gold text-cinema-bg font-semibold'
                      : 'bg-cinema-bg text-cinema-muted hover:text-cinema-text'
                  }`}
                >
                  <span>{st.sourceName}</span>
                  <span className="font-mono text-[11px]">
                    {st.ok ? `${st.count} · ${st.latencyMs}ms` : 'Lỗi'}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMergeDuplicates((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-medium ${
                mergeDuplicates
                  ? 'border-cinema-gold/50 bg-cinema-gold/10 text-cinema-gold'
                  : 'border-cinema-border bg-cinema-bg text-cinema-muted'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{mergeDuplicates ? 'Đang gộp phim trùng' : 'Đang tách theo nguồn'}</span>
            </button>
          </div>
        )}
      </div>

      {loading && displayedResults.length === 0 ? (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[2/3] animate-pulse rounded-xl bg-cinema-surface"
            />
          ))}
        </div>
      ) : activeKeyword.trim().length < 2 ? (
        <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
          Nhập từ khóa hoặc bấm gợi ý phía trên để tìm nhanh bộ phim bạn yêu thích.
        </div>
      ) : displayedResults.length === 0 ? (
        <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
          Không tìm thấy phim phù hợp cho &ldquo;{activeKeyword}&rdquo;. Hãy thử từ khóa ngắn hoặc khác hơn.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {displayedResults.map((movie) => (
            <MovieCard key={movie.canonicalKey} movie={movie} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-[50vh] max-w-7xl items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
