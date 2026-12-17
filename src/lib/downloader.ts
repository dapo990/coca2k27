import { Transmuxer } from 'mux.js/lib/mp4/transmuxer';
import { parseVariantPlaylist, type HlsSegment } from './hls';
import { normalizeWorkerHlsBase, normalizeWorkerSegmentBase } from './hlsTransport';
import { stripDisguisedTsHeader } from './tsStrip';

export interface DownloadProgress {
  phase: 'playlist' | 'downloading' | 'remuxing' | 'done';
  completed: number;
  total: number;
  bytes: number;
  speedBps: number;
  etaSec: number;
}

export interface DownloadEpisodeOptions {
  m3u8Url: string;
  fileNameBase: string;
  stripAds?: boolean;
  segmentProxyUrl?: string;
  signal?: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
}

function sanitizeFilename(input: string): string {
  return input
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

async function fetchManifestText(
  url: string,
  stripAds: boolean,
  signal?: AbortSignal,
  workerHlsBase?: string | null
): Promise<{ text: string; finalUrl: string }> {
  const qs = `url=${encodeURIComponent(url)}&stripAds=${stripAds ? '1' : '0'}&proxySegments=0`;
  if (workerHlsBase) {
    try {
      const workerRes = await fetch(`${workerHlsBase}?${qs}`, { signal });
      if (workerRes.ok) {
        return { text: await workerRes.text(), finalUrl: url };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }
  }

  // Fall back to Vercel HLS proxy so ad-discontinuity filtering and CORS stay reliable
  const proxyUrl = `/api/proxy/hls?${qs}`;
  const res = await fetch(proxyUrl, { signal });
  if (!res.ok) {
    throw new Error(`Không tải được danh sách phát (${res.status})`);
  }
  const text = await res.text();
  return { text, finalUrl: url };
}

async function fetchBinaryWithProxyFallback(
  url: string,
  signal?: AbortSignal,
  segmentProxyBase = '/api/proxy/segment'
): Promise<ArrayBuffer> {
  // If URL is already routed via our local proxy or external Worker, fetch directly
  if (
    url.startsWith('/api/proxy/') ||
    (segmentProxyBase !== '/api/proxy/segment' && url.startsWith(segmentProxyBase))
  ) {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.arrayBuffer();
  }

  try {
    const direct = await fetch(url, { signal });
    if (direct.ok) {
      const rawBuf = await direct.arrayBuffer();
      const { data: cleanBytes, strippedBytes } = stripDisguisedTsHeader(
        new Uint8Array(rawBuf)
      );
      if (strippedBytes > 0) {
        return cleanBytes.buffer.slice(
          cleanBytes.byteOffset,
          cleanBytes.byteOffset + cleanBytes.byteLength
        ) as ArrayBuffer;
      }
      return rawBuf;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  const proxied = await fetch(`${segmentProxyBase}?url=${encodeURIComponent(url)}`, {
    signal,
  });
  if (!proxied.ok) {
    throw new Error(`Lỗi tải phân đoạn (${proxied.status})`);
  }
  return proxied.arrayBuffer();
}

function hexToIvBytes(hex: string | undefined, seqIndex: number): Uint8Array {
  const iv = new Uint8Array(16);
  if (hex) {
    const padded = hex.padStart(32, '0').slice(-32);
    for (let i = 0; i < 16; i++) {
      iv[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
    }
    return iv;
  }
  const view = new DataView(iv.buffer);
  view.setUint32(12, seqIndex);
  return iv;
}

async function decryptSegmentIfNeeded(
  buffer: ArrayBuffer,
  segment: HlsSegment,
  seqIndex: number,
  keyCache: Map<string, CryptoKey>,
  signal?: AbortSignal,
  segmentProxyBase = '/api/proxy/segment'
): Promise<Uint8Array> {
  if (!segment.key || segment.key.method !== 'AES-128' || !segment.key.uri) {
    return new Uint8Array(buffer);
  }

  let cryptoKey = keyCache.get(segment.key.uri);
  if (!cryptoKey) {
    const keyBuf = await fetchBinaryWithProxyFallback(
      segment.key.uri,
      signal,
      segmentProxyBase
    );
    cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyBuf,
      { name: 'AES-CBC' },
      false,
      ['decrypt']
    );
    keyCache.set(segment.key.uri, cryptoKey);
  }

  const iv = hexToIvBytes(segment.key.iv, seqIndex);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-CBC', iv: iv as BufferSource },
    cryptoKey,
    buffer
  );
  return new Uint8Array(decrypted);
}

function transmuxTsToMp4(chunks: Uint8Array[]): Uint8Array | null {
  try {
    const transmuxer = new Transmuxer({ keepOriginalTimestamps: false, remux: true });
    const parts: Uint8Array[] = [];
    let initAdded = false;

    transmuxer.on('data', (segment) => {
      if (!initAdded && segment.initSegment?.byteLength) {
        parts.push(new Uint8Array(segment.initSegment));
        initAdded = true;
      }
      if (segment.data?.byteLength) {
        parts.push(new Uint8Array(segment.data));
      }
    });

    for (const chunk of chunks) {
      transmuxer.push(chunk);
    }
    transmuxer.flush();

    const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
    if (totalLen === 0) return null;

    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const p of parts) {
      merged.set(p, offset);
      offset += p.byteLength;
    }
    return merged;
  } catch {
    return null;
  }
}

export async function downloadHlsEpisode(options: DownloadEpisodeOptions): Promise<{
  fileName: string;
  byteLength: number;
  format: 'mp4' | 'ts';
}> {
  const {
    m3u8Url,
    fileNameBase,
    stripAds = true,
    segmentProxyUrl,
    signal,
    onProgress,
  } = options;
  const segmentProxyBase = normalizeWorkerSegmentBase(segmentProxyUrl) || '/api/proxy/segment';
  const workerHlsBase = normalizeWorkerHlsBase(segmentProxyUrl);

  onProgress?.({
    phase: 'playlist',
    completed: 0,
    total: 0,
    bytes: 0,
    speedBps: 0,
    etaSec: 0,
  });

  const master = await fetchManifestText(m3u8Url, stripAds, signal, workerHlsBase);
  let parsed = parseVariantPlaylist(master.text, master.finalUrl);

  if (parsed.isMaster && parsed.variants.length > 0) {
    const bestVariant = parsed.variants[0];
    // Extract raw target URL if proxied by Worker /hls or /api/proxy/hls
    let variantTarget = bestVariant.url;
    if (
      variantTarget.includes('/api/proxy/hls?') ||
      (workerHlsBase && variantTarget.startsWith(`${workerHlsBase}?`))
    ) {
      const u = new URL(variantTarget, window.location.origin);
      variantTarget = u.searchParams.get('url') || variantTarget;
    }
    const variantManifest = await fetchManifestText(
      variantTarget,
      stripAds,
      signal,
      workerHlsBase
    );
    parsed = parseVariantPlaylist(variantManifest.text, variantTarget);
  }

  const segments = parsed.segments;
  if (segments.length === 0) {
    throw new Error('Không tìm thấy phân đoạn video (.ts) nào trong luồng phát');
  }

  const results: Uint8Array[] = new Array(segments.length);
  const keyCache = new Map<string, CryptoKey>();
  let completed = 0;
  let totalBytes = 0;
  const startedAt = Date.now();
  let nextIdx = 0;
  const concurrency = 6;

  async function worker() {
    while (nextIdx < segments.length) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy tải xuống', 'AbortError');
      }
      const idx = nextIdx++;
      const seg = segments[idx];
      let targetUrl = seg.url;
      if (targetUrl.includes('/api/proxy/segment?')) {
        const u = new URL(targetUrl, window.location.origin);
        targetUrl = u.searchParams.get('url') || targetUrl;
      }

      const rawBuf = await fetchBinaryWithProxyFallback(targetUrl, signal, segmentProxyBase);
      const plainBytes = await decryptSegmentIfNeeded(
        rawBuf,
        seg,
        idx,
        keyCache,
        signal,
        segmentProxyBase
      );
      results[idx] = plainBytes;

      completed++;
      totalBytes += plainBytes.byteLength;
      const elapsedSec = Math.max(0.2, (Date.now() - startedAt) / 1000);
      const speedBps = totalBytes / elapsedSec;
      const avgSegBytes = totalBytes / completed;
      const remainingBytes = (segments.length - completed) * avgSegBytes;
      const etaSec = speedBps > 0 ? Math.round(remainingBytes / speedBps) : 0;

      onProgress?.({
        phase: 'downloading',
        completed,
        total: segments.length,
        bytes: totalBytes,
        speedBps,
        etaSec,
      });
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, segments.length) }, () => worker())
  );

  onProgress?.({
    phase: 'remuxing',
    completed: segments.length,
    total: segments.length,
    bytes: totalBytes,
    speedBps: 0,
    etaSec: 0,
  });

  const safeBase = sanitizeFilename(fileNameBase) || 'phim-tap';
  const mp4Bytes = transmuxTsToMp4(results);
  let blob: Blob;
  let fileName: string;
  let format: 'mp4' | 'ts';
  let finalLength: number;

  if (mp4Bytes && mp4Bytes.byteLength > 0) {
    blob = new Blob([mp4Bytes as BlobPart], { type: 'video/mp4' });
    fileName = `${safeBase}.mp4`;
    format = 'mp4';
    finalLength = mp4Bytes.byteLength;
  } else {
    blob = new Blob(results as BlobPart[], { type: 'video/mp2t' });
    fileName = `${safeBase}.ts`;
    format = 'ts';
    finalLength = totalBytes;
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);

  onProgress?.({
    phase: 'done',
    completed: segments.length,
    total: segments.length,
    bytes: finalLength,
    speedBps: 0,
    etaSec: 0,
  });

  return { fileName, byteLength: finalLength, format };
}
