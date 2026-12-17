'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  Loader2,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react';
import { downloadHlsEpisode, type DownloadProgress } from '@/lib/downloader';
import { useStore } from './StoreProvider';
import type { EpisodeItem } from '@/lib/types';

interface BatchDownloadPanelProps {
  movieTitle: string;
  episodes: EpisodeItem[];
  resolveEpisodeM3u8: (ep: EpisodeItem) => { url: string; sourceName?: string } | null;
  stripAds: boolean;
}

type QueueItemStatus = 'pending' | 'downloading' | 'remuxing' | 'done' | 'error' | 'skipped';

interface QueueItemState {
  episode: EpisodeItem;
  m3u8Url: string;
  status: QueueItemStatus;
  percent: number;
  bytes: number;
  speedBps: number;
  error?: string;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function BatchDownloadPanel({
  movieTitle,
  episodes,
  resolveEpisodeM3u8,
  stripAds,
}: BatchDownloadPanelProps) {
  const { siteSettings } = useStore();
  const [expanded, setExpanded] = useState(false);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(Math.min(5, episodes.length));

  const [queue, setQueue] = useState<QueueItemState[]>([]);
  const [running, setRunning] = useState(false);

  const stopAllRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);

  const resolvedMap = useMemo(() => {
    const map = new Map<string, { url: string; sourceName?: string }>();
    for (const ep of episodes) {
      const resolved = resolveEpisodeM3u8(ep);
      if (resolved) map.set(ep.slug, resolved);
    }
    return map;
  }, [episodes, resolveEpisodeM3u8]);

  const downloadableCount = resolvedMap.size;
  if (downloadableCount === 0) return null;

  const toggleSlug = (slug: string) => {
    if (!resolvedMap.has(slug) || running) return;
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const applyRange = (startIdx1: number, endIdx1: number) => {
    const lo = Math.max(1, Math.min(startIdx1, endIdx1));
    const hi = Math.min(episodes.length, Math.max(startIdx1, endIdx1));
    const slugs = episodes
      .slice(lo - 1, hi)
      .filter((ep) => resolvedMap.has(ep.slug))
      .map((ep) => ep.slug);
    setSelectedSlugs(slugs);
  };

  const runQueue = async (itemsToRun: QueueItemState[]) => {
    if (itemsToRun.length === 0) return;
    stopAllRef.current = false;
    setRunning(true);
    setQueue(itemsToRun);

    for (let i = 0; i < itemsToRun.length; i++) {
      if (stopAllRef.current) {
        setQueue((prev) =>
          prev.map((q, idx) =>
            idx >= i && q.status === 'pending' ? { ...q, status: 'skipped' } : q
          )
        );
        break;
      }

      const item = itemsToRun[i];
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setQueue((prev) =>
        prev.map((q, idx) =>
          idx === i ? { ...q, status: 'downloading', percent: 0, error: undefined } : q
        )
      );

      try {
        await downloadHlsEpisode({
          m3u8Url: item.m3u8Url,
          fileNameBase: `${movieTitle} - ${item.episode.name}`,
          stripAds,
          segmentProxyUrl: siteSettings.segmentProxyUrl,
          signal: controller.signal,
          onProgress: (p: DownloadProgress) => {
            const pct =
              p.total > 0 ? Math.min(100, Math.round((p.completed / p.total) * 100)) : 0;
            setQueue((prev) =>
              prev.map((q, idx) =>
                idx === i
                  ? {
                      ...q,
                      status: p.phase === 'remuxing' ? 'remuxing' : 'downloading',
                      percent: pct,
                      bytes: p.bytes,
                      speedBps: p.speedBps,
                    }
                  : q
              )
            );
          },
        });

        setQueue((prev) =>
          prev.map((q, idx) =>
            idx === i ? { ...q, status: 'done', percent: 100 } : q
          )
        );
      } catch (err) {
        const isAbort = (err as Error).name === 'AbortError';
        setQueue((prev) =>
          prev.map((q, idx) =>
            idx === i
              ? {
                  ...q,
                  status: isAbort ? 'skipped' : 'error',
                  error: isAbort
                    ? stopAllRef.current
                      ? 'Đã dừng'
                      : 'Đã bỏ qua'
                    : err instanceof Error
                    ? err.message
                    : 'Lỗi tải',
                }
              : q
          )
        );
      } finally {
        activeAbortRef.current = null;
      }
    }

    setRunning(false);
  };

  const handleStartSelected = () => {
    const ordered = episodes
      .filter((ep) => selectedSlugs.includes(ep.slug) && resolvedMap.has(ep.slug))
      .map((ep) => ({
        episode: ep,
        m3u8Url: resolvedMap.get(ep.slug)!.url,
        status: 'pending' as QueueItemStatus,
        percent: 0,
        bytes: 0,
        speedBps: 0,
      }));
    runQueue(ordered);
  };

  const handleRetryFailed = () => {
    const failed = queue
      .filter((q) => q.status === 'error' || q.status === 'skipped')
      .map((q) => ({
        ...q,
        status: 'pending' as QueueItemStatus,
        percent: 0,
        bytes: 0,
        speedBps: 0,
        error: undefined,
      }));
    runQueue(failed);
  };

  const doneCount = queue.filter((q) => q.status === 'done').length;
  const hasRetryable = !running && queue.some((q) => q.status === 'error' || q.status === 'skipped');

  return (
    <div className="rounded-xl border border-cinema-border bg-cinema-surface overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-cinema-text hover:bg-cinema-elevated/60 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-cinema-gold" />
          <span>Tải hàng loạt nhiều tập</span>
          <span className="rounded-md bg-cinema-gold/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-cinema-gold">
            {downloadableCount}/{episodes.length} tập có .m3u8
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-cinema-muted" />
        ) : (
          <ChevronDown className="h-4 w-4 text-cinema-muted" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-cinema-border/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-cinema-muted">Khoảng tập:</span>
              <input
                type="number"
                min={1}
                max={episodes.length}
                value={rangeStart}
                onChange={(e) => setRangeStart(Number(e.target.value) || 1)}
                aria-label="Từ tập"
                className="w-16 rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text"
              />
              <span className="text-cinema-muted">→</span>
              <input
                type="number"
                min={1}
                max={episodes.length}
                value={rangeEnd}
                onChange={(e) => setRangeEnd(Number(e.target.value) || 1)}
                aria-label="Đến tập"
                className="w-16 rounded-lg border border-cinema-border bg-cinema-bg px-2 py-1 font-mono text-xs text-cinema-text"
              />
              <button
                type="button"
                disabled={running}
                onClick={() => applyRange(rangeStart, rangeEnd)}
                className="rounded-lg border border-cinema-border bg-cinema-elevated px-2.5 py-1 font-medium text-cinema-text hover:border-cinema-gold disabled:opacity-40"
              >
                Chọn khoảng
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={running}
                onClick={() => applyRange(1, Math.min(5, episodes.length))}
                className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-cinema-muted hover:text-cinema-text disabled:opacity-40"
              >
                5 tập đầu
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => applyRange(1, episodes.length)}
                className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-cinema-muted hover:text-cinema-text disabled:opacity-40"
              >
                Chọn tất cả
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => setSelectedSlugs([])}
                className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-cinema-muted hover:text-cinema-text disabled:opacity-40"
              >
                Bỏ chọn
              </button>
            </div>
          </div>

