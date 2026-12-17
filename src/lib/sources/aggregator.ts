import { apiCache } from '@/lib/cache';
import {
  curateCollectionMovies,
  dedupeMoviesByKey,
  findHomeCollectionSection,
  sortHomeRowMovies,
} from '@/lib/homeDiscovery';
import { parseVariantPlaylist } from '@/lib/hls';
import { fetchWithRetry } from '@/lib/http';
import {
  parseQualityFromReleaseTitle,
  parseQualityFromResolution,
  parseQualityRank,
  scoreMovieSourceRef,
  sortSourceMatchesByBestQuality,
} from '@/lib/qualityRank';
import { assertSafeExternalUrl } from '@/lib/security';
import { resolveEmbedToHls } from '@/lib/streamResolver';
import type {
  CatalogFilters,
  MovieMetadata,
  MovieSummary,
  SourceConfig,
  SourceDetailMatch,
  SourceHealthResult,
  SourceStatus,
  UnifiedMovie,
  UnifiedMovieDetail,
} from '@/lib/types';
import {
  checkNguonCHealth,
  fetchNguonCCatalog,
  fetchNguonCDetail,
  searchNguonCMovies,
} from './adapters/nguoncAdapter';
import {
  checkOphimHealth,
  fetchOphimCatalog,
  fetchOphimDetail,
  searchOphimMovies,
} from './adapters/ophimAdapter';
import {
  checkVsmovHealth,
  fetchVsmovCatalog,
  fetchVsmovDetail,
  searchVsmovMovies,
} from './adapters/vsmovAdapter';

