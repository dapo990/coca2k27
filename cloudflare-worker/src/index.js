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
        { ok: true, service: 'phimgop-segment-worker', tts: true },
        { status: 200, headers: baseCors }
      );
    }

    if (reqUrl.pathname === '/tts') {
      const q = (reqUrl.searchParams.get('q') || '').trim();
      const tl = reqUrl.searchParams.get('tl') === 'en' ? 'en' : 'vi';
      if (q.length < 1 || q.length > 220) {
        return Response.json(
          { error: 'q must be 1..220 characters' },
          { status: 400, headers: baseCors }
        );
      }

      const targetUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
        q
      )}&tl=${tl}&client=gtx`;

      try {
        const upstream = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0',
          },
        });
        if (!upstream.ok) {
          return Response.json(
            { error: `Google TTS HTTP ${upstream.status}` },
            { status: 502, headers: baseCors }
          );
        }
        const buf = await upstream.arrayBuffer();
        return new Response(buf, {
          status: 200,
          headers: {
            ...baseCors,
            'Content-Type': 'audio/mpeg',
            'Content-Length': String(buf.byteLength),
            'Cache-Control': 'public, max-age=86400',
          },
        });
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : 'TTS proxy error' },
          { status: 502, headers: baseCors }
        );
      }
    }

    if (reqUrl.pathname !== '/segment' && reqUrl.pathname !== '/') {
      return Response.json({ error: 'Not found' }, { status: 404, headers: baseCors });
    }

    const rawTarget = reqUrl.searchParams.get('url');
    if (!rawTarget) {
      return Response.json({ error: 'Missing url parameter' }, { status: 400, headers: baseCors });
    }

    let parsedTarget;
    try {
      parsedTarget = new URL(rawTarget);
    } catch {
      return Response.json({ error: 'Invalid url parameter' }, { status: 400, headers: baseCors });
    }

    if (
      (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') ||
      isBlockedHostname(parsedTarget.hostname)
    ) {
      return Response.json({ error: 'Blocked target URL' }, { status: 403, headers: baseCors });
    }

    try {
      const upstream = await fetch(parsedTarget.toString(), {
        headers: {
          Referer: `${parsedTarget.origin}/`,
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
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
