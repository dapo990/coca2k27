export interface RewriteHlsOptions {
  proxyBase: string;
  segmentProxyBase: string;
  proxySegments: boolean;
  stripAds: boolean;
}

export interface HlsVariant {
  url: string;
  bandwidth: number;
  resolution?: string;
}

export interface HlsKeyInfo {
  method: string;
  uri?: string;
  iv?: string;
}

export interface HlsSegment {
  url: string;
  duration: number;
  key?: HlsKeyInfo;
}

export interface ParsedHlsPlaylist {
  isMaster: boolean;
  variants: HlsVariant[];
  segments: HlsSegment[];
}

export function resolveHlsUrl(baseUrl: string, target: string): string {
  try {
    return new URL(target.trim(), baseUrl).toString();
  } catch {
    return target.trim();
  }
}

function getSegmentOriginPrefix(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    const parts = u.pathname.split('/').filter(Boolean);
    const prefix = parts.slice(0, Math.max(1, parts.length - 1)).join('/');
    return `${u.hostname}/${prefix}`;
  } catch {
    return 'unknown';
  }
}

function filterAdDiscontinuities(lines: string[], finalUrl: string): string[] {
  const hasDiscontinuity = lines.some((l) => l.trim() === '#EXT-X-DISCONTINUITY');
  if (!hasDiscontinuity) return lines;

  // Split playlist body (after header tags before first EXTINF/DISCONTINUITY) into blocks
  const headerLines: string[] = [];
  const blocks: { lines: string[]; prefixes: string[]; segCount: number }[] = [];
  let currentBlock: string[] = [];
  let inBody = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!inBody) {
      if (
        line.startsWith('#EXTINF:') ||
        line === '#EXT-X-DISCONTINUITY' ||
        line.startsWith('#EXT-X-KEY:')
      ) {
        inBody = true;
      } else {
        headerLines.push(rawLine);
        continue;
      }
    }

    if (line === '#EXT-X-DISCONTINUITY') {
      if (currentBlock.length > 0) {
        blocks.push(analyzeBlock(currentBlock, finalUrl));
      }
      currentBlock = [];
    } else if (line === '#EXT-X-ENDLIST') {
      if (currentBlock.length > 0) {
        blocks.push(analyzeBlock(currentBlock, finalUrl));
        currentBlock = [];
      }
    } else {
      currentBlock.push(rawLine);
    }
  }

  if (currentBlock.length > 0) {
    blocks.push(analyzeBlock(currentBlock, finalUrl));
  }

  if (blocks.length <= 1) return lines;

  // Count segment frequency by origin/path prefix
  const prefixCounts = new Map<string, number>();
  for (const b of blocks) {
    for (const p of b.prefixes) {
      prefixCounts.set(p, (prefixCounts.get(p) || 0) + 1);
    }
  }

  let dominantPrefix = '';
  let maxCount = 0;
  for (const [p, count] of prefixCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominantPrefix = p;
    }
  }

  if (!dominantPrefix || maxCount < 3) return lines;

  // Only strip short minority blocks (<= 15 segments) whose segment prefix differs completely from dominant
  const keptBlocks = blocks.filter((b) => {
    if (b.segCount === 0) return true;
    const sharesDominant = b.prefixes.includes(dominantPrefix);
    if (sharesDominant) return true;
    if (b.segCount <= 15 && b.segCount < maxCount) {
      return false;
    }
    return true;
  });

  if (keptBlocks.length === blocks.length) return lines;

  const rebuilt: string[] = [...headerLines];
  keptBlocks.forEach((b, idx) => {
    if (idx > 0) rebuilt.push('#EXT-X-DISCONTINUITY');
    rebuilt.push(...b.lines);
  });
  if (lines.some((l) => l.trim() === '#EXT-X-ENDLIST')) {
    rebuilt.push('#EXT-X-ENDLIST');
  }
  return rebuilt;
}

function analyzeBlock(blockLines: string[], finalUrl: string) {
  const prefixes: string[] = [];
  let segCount = 0;
  for (const raw of blockLines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    segCount++;
    const resolved = resolveHlsUrl(finalUrl, trimmed);
    prefixes.push(getSegmentOriginPrefix(resolved));
  }
  return { lines: blockLines, prefixes, segCount };
}

function buildManifestProxyUrl(absUrl: string, options: RewriteHlsOptions): string {
  return `${options.proxyBase}?url=${encodeURIComponent(absUrl)}&stripAds=${
    options.stripAds ? '1' : '0'
  }&proxySegments=${options.proxySegments ? '1' : '0'}`;
}

