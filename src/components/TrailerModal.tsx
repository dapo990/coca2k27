'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface TrailerModalProps {
  title: string;
  embedUrl: string | null;
  onClose: () => void;
}

export function TrailerModal({ title, embedUrl, onClose }: TrailerModalProps) {
  useEffect(() => {
    if (!embedUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [embedUrl, onClose]);

  if (!embedUrl) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl overflow-hidden rounded-2xl border border-cinema-border bg-cinema-bg shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-cinema-border px-4 py-3">
          <h3 className="truncate text-sm font-bold text-cinema-text">
            Trailer — {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trailer"
            className="rounded-lg p-1 text-cinema-muted hover:bg-cinema-elevated hover:text-cinema-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="aspect-video w-full bg-black">
          <iframe
            src={embedUrl}
            title={`Trailer ${title}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