          <div className="max-h-44 overflow-y-auto grid grid-cols-4 gap-1.5 sm:grid-cols-8 md:grid-cols-10 pr-1">
            {episodes.map((ep) => {
              const hasM3u8 = resolvedMap.has(ep.slug);
              const isSelected = selectedSlugs.includes(ep.slug);
              return (
                <button
                  key={`batch-${ep.slug}`}
                  type="button"
                  disabled={!hasM3u8 || running}
                  onClick={() => toggleSlug(ep.slug)}
                  title={hasM3u8 ? ep.name : 'Tập này chưa có link .m3u8'}
                  className={`flex items-center justify-center gap-1 truncate rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    !hasM3u8
                      ? 'border-cinema-border/40 bg-cinema-bg/40 text-cinema-muted/40 cursor-not-allowed'
                      : isSelected
                      ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                      : 'border-cinema-border bg-cinema-bg text-cinema-text hover:border-cinema-gold/60'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 shrink-0" />}
                  <span className="truncate">{ep.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cinema-border/60 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {!running ? (
                <button
                  type="button"
                  disabled={selectedSlugs.length === 0}
                  onClick={handleStartSelected}
                  className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-4 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-40"
                >
                  <Download className="h-4 w-4" />
                  <span>Bắt đầu tải ({selectedSlugs.length} tập)</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => activeAbortRef.current?.abort()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-elevated px-3 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold"
                  >
                    <SkipForward className="h-3.5 w-3.5 text-cinema-gold" />
                    <span>Bỏ qua tập hiện tại</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopAllRef.current = true;
                      activeAbortRef.current?.abort();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cinema-crimson px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Dừng toàn bộ</span>
                  </button>
                </>
              )}

              {hasRetryable && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-gold/50 bg-cinema-gold/10 px-3 py-2 text-xs font-semibold text-cinema-gold"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Thử lại tập lỗi</span>
                </button>
              )}
            </div>

            {queue.length > 0 && (
              <span className="font-mono text-xs text-cinema-muted">
                Hoàn thành {doneCount}/{queue.length} tập
              </span>
            )}
          </div>

          {queue.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-1.5 rounded-xl border border-cinema-border/70 bg-cinema-bg p-2.5">
              {queue.map((item) => (
                <div
                  key={`q-${item.episode.slug}`}
                  className="flex items-center justify-between gap-3 rounded-lg bg-cinema-surface/70 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-cinema-text truncate">
                    {item.episode.name}
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
                    {item.status === 'pending' && (
                      <span className="text-cinema-muted">Chờ tải</span>
                    )}
                    {item.status === 'downloading' && (
                      <span className="inline-flex items-center gap-1.5 text-cinema-gold">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {item.percent}% · {formatMb(item.bytes)} MB
                        {item.speedBps > 0 ? ` · ${formatMb(item.speedBps)} MB/s` : ''}
                      </span>
                    )}
                    {item.status === 'remuxing' && (
                      <span className="text-cinema-gold">Đang đóng gói MP4...</span>
                    )}
                    {item.status === 'done' && (
                      <span className="text-emerald-400">Đã lưu .mp4</span>
                    )}
                    {item.status === 'skipped' && (
                      <span className="text-cinema-muted">{item.error || 'Đã bỏ qua'}</span>
                    )}
                    {item.status === 'error' && (
                      <span className="text-cinema-crimson">{item.error || 'Lỗi'}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
