import type {
  HlsConfig,
  Loader,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderResponse,
  LoaderStats,
} from 'hls.js';
import { stripDisguisedTsHeader } from './tsStrip';

export interface SmartHlsLoaderState {
  useProxyFallback: boolean;
}

export interface SmartHlsLoaderOptions {
  state: SmartHlsLoaderState;
  allowProxyFallback?: boolean;
  onFallbackToProxy?: () => void;
  onDirectBlocked?: () => void;
  onDirectSuccess?: (strippedBytes: number) => void;
  segmentProxyBase?: string;
  currentOrigin?: string;
}

export function normalizeWorkerOriginBase(workerBaseUrl?: string): string | null {
  const trimmed = (workerBaseUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const cleanPath = parsed.pathname
      .replace(/\/+$/, '')
      .replace(/\/(segment|hls|subtitle)$/i, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

export function normalizeWorkerSegmentBase(workerBaseUrl?: string): string | null {
  const base = normalizeWorkerOriginBase(workerBaseUrl);
  return base ? `${base}/segment` : null;
}

export function normalizeWorkerHlsBase(workerBaseUrl?: string): string | null {
  const base = normalizeWorkerOriginBase(workerBaseUrl);
  return base ? `${base}/hls` : null;
}

export function normalizeWorkerSubtitleBase(workerBaseUrl?: string): string | null {
  const base = normalizeWorkerOriginBase(workerBaseUrl);
  return base ? `${base}/subtitle` : null;
}

export type HlsLoaderConstructor = {
  new (config: HlsConfig): Loader<LoaderContext>;
};

export function isExternalSegmentUrl(url: string, currentOrigin?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return false;

  const originToCompare =
    currentOrigin !== undefined
      ? currentOrigin
      : typeof window !== 'undefined' && window.location
        ? window.location.origin
        : undefined;

  let parsed: URL;
  try {
    parsed = originToCompare ? new URL(trimmed, originToCompare) : new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  if (originToCompare && parsed.origin === originToCompare) {
    return false;
  }

  return true;
}

export function buildSegmentProxyUrl(
  url: string,
  segmentProxyBase = '/api/proxy/segment'
): string {
  return `${segmentProxyBase}?url=${encodeURIComponent(url)}`;
}

function stripResponseArrayBuffer(
  response: LoaderResponse
): { response: LoaderResponse; strippedBytes: number } {
  if (!(response.data instanceof ArrayBuffer)) {
    return { response, strippedBytes: 0 };
  }

  const rawBytes = new Uint8Array(response.data);
  const { data: cleanBytes, strippedBytes } = stripDisguisedTsHeader(rawBytes);
  if (strippedBytes <= 0) {
    return { response, strippedBytes: 0 };
  }

  // Copy into a clean ArrayBuffer starting at offset 0 so hls.js demuxer reads 0x47 first
  const cleanBuffer = cleanBytes.buffer.slice(
    cleanBytes.byteOffset,
    cleanBytes.byteOffset + cleanBytes.byteLength
  ) as ArrayBuffer;

  return {
    response: {
      ...response,
      data: cleanBuffer,
    },
    strippedBytes,
  };
}

/**
 * Creates a Smart Direct-First hls.js Loader class:
 * - Same-origin URLs (e.g. /api/proxy/hls manifest calls) pass through unchanged.
 * - External segment/key URLs load directly from upstream CDN first (saving Vercel bandwidth)
 *   and strip disguised fake-PNG MPEG-TS headers client-side.
 * - On CORS/403/network error or timeout, seamlessly retries via /api/proxy/segment and flips
 *   shared loader state so subsequent segments go directly to proxy without reloading hls.js.
 */
export function createSmartHlsLoaderClass(
  BaseLoader: HlsLoaderConstructor,
  options: SmartHlsLoaderOptions
): HlsLoaderConstructor {
  const segmentProxyBase = options.segmentProxyBase || '/api/proxy/segment';
  let workerOrigin: string | null = null;
  if (/^https?:\/\//i.test(segmentProxyBase)) {
    try {
      workerOrigin = new URL(segmentProxyBase).origin;
    } catch {
      workerOrigin = null;
    }
  }

  return class SmartDirectHlsLoader implements Loader<LoaderContext> {
    private inner: Loader<LoaderContext>;
    private hlsConfig: HlsConfig;
    private aborted = false;

    constructor(config: HlsConfig) {
      this.hlsConfig = config;
      this.inner = new BaseLoader(config);
    }

    get context(): LoaderContext | null {
      return this.inner.context;
    }

    get stats(): LoaderStats {
      return this.inner.stats;
    }

    getCacheAge = (): number | null => {
      return this.inner.getCacheAge ? this.inner.getCacheAge() : null;
    };

    getResponseHeader = (name: string): string | null => {
      return this.inner.getResponseHeader ? this.inner.getResponseHeader(name) : null;
    };

    abort(): void {
      this.aborted = true;
      this.inner.abort();
    }

    destroy(): void {
      this.aborted = true;
      this.inner.destroy();
    }

    load(
      context: LoaderContext,
      config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>
    ): void {
      this.aborted = false;

      if (!isExternalSegmentUrl(context.url, options.currentOrigin)) {
        this.inner.load(context, config, callbacks);
        return;
      }

      if (workerOrigin) {
        try {
          if (new URL(context.url).origin === workerOrigin) {
            this.inner.load(context, config, callbacks);
            return;
          }
        } catch {
          // Proceed normally if URL parsing fails
        }
      }

      if (options.state.useProxyFallback) {
        this.inner.load(
          {
            ...context,
            url: buildSegmentProxyUrl(context.url, segmentProxyBase),
          },
          config,
          callbacks
        );
        return;
      }

      let retriedViaProxy = false;
      const canFallbackToProxy = options.allowProxyFallback !== false;

      const fallbackToProxy = (): boolean => {
        if (retriedViaProxy || this.aborted) {
          return false;
        }
        if (!canFallbackToProxy) {
          options.onDirectBlocked?.();
          return false;
        }
        retriedViaProxy = true;
        const firstFallback = !options.state.useProxyFallback;
        options.state.useProxyFallback = true;
        if (firstFallback) {
          options.onFallbackToProxy?.();
        }
        this.inner.destroy();
        this.inner = new BaseLoader(this.hlsConfig);
        this.inner.load(
          {
            ...context,
            url: buildSegmentProxyUrl(context.url, segmentProxyBase),
          },
          config,
          callbacks
        );
        return true;
      };

      this.inner.load(context, config, {
        onSuccess: (response, stats, ctx, networkDetails) => {
          const { response: cleanedResponse, strippedBytes } = stripResponseArrayBuffer(response);
          options.onDirectSuccess?.(strippedBytes);
          callbacks.onSuccess(cleanedResponse, stats, ctx, networkDetails);
        },
        onError: (error, ctx, networkDetails, stats) => {
          if (fallbackToProxy()) {
            return;
          }
          callbacks.onError(error, ctx, networkDetails, stats);
        },
        onTimeout: (stats, ctx, networkDetails) => {
          if (fallbackToProxy()) {
            return;
          }
          callbacks.onTimeout(stats, ctx, networkDetails);
        },
        onAbort: callbacks.onAbort,
        onProgress: callbacks.onProgress,
      });
    }
  };
}
