'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark,
  Clapperboard,
  Download,
  Film,
  Layers,
  Loader2,
  Menu,
  Search,
  Snowflake,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { useStore } from './StoreProvider';
import { CHRISTMAS_BULB_COLORS } from '@/lib/christmas';
import type { UnifiedMovie } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: 'Trang chủ', icon: Clapperboard },
  { href: '/browse/phim-bo', label: 'Phim bộ', icon: Tv },
  { href: '/browse/phim-le', label: 'Phim lẻ', icon: Film },
  { href: '/browse/hoat-hinh', label: 'Hoạt hình', icon: Sparkles },
  { href: '/library', label: 'Thư viện', icon: Bookmark },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    hydrated,
    sources,
    setSourcesDrawerOpen,
    history,
    favorites,
    prefs,
    updatePrefs,
    canInstallPwa,
    promptInstallPwa,
  } = useStore();

  const [query, setQuery] = useState('');
  const [quickResults, setQuickResults] = useState<UnifiedMovie[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const enabledCount = sources.filter((s) => s.enabled).length;
  const showChristmas = hydrated && prefs.christmasTheme;
  const isWatchRoute = (pathname || '').startsWith('/watch/');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.key === '/' && !inInput) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setQuickResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sources, keyword: trimmed, page: 1, merge: true }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { items?: UnifiedMovie[] };
          setQuickResults((data.items || []).slice(0, 6));
          setDropdownOpen(true);
        }
      } catch {
        // Ignore aborted searches
      } finally {
        setIsSearching(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, sources]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-cinema-border/80 bg-cinema-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-cinema-gold text-cinema-bg font-bold shadow-sm transition-transform group-hover:scale-105">
              {showChristmas && (
                <svg
                  data-christmas-hat="true"
                  aria-hidden="true"
                  viewBox="0 0 32 26"
                  className="pointer-events-none absolute -left-2 -top-2.5 h-5 w-6 -rotate-12 drop-shadow"
                >
                  <path d="M5 18 C7 6, 17 2, 26 7 C22 10, 21 14, 22 18 Z" fill="#E05A47" />
                  <circle cx="27" cy="7" r="3" fill="#F8FAFC" />
                  <rect x="3" y="16" width="21" height="5" rx="2.5" fill="#F8FAFC" />
                </svg>
              )}
              <Clapperboard className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-cinema-text">
              PhimGộp
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-cinema-elevated text-cinema-gold'
                      : 'text-cinema-muted hover:bg-cinema-surface hover:text-cinema-text'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.href === '/library' && history.length + favorites.length > 0 && (
                    <span className="ml-0.5 rounded-full bg-cinema-border px-1.5 py-0.5 text-[11px] font-mono text-cinema-muted">
                      {history.length + favorites.length}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div ref={boxRef} className="relative flex-1 max-w-md">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-cinema-muted" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim().length >= 2) setDropdownOpen(true);
              }}
              onFocus={() => {
                if (quickResults.length > 0) setDropdownOpen(true);
              }}
              placeholder="Tìm phim từ nhiều nguồn... (phím /)"
              aria-label="Tìm kiếm phim đa nguồn"
              className="w-full rounded-xl border border-cinema-border bg-cinema-surface py-2 pl-9 pr-10 text-sm text-cinema-text placeholder:text-cinema-muted/70 focus:border-cinema-gold focus:outline-none focus:ring-1 focus:ring-cinema-gold"
            />
            {isSearching ? (
              <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-cinema-gold" />
            ) : query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setQuickResults([]);
                  setDropdownOpen(false);
                }}
                aria-label="Xóa từ khóa"
                className="absolute right-2.5 rounded p-0.5 text-cinema-muted hover:text-cinema-text"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </form>

          {dropdownOpen && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-xl border border-cinema-border bg-cinema-surface shadow-2xl">
              {quickResults.length === 0 && !isSearching ? (
                <div className="px-4 py-4 text-sm text-cinema-muted">
                  Chưa thấy phim khớp. Nhấn Enter để tìm đầy đủ.
                </div>
              ) : (
                <div className="divide-y divide-cinema-border/60">
                  {quickResults.map((m) => (
                    <Link
                      key={m.canonicalKey}
                      href={`/watch/${encodeURIComponent(m.primarySourceId)}/${encodeURIComponent(
                        m.primarySlug
                      )}?title=${encodeURIComponent(m.name)}&origin=${encodeURIComponent(
                        m.originName
                      )}`}
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 hover:bg-cinema-elevated transition-colors"
                    >
                      <img
                        src={m.posterUrl || m.thumbUrl}
                        alt={m.name}
                        className="h-12 w-9 rounded object-cover bg-cinema-elevated shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-cinema-text">
                          {m.name}
                        </p>
                        <p className="truncate text-xs text-cinema-muted">
                          {m.originName} {m.year ? `(${m.year})` : ''}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {m.sources.map((s) => (
                            <span
                              key={s.sourceId}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                s.supportsHls
                                  ? 'bg-cinema-gold/15 text-cinema-gold'
                                  : 'bg-cinema-elevated text-cinema-muted'
                              }`}
                            >
                              {s.sourceName}
                            </span>
                          ))}
                        </div>
                      </div>
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="flex w-full items-center justify-center gap-2 bg-cinema-elevated/60 px-3 py-2.5 text-xs font-semibold text-cinema-gold hover:bg-cinema-elevated"
                  >
                    Xem tất cả kết quả cho &ldquo;{query.trim()}&rdquo;
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canInstallPwa && (
            <button
              type="button"
              onClick={promptInstallPwa}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-cinema-gold/50 bg-cinema-gold/10 px-3 py-2 text-xs font-bold text-cinema-gold hover:bg-cinema-gold hover:text-cinema-bg transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Cài app</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => updatePrefs({ christmasTheme: !prefs.christmasTheme })}
            aria-label="Bật hoặc tắt trang trí Giáng sinh"
            aria-pressed={showChristmas}
            title={showChristmas ? 'Tắt trang trí Giáng sinh' : 'Bật trang trí Giáng sinh'}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
              showChristmas
                ? 'border-cinema-crimson/50 bg-cinema-crimson/15 text-cinema-gold hover:border-cinema-gold/70'
                : 'border-cinema-border bg-cinema-surface text-cinema-muted hover:border-cinema-gold/50 hover:text-cinema-text'
            }`}
          >
            <Snowflake className="h-4 w-4" />
            <span className="hidden md:inline">Noel</span>
          </button>

          <button
            type="button"
            onClick={() => setSourcesDrawerOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-sm font-medium text-cinema-text hover:border-cinema-gold/60 hover:bg-cinema-elevated transition-colors"
          >
            <Layers className="h-4 w-4 text-cinema-gold" />
            <span className="hidden sm:inline">Nguồn phim</span>
            <span className="rounded-md bg-cinema-gold/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-cinema-gold">
              {enabledCount}/{sources.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="flex lg:hidden items-center justify-center rounded-xl border border-cinema-border bg-cinema-surface p-2 text-cinema-text"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav className="border-t border-cinema-border bg-cinema-surface px-4 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? 'bg-cinema-elevated text-cinema-gold'
                      : 'text-cinema-muted hover:bg-cinema-elevated/60 hover:text-cinema-text'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {showChristmas && (
        <div
          data-christmas-lights="true"
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 -bottom-2.5 z-10 overflow-hidden transition-opacity ${
            isWatchRoute ? 'opacity-50' : 'opacity-95'
          }`}
        >
          <svg
            viewBox="0 0 1200 12"
            preserveAspectRatio="none"
            className="h-2.5 w-full text-cinema-border/90"
          >
            <path
              d="M0,2 Q150,10 300,2 T600,2 T900,2 T1200,2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          </svg>
          <div className="mx-auto flex max-w-7xl justify-between px-4 sm:px-8 -mt-2">
            {Array.from({ length: 22 }).map((_, idx) => {
              const color = CHRISTMAS_BULB_COLORS[idx % CHRISTMAS_BULB_COLORS.length];
              return (
                <span
                  key={idx}
                  className="christmas-bulb h-2 w-1.5 rounded-full"
                  style={{
                    backgroundColor: color,
                    boxShadow: `0 0 8px ${color}`,
                    animationDelay: `${((idx % 6) * 0.35).toFixed(2)}s`,
                  }}
                />
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
