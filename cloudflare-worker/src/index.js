const WORKER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isDisguisedImageHeader(bytes) {
  if (bytes.byteLength < 8) return false;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true;
  return false;
}

function stripDisguisedTsHeader(bytes) {
  if (bytes.byteLength === 0 || bytes[0] === 0x47) {
    return { data: bytes, strippedBytes: 0 };
  }
  if (!isDisguisedImageHeader(bytes)) {
    return { data: bytes, strippedBytes: 0 };
  }
  const maxScan = Math.min(8192, bytes.byteLength - 376);
  for (let i = 1; i < maxScan; i += 1) {
    if (bytes[i] === 0x47 && bytes[i + 188] === 0x47 && bytes[i + 376] === 0x47) {
      return { data: bytes.subarray(i), strippedBytes: i };
    }
  }
  return { data: bytes, strippedBytes: 0 };
}

function isBlockedHostname(hostname) {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
    ) {
      return true;
    }
  }
  return false;
}

function validateTargetUrl(rawTarget) {
  if (!rawTarget) {
    return { error: 'Missing url parameter', status: 400 };
  }
  let parsedTarget;
  try {
    parsedTarget = new URL(rawTarget);
  } catch {
    return { error: 'Invalid url parameter', status: 400 };
  }
  if (
    (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') ||
    isBlockedHostname(parsedTarget.hostname)
  ) {
    return { error: 'Blocked target URL', status: 403 };
  }
  return { parsedTarget };
}

function resolveHlsUrl(baseUrl, target) {
  try {
    return new URL(target.trim(), baseUrl).toString();
  } catch {
    return target.trim();
  }
}

function getSegmentOriginPrefix(urlStr) {
  try {
    const u = new URL(urlStr);
    const parts = u.pathname.split('/').filter(Boolean);
    const prefix = parts.slice(0, Math.max(1, parts.length - 1)).join('/');
    return `${u.hostname}/${prefix}`;
  } catch {
    return 'unknown';
  }
}

function analyzeBlock(blockLines, finalUrl) {
  const prefixes = [];
  let segCount = 0;
  for (const raw of blockLines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    segCount += 1;
    prefixes.push(getSegmentOriginPrefix(resolveHlsUrl(finalUrl, trimmed)));
  }
  return { lines: blockLines, prefixes, segCount };
}

function filterAdDiscontinuities(lines, finalUrl) {
  if (!lines.some((l) => l.trim() === '#EXT-X-DISCONTINUITY')) return lines;
  const headerLines = [];
  const blocks = [];
  let currentBlock = [];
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
      if (currentBlock.length > 0) blocks.push(analyzeBlock(currentBlock, finalUrl));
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
  if (currentBlock.length > 0) blocks.push(analyzeBlock(currentBlock, finalUrl));
  if (blocks.length <= 1) return lines;

  const prefixCounts = new Map();
  for (const b of blocks) {
    for (const p of b.prefixes) prefixCounts.set(p, (prefixCounts.get(p) || 0) + 1);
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

  const keptBlocks = blocks.filter((b) => {
    if (b.segCount === 0 || b.prefixes.includes(dominantPrefix)) return true;
    return !(b.segCount <= 15 && b.segCount < maxCount);
  });
  if (keptBlocks.length === blocks.length) return lines;

  const rebuilt = [...headerLines];
  keptBlocks.forEach((b, idx) => {
    if (idx > 0) rebuilt.push('#EXT-X-DISCONTINUITY');
    rebuilt.push(...b.lines);
  });
  if (lines.some((l) => l.trim() === '#EXT-X-ENDLIST')) rebuilt.push('#EXT-X-ENDLIST');
  return rebuilt;
}

function buildManifestProxyUrl(absUrl, options) {
  return `${options.proxyBase}?url=${encodeURIComponent(absUrl)}&stripAds=${
    options.stripAds ? '1' : '0'
  }&proxySegments=${options.proxySegments ? '1' : '0'}`;
}

function rewriteM3u8Manifest(manifestText, finalUrl, options) {
  let lines = manifestText.replace(/\r\n/g, '\n').split('\n');
  const isMaster = lines.some((l) => l.trim().startsWith('#EXT-X-STREAM-INF:'));
  if (!isMaster && options.stripAds) {
    lines = filterAdDiscontinuities(lines, finalUrl);
  }

  let expectVariantUri = false;
  return lines
    .map((rawLine) => {
      const line = rawLine.trim();
      if (!line) return rawLine;
      if (line.startsWith('#EXT-X-STREAM-INF:')) {
        expectVariantUri = true;
        return rawLine;
      }
      if (line.startsWith('#EXT-X-KEY:') || line.startsWith('#EXT-X-MAP:')) {
        if (!line.includes('URI="')) return rawLine;
        return rawLine.replace(/URI="([^"]+)"/g, (_, u) => {
          const abs = resolveHlsUrl(finalUrl, u);
          return options.proxySegments
            ? `URI="${options.segmentProxyBase}?url=${encodeURIComponent(abs)}"`
            : `URI="${abs}"`;
        });
      }
      if (line.startsWith('#EXT-X-MEDIA:')) {
        if (!line.includes('URI="')) return rawLine;
        return rawLine.replace(/URI="([^"]+)"/g, (_, rawUri) => {
          return `URI="${buildManifestProxyUrl(resolveHlsUrl(finalUrl, rawUri), options)}"`;
        });
      }
      if (line.startsWith('#')) return rawLine;

      const absUrl = resolveHlsUrl(finalUrl, line);
      if (expectVariantUri || line.toLowerCase().includes('.m3u8')) {
        expectVariantUri = false;
        return buildManifestProxyUrl(absUrl, options);
      }
      return options.proxySegments
        ? `${options.segmentProxyBase}?url=${encodeURIComponent(absUrl)}`
        : absUrl;
    })
    .join('\n');
}

