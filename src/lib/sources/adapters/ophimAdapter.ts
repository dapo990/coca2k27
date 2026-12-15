import { fetchJsonWithRetry } from '@/lib/http';
import { normalizeImdbId, parseRatingScore, parseVoteCount } from '@/lib/ratings';
import type {
  CatalogFilters,
  EpisodeServer,
  MovieMetadata,
  MovieSummary,
  SourceConfig,
  SourceHealthResult,
} from '@/lib/types';

export function stripHtmlTags(input: string | undefined | null): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeOphimImageUrl(
  raw: string | undefined | null,
  cdnDomain?: string
): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const cdn = (cdnDomain || 'https://phimimg.com').replace(/\/+$/, '');
  const cleanPath = trimmed.replace(/^\/+/, '');
  return `${cdn}/${cleanPath}`;
}

interface OphimListItem {
  name?: string;
  origin_name?: string;
  slug?: string;
  year?: number | string;
  poster_url?: string;
  thumb_url?: string;
  quality?: string;
  lang?: string;
  episode_current?: string;
  time?: string;
  type?: string;
  imdb?: {
    id?: string | null;
    vote_average?: number | string | null;
    vote_count?: number | string | null;
  };
  tmdb?: {
    id?: string | null;
    type?: string | null;
    vote_average?: number | string | null;
    vote_count?: number | string | null;
  };
}

interface OphimListResponse {
  status?: boolean | string;
  items?: OphimListItem[];
  pagination?: {
    totalPages?: number;
    currentPage?: number;
  };
  data?: {
    APP_DOMAIN_CDN_IMAGE?: string;
    items?: OphimListItem[];
    params?: {
      pagination?: {
        totalItems?: number;
        totalItemsPerPage?: number;
        currentPage?: number;
      };
    };
  };
}

interface OphimDetailResponse {
  status?: boolean | string;
  msg?: string;
  movie?: {
    name?: string;
    origin_name?: string;
    slug?: string;
    content?: string;
    type?: string;
    status?: string;
    poster_url?: string;
    thumb_url?: string;
    time?: string;
    episode_current?: string;
    episode_total?: string;
    quality?: string;
    lang?: string;
    year?: number | string;
    actor?: string[];
    director?: string[];
    category?: { name?: string; slug?: string }[];
    country?: { name?: string; slug?: string }[];
    trailer_url?: string;
    imdb?: {
      id?: string | null;
      vote_average?: number | string | null;
      vote_count?: number | string | null;
    };
    tmdb?: {
      id?: string | null;
      type?: string | null;
      vote_average?: number | string | null;
      vote_count?: number | string | null;
    };
  };
  episodes?: {
    server_name?: string;
    server_data?: {
      name?: string;
      slug?: string;
      link_embed?: string;
      link_m3u8?: string;
    }[];
  }[];
}

function mapOphimItems(
  source: SourceConfig,
  rawItems: OphimListItem[] | undefined,
  cdnOverride?: string
): MovieSummary[] {
  if (!Array.isArray(rawItems)) return [];
  const cdn = cdnOverride || source.imageCdn;

  return rawItems
    .filter((item) => item && item.slug && item.name)
    .map((item) => {
      const yearNum = item.year ? Number(item.year) : undefined;
      return {
        sourceId: source.id,
        sourceName: source.name,
        supportsHls: source.supportsHls,
        slug: String(item.slug),
        name: String(item.name),
        originName: String(item.origin_name || item.name),
        year: Number.isFinite(yearNum) && yearNum! > 1900 ? yearNum : undefined,
        posterUrl: normalizeOphimImageUrl(item.poster_url, cdn),
        thumbUrl: normalizeOphimImageUrl(item.thumb_url, cdn),
        quality: item.quality || undefined,
        lang: item.lang || undefined,
        episodeCurrent: item.episode_current || undefined,
        time: item.time || undefined,
        type: item.type || undefined,
        imdbId: normalizeImdbId(item.imdb?.id),
        imdbScore: parseRatingScore(item.imdb?.vote_average),
        imdbVotes: parseVoteCount(item.imdb?.vote_count),
        tmdbScore: parseRatingScore(item.tmdb?.vote_average),
      };
    });
}

