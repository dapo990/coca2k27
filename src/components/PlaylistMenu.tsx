'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ListPlus, Plus } from 'lucide-react';
import { useStore } from './StoreProvider';
import type { FavoriteEntry } from '@/lib/types';

interface PlaylistMenuProps {
  movie: Omit<FavoriteEntry, 'addedAt'>;
  compact?: boolean;
}

export function PlaylistMenu({ movie, compact = false }: PlaylistMenuProps) {
  const {
    playlists,
    getMoviePlaylistIds,
    toggleMovieInPlaylist,
    createPlaylist,
  } = useStore();

  const [open, setOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const activeIds = getMoviePlaylistIds(movie.canonicalKey, movie.slug);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createPlaylist(newListName);
    if (created) {
      toggleMovieInPlaylist(created.id, movie);
      setNewListName('');
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-2 rounded-xl border font-semibold transition-colors ${
          compact ? 'px-4 py-2.5 text-xs' : 'px-3.5 py-2 text-xs'
        } ${
          activeIds.length > 0
            ? 'border-cinema-gold bg-cinema-gold/15 text-cinema-gold'
            : 'border-cinema-border bg-cinema-surface text-cinema-text hover:border-cinema-gold/60'
        }`}
      >
        <ListPlus className="h-4 w-4" />
        <span>Danh sách</span>
        {activeIds.length > 0 && (
          <span className="rounded-md bg-cinema-gold px-1.5 py-0.5 font-mono text-[10px] font-bold text-cinema-bg">
            {activeIds.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-cinema-border bg-cinema-surface p-3 shadow-2xl space-y-2.5">
          <p className="text-xs font-bold text-cinema-text">Thêm vào danh sách</p>

          <div className="max-h-48 overflow-y-auto space-y-1">
            {playlists.map((pl) => {
              const checked = activeIds.includes(pl.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => toggleMovieInPlaylist(pl.id, movie)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-cinema-elevated transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                          : 'border-cinema-border bg-cinema-bg'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span className="truncate font-medium text-cinema-text">{pl.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-cinema-muted">
                    {pl.items.length}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreate} className="flex gap-1.5 border-t border-cinema-border/60 pt-2.5">
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="Tạo danh sách mới..."
              className="min-w-0 flex-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newListName.trim()}
              aria-label="Tạo danh sách mới"
              className="inline-flex items-center gap-1 rounded-lg bg-cinema-gold px-2.5 py-1.5 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Tạo
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