const TIMING_LINE_RE =
  /^(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}(.*)$/;

function parseVttTimestampToMs(ts) {
  const parts = ts.trim().replace(',', '.').split(':');
  if (parts.length < 2 || parts.length > 3) return 0;
  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  if (parts.length === 3) {
    hours = Number(parts[0]) || 0;
    minutes = Number(parts[1]) || 0;
    seconds = Number(parts[2]) || 0;
  } else {
    minutes = Number(parts[0]) || 0;
    seconds = Number(parts[1]) || 0;
  }
  return Math.max(0, Math.round((hours * 3600 + minutes * 60 + seconds) * 1000));
}

function formatMsToVttTimestamp(ms) {
  const clamped = Math.max(0, Math.round(ms));
  const hours = Math.floor(clamped / 3600000);
  const minutes = Math.floor((clamped % 3600000) / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const millis = clamped % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function srtToVtt(rawText) {
  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!normalized) return 'WEBVTT\n\n';
  if (/^WEBVTT\b/i.test(normalized)) return normalized + '\n';

  const lines = normalized.split('\n');
  const out = ['WEBVTT', ''];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (/^\d+$/.test(trimmed) && i + 1 < lines.length && TIMING_LINE_RE.test(lines[i + 1].trim())) {
      continue;
    }
    if (TIMING_LINE_RE.test(trimmed)) {
      out.push(
        trimmed.replace(
          /^((?:\d{1,2}:)?\d{1,2}:\d{2})[.,](\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2})[.,](\d{1,3})(.*)$/,
          (_, sMain, sMs, eMain, eMs, rest) => {
            const start = formatMsToVttTimestamp(parseVttTimestampToMs(`${sMain}.${sMs.padEnd(3, '0')}`));
            const end = formatMsToVttTimestamp(parseVttTimestampToMs(`${eMain}.${eMs.padEnd(3, '0')}`));
            return `${start} --> ${end}${rest}`;
          }
        )
      );
      continue;
    }
    out.push(line.replace(/\{\\[^}]*\}/g, ''));
  }
  return out.join('\n') + '\n';
}

function resolveCorsOrigin(request, env) {
  const configured = (env?.ALLOWED_ORIGINS || '').trim();
  if (!configured || configured === '*') return '*';
  const reqOrigin = request.headers.get('Origin') || '';
  const allowList = configured
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqOrigin && allowList.includes(reqOrigin)) {
    return reqOrigin;
  }
  return allowList[0] || '*';
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
  };
}