export function buildOphimFilterUrl(
  baseUrl: string,
  category: string,
  page: number,
  filters?: CatalogFilters
): string[] {
  const base = baseUrl.replace(/\/+$/, '');
  const hasFilter = Boolean(
    filters?.genre || filters?.country || filters?.year || filters?.sortField
  );

  const appendFilterParams = (u: URL) => {
    u.searchParams.set('page', String(page));
    u.searchParams.set('limit', '24');
    if (filters?.genre && !u.pathname.includes('/the-loai/')) {
      u.searchParams.set('category', filters.genre);
    }
    if (filters?.country && !u.pathname.includes('/quoc-gia/')) {
      u.searchParams.set('country', filters.country);
    }
    if (filters?.year && !u.pathname.includes('/nam/')) {
      u.searchParams.set('year', String(filters.year));
    }
    if (filters?.sortField) {
      u.searchParams.set('sort_field', filters.sortField);
      u.searchParams.set('sort_type', filters.sortType || 'desc');
    }
    return u.toString();
  };

  if (hasFilter) {
    if (
      category === 'phim-bo' ||
      category === 'phim-le' ||
      category === 'hoat-hinh' ||
      category === 'tv-shows'
    ) {
      const u = new URL(`${base}/v1/api/danh-sach/${encodeURIComponent(category)}`);
      return [appendFilterParams(u)];
    }
    if (filters?.genre) {
      const u = new URL(`${base}/v1/api/the-loai/${encodeURIComponent(filters.genre)}`);
      return [appendFilterParams(u)];
    }
    if (filters?.country) {
      const u = new URL(`${base}/v1/api/quoc-gia/${encodeURIComponent(filters.country)}`);
      return [appendFilterParams(u)];
    }
    if (filters?.year) {
      const u = new URL(`${base}/v1/api/nam/${encodeURIComponent(String(filters.year))}`);
      return [appendFilterParams(u)];
    }
    const u = new URL(`${base}/v1/api/danh-sach/phim-moi-cap-nhat`);
    return [appendFilterParams(u)];
  }

  if (category === 'moi-cap-nhat') {
    return [
      `${base}/danh-sach/phim-moi-cap-nhat-v3?page=${page}`,
      `${base}/danh-sach/phim-moi-cap-nhat?page=${page}`,
    ];
  }
  if (category.startsWith('the-loai:')) {
    const slug = encodeURIComponent(category.slice('the-loai:'.length));
    return [`${base}/v1/api/the-loai/${slug}?page=${page}&limit=24`];
  }
  if (category.startsWith('quoc-gia:')) {
    const slug = encodeURIComponent(category.slice('quoc-gia:'.length));
    return [`${base}/v1/api/quoc-gia/${slug}?page=${page}&limit=24`];
  }
  if (category.startsWith('nam:')) {
    const y = encodeURIComponent(category.slice('nam:'.length));
    return [`${base}/v1/api/nam/${y}?page=${page}&limit=24`];
  }
  return [`${base}/v1/api/danh-sach/${encodeURIComponent(category)}?page=${page}&limit=24`];
}

