'use client';

import React, { useRef, useState } from 'react';
import { Check, Copy, Download, Loader2, X } from 'lucide-react';
import { downloadHlsEpisode, type DownloadProgress } from '@/lib/downloader';
import { useStore } from './StoreProvider';

interface DownloadButtonProps {
  m3u8Url?: string;
  fallbackSourceName?: string;
  movieTitle: string;
  episodeName: string;
  stripAds: boolean;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function DownloadButton({
  m3u8Url,
  fallbackSourceName,
  movieTitle,
  episodeName,
  stripAds,
}: DownloadButtonProps) {
  const { siteSettings } = useStore();
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  if (!m3u8Url) {
    return (
      <div className="rounded-xl border border-cinema-border bg-cinema-surface/60 px-3.5 py-2.5 text-xs text-cinema-muted">
        Nguồn hiện tại chỉ có Embed — chưa hỗ trợ tải trực tiếp từ nguồn này.
      </div>
    );
  }

  const handleDownload = async () => {
    setErrorMsg(null);
    setDoneMsg(null);
    setDownloading(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await downloadHlsEpisode({
        m3u8Url,
        fileNameBase: `${movieTitle} - ${episodeName}`,
        stripAds,
        segmentProxyUrl: siteSettings.segmentProxyUrl,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      setDoneMsg(`Đã lưu ${result.fileName} (${formatMb(result.byteLength)} MB)`);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setErrorMsg('Đã hủy tải tập phim.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Tải phim thất bại');
      }
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(m3u8Url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="rounded-xl border border-cinema-border bg-cinema-surface p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!downloading ? (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 rounded-xl bg-cinema-gold px-4 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>
                {fallbackSourceName
                  ? `Tải ${episodeName} qua ${fallbackSourceName} (.mp4)`
                  : `Tải ${episodeName} (.mp4)`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cinema-crimson px-3.5 py-2 text-xs font-bold text-white"
            >
              <X className="h-4 w-4" />
              <span>Hủy tải</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-elevated px-3 py-2 text-xs font-medium text-cinema-text hover:border-cinema-gold/60"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Đã chép .m3u8' : 'Copy link .m3u8'}</span>
          </button>
        </div>

        {downloading && progress && (
          <div className="flex items-center gap-2 font-mono text-xs text-cinema-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cinema-gold" />
            {progress.phase === 'playlist' && <span>Đang phân tích playlist...</span>}
            {progress.phase === 'downloading' && (
              <span>
                {pct}% · {progress.completed}/{progress.total} đoạn · {formatMb(progress.bytes)} MB
                {progress.speedBps > 0 ? ` · ${formatMb(progress.speedBps)} MB/s` : ''}
                {progress.etaSec > 0 ? ` · ~${progress.etaSec}s` : ''}
              </span>
            )}
            {progress.phase === 'remuxing' && <span>Đang đóng gói MP4...</span>}
          </div>
        )}
      </div>

      {downloading && progress && progress.total > 0 && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-cinema-bg">
          <div
            className="h-full bg-cinema-gold transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {doneMsg && <p className="text-xs text-emerald-400">{doneMsg}</p>}
      {errorMsg && <p className="text-xs text-cinema-crimson">{errorMsg}</p>}
    </div>
  );
}