function rewriteTagUri(
  line: string,
  finalUrl: string,
  proxyEndpoint: string
): string {
  return line.replace(/URI="([^"]+)"/g, (_, rawUri: string) => {
    const abs = resolveHlsUrl(finalUrl, rawUri);
    return `URI="${proxyEndpoint}?url=${encodeURIComponent(abs)}"`;
  });
}

export function rewriteM3u8Manifest(
  manifestText: string,
  finalUrl: string,
  options: RewriteHlsOptions
): string {
  let lines = manifestText.replace(/\r\n/g, '\n').split('\n');
  const isMaster = lines.some((l) => l.trim().startsWith('#EXT-X-STREAM-INF:'));

  if (!isMaster && options.stripAds) {
    lines = filterAdDiscontinuities(lines, finalUrl);
  }

  let expectVariantUri = false;
  const rewritten = lines.map((rawLine) => {
    const line = rawLine.trim();
    if (!line) return rawLine;

    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      expectVariantUri = true;
      return rawLine;
    }

    if (line.startsWith('#EXT-X-KEY:') || line.startsWith('#EXT-X-MAP:')) {
      if (!line.includes('URI="')) return rawLine;
      const targetEndpoint = options.proxySegments ? options.segmentProxyBase : '';
      if (!targetEndpoint) {
        return rawLine.replace(/URI="([^"]+)"/g, (_, u: string) => `URI="${resolveHlsUrl(finalUrl, u)}"`);
      }
      return rewriteTagUri(rawLine, finalUrl, targetEndpoint);
    }

    if (line.startsWith('#EXT-X-MEDIA:')) {
      if (!line.includes('URI="')) return rawLine;
      return rawLine.replace(/URI="([^"]+)"/g, (_, rawUri: string) => {
        const abs = resolveHlsUrl(finalUrl, rawUri);
        return `URI="${buildManifestProxyUrl(abs, options)}"`;
      });
    }

    if (line.startsWith('#')) {
      return rawLine;
    }

    const absUrl = resolveHlsUrl(finalUrl, line);
    if (expectVariantUri || line.toLowerCase().includes('.m3u8')) {
      expectVariantUri = false;
      return buildManifestProxyUrl(absUrl, options);
    }

    if (options.proxySegments) {
      return `${options.segmentProxyBase}?url=${encodeURIComponent(absUrl)}`;
    }
    return absUrl;
  });

  return rewritten.join('\n');
}

export function parseVariantPlaylist(manifestText: string, finalUrl: string): ParsedHlsPlaylist {
  const lines = manifestText.replace(/\r\n/g, '\n').split('\n');
  const variants: HlsVariant[] = [];
  const segments: HlsSegment[] = [];

  let pendingVariant: { bandwidth: number; resolution?: string } | null = null;
  let pendingDuration = 0;
  let currentKey: HlsKeyInfo | undefined;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const bwMatch = /BANDWIDTH=(\d+)/.exec(line);
      const resMatch = /RESOLUTION=([0-9x]+)/i.exec(line);
      pendingVariant = {
        bandwidth: bwMatch ? Number(bwMatch[1]) : 0,
        resolution: resMatch ? resMatch[1] : undefined,
      };
      continue;
    }

    if (line.startsWith('#EXT-X-KEY:')) {
      const methodMatch = /METHOD=([^,]+)/.exec(line);
      const uriMatch = /URI="([^"]+)"/.exec(line);
      const ivMatch = /IV=0x([0-9a-fA-F]+)/.exec(line);
      const method = methodMatch ? methodMatch[1].trim() : 'NONE';
      if (method === 'NONE') {
        currentKey = undefined;
      } else {
        currentKey = {
          method,
          uri: uriMatch ? resolveHlsUrl(finalUrl, uriMatch[1]) : undefined,
          iv: ivMatch ? ivMatch[1] : undefined,
        };
      }
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      const durStr = line.slice('#EXTINF:'.length).split(',')[0];
      pendingDuration = Number(durStr) || 0;
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    const absUrl = resolveHlsUrl(finalUrl, line);
    if (pendingVariant) {
      variants.push({
        url: absUrl,
        bandwidth: pendingVariant.bandwidth,
        resolution: pendingVariant.resolution,
      });
      pendingVariant = null;
    } else {
      segments.push({
        url: absUrl,
        duration: pendingDuration,
        key: currentKey ? { ...currentKey } : undefined,
      });
      pendingDuration = 0;
    }
  }

  return {
    isMaster: variants.length > 0,
    variants: variants.sort((a, b) => b.bandwidth - a.bandwidth),
    segments,
  };
}
