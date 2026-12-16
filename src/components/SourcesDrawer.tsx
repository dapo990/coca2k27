'use client';

import React, { useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from './StoreProvider';
import type { SourceAdapterType, SourceConfig } from '@/lib/types';

export function SourcesDrawer() {
  const {
    isAdmin,
    storageMode,
    sources,
    healthMap,
    isCheckingHealth,
    isSourcesDrawerOpen,
    setSourcesDrawerOpen,
    toggleSource,
    moveSourcePriority,
    updateSource,
    addCustomSource,
    removeSource,
    resetSourcesToDefault,
    checkAllSourcesHealth,
    exportBackup,
    importBackup,
  } = useStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBaseUrl, setEditBaseUrl] = useState('');
  const [editImageCdn, setEditImageCdn] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newImageCdn, setNewImageCdn] = useState('');
  const [newAdapter, setNewAdapter] = useState<SourceAdapterType>('ophim-v1');
  const [newSupportsHls, setNewSupportsHls] = useState(true);

  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [backupNotice, setBackupNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isSourcesDrawerOpen || !isAdmin) return null;

  const startEdit = (src: SourceConfig) => {
    setEditingId(src.id);
    setEditBaseUrl(src.baseUrl);
    setEditImageCdn(src.imageCdn || '');
  };

  const saveEdit = (id: string) => {
    if (!editBaseUrl.trim()) return;
    updateSource(id, {
      baseUrl: editBaseUrl.trim().replace(/\/+$/, ''),
      imageCdn: editImageCdn.trim() ? editImageCdn.trim().replace(/\/+$/, '') : undefined,
    });
    setEditingId(null);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newBaseUrl.trim()) return;
    addCustomSource({
      name: newName,
      baseUrl: newBaseUrl,
      imageCdn: newImageCdn,
      adapter: newAdapter,
      supportsHls: newSupportsHls,
    });
    setNewName('');
    setNewBaseUrl('');
    setNewImageCdn('');
    setShowAddForm(false);
  };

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
    setBackupNotice({ type: 'ok', text: 'Đã xuất file sao lưu JSON.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = importBackup(text, importMode);
      setBackupNotice({
        type: 'ok',
        text: `Đã khôi phục: ${summary.sourcesCount} nguồn, ${summary.historyCount} lịch sử, ${summary.favoritesCount} yêu thích.`,
      });
    } catch (err) {
      setBackupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể đọc file sao lưu',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-cinema-border bg-cinema-bg shadow-2xl">
        <div className="flex items-center justify-between border-b border-cinema-border px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-cinema-text">Quản lý nguồn phim (Admin)</h2>
            <p className="text-xs text-cinema-muted">
              Bật/tắt, đổi ưu tiên hoặc thêm mirror nguồn phim áp dụng cho toàn hệ thống
            </p>
            {storageMode === 'ephemeral' && (
              <p className="mt-1 text-[11px] text-amber-300">
                Chế độ Vercel tạm thời: cần bật Vercel Storage (Upstash Redis) để lưu cấu hình lâu dài.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSourcesDrawerOpen(false)}
            aria-label="Đóng bảng nguồn phim"
            className="rounded-lg p-1.5 text-cinema-muted hover:bg-cinema-elevated hover:text-cinema-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => checkAllSourcesHealth()}
              disabled={isCheckingHealth}
              className="flex items-center gap-2 rounded-xl bg-cinema-gold px-3.5 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-60 transition-colors"
            >
              {isCheckingHealth ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Activity className="h-4 w-4" />
              )}
              <span>{isCheckingHealth ? 'Đang kiểm tra...' : 'Kiểm tra tất cả nguồn'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-xs font-medium text-cinema-text hover:border-cinema-gold/60"
              >
                <Plus className="h-3.5 w-3.5 text-cinema-gold" />
                <span>Thêm nguồn</span>
              </button>
              <button
                type="button"
                onClick={resetSourcesToDefault}
                title="Khôi phục nguồn mặc định"
                className="flex items-center gap-1 rounded-xl border border-cinema-border bg-cinema-surface px-2.5 py-2 text-xs text-cinema-muted hover:text-cinema-text"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddCustom}
              className="rounded-xl border border-cinema-gold/40 bg-cinema-surface p-4 space-y-3"
            >
              <p className="text-sm font-semibold text-cinema-text">Thêm nguồn phim mới</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Tên nguồn (vd: OPhim Mirror)"
                  className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                />
                <select
                  value={newAdapter}
                  onChange={(e) => setNewAdapter(e.target.value as SourceAdapterType)}
                  className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                >
                  <option value="ophim-v1">Chuẩn OPhim / KKPhim API</option>
                  <option value="nguonc-v1">Chuẩn NguonC API</option>
                  <option value="vsmov-v1">Chuẩn VSMov / Phim4K API</option>
                </select>
              </div>
              <input
                type="url"
                required
                value={newBaseUrl}
                onChange={(e) => setNewBaseUrl(e.target.value)}
                placeholder="Base URL (vd: https://phimapi.com)"
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
              />
              <input
                type="url"
                value={newImageCdn}
                onChange={(e) => setNewImageCdn(e.target.value)}
                placeholder="Image CDN (tùy chọn, vd: https://phimimg.com)"
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
              />
              <label className="flex items-center gap-2 text-xs text-cinema-muted">
                <input
                  type="checkbox"
                  checked={newSupportsHls}
                  onChange={(e) => setNewSupportsHls(e.target.checked)}
                  className="accent-cinema-gold"
                />
                <span>Nguồn có cung cấp link phát trực tiếp .m3u8 (HLS)</span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs text-cinema-muted hover:text-cinema-text"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-cinema-gold px-3.5 py-1.5 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover"
                >
                  Lưu nguồn
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {sources.map((src, idx) => {
              const health = healthMap[src.id];
              const isEditing = editingId === src.id;
              return (
                <div
                  key={src.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    src.enabled
                      ? 'border-cinema-border bg-cinema-surface'
                      : 'border-cinema-border/50 bg-cinema-surface/40 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-cinema-muted">
                          #{idx + 1}
                        </span>
                        <h3 className="text-sm font-bold text-cinema-text">{src.name}</h3>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            src.supportsHls
                              ? 'bg-cinema-gold/15 text-cinema-gold'
                              : 'bg-cinema-elevated text-cinema-muted'
                          }`}
                        >
                          {src.supportsHls ? 'HLS .m3u8' : 'Embed'}
                        </span>
                        {health && (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] ${
                              health.ok
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-cinema-crimson/15 text-cinema-crimson'
                            }`}
                          >
                            {health.ok ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                {health.latencyMs}ms
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3 w-3" />
                                Lỗi
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-cinema-muted">
                        {src.baseUrl}
                      </p>
                      {health && !health.ok && health.error && (
                        <p className="mt-1 text-xs text-cinema-crimson">{health.error}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveSourcePriority(src.id, 'up')}
                        disabled={idx === 0}
                        aria-label="Tăng ưu tiên"
                        className="rounded-lg p-1.5 text-cinema-muted hover:bg-cinema-elevated hover:text-cinema-text disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSourcePriority(src.id, 'down')}
                        disabled={idx === sources.length - 1}
                        aria-label="Giảm ưu tiên"
                        className="rounded-lg p-1.5 text-cinema-muted hover:bg-cinema-elevated hover:text-cinema-text disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={src.enabled}
                        onClick={() => toggleSource(src.id)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          src.enabled ? 'bg-cinema-gold' : 'bg-cinema-elevated'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-cinema-bg shadow transition ${
                            src.enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-3 space-y-2 border-t border-cinema-border/60 pt-3">
                      <input
                        type="url"
                        value={editBaseUrl}
                        onChange={(e) => setEditBaseUrl(e.target.value)}
                        placeholder="Base URL"
                        className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 font-mono text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                      />
                      {src.adapter === 'ophim-v1' && (
                        <input
                          type="url"
                          value={editImageCdn}
                          onChange={(e) => setEditImageCdn(e.target.value)}
                          placeholder="Image CDN URL"
                          className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 font-mono text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                        />
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-2.5 py-1 text-xs text-cinema-muted hover:text-cinema-text"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(src.id)}
                          className="rounded-lg bg-cinema-gold px-3 py-1 text-xs font-bold text-cinema-bg"
                        >
                          Lưu URL
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => startEdit(src)}
                        className="text-cinema-muted hover:text-cinema-gold"
                      >
                        Đổi domain / Base URL
                      </button>
                      {!src.builtIn && (
                        <button
                          type="button"
                          onClick={() => removeSource(src.id)}
                          className="inline-flex items-center gap-1 text-cinema-crimson hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa nguồn
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-cinema-border bg-cinema-surface p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-cinema-text">
                Sao lưu &amp; Khôi phục dữ liệu (JSON)
              </h3>
              <p className="text-xs text-cinema-muted">
                Xuất toàn bộ lịch sử xem, phim yêu thích và cấu hình nguồn để chuyển sang trình duyệt hoặc thiết bị khác.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-elevated px-3.5 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold/60"
              >
                <Download className="h-3.5 w-3.5 text-cinema-gold" />
                <span>Xuất JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-elevated px-3.5 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold/60"
              >
                <Upload className="h-3.5 w-3.5 text-cinema-gold" />
                <span>Nhập JSON</span>
              </button>

              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                aria-label="Chế độ nhập sao lưu"
                className="rounded-xl border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-cinema-muted focus:outline-none"
              >
                <option value="merge">Gộp thêm vào dữ liệu hiện tại</option>
                <option value="replace">Thay thế toàn bộ</option>
              </select>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {backupNotice && (
              <p
                className={`text-xs ${
                  backupNotice.type === 'ok' ? 'text-emerald-400' : 'text-cinema-crimson'
                }`}
              >
                {backupNotice.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