export default {
  async fetch(request, env) {
    const corsOrigin = resolveCorsOrigin(request, env);
    const baseCors = corsHeaders(corsOrigin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: baseCors });
    }

    if (request.method !== 'GET') {
      return Response.json({ error: 'Method not allowed' }, { status: 405, headers: baseCors });
    }

    const reqUrl = new URL(request.url);
    if (reqUrl.pathname === '/health') {
      return Response.json(
        {
          ok: true,
          service: 'phimgop-segment-worker',
          routes: ['/health', '/segment', '/hls', '/subtitle'],
        },
        { status: 200, headers: baseCors }
      );
    }

    const isSegmentRoute = reqUrl.pathname === '/segment' || reqUrl.pathname === '/';
    const isHlsRoute = reqUrl.pathname === '/hls';
    const isSubtitleRoute = reqUrl.pathname === '/subtitle';
    if (!isSegmentRoute && !isHlsRoute && !isSubtitleRoute) {
      return Response.json({ error: 'Not found' }, { status: 404, headers: baseCors });
    }

    const check = validateTargetUrl(reqUrl.searchParams.get('url'));
    if (check.error || !check.parsedTarget) {
      return Response.json({ error: check.error }, { status: check.status, headers: baseCors });
    }
    const { parsedTarget } = check;

    if (isHlsRoute) {
      const stripAds = reqUrl.searchParams.get('stripAds') !== '0';
      const proxySegments = reqUrl.searchParams.get('proxySegments') !== '0';
      try {
        const upstream = await fetch(parsedTarget.toString(), {
          headers: {
            Referer: `${parsedTarget.origin}/`,
            Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, text/plain, */*',
            'User-Agent': WORKER_USER_AGENT,
          },
          redirect: 'follow',
        });
        if (!upstream.ok) {
          return Response.json(
            { error: `Upstream HTTP ${upstream.status}` },
            { status: upstream.status, headers: baseCors }
          );
        }
        const manifestText = await upstream.text();
        const finalUrl = upstream.url || parsedTarget.toString();
        const rewritten = rewriteM3u8Manifest(manifestText, finalUrl, {
          proxyBase: `${reqUrl.origin}/hls`,
          segmentProxyBase: `${reqUrl.origin}/segment`,
          proxySegments,
          stripAds,
        });
        return new Response(rewritten, {
          status: 200,
          headers: {
            ...baseCors,
            'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : 'HLS proxy error' },
          { status: 502, headers: baseCors }
        );
      }
    }

    if (isSubtitleRoute) {
      try {
        const upstream = await fetch(parsedTarget.toString(), {
          headers: {
            Referer: `${parsedTarget.origin}/`,
            'User-Agent': WORKER_USER_AGENT,
          },
          redirect: 'follow',
        });
        if (!upstream.ok) {
          return Response.json(
            { error: `Subtitle HTTP ${upstream.status}` },
            { status: upstream.status, headers: baseCors }
          );
        }
        const vttText = srtToVtt(await upstream.text());
        return new Response(vttText, {
          status: 200,
          headers: {
            ...baseCors,
            'Content-Type': 'text/vtt; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
          },
        });
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : 'Subtitle proxy error' },
          { status: 502, headers: baseCors }
        );
      }
    }

    try {
      const upstream = await fetch(parsedTarget.toString(), {
        headers: {
          Referer: `${parsedTarget.origin}/`,
          'User-Agent': WORKER_USER_AGENT,
        },
        redirect: 'follow',
      });

      if (!upstream.ok) {
        return Response.json(
          { error: `Upstream HTTP ${upstream.status}` },
          { status: upstream.status, headers: baseCors }
        );
      }

      const rawBuf = new Uint8Array(await upstream.arrayBuffer());
      const { data: cleanBytes, strippedBytes } = stripDisguisedTsHeader(rawBuf);
      const upstreamCt = upstream.headers.get('content-type') || 'video/mp2t';
      const contentType =
        strippedBytes > 0 || upstreamCt.startsWith('image/') ? 'video/mp2t' : upstreamCt;

      return new Response(cleanBytes, {
        status: 200,
        headers: {
          ...baseCors,
          'Content-Type': contentType,
          'Content-Length': String(cleanBytes.byteLength),
          'Cache-Control': 'public, max-age=3600',
        },
      });
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : 'Segment proxy error' },
        { status: 502, headers: baseCors }
      );
    }
  },
};