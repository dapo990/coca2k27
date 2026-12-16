import { apiCache } from './cache';
import { fetchWithRetry } from './http';
import { assertSafeExternalUrl } from './security';

export interface ResolvedSubtitle {
  name: string;
  url: string;
  lang: string;
}

export interface ResolvedStreamResult {
  m3u8Url: string | null;
  subtitles: ResolvedSubtitle[];
  title?: string;
}

export function parseVsmovEmbedHtml(html: string, embedUrl: string): ResolvedStreamResult {
  let origin = '';
  let pathUuid: string | null = null;
  try {
    const u = new URL(embedUrl);
    origin = u.origin;
    const m = /\/video\/([0-9a-f-]{16,})/i.exec(u.pathname);
    if (m) pathUuid = m[1];
  } catch {
    return { m3u8Url: null, subtitles: [] };
  }

  let m3u8Url: string | null = null;
  const enableSigned = /enableSignedUrl\s*:\s*true/i.test(html);
  const signedMatch = /signedMasterUrl\s*:\s*["']([^"']+)["']/i.exec(html);
  if (enableSigned && signedMatch?.[1]) {
    try {
      m3u8Url = new URL(signedMatch[1], origin).toString();
    } catch {
      m3u8Url = null;
    }
  }

  if (!m3u8Url) {
    const hashMatch = /videoHash\s*=\s*["']([^"']+)["']/i.exec(html);
    const hash = hashMatch?.[1] || pathUuid;
    if (hash && /playerSource|master\.m3u8/i.test(html)) {
      m3u8Url = `${origin}/stream/${hash}/master.m3u8`;
    }
  }

  const subtitles: ResolvedSubtitle[] = [];
  const subArrayMatch = /subtitles\s*:\s*(\[[\s\S]*?\])\s*,\s*(?:audios|thumb|linkVast)/i.exec(html);
  if (subArrayMatch?.[1]) {
    try {
      const parsed = JSON.parse(subArrayMatch[1]) as {
        name?: string;
        url?: string;
        code?: string;
      }[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item?.url) continue;
          try {
            const absUrl = new URL(item.url, origin).toString();
            subtitles.push({
              name: String(item.name || item.code || 'Phụ đề'),
              url: absUrl,
              lang: String(item.code || 'vie'),
            });
          } catch {
            // Skip malformed subtitle URL
          }
        }
      }
    } catch {
      // Ignore unparseable subtitles literal
    }
  }

  const titleMatch =
    /<title>([^<]+)<\/title>/i.exec(html) ||
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html);
  const title = titleMatch?.[1]?.replace(/\s+/g, ' ').trim() || undefined;

  return { m3u8Url, subtitles, title };
}

export async function resolveEmbedToHls(
  embedUrl: string,
  timeoutMs = 8000
): Promise<ResolvedStreamResult> {
  const parsed = assertSafeExternalUrl(embedUrl);
  const cacheKey = `resolve-stream:${parsed.toString()}`;
  const cached = apiCache.get<ResolvedStreamResult>(cacheKey);
  if (cached) return cached;

  const isVsmov = parsed.hostname.includes('streamvsmov') || parsed.hostname.includes('vsmov');
  const referer = isVsmov ? 'https://vsmov.com/' : `${parsed.origin}/`;

  const response = await fetchWithRetry(parsed.toString(), {
    timeoutMs,
    headers: {
      Referer: referer,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });

  if (!response.ok) {
    return { m3u8Url: null, subtitles: [] };
  }

  const html = await response.text();
  const result = parseVsmovEmbedHtml(html, parsed.toString());
  if (result.m3u8Url) {
    apiCache.set(cacheKey, result, 600_000);
  }
  return result;
}
