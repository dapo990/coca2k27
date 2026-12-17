'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bookmark,
  Clapperboard,
  Download,
  Film,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Tv,
  User,
  Users,
  X,
} from 'lucide-react';
import { MovieCard } from './MovieCard';
import { useStore } from './StoreProvider';
import { CHRISTMAS_BULB_COLORS } from '@/lib/christmas';
import { buildRelatedSearchChips, POPULAR_SEARCH_CHIPS } from '@/lib/searchSuggestions';
import type { SourceStatus, UnifiedMovie } from '@/lib/types';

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
    user,
    isAdmin,
    setAuthModalOpen,
    logout,
    sources,
    setSourcesDrawerOpen,
    history,
    favorites,
    prefs,
    updatePrefs,
    canInstallPwa,
    promptInstallPwa,
    quickViewMovie,
    isSourcesDrawerOpen,
    isUsersDrawerOpen,
    setUsersDrawerOpen,
    pendingUsersCount,
    vercelMetricsAlert,
  } = useStore();

  const [query, setQuery] = useState('');
  const [quickResults, setQuickResults] = useState<UnifiedMovie[]>([]);
  const [searchStatuses, setSearchStatuses] = useState<SourceStatus[]>([]);
  const [searchSourceFilter, setSearchSourceFilter] = useState<string>('all');
  const [isSearching, setIsSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const enabledCount = sources.filter((s) => s.enabled).length;
  const showChristmas = hydrated && prefs.christmasTheme;
  const vercelOverZero =
    hydrated &&
    isAdmin &&
    Boolean(vercelMetricsAlert && vercelMetricsAlert.totalProxyBytes > 0);
  const formatNavbarBytes = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };
  const isWatchRoute = (pathname || '').startsWith('/watch/');
  const isSearchPage = pathname === '/search';
  const isDesktopOverlayOpen =
    desktopSearchOpen && query.trim().length >= 2 && !isSearchPage;
  const skipNextSearchUrlSyncRef = useRef(false);

  useEffect(() => {
    setDesktopSearchOpen(false);
    setDropdownOpen(false);
    setMobileSearchOpen(false);
    setAccountMenuOpen(false);
    if (pathname === '/search' && typeof window !== 'undefined') {
      const urlQ = new URLSearchParams(window.location.search).get('q') || '';
      skipNextSearchUrlSyncRef.current = true;
      setQuery(urlQ);
    }
  }, [pathname]);

  useEffect(() => {
    const onSearchSync = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === 'string') {
        skipNextSearchUrlSyncRef.current = true;
        setQuery(detail);
      }
    };
    window.addEventListener('phimgop:search-sync', onSearchSync);
    return () => window.removeEventListener('phimgop:search-sync', onSearchSync);
  }, []);

  useEffect(() => {
    if (!isDesktopOverlayOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isDesktopOverlayOpen]);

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
        if (window.innerWidth < 640) {
          setMobileSearchOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 40);
        } else {
          setDesktopSearchOpen(true);
          setTimeout(() => inputRef.current?.focus(), 40);
        }
      } else if (e.key === 'Escape') {
        if (quickViewMovie || isSourcesDrawerOpen || isUsersDrawerOpen) return;
        setDropdownOpen(false);
        setMobileSearchOpen(false);
        setDesktopSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickViewMovie, isSourcesDrawerOpen, isUsersDrawerOpen]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (quickViewMovie || isSourcesDrawerOpen || isUsersDrawerOpen) return;
      const node = e.target as Node;
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) {
        return;
      }
      const inHeader = Boolean(boxRef.current?.contains(node));
      const inOverlay = Boolean(overlayRef.current?.contains(node));
      if (!inHeader && !inOverlay) {
        setDropdownOpen(false);
        setDesktopSearchOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [quickViewMovie, isSourcesDrawerOpen, isUsersDrawerOpen]);

  useEffect(() => {
    if (!isSearchPage) return;
    if (skipNextSearchUrlSyncRef.current) {
      skipNextSearchUrlSyncRef.current = false;
      return;
    }

    const trimmed = query.trim();
    const timer = setTimeout(() => {
      if (trimmed.length >= 2) {
        router.replace(`/search?q=${encodeURIComponent(trimmed)}`);
      } else if (trimmed.length === 0) {
        router.replace('/search');
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [isSearchPage, query, router]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 || isSearchPage) {
      if (trimmed.length < 2) {
        setQuickResults([]);
        setSearchStatuses([]);
        setSearchSourceFilter('all');
      }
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
          const data = (await res.json()) as {
            items?: UnifiedMovie[];
            sourceStatuses?: SourceStatus[];
          };
          setQuickResults((data.items || []).slice(0, 24));
          setSearchStatuses(data.sourceStatuses || []);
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
  }, [query, sources, isSearchPage]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setDropdownOpen(false);
    setMobileSearchOpen(false);
    setDesktopSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleSelectChip = (chip: string) => {
    setQuery(chip);
    setSearchSourceFilter('all');
    setDesktopSearchOpen(true);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const filteredOverlayResults = useMemo(() => {
    if (searchSourceFilter === 'all') return quickResults;
    return quickResults.filter((m) =>
      m.sources.some((s) => s.sourceId === searchSourceFilter)
    );
  }, [quickResults, searchSourceFilter]);

  const relatedChips = useMemo(
    () => buildRelatedSearchChips(query, quickResults, 8),
    [query, quickResults]
  );

  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    if (typeof window === 'undefined') return;
    if (
      window.location.pathname === '/' &&
      !window.location.search &&
      !window.location.hash
    ) {
      window.location.reload();
    } else {
      window.location.assign('/');
    }
  };

  return (
    <>
      <header className="sticky top-0 z-[44] border-b border-cinema-border/80 bg-cinema-bg/90 backdrop-blur-xl">
        <div ref={boxRef}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4 xl:px-6">
          <div className="flex items-center gap-3 xl:gap-4 shrink-0">
            <a
              href="/"
              data-brand-logo="true"
              onClick={handleLogoClick}
              className="flex items-center gap-2 sm:gap-2.5 shrink-0 group"
            >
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
              <span className="text-base sm:text-lg font-bold tracking-tight text-cinema-text">
                PhimGộp
              </span>
            </a>

            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1">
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
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 xl:px-2.5 py-2 text-[13px] xl:text-sm font-medium transition-colors ${
                      active
                        ? 'bg-cinema-elevated text-cinema-gold'
                        : 'text-cinema-muted hover:bg-cinema-surface hover:text-cinema-text'
                    }`}
                  >
                    <Icon className="hidden 2xl:block h-4 w-4" />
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Fixed-Width Netflix Search Bar (Zero Layout Shift) */}
            <div className="relative hidden sm:flex items-center shrink-0">
              <form
                data-netflix-search-box="true"
                onSubmit={handleSubmit}
                className="relative flex w-36 md:w-48 lg:w-36 xl:w-44 2xl:w-60 shrink-0 items-center"
              >
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-cinema-muted" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDesktopSearchOpen(true);
                  }}
                  onFocus={() => setDesktopSearchOpen(true)}
                  placeholder="Tìm phim... (phím /)"
                  aria-label="Tìm kiếm phim đa nguồn"
                  className="w-full rounded-xl border border-cinema-border bg-black/70 py-2 pl-9 pr-9 text-sm text-cinema-text placeholder:text-cinema-muted/80 focus:border-cinema-gold focus:bg-black/90 focus:outline-none focus:ring-1 focus:ring-cinema-gold transition-colors"
                />
                {isSearching ? (
                  <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-cinema-gold" />
                ) : query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setQuickResults([]);
                      setSearchStatuses([]);
                      setSearchSourceFilter('all');
                      if (isSearchPage) {
                        skipNextSearchUrlSyncRef.current = true;
                        router.replace('/search');
                      }
                      inputRef.current?.focus();
                    }}
                    aria-label="Xóa từ khóa"
                    className="absolute right-2.5 rounded p-0.5 text-cinema-muted hover:text-cinema-text"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </form>

              {desktopSearchOpen && query.trim().length < 2 && !isSearchPage && (
                <div className="absolute right-0 top-full mt-2 w-80 rounded-xl border border-cinema-border bg-[#121318]/95 p-3.5 shadow-2xl backdrop-blur-xl">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-cinema-muted">
                    Tìm kiếm phổ biến
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_SEARCH_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleSelectChip(chip)}
                        className="rounded-full border border-cinema-border bg-cinema-surface px-2.5 py-1 text-xs font-medium text-cinema-text hover:border-cinema-gold hover:text-cinema-gold transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Search Toggle */}
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setTimeout(() => mobileInputRef.current?.focus(), 40);
                  }
                  return next;
                });
              }}
              aria-label="Mở tìm kiếm"
              aria-expanded={mobileSearchOpen}
              className={`flex sm:hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition-colors ${
                mobileSearchOpen
                  ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
                  : 'border-cinema-border bg-cinema-surface text-cinema-text'
              }`}
            >
              {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>

            {canInstallPwa && (
              <button
                type="button"
                onClick={promptInstallPwa}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cinema-gold/50 bg-cinema-gold/10 px-2.5 sm:px-3 py-2 text-xs font-bold text-cinema-gold hover:bg-cinema-gold hover:text-cinema-bg transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Cài app</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => updatePrefs({ christmasTheme: !prefs.christmasTheme })}
              aria-label="Bật hoặc tắt trang trí Giáng sinh"
              aria-pressed={showChristmas}
              title={showChristmas ? 'Tắt trang trí Giáng sinh' : 'Bật trang trí Giáng sinh'}
              className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                showChristmas
                  ? 'border-cinema-crimson/50 bg-cinema-crimson/15 text-cinema-gold hover:border-cinema-gold/70'
                  : 'border-cinema-border bg-cinema-surface text-cinema-muted hover:border-cinema-gold/50 hover:text-cinema-text'
              }`}
            >
              <Snowflake className="h-4 w-4" />
              <span className="hidden 2xl:inline">Noel</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setSourcesDrawerOpen(true)}
                className="flex min-h-[40px] items-center gap-1.5 sm:gap-2 rounded-xl border border-cinema-border bg-cinema-surface px-2.5 sm:px-3 py-2 text-sm font-medium text-cinema-text hover:border-cinema-gold/60 hover:bg-cinema-elevated transition-colors"
              >
                <Layers className="h-4 w-4 text-cinema-gold" />
                <span className="hidden 2xl:inline">Nguồn phim</span>
                <span className="hidden sm:inline lg:hidden xl:inline 2xl:hidden">Nguồn</span>
                <span className="rounded-md bg-cinema-gold/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-cinema-gold">
                  {enabledCount}/{sources.length}
                </span>
              </button>
            )}

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  data-auth-trigger="true"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  aria-label="Menu tài khoản"
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-surface px-2.5 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold/60 transition-colors"
                >
                  <User className="h-4 w-4 text-cinema-gold shrink-0" />
                  <span className="hidden sm:inline max-w-[78px] truncate">
                    {user.displayName}
                  </span>
                  {isAdmin && (
                    <span className="rounded bg-cinema-gold px-1 py-0.5 text-[9px] font-black text-cinema-bg">
                      ADMIN
                    </span>
                  )}
                  {isAdmin && pendingUsersCount > 0 && (
                    <span
                      title={`${pendingUsersCount} tài khoản đang chờ duyệt`}
                      className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-cinema-bg"
                    >
                      {pendingUsersCount}
                    </span>
                  )}
                  {vercelOverZero && vercelMetricsAlert && (
                    <span
                      data-navbar-vercel-alert="true"
                      title={`Cảnh báo lưu lượng qua Vercel đã vượt 0 MB (${formatNavbarBytes(
                        vercelMetricsAlert.totalProxyBytes
                      )})`}
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black text-white ${
                        vercelMetricsAlert.segmentBytes > 0
                          ? 'bg-cinema-crimson animate-pulse'
                          : 'bg-amber-600'
                      }`}
                    >
                      <AlertTriangle className="h-2.5 w-2.5" />
                      <span>{formatNavbarBytes(vercelMetricsAlert.totalProxyBytes)}</span>
                    </span>
                  )}
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-cinema-border bg-cinema-surface p-2 shadow-2xl z-50 space-y-1">
                    <div className="border-b border-cinema-border/70 px-2.5 py-2 text-xs">
                      <p className="font-bold text-cinema-text truncate">{user.displayName}</p>
                      <p className="font-mono text-[11px] text-cinema-muted">@{user.username}</p>
                    </div>
                    <Link
                      href="/library"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-cinema-text hover:bg-cinema-elevated"
                    >
                      <Bookmark className="h-3.5 w-3.5 text-cinema-gold" />
                      <span>Thư viện &amp; đồng bộ</span>
                    </Link>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          data-admin-users-trigger="true"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setUsersDrawerOpen(true);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-cinema-gold hover:bg-cinema-elevated"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Users className="h-3.5 w-3.5" />
                            <span>Tài khoản &amp; Cài đặt</span>
                          </span>
                          <span className="flex items-center gap-1">
                            {vercelOverZero && vercelMetricsAlert && (
                              <span className="rounded-full bg-cinema-crimson/20 px-1.5 py-0.5 text-[9px] font-bold text-cinema-crimson">
                                &gt;0MB
                              </span>
                            )}
                            {pendingUsersCount > 0 && (
                              <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-cinema-bg">
                                {pendingUsersCount}
                              </span>
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSourcesDrawerOpen(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-cinema-gold hover:bg-cinema-elevated"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Quản lý nguồn phim</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-cinema-crimson hover:bg-cinema-crimson/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                data-auth-trigger="true"
                onClick={() => setAuthModalOpen(true)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cinema-gold px-2.5 sm:px-3 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đăng nhập</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Expandable Search Drawer (16px anti-zoom) */}
        {mobileSearchOpen && (
          <div className="border-t border-cinema-border bg-cinema-bg/95 px-3 py-2.5 sm:hidden">
            <form onSubmit={handleSubmit} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-cinema-muted" />
              <input
                ref={mobileInputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value.trim().length >= 2) setDropdownOpen(true);
                }}
                onFocus={() => {
                  if (quickResults.length > 0) setDropdownOpen(true);
                }}
                placeholder="Tìm tên phim, diễn viên..."
                aria-label="Tìm kiếm phim trên điện thoại"
                className="w-full rounded-xl border border-cinema-border bg-cinema-surface py-2.5 pl-9 pr-10 text-base text-cinema-text placeholder:text-cinema-muted/70 focus:border-cinema-gold focus:outline-none focus:ring-1 focus:ring-cinema-gold"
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
                  className="absolute right-2.5 rounded p-1 text-cinema-muted hover:text-cinema-text"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </form>

            {dropdownOpen && query.trim().length >= 2 && (
              <div className="mt-2 max-h-[60dvh] overflow-y-auto rounded-xl border border-cinema-border bg-cinema-surface shadow-2xl">
                {quickResults.length === 0 && !isSearching ? (
                  <div className="px-4 py-4 text-sm text-cinema-muted">
                    Chưa thấy phim khớp. Nhấn Enter để tìm đầy đủ.
                  </div>
                ) : (
                  <div className="divide-y divide-cinema-border/60">
                    {quickResults.slice(0, 6).map((m) => (
                      <Link
                        key={`mob-${m.canonicalKey}`}
                        href={`/watch/${encodeURIComponent(m.primarySourceId)}/${encodeURIComponent(
                          m.primarySlug
                        )}?title=${encodeURIComponent(m.name)}&origin=${encodeURIComponent(
                          m.originName
                        )}`}
                        onClick={() => {
                          setDropdownOpen(false);
                          setMobileSearchOpen(false);
                        }}
                        className="flex items-center gap-3 px-3 py-2.5 active:bg-cinema-elevated"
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
                        </div>
                      </Link>
                    ))}
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="flex w-full items-center justify-center gap-2 bg-cinema-elevated/60 px-3 py-3 text-xs font-semibold text-cinema-gold"
                    >
                      Xem tất cả kết quả cho &ldquo;{query.trim()}&rdquo;
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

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

      {/* Desktop Netflix Full-Canvas Live Search Overlay (outside backdrop-blur header) */}
      {isDesktopOverlayOpen && (
        <div
          ref={overlayRef}
          data-netflix-search-overlay="true"
          className="hidden sm:block fixed inset-x-0 top-16 bottom-0 z-[42] overflow-y-auto bg-[#0B0C10]/[0.97] backdrop-blur-xl"
        >
          <div className="mx-auto max-w-7xl space-y-6 px-6 py-7 pb-16">
            <div
              data-netflix-related-chips="true"
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <span className="text-cinema-muted font-medium mr-1">
                Khám phá các nội dung liên quan đến:
              </span>
              {relatedChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleSelectChip(chip)}
                  className="rounded-full border border-cinema-border/80 bg-cinema-surface/80 px-3 py-1 text-cinema-text hover:border-cinema-gold hover:text-cinema-gold transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cinema-border/70 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-bold text-cinema-text">
                  Kết quả cho &ldquo;{query.trim()}&rdquo;{' '}
                  <span className="font-mono text-sm font-medium text-cinema-gold">
                    ({filteredOverlayResults.length})
                  </span>
                </h2>

                  {isAdmin && searchStatuses.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setSearchSourceFilter('all')}
                      className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                        searchSourceFilter === 'all'
                          ? 'bg-cinema-gold text-cinema-bg'
                          : 'bg-cinema-surface text-cinema-muted hover:text-cinema-text'
                      }`}
                    >
                      Tất cả
                    </button>
                    {searchStatuses.map((st) => (
                      <button
                        key={st.sourceId}
                        type="button"
                        onClick={() => setSearchSourceFilter(st.sourceId)}
                        className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                          searchSourceFilter === st.sourceId
                            ? 'bg-cinema-gold text-cinema-bg font-semibold'
                            : 'bg-cinema-surface text-cinema-muted hover:text-cinema-text'
                        }`}
                      >
                        {st.sourceName} {st.ok ? `(${st.count})` : '(Lỗi)'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="rounded-lg border border-cinema-gold/40 bg-cinema-gold/10 px-3 py-1.5 text-xs font-semibold text-cinema-gold hover:bg-cinema-gold/20 transition-colors"
                >
                  Mở trang tìm kiếm đầy đủ
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopSearchOpen(false)}
                  aria-label="Đóng kết quả tìm kiếm"
                  className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-surface px-3 py-1.5 text-xs font-medium text-cinema-muted hover:border-cinema-gold hover:text-cinema-text"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Đóng (Esc)</span>
                </button>
              </div>
            </div>

            {isSearching && quickResults.length === 0 ? (
              <div className="grid grid-cols-3 gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[2/3] animate-pulse rounded-xl bg-cinema-surface"
                  />
                ))}
              </div>
            ) : filteredOverlayResults.length === 0 ? (
              <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center space-y-4">
                <p className="text-sm text-cinema-muted">
                  Không tìm thấy phim khớp với &ldquo;{query.trim()}&rdquo;. Thử từ khóa ngắn hơn hoặc chọn gợi ý bên dưới:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {POPULAR_SEARCH_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleSelectChip(chip)}
                      className="rounded-full border border-cinema-border bg-cinema-bg px-3 py-1.5 text-xs font-medium text-cinema-text hover:border-cinema-gold hover:text-cinema-gold"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div
                className="grid grid-cols-3 gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
                onClickCapture={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (target && !target.closest('button') && target.closest('a')) {
                    setDesktopSearchOpen(false);
                  }
                }}
              >
                {filteredOverlayResults.map((movie) => (
                  <MovieCard key={`desk-${movie.canonicalKey}`} movie={movie} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
