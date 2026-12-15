'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Layers, Loader2, Search } from 'lucide-react';
import { MovieCard } from '@/components/MovieCard';
import { useStore } from '@/components/StoreProvider';
import type { SourceStatus, UnifiedMovie } from '@/lib/types';

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const { hydrated, sources } = useStore();

  const [inputValue, setInputValue] = useState(initialQuery);
  const [mergeDuplicates, setMergeDuplicates] = useState(true);
  const [selectedSourceFilter, setSelectedSourceFilter] = useState<string>('all');
  const [results, setResults] = useState<UnifiedMovie[]>([]);
  const [statuses, setStatuses] = useState<SourceStatus[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInputValue(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!hydrated || !initialQuery.trim()) {
      setResults([]);
      return;
    }

    let cancelled = false;
    async function runSearch() {
      setLoading(true);
      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sources,
            keyword: initialQuery,
            page: 1,
            merge: mergeDuplicates,
          }),
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            items?: UnifiedMovie[];
            sourceStatuses?: SourceStatus[];
          };
          setResults(data.items || []);
          setStatuses(data.sourceStatuses || []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    runSearch();
    return () => {
      cancelled = true;
    };
  }, [hydrated, initialQuery, mergeDuplicates, sources]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputValue.trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const displayedResults =
    selectedSourceFilter === 'all'
      ? results
      : results.filter((m) => m.sources.some((s) => s.sourceId === selectedSourceFilter));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 pb-16">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-cinema-text">
          Tìm kiếm phim đa nguồn
        </h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cinema-muted" />
            <input
              type="search"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Nhập tên phim tiếng Việt hoặc tên gốc..."
              className="w-full rounded-xl border border-cinema-border bg-cinema-surface py-2.5 pl-10 pr-4 text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-cinema-gold px-6 py-2.5 text-sm font-bold text-cinema-bg hover:bg-cinema-goldHover"
          >
            Tìm kiếm
          </button>
        </form>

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
      </div>

      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center gap-3 text-sm text-cinema-muted">
          <Loader2 className="h-5 w-5 animate-spin text-cinema-gold" />
          <span>Đang tìm trên tất cả nguồn đang bật...</span>
        </div>
      ) : !initialQuery.trim() ? (
        <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
          Nhập từ khóa để tìm đồng thời trên KKPhim, NguonC và các nguồn tùy chỉnh của bạn.
        </div>
      ) : displayedResults.length === 0 ? (
        <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
          Không tìm thấy phim phù hợp cho &ldquo;{initialQuery}&rdquo;. Thử từ khóa ngắn hơn hoặc bật thêm nguồn trong mục Nguồn phim.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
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
