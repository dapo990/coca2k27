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
import { normalizeOphimImageUrl, stripHtmlTags } from './ophimAdapter';

interface VsmovListItem {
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
    type?: string;
    vote_average?: number | string | null;
    vote_count?: number | string | null;
  };
}

interface VsmovListResponse {
  status?: boolean;
  items?: VsmovListItem[];
  pagination?: {
    totalPages?: number;
    currentPage?: number;
  };
}

interface VsmovDetailResponse {
  status?: boolean;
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

export function cleanVsmovServerName(raw: string | undefined | null): string {
  const cleaned = String(raw || 'Server').replace(/\s+/g, ' ').trim();
  return cleaned || 'Server';
}

function mapVsmovItems(source: SourceConfig, rawItems: VsmovListItem[] | undefined): MovieSummary[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter((item) => item && item.slug && item.name)
    .map((item) => {
      const yearNum = item.year ? Number(item.year) : undefined;
      const posterUrl = normalizeOphimImageUrl(
        item.poster_url,
        source.imageCdn || 'https://vsmov.com'
      );
      const thumbUrl = normalizeOphimImageUrl(
        item.thumb_url,
        source.imageCdn || 'https://vsmov.com'
      );
      return {
        sourceId: source.id,
        sourceName: source.name,
        supportsHls: source.supportsHls,
        slug: String(item.slug),
        name: String(item.name),
        originName: String(item.origin_name || item.name),
        year: Number.isFinite(yearNum) && yearNum! > 1900 ? yearNum : undefined,
        posterUrl: posterUrl || thumbUrl,
        thumbUrl: thumbUrl || posterUrl,
        quality: item.quality || undefined,
        lang: item.lang || undefined,
        episodeCurrent: item.episode_current || undefined,
        time: item.time || undefined,
        type: item.type || item.tmdb?.type || undefined,
        imdbId: normalizeImdbId(item.imdb?.id),
        imdbScore: parseRatingScore(item.imdb?.vote_average),
        imdbVotes: parseVoteCount(item.imdb?.vote_count),
        tmdbScore: parseRatingScore(item.tmdb?.vote_average),
      };
    });
}

export function buildVsmovCatalogUrl(
  baseUrl: string,
  category: string,
  page: number,
  filters?: CatalogFilters
): string {
  const base = baseUrl.replace(/\/+$/, '');

  if (filters?.genre) {
    return `${base}/the-loai/${encodeURIComponent(filters.genre)}?page=${page}`;
  }
  if (filters?.country) {
    return `${base}/quoc-gia/${encodeURIComponent(filters.country)}?page=${page}`;
  }
  if (filters?.year) {
    return `${base}/nam/${encodeURIComponent(String(filters.year))}?page=${page}`;
  }

  const effectiveCat = filters?.type || category;
  if (effectiveCat === 'moi-cap-nhat') {
    return `${base}/danh-sach/phim-moi-cap-nhat?page=${page}`;
  }
  if (effectiveCat === 'hoat-hinh') {
    return `${base}/the-loai/hoat-hinh?page=${page}`;
  }
  if (effectiveCat.startsWith('the-loai:')) {
    const slug = encodeURIComponent(effectiveCat.slice('the-loai:'.length));
    return `${base}/the-loai/${slug}?page=${page}`;
  }
  if (effectiveCat.startsWith('quoc-gia:')) {
    const slug = encodeURIComponent(effectiveCat.slice('quoc-gia:'.length));
    return `${base}/quoc-gia/${slug}?page=${page}`;
  }
  if (effectiveCat.startsWith('nam:')) {
    const y = encodeURIComponent(effectiveCat.slice('nam:'.length));
    return `${base}/nam/${y}?page=${page}`;
  }
  return `${base}/danh-sach/${encodeURIComponent(effectiveCat)}?page=${page}`;
}

export async function fetchVsmovCatalog(
  source: SourceConfig,
  category: string,
  page: number,
  filters?: CatalogFilters
): Promise<{ items: MovieSummary[]; hasMore: boolean }> {
  const url = buildVsmovCatalogUrl(source.baseUrl, category, page, filters);
  const data = await fetchJsonWithRetry<VsmovListResponse>(url);
  let items = mapVsmovItems(source, data.items);

  if (filters?.year && (filters.genre || filters.country)) {
    items = items.filter((item) => item.year === filters.year);
  }

  const totalPages = data.pagination?.totalPages;
  const hasMore = totalPages ? page < totalPages : items.length >= 12;
  return { items, hasMore };
}

export async function searchVsmovMovies(
  source: SourceConfig,
  keyword: string,
  page = 1
): Promise<{ items: MovieSummary[]; hasMore: boolean }> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const url = `${base}/tim-kiem?keyword=${encodeURIComponent(keyword)}&page=${page}`;
  const data = await fetchJsonWithRetry<VsmovListResponse>(url);
  const items = mapVsmovItems(source, data.items);
  const totalPages = data.pagination?.totalPages;
  const hasMore = totalPages ? page < totalPages : items.length >= 12;
  return { items, hasMore };
}

export async function fetchVsmovDetail(
  source: SourceConfig,
  slug: string
): Promise<{ movie: MovieMetadata; servers: EpisodeServer[] } | null> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const url = `${base}/phim/${encodeURIComponent(slug)}`;
  const data = await fetchJsonWithRetry<VsmovDetailResponse>(url);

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
    posterUrl: normalizeOphimImageUrl(m.poster_url, source.imageCdn || 'https://vsmov.com'),
    thumbUrl: normalizeOphimImageUrl(m.thumb_url, source.imageCdn || 'https://vsmov.com'),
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
          serverName: cleanVsmovServerName(srv.server_name),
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

export async function checkVsmovHealth(source: SourceConfig): Promise<SourceHealthResult> {
  const started = Date.now();
  try {
    const res = await fetchVsmovCatalog(source, 'moi-cap-nhat', 1);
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