export async function fetchOphimCatalog(
  source: SourceConfig,
  category: string,
  page: number,
  filters?: CatalogFilters
): Promise<{ items: MovieSummary[]; hasMore: boolean }> {
  const urls = buildOphimFilterUrl(source.baseUrl, category, page, filters);
  let lastError: unknown;

  for (const url of urls) {
    try {
      const data = await fetchJsonWithRetry<OphimListResponse>(url);
      const rawItems = data.data?.items ?? data.items ?? [];
      const cdn = data.data?.APP_DOMAIN_CDN_IMAGE || source.imageCdn;
      const items = mapOphimItems(source, rawItems, cdn);

      let hasMore = items.length >= 10;
      if (data.pagination?.totalPages) {
        hasMore = page < data.pagination.totalPages;
      } else if (data.data?.params?.pagination?.totalItems) {
        const p = data.data.params.pagination;
        const perPage = p.totalItemsPerPage || 24;
        hasMore = page * perPage < (p.totalItems || 0);
      }

      return { items, hasMore };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Không thể tải danh sách phim');
}

export async function searchOphimMovies(
  source: SourceConfig,
  keyword: string,
  page = 1
): Promise<{ items: MovieSummary[]; hasMore: boolean }> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const url = `${base}/v1/api/tim-kiem?keyword=${encodeURIComponent(keyword)}&page=${page}&limit=24`;
  const data = await fetchJsonWithRetry<OphimListResponse>(url);
  const rawItems = data.data?.items ?? data.items ?? [];
  const cdn = data.data?.APP_DOMAIN_CDN_IMAGE || source.imageCdn;
  const items = mapOphimItems(source, rawItems, cdn);

  const p = data.data?.params?.pagination;
  const hasMore = p?.totalItems
    ? page * (p.totalItemsPerPage || 24) < p.totalItems
    : items.length >= 12;

  return { items, hasMore };
}

export async function fetchOphimDetail(
  source: SourceConfig,
  slug: string
): Promise<{ movie: MovieMetadata; servers: EpisodeServer[] } | null> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const url = `${base}/phim/${encodeURIComponent(slug)}`;
  const data = await fetchJsonWithRetry<OphimDetailResponse>(url);

  if (!data?.movie || !data.movie.slug) {
    return null;
  }

  const m = data.movie;
  const yearNum = m.year ? Number(m.year) : undefined;
  const movie: MovieMetadata = {
    name: String(m.name || ''),
    originName: String(m.origin_name || m.name || ''),
    slug: String(m.slug),
    content: stripHtmlTags(m.content),
    type: m.type || undefined,
    status: m.status || undefined,
    posterUrl: normalizeOphimImageUrl(m.poster_url, source.imageCdn),
    thumbUrl: normalizeOphimImageUrl(m.thumb_url, source.imageCdn),
    time: m.time || undefined,
    episodeCurrent: m.episode_current || undefined,
    episodeTotal: m.episode_total || undefined,
    quality: m.quality || undefined,
    lang: m.lang || undefined,
    year: Number.isFinite(yearNum) && yearNum! > 1900 ? yearNum : undefined,
    actors: Array.isArray(m.actor) ? m.actor.filter(Boolean) : [],
    directors: Array.isArray(m.director) ? m.director.filter(Boolean) : [],
    categories: Array.isArray(m.category)
      ? m.category
          .filter((c) => c?.name && c?.slug)
          .map((c) => ({ name: String(c.name), slug: String(c.slug) }))
      : [],
    countries: Array.isArray(m.country)
      ? m.country
          .filter((c) => c?.name && c?.slug)
          .map((c) => ({ name: String(c.name), slug: String(c.slug) }))
      : [],
    trailerUrl: m.trailer_url || undefined,
    imdbId: normalizeImdbId(m.imdb?.id),
    imdbScore: parseRatingScore(m.imdb?.vote_average),
    imdbVotes: parseVoteCount(m.imdb?.vote_count),
    tmdbScore: parseRatingScore(m.tmdb?.vote_average),
  };

  const servers: EpisodeServer[] = Array.isArray(data.episodes)
    ? data.episodes
        .map((srv) => ({
          serverName: String(srv.server_name || 'Server'),
          episodes: Array.isArray(srv.server_data)
            ? srv.server_data
                .filter((ep) => ep && (ep.link_m3u8 || ep.link_embed))
                .map((ep) => ({
                  name: String(ep.name || ep.slug || 'Full'),
                  slug: String(ep.slug || ep.name || 'full').toLowerCase(),
                  linkM3u8: ep.link_m3u8 || undefined,
                  linkEmbed: ep.link_embed || undefined,
                }))
            : [],
        }))
        .filter((srv) => srv.episodes.length > 0)
    : [];

  return { movie, servers };
}

export async function checkOphimHealth(source: SourceConfig): Promise<SourceHealthResult> {
  const started = Date.now();
  try {
    const res = await fetchOphimCatalog(source, 'moi-cap-nhat', 1);
    return {
      sourceId: source.id,
      ok: res.items.length > 0,
      latencyMs: Date.now() - started,
      sampleCount: res.items.length,
      error: res.items.length === 0 ? 'Không có phim trả về' : undefined,
      checkedAt: Date.now(),
    };
  } catch (err) {
    return {
      sourceId: source.id,
      ok: false,
      latencyMs: Date.now() - started,
      sampleCount: 0,
      error: err instanceof Error ? err.message : 'Lỗi kết nối',
      checkedAt: Date.now(),
    };
  }
}
