'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, Clapperboard, Film, Sparkles, Tv } from 'lucide-react';
import { useStore } from './StoreProvider';

const MOBILE_TABS = [
  { href: '/', label: 'Trang chủ', icon: Clapperboard },
  { href: '/browse/phim-bo', label: 'Phim bộ', icon: Tv },
  { href: '/browse/phim-le', label: 'Phim lẻ', icon: Film },
  { href: '/browse/hoat-hinh', label: 'Anime', icon: Sparkles },
  { href: '/library', label: 'Thư viện', icon: Bookmark },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { history, favorites } = useStore();
  const libraryCount = history.length + favorites.length;

  return (
    <nav
      data-mobile-bottom-nav="true"
      aria-label="Điều hướng di động"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-cinema-border/80 bg-cinema-bg/95 backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {MOBILE_TABS.map((item) => {
          const active =
            item.href === '/'
              ? pathname === '/'
              : (pathname || '').startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-cinema-gold'
                  : 'text-cinema-muted active:text-cinema-text'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.href === '/library' && libraryCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-cinema-gold px-1 text-center font-mono text-[9px] font-bold leading-4 text-cinema-bg">
                    {libraryCount > 99 ? '99+' : libraryCount}
                  </span>
                )}
              </div>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