export function normalizeMatchKey(title: string): string {
  if (!title) return '';
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\b(vietsub|thuyet minh|long tieng|fhd|hd|4k|full|tap)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildCanonicalKey(item: {
  name: string;
  originName?: string;
  year?: number;
}): string {
  const normOrigin = normalizeMatchKey(item.originName || '');
  const normName = normalizeMatchKey(item.name);
  const titleKey = normOrigin.length >= 3 ? normOrigin : normName;
  const yearPart = item.year ? String(item.year) : 'unknown';
  return `${titleKey}::${yearPart}`;
}

export function mergeUnifiedMovies(
  perSourceLists: { source: SourceConfig; items: MovieSummary[] }[],
  mergeDuplicates = true
): UnifiedMovie[] {
  const ordered = [...perSourceLists].sort((a, b) => a.source.priority - b.source.priority);
  const priorityMap = new Map(ordered.map(({ source }) => [source.id, source.priority]));

  if (!mergeDuplicates) {
    const flat: UnifiedMovie[] = [];
    for (const { source, items } of ordered) {
      for (const item of items) {
        flat.push({
          canonicalKey: `${source.id}:${item.slug}`,
          primarySourceId: source.id,
          primarySlug: item.slug,
          name: item.name,
          originName: item.originName,
          year: item.year,
          posterUrl: item.posterUrl,
          thumbUrl: item.thumbUrl,
          quality: item.quality,
          lang: item.lang,
          episodeCurrent: item.episodeCurrent,
          time: item.time,
          type: item.type,
          imdbId: item.imdbId,
          imdbScore: item.imdbScore,
          imdbVotes: item.imdbVotes,
          tmdbScore: item.tmdbScore,
          sources: [
            {
              sourceId: source.id,
              sourceName: source.name,
              slug: item.slug,
              supportsHls: source.supportsHls,
              episodeCurrent: item.episodeCurrent,
              quality: item.quality,
              lang: item.lang,
            },
          ],
        });
      }
    }
    return flat;
  }

  const map = new Map<string, UnifiedMovie>();
  const keyAliases = new Map<string, string>();

  for (const { source, items } of ordered) {
    for (const item of items) {
      const originKey = normalizeMatchKey(item.originName);
      const nameKey = normalizeMatchKey(item.name);
      const yearStr = item.year ? String(item.year) : 'unknown';
      const primaryKey = buildCanonicalKey(item);
      const fallbackNameKey = `${nameKey}::${yearStr}`;

      const existingKey =
        (map.has(primaryKey) && primaryKey) ||
        keyAliases.get(primaryKey) ||
        keyAliases.get(fallbackNameKey);

      const sourceRef = {
        sourceId: source.id,
        sourceName: source.name,
        slug: item.slug,
        supportsHls: source.supportsHls,
        episodeCurrent: item.episodeCurrent,
        quality: item.quality,
        lang: item.lang,
      };

      if (existingKey && map.has(existingKey)) {
        const existing = map.get(existingKey)!;
        if (!existing.type && item.type) existing.type = item.type;
        if (!existing.episodeCurrent && item.episodeCurrent) {
          existing.episodeCurrent = item.episodeCurrent;
        }
        if (!existing.time && item.time) existing.time = item.time;
        if (!existing.imdbId && item.imdbId) existing.imdbId = item.imdbId;
        if (!existing.imdbScore && item.imdbScore) {
          existing.imdbScore = item.imdbScore;
          if (!existing.imdbVotes && item.imdbVotes) existing.imdbVotes = item.imdbVotes;
        } else if (!existing.imdbVotes && item.imdbVotes) {
          existing.imdbVotes = item.imdbVotes;
        }
        if (!existing.tmdbScore && item.tmdbScore) existing.tmdbScore = item.tmdbScore;
        if (!existing.sources.some((s) => s.sourceId === source.id)) {
          existing.sources.push(sourceRef);
          if (!existing.posterUrl && item.posterUrl) existing.posterUrl = item.posterUrl;
          if (!existing.thumbUrl && item.thumbUrl) existing.thumbUrl = item.thumbUrl;
          if (
            item.quality &&
            (!existing.quality ||
              parseQualityRank(item.quality) > parseQualityRank(existing.quality))
          ) {
            existing.quality = item.quality;
          }

          // Prefer best-ranked quality & HLS-capable source as primary
          const currentPrimary = existing.sources.find(
            (s) => s.sourceId === existing.primarySourceId
          );
          if (
            currentPrimary &&
            scoreMovieSourceRef(sourceRef, source.priority) >
              scoreMovieSourceRef(
                currentPrimary,
                priorityMap.get(currentPrimary.sourceId)
              )
          ) {
            existing.primarySourceId = source.id;
            existing.primarySlug = item.slug;
          }
          existing.sources.sort(
            (a, b) =>
              scoreMovieSourceRef(b, priorityMap.get(b.sourceId)) -
              scoreMovieSourceRef(a, priorityMap.get(a.sourceId))
          );
        }
      } else {
        map.set(primaryKey, {
          canonicalKey: primaryKey,
          primarySourceId: source.id,
          primarySlug: item.slug,
          name: item.name,
          originName: item.originName,
          year: item.year,
          posterUrl: item.posterUrl,
          thumbUrl: item.thumbUrl,
          quality: item.quality,
          lang: item.lang,
          episodeCurrent: item.episodeCurrent,
          time: item.time,
          type: item.type,
          imdbId: item.imdbId,
          imdbScore: item.imdbScore,
          imdbVotes: item.imdbVotes,
          tmdbScore: item.tmdbScore,
          sources: [sourceRef],
        });
        keyAliases.set(primaryKey, primaryKey);
        if (nameKey.length >= 3) {
          keyAliases.set(fallbackNameKey, primaryKey);
        }
        if (originKey.length >= 3) {
          keyAliases.set(`${originKey}::${yearStr}`, primaryKey);
        }
      }
    }
  }

  return Array.from(map.values());
}

async function fetchCatalogFromAdapter(
  source: SourceConfig,
  category: string,
  page: number,
  filters?: CatalogFilters
) {
  if (source.adapter === 'nguonc-v1') {
    return fetchNguonCCatalog(source, category, page, filters);
  }
  if (source.adapter === 'vsmov-v1') {
    return fetchVsmovCatalog(source, category, page, filters);
  }
  return fetchOphimCatalog(source, category, page, filters);
}

async function searchFromAdapter(source: SourceConfig, keyword: string, page: number) {
  if (source.adapter === 'nguonc-v1') {
    return searchNguonCMovies(source, keyword, page);
  }
  if (source.adapter === 'vsmov-v1') {
    return searchVsmovMovies(source, keyword, page);
  }
  return searchOphimMovies(source, keyword, page);
}

async function fetchDetailFromAdapter(source: SourceConfig, slug: string) {
  if (source.adapter === 'nguonc-v1') {
    return fetchNguonCDetail(source, slug);
  }
  if (source.adapter === 'vsmov-v1') {
    return fetchVsmovDetail(source, slug);
  }
  return fetchOphimDetail(source, slug);
}

export async function checkSourceHealth(source: SourceConfig): Promise<SourceHealthResult> {
  if (source.adapter === 'nguonc-v1') {
    return checkNguonCHealth(source);
  }
  if (source.adapter === 'vsmov-v1') {
    return checkVsmovHealth(source);
  }
  return checkOphimHealth(source);
}

export async function fetchUnifiedCatalog(
  sources: SourceConfig[],
  category: string,
  page = 1,
  mergeDuplicates = true,
  filters?: CatalogFilters
): Promise<{
  items: UnifiedMovie[];
  sourceStatuses: SourceStatus[];
  page: number;
  hasMore: boolean;
}> {
  const active = [...sources]
    .filter((s) => s.enabled)
    .sort((a, b) => a.priority - b.priority);

  const filterKey = filters
    ? `${filters.genre || ''}:${filters.country || ''}:${filters.year || ''}:${filters.sortField || ''}:${filters.sortType || ''}`
    : '';
  const cacheKey = `catalog:${category}:${page}:${mergeDuplicates}:${filterKey}:${active
    .map((s) => `${s.id}@${s.baseUrl}`)
    .join(',')}`;
  const cached = apiCache.get<{
    items: UnifiedMovie[];
    sourceStatuses: SourceStatus[];
    page: number;
    hasMore: boolean;
  }>(cacheKey);
  if (cached) return cached;

  const settled = await Promise.allSettled(
    active.map(async (source) => {
      const started = Date.now();
      const res = await fetchCatalogFromAdapter(source, category, page, filters);
      return {
        source,
        items: res.items,
        hasMore: res.hasMore,
        latencyMs: Date.now() - started,
      };
    })
  );

  const perSourceLists: { source: SourceConfig; items: MovieSummary[] }[] = [];
  const sourceStatuses: SourceStatus[] = [];
  let hasMore = false;

  settled.forEach((result, idx) => {
    const source = active[idx];
    if (result.status === 'fulfilled') {
      perSourceLists.push({ source, items: result.value.items });
      hasMore = hasMore || result.value.hasMore;
      sourceStatuses.push({
        sourceId: source.id,
        sourceName: source.name,
        ok: true,
        count: result.value.items.length,
        latencyMs: result.value.latencyMs,
      });
    } else {
      sourceStatuses.push({
        sourceId: source.id,
        sourceName: source.name,
        ok: false,
        count: 0,
        latencyMs: 0,
        error: result.reason instanceof Error ? result.reason.message : 'Lỗi nguồn',
      });
    }
  });

  const payload = {
    items: mergeUnifiedMovies(perSourceLists, mergeDuplicates),
    sourceStatuses,
    page,
    hasMore,
  };
  apiCache.set(cacheKey, payload, 120_000);
  return payload;
}

export async function fetchCuratedCollectionCatalog(
  sources: SourceConfig[],
  collectionId: string,
  page = 1,
  mergeDuplicates = true,
  filters?: CatalogFilters
): Promise<{
  items: UnifiedMovie[];
  sourceStatuses: SourceStatus[];
  page: number;
  hasMore: boolean;
}> {
  const section = findHomeCollectionSection(collectionId);
  if (!section) {
    return { items: [], sourceStatuses: [], page, hasMore: false };
  }

  const active = [...sources]
    .filter((s) => s.enabled)
    .sort((a, b) => a.priority - b.priority);

  const filterKey = filters
    ? `${filters.genre || ''}:${filters.country || ''}:${filters.year || ''}:${filters.sortField || ''}:${filters.sortType || ''}`
    : '';
  const cacheKey = `collection:${section.id}:${page}:${mergeDuplicates}:${filterKey}:${active
    .map((s) => `${s.id}@${s.baseUrl}`)
    .join(',')}`;
  const cached = apiCache.get<{
    items: UnifiedMovie[];
    sourceStatuses: SourceStatus[];
    page: number;
    hasMore: boolean;
  }>(cacheKey);
  if (cached) return cached;

  const allKeywords = Array.from(
    new Set([...section.anchorKeywords, ...section.extraKeywords])
  );
  const perPage = 24;
  const searchResults = await Promise.allSettled(
    allKeywords.map((kw) => fetchUnifiedSearch(sources, kw, 1, mergeDuplicates))
  );

  const rawLists: UnifiedMovie[][] = [];
  const statusBySource = new Map<string, SourceStatus>();

  for (const res of searchResults) {
    if (res.status !== 'fulfilled') continue;
    rawLists.push(res.value.items);
    for (const st of res.value.sourceStatuses) {
      const prev = statusBySource.get(st.sourceId);
      if (!prev) {
        statusBySource.set(st.sourceId, { ...st });
      } else {
        prev.ok = prev.ok || st.ok;
        prev.count = Math.max(prev.count, st.count);
      }
    }
  }

  const merged = dedupeMoviesByKey(rawLists);
  let curated = curateCollectionMovies(section.collectionFilter, merged, () => 0.5);

  if (filters?.year) {
    curated = curated.filter((m) => m.year === filters.year);
  }
  if (filters?.sortField === 'year') {
    curated = sortHomeRowMovies(curated, 'year');
  } else if (filters?.sortField === '_id') {
    curated = sortHomeRowMovies(curated, 'name');
  } else {
    curated = sortHomeRowMovies(curated, 'imdb');
  }

  const start = (page - 1) * perPage;
  const pageItems = curated.slice(start, start + perPage);
  const hasMore = start + perPage < curated.length;

  const payload = {
    items: pageItems,
    sourceStatuses: Array.from(statusBySource.values()),
    page,
    hasMore,
  };
  apiCache.set(cacheKey, payload, 180_000);
  return payload;
}

export async function fetchUnifiedSearch(
  sources: SourceConfig[],
  keyword: string,
  page = 1,
  mergeDuplicates = true
): Promise<{
  items: UnifiedMovie[];
  sourceStatuses: SourceStatus[];
  page: number;
  hasMore: boolean;
}> {
  const cleanKw = keyword.trim();
  if (!cleanKw) {
    return { items: [], sourceStatuses: [], page, hasMore: false };
  }

  const active = [...sources]
    .filter((s) => s.enabled)
    .sort((a, b) => a.priority - b.priority);

  const cacheKey = `search:${cleanKw.toLowerCase()}:${page}:${mergeDuplicates}:${active
    .map((s) => `${s.id}@${s.baseUrl}`)
    .join(',')}`;
  const cached = apiCache.get<{
    items: UnifiedMovie[];
    sourceStatuses: SourceStatus[];
    page: number;
    hasMore: boolean;
  }>(cacheKey);
  if (cached) return cached;

  const settled = await Promise.allSettled(
    active.map(async (source) => {
      const started = Date.now();
      const res = await searchFromAdapter(source, cleanKw, page);
      return {
        source,
        items: res.items,
        hasMore: res.hasMore,
        latencyMs: Date.now() - started,
      };
    })
  );

  const perSourceLists: { source: SourceConfig; items: MovieSummary[] }[] = [];
  const sourceStatuses: SourceStatus[] = [];
  let hasMore = false;

  settled.forEach((result, idx) => {
    const source = active[idx];
    if (result.status === 'fulfilled') {
      perSourceLists.push({ source, items: result.value.items });
      hasMore = hasMore || result.value.hasMore;
      sourceStatuses.push({
        sourceId: source.id,
        sourceName: source.name,
        ok: true,
        count: result.value.items.length,
        latencyMs: result.value.latencyMs,
      });
    } else {
      sourceStatuses.push({
        sourceId: source.id,
        sourceName: source.name,
        ok: false,
        count: 0,
        latencyMs: 0,
        error: result.reason instanceof Error ? result.reason.message : 'Lỗi tìm kiếm',
      });
    }
  });

  const payload = {
    items: mergeUnifiedMovies(perSourceLists, mergeDuplicates),
    sourceStatuses,
    page,
    hasMore,
  };
  apiCache.set(cacheKey, payload, 90_000);
  return payload;
}

function findBestCandidate(
  candidates: MovieSummary[],
  targetName: string,
  targetOrigin: string,
  targetYear?: number
): MovieSummary | undefined {
  const normTargetName = normalizeMatchKey(targetName);
  const normTargetOrigin = normalizeMatchKey(targetOrigin);

  let best: { item: MovieSummary; score: number } | undefined;

  for (const cand of candidates) {
    const cName = normalizeMatchKey(cand.name);
    const cOrigin = normalizeMatchKey(cand.originName);
    let score = 0;

    if (normTargetOrigin && cOrigin && cOrigin === normTargetOrigin) score += 10;
    else if (normTargetName && cName && cName === normTargetName) score += 9;
    else if (normTargetOrigin && cName && cName === normTargetOrigin) score += 7;
    else if (normTargetName && cOrigin && cOrigin === normTargetName) score += 7;

    if (score === 0) continue;

    if (targetYear && cand.year) {
      const diff = Math.abs(targetYear - cand.year);
      if (diff === 0) score += 3;
      else if (diff === 1) score += 1;
      else score -= 4;
    }

    if (score >= 8 && (!best || score > best.score)) {
      best = { item: cand, score };
    }
  }

  return best?.item;
}

async function probeM3u8Playlist(
  m3u8Url: string
): Promise<{ quality?: string; bitrateKbps?: number }> {
  const cacheKey = `probe-m3u8:${m3u8Url}`;
  const cached = apiCache.get<{ quality?: string; bitrateKbps?: number }>(cacheKey);
  if (cached) return cached;

  const safeUrl = assertSafeExternalUrl(m3u8Url);
  const res = await fetchWithRetry(safeUrl.toString(), {
    timeoutMs: 2500,
    headers: {
      Referer: `${safeUrl.origin}/`,
    },
  });
  if (!res.ok) return {};

  const text = await res.text();
  const parsed = parseVariantPlaylist(text, safeUrl.toString());
  if (!parsed.isMaster || parsed.variants.length === 0) {
    apiCache.set(cacheKey, {}, 600_000);
    return {};
  }

  let best = parsed.variants[0];
  let bestPixels = 0;
  for (const v of parsed.variants) {
    const resMatch = /(\d+)\s*[x×]\s*(\d+)/i.exec(v.resolution || '');
    const pixels = resMatch ? Number(resMatch[1]) * Number(resMatch[2]) : 0;
    if (pixels > bestPixels || (pixels === bestPixels && v.bandwidth > best.bandwidth)) {
      best = v;
      bestPixels = pixels;
    }
  }

  const result = {
    quality: parseQualityFromResolution(best.resolution),
    bitrateKbps: best.bandwidth > 0 ? Math.round(best.bandwidth / 1000) : undefined,
  };
  apiCache.set(cacheKey, result, 600_000);
  return result;
}

async function probeMatchStreamQuality(match: SourceDetailMatch): Promise<void> {
  const ep = match.servers[0]?.episodes[0];
  if (!ep) return;

  try {
    if (ep.linkM3u8) {
      const probed = await probeM3u8Playlist(ep.linkM3u8);
      if (probed.quality) match.quality = probed.quality;
      if (probed.bitrateKbps) match.bitrateKbps = probed.bitrateKbps;
      return;
    }

    if (ep.linkEmbed && (match.supportsHls || /vsmov/i.test(ep.linkEmbed))) {
      const resolved = await resolveEmbedToHls(ep.linkEmbed, 3500);
      const fromTitle = parseQualityFromReleaseTitle(resolved.title);
      if (fromTitle) {
        match.quality = fromTitle;
      } else if (resolved.m3u8Url) {
        const probed = await probeM3u8Playlist(resolved.m3u8Url);
        if (probed.quality) match.quality = probed.quality;
        if (probed.bitrateKbps) match.bitrateKbps = probed.bitrateKbps;
      }
    }
  } catch {
    // Ignore probe errors; fallback cleanly to source metadata
  }
}

export async function fetchUnifiedDetail(
  sources: SourceConfig[],
  primarySourceId: string,
  primarySlug: string,
  hints?: {
    title?: string;
    originName?: string;
    year?: number;
    probeStreamQuality?: boolean;
  }
): Promise<UnifiedMovieDetail | null> {
  const active = [...sources]
    .filter((s) => s.enabled || s.id === primarySourceId)
    .sort((a, b) => a.priority - b.priority);

  const primarySource =
    active.find((s) => s.id === primarySourceId) ||
    sources.find((s) => s.id === primarySourceId) ||
    active[0];

  if (!primarySource) return null;

  const shouldProbe = hints?.probeStreamQuality !== false;
  const cacheKey = `detail:${primarySource.id}:${primarySlug}:${shouldProbe ? 'probed' : 'meta'}:${active
    .map((s) => `${s.id}@${s.baseUrl}`)
    .join(',')}`;
  const cached = apiCache.get<UnifiedMovieDetail>(cacheKey);
  if (cached) return cached;

  // 1. Fetch primary source detail
  const primaryStarted = Date.now();
  let primaryResult: { movie: MovieMetadata; servers: SourceDetailMatch['servers'] } | null = null;
  try {
    primaryResult = await fetchDetailFromAdapter(primarySource, primarySlug);
  } catch {
    primaryResult = null;
  }

  const targetName = primaryResult?.movie.name || hints?.title || '';
  const targetOrigin = primaryResult?.movie.originName || hints?.originName || '';
  const targetYear = primaryResult?.movie.year || hints?.year;

  // 2. Concurrently match remaining enabled sources
  const secondaryMetaList: MovieMetadata[] = [];
  const otherSources = active.filter((s) => s.id !== primarySource.id);
  const otherSettled = await Promise.allSettled(
    otherSources.map(async (src): Promise<SourceDetailMatch | null> => {
      const started = Date.now();
      try {
        // Direct slug lookup first
        const direct = await fetchDetailFromAdapter(src, primarySlug);
        if (direct && direct.servers.length > 0) {
          // Verify title similarity when slug coincides
          const dName = normalizeMatchKey(direct.movie.name);
          const dOrigin = normalizeMatchKey(direct.movie.originName);
          const tName = normalizeMatchKey(targetName);
          const tOrigin = normalizeMatchKey(targetOrigin);
          if (
            !targetName ||
            dName === tName ||
            (dOrigin && tOrigin && dOrigin === tOrigin)
          ) {
            secondaryMetaList.push(direct.movie);
            return {
              sourceId: src.id,
              sourceName: src.name,
              slug: direct.movie.slug,
              supportsHls: src.supportsHls,
              quality: direct.movie.quality,
              lang: direct.movie.lang,
              servers: direct.servers,
              latencyMs: Date.now() - started,
            };
          }
        }
      } catch {
        // Fallback to keyword search
      }

      const searchQuery = targetName || targetOrigin;
      if (!searchQuery) return null;

      try {
        const searchRes = await searchFromAdapter(src, searchQuery, 1);
        const best = findBestCandidate(
          searchRes.items,
          targetName,
          targetOrigin,
          targetYear
        );
        if (!best) return null;

        const matchedDetail = await fetchDetailFromAdapter(src, best.slug);
        if (!matchedDetail || matchedDetail.servers.length === 0) return null;

        secondaryMetaList.push(matchedDetail.movie);
        return {
          sourceId: src.id,
          sourceName: src.name,
          slug: matchedDetail.movie.slug,
          supportsHls: src.supportsHls,
          quality: matchedDetail.movie.quality,
          lang: matchedDetail.movie.lang,
          servers: matchedDetail.servers,
          latencyMs: Date.now() - started,
        };
      } catch {
        return null;
      }
    })
  );

  const matches: SourceDetailMatch[] = [];
  if (primaryResult) {
    matches.push({
      sourceId: primarySource.id,
      sourceName: primarySource.name,
      slug: primaryResult.movie.slug,
      supportsHls: primarySource.supportsHls,
      quality: primaryResult.movie.quality,
      lang: primaryResult.movie.lang,
      servers: primaryResult.servers,
      latencyMs: Date.now() - primaryStarted,
    });
  }

  for (const item of otherSettled) {
    if (item.status === 'fulfilled' && item.value) {
      matches.push(item.value);
    }
  }

  if (!primaryResult && matches.length === 0) {
    return null;
  }

  if (shouldProbe && matches.length > 0) {
    await Promise.allSettled(matches.map((m) => probeMatchStreamQuality(m)));
  }

  // Sort matches by best quality + HLS capability + priority
  const priorityMap = new Map(active.map((s) => [s.id, s.priority]));
  const sortedMatches = sortSourceMatchesByBestQuality(matches, priorityMap);

  const fallbackMeta: MovieMetadata = {
    ...(primaryResult?.movie || {
      name: targetName || primarySlug,
      originName: targetOrigin || targetName || primarySlug,
      slug: primarySlug,
      content: '',
      posterUrl: '',
      thumbUrl: '',
      actors: [],
      directors: [],
      categories: [],
      countries: [],
    }),
  };

  for (const m of sortedMatches) {
    if (
      m.quality &&
      (!fallbackMeta.quality ||
        parseQualityRank(m.quality) > parseQualityRank(fallbackMeta.quality))
    ) {
      fallbackMeta.quality = m.quality;
    }
  }

  for (const secMeta of secondaryMetaList) {
    if (!fallbackMeta.imdbId && secMeta.imdbId) fallbackMeta.imdbId = secMeta.imdbId;
    if (!fallbackMeta.imdbScore && secMeta.imdbScore) {
      fallbackMeta.imdbScore = secMeta.imdbScore;
      if (!fallbackMeta.imdbVotes && secMeta.imdbVotes) {
        fallbackMeta.imdbVotes = secMeta.imdbVotes;
      }
    }
    if (!fallbackMeta.tmdbScore && secMeta.tmdbScore) {
      fallbackMeta.tmdbScore = secMeta.tmdbScore;
    }
    if (!fallbackMeta.trailerUrl && secMeta.trailerUrl) {
      fallbackMeta.trailerUrl = secMeta.trailerUrl;
    }
  }

  const detail: UnifiedMovieDetail = {
    movie: fallbackMeta,
    matches: sortedMatches,
    primarySourceId: primarySource.id,
    primarySlug,
  };

  apiCache.set(cacheKey, detail, 180_000);
  return detail;
}
