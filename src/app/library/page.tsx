'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  ListVideo,
  LogIn,
  LogOut,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '@/components/StoreProvider';

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function LibraryPage() {
  const {
    user,
    isAdmin,
    syncStatus,
    storageMode,
    setAuthModalOpen,
    logout,
    history,
    favorites,
    playlists,
    removeHistoryItem,
    clearHistory,
    toggleFavorite,
    getWatchedCount,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    toggleMovieInPlaylist,
    exportBackup,
    importBackup,
  } = useStore();

  const [tab, setTab] = useState<'history' | 'favorites' | 'playlists'>('history');
  const [activePlaylistId, setActivePlaylistId] = useState<string>('');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedPlaylist =
    playlists.find((p) => p.id === activePlaylistId) || playlists[0];

  const handleExportJson = () => {
    const json = exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phimgop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setBackupNotice('Đã xuất file JSON sao lưu cá nhân.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = importBackup(text, 'merge');
      setBackupNotice(
        `Đã khôi phục ${summary.historyCount} lịch sử và ${summary.favoritesCount} phim yêu thích.`
      );
    } catch (err) {
      setBackupNotice(
        err instanceof Error ? err.message : 'Không đọc được file sao lưu JSON.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createPlaylist(newPlaylistName);
    if (created) {
      setActivePlaylistId(created.id);
      setNewPlaylistName('');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-3 sm:px-6 py-6 sm:py-8 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cinema-text">Thư viện cá nhân</h1>
          <p className="text-xs text-cinema-muted">
            {user
              ? `Đang đồng bộ theo tài khoản @${user.username}`
              : 'Đang lưu trên trình duyệt này — đăng nhập để đồng bộ theo tài khoản'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold/60"
          >
            <Download className="h-4 w-4 text-cinema-gold" />
            <span>Xuất JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold/60"
          >
            <Upload className="h-4 w-4 text-cinema-gold" />
            <span>Nhập JSON</span>
          </button>
        </div>
      </div>

      {/* Account Sync Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cinema-border bg-cinema-surface/80 p-4 text-xs">
        {user ? (
          <>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {syncStatus === 'syncing'
                    ? 'Đang đồng bộ...'
                    : syncStatus === 'error'
                    ? 'Đồng bộ tạm lỗi'
                    : 'Đã đồng bộ tài khoản'}
                </span>
              </span>
              <span className="font-semibold text-cinema-text">
                {user.displayName}{' '}
                <span className="font-mono text-cinema-muted">(@{user.username})</span>
              </span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 rounded bg-cinema-gold px-2 py-0.5 text-[10px] font-black text-cinema-bg">
                  <ShieldCheck className="h-3 w-3" />
                  ADMIN
                </span>
              )}
              <span className="text-cinema-muted">
                · Kho lưu:{' '}
                {storageMode === 'redis'
                  ? 'Cloud Redis'
                  : storageMode === 'file'
                  ? 'File máy local'
                  : 'Tạm thời (chưa gắn Redis trên Vercel)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-crimson/40 bg-cinema-crimson/10 px-3 py-1.5 font-semibold text-cinema-crimson hover:bg-cinema-crimson/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-cinema-muted">
              <Cloud className="h-4 w-4 text-cinema-gold shrink-0" />
              <span>
                Đăng nhập hoặc tạo tài khoản để giữ lịch sử xem, tập đã xem và danh sách phim mọi lúc.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cinema-gold px-3.5 py-2 font-bold text-cinema-bg hover:bg-cinema-goldHover"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Đăng nhập / Tạo tài khoản</span>
            </button>
          </>
        )}
      </div>

      {backupNotice && (
        <div className="rounded-xl border border-cinema-gold/40 bg-cinema-gold/10 px-4 py-2.5 text-xs text-cinema-gold">
          {backupNotice}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-cinema-border bg-cinema-surface p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'history'
                ? 'bg-cinema-gold text-cinema-bg'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>Lịch sử xem ({history.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('favorites')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'favorites'
                ? 'bg-cinema-gold text-cinema-bg'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span>Yêu thích ({favorites.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('playlists')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'playlists'
                ? 'bg-cinema-gold text-cinema-bg'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <ListVideo className="h-4 w-4" />
            <span>Danh sách phát ({playlists.length})</span>
          </button>
        </div>

        {tab === 'history' && history.length > 0 && (
          <button
            type="button"
            onClick={clearHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-crimson/40 bg-cinema-crimson/10 px-3 py-1.5 text-xs font-medium text-cinema-crimson hover:bg-cinema-crimson/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Xóa toàn bộ lịch sử</span>
          </button>
        )}
      </div>

      {tab === 'history' ? (
        history.length === 0 ? (
          <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
            Bạn chưa xem phim nào. Khi phát phim, tiến độ sẽ tự động lưu tại đây.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {history.map((entry) => {
              const pct =
                entry.duration > 0
                  ? Math.min(100, Math.round((entry.currentTime / entry.duration) * 100))
                  : 0;
              const watchedEps = getWatchedCount(entry.canonicalKey);
              const href = `/watch/${encodeURIComponent(entry.sourceId)}/${encodeURIComponent(
                entry.slug
              )}?ep=${encodeURIComponent(entry.episodeSlug)}&title=${encodeURIComponent(
                entry.name
              )}&origin=${encodeURIComponent(entry.originName)}`;

              return (
                <div
                  key={entry.canonicalKey}
                  className="flex overflow-hidden rounded-xl border border-cinema-border bg-cinema-surface hover:border-cinema-gold/60 transition-colors"
                >
                  <Link href={href} className="flex flex-1 min-w-0 gap-3 p-3">
                    <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-cinema-elevated">
                      {(entry.posterUrl || entry.thumbUrl) && (
                        <img
                          src={entry.posterUrl || entry.thumbUrl}
                          alt={entry.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <Play className="h-5 w-5 fill-cinema-gold text-cinema-gold" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="truncate text-sm font-bold text-cinema-text">
                          {entry.name}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-cinema-muted">
                          {entry.episodeName} · {entry.serverName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <span className="text-cinema-gold">
                            {formatClock(entry.currentTime)}
                            {entry.duration > 0 ? ` / ${formatClock(entry.duration)}` : ''}
                          </span>
                          {watchedEps > 0 && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-400">
                              Đã xem {watchedEps} tập
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-cinema-bg">
                        <div className="h-full bg-cinema-gold" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeHistoryItem(entry.canonicalKey)}
                    aria-label={`Xóa ${entry.name}`}
                    className="self-start p-2.5 text-cinema-muted hover:text-cinema-crimson"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : tab === 'favorites' ? (
        favorites.length === 0 ? (
          <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
            Chưa có phim yêu thích nào. Nhấn &ldquo;Yêu thích&rdquo; trên trang phim để lưu lại.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {favorites.map((fav) => {
              const href = `/watch/${encodeURIComponent(fav.sourceId)}/${encodeURIComponent(
                fav.slug
              )}?title=${encodeURIComponent(fav.name)}&origin=${encodeURIComponent(
                fav.originName
              )}`;
              return (
                <div
                  key={fav.canonicalKey}
                  className="group relative flex flex-col overflow-hidden rounded-xl border border-cinema-border bg-cinema-surface"
                >
                  <Link href={href} className="block aspect-[2/3] w-full overflow-hidden bg-cinema-elevated">
                    {(fav.posterUrl || fav.thumbUrl) && (
                      <img
                        src={fav.posterUrl || fav.thumbUrl}
                        alt={fav.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                  </Link>
                  <div className="flex flex-1 flex-col justify-between p-2.5">
                    <Link href={href}>
                      <h3 className="line-clamp-2 text-sm font-semibold text-cinema-text group-hover:text-cinema-gold">
                        {fav.name}
                      </h3>
                    </Link>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-cinema-muted">
                      <span className="font-mono">{fav.year || '—'}</span>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(fav)}
                        className="text-cinema-crimson hover:underline"
                      >
                        Bỏ lưu
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cinema-border bg-cinema-surface p-4">
            <div className="flex flex-wrap gap-2">
              {playlists.map((pl) => {
                const active = selectedPlaylist?.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setActivePlaylistId(pl.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                        : 'border-cinema-border bg-cinema-bg text-cinema-text hover:border-cinema-gold/60'
                    }`}
                  >
                    <span>{pl.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                        active ? 'bg-cinema-bg/20 text-cinema-bg' : 'bg-cinema-elevated text-cinema-muted'
                      }`}
                    >
                      {pl.items.length}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleCreatePlaylist} className="flex items-center gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Tên danh sách mới..."
                className="rounded-xl border border-cinema-border bg-cinema-bg px-3 py-1.5 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-cinema-gold px-3.5 py-1.5 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tạo mới</span>
              </button>
            </form>
          </div>

          {selectedPlaylist && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {renamingId === selectedPlaylist.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      renamePlaylist(selectedPlaylist.id, renameValue);
                      setRenamingId(null);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="rounded-lg border border-cinema-gold bg-cinema-bg px-3 py-1.5 text-sm font-bold text-cinema-text focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-cinema-gold px-3 py-1.5 text-xs font-bold text-cinema-bg"
                    >
                      Lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="text-xs text-cinema-muted hover:text-cinema-text"
                    >
                      Hủy
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-cinema-text">
                      {selectedPlaylist.name} ({selectedPlaylist.items.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(selectedPlaylist.id);
                        setRenameValue(selectedPlaylist.name);
                      }}
                      aria-label="Đổi tên danh sách"
                      className="rounded-lg p-1.5 text-cinema-muted hover:bg-cinema-surface hover:text-cinema-gold"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {playlists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      deletePlaylist(selectedPlaylist.id);
                      setActivePlaylistId('');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-cinema-crimson/40 bg-cinema-crimson/10 px-3 py-1.5 text-xs font-medium text-cinema-crimson hover:bg-cinema-crimson/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xóa danh sách này</span>
                  </button>
                )}
              </div>

              {selectedPlaylist.items.length === 0 ? (
                <div className="rounded-2xl border border-cinema-border bg-cinema-surface/50 p-10 text-center text-sm text-cinema-muted">
                  Danh sách &ldquo;{selectedPlaylist.name}&rdquo; chưa có phim nào. Nhấn nút &ldquo;Danh sách&rdquo; trên trang phim hoặc cửa sổ Xem nhanh để thêm.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {selectedPlaylist.items.map((item) => {
                    const href = `/watch/${encodeURIComponent(item.sourceId)}/${encodeURIComponent(
                      item.slug
                    )}?title=${encodeURIComponent(item.name)}&origin=${encodeURIComponent(
                      item.originName
                    )}`;
                    return (
                      <div
                        key={item.canonicalKey}
                        className="group relative flex flex-col overflow-hidden rounded-xl border border-cinema-border bg-cinema-surface"
                      >
                        <Link
                          href={href}
                          className="block aspect-[2/3] w-full overflow-hidden bg-cinema-elevated"
                        >
                          {(item.posterUrl || item.thumbUrl) && (
                            <img
                              src={item.posterUrl || item.thumbUrl}
                              alt={item.name}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          )}
                        </Link>
                        <div className="flex flex-1 flex-col justify-between p-2.5">
                          <Link href={href}>
                            <h3 className="line-clamp-2 text-sm font-semibold text-cinema-text group-hover:text-cinema-gold">
                              {item.name}
                            </h3>
                          </Link>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-cinema-muted">
                            <span className="font-mono">{item.year || '—'}</span>
                            <button
                              type="button"
                              onClick={() => toggleMovieInPlaylist(selectedPlaylist.id, item)}
                              className="text-cinema-crimson hover:underline"
                            >
                              Xóa
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
