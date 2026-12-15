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
import { stripHtmlTags } from './ophimAdapter';

interface NguonCListItem {
  name?: string;
  original_name?: string;
  slug?: string;
  year?: number | string;
  poster_url?: string;
  poster_url_webp?: string;
  thumb_url?: string;
  thumb_url_webp?: string;
  quality?: string;
  language?: string;
  current_episode?: string;
  time?: string;
  imdb?: {
    id?: string | null;
    url?: string | null;
    vote_average?: number | string | null;
    vote_count?: number | string | null;
  };
  tmdb?: {
    id?: number | string | null;
    vote_average?: number | string | null;
    vote_count?: number | string | null;
  };
}

interface NguonCListResponse {
  status?: string;
  items?: NguonCListItem[];
  paginate?: {
    current_page?: number;
    total_page?: number;
  };
}

interface NguonCCategoryGroup {
  group?: { id?: string; name?: string };
  list?: { id?: string; name?: string; slug?: string }[];
}

interface NguonCDetailResponse {
  status?: string;
  movie?: {
    name?: string;
    original_name?: string;
    slug?: string;
    description?: string;
    year?: number | string;
    total_episodes?: number | string;
    current_episode?: string;
    time?: string;
    quality?: string;
    language?: string;
    director?: string | null;
    casts?: string | null;
    thumb_url?: string;
    thumb_url_webp?: string;
    poster_url?: string;
    poster_url_webp?: string;
    imdb?: {
      id?: string | null;
      url?: string | null;
      vote_average?: number | string | null;
      vote_count?: number | string | null;
    };
    tmdb?: {
      id?: number | string | null;
      vote_average?: number | string | null;
      vote_count?: number | string | null;
    };
    category?: Record<string, NguonCCategoryGroup>;
    episodes?: {
      server_name?: string;
      items?: {
        name?: string;
        slug?: string;
        embed?: string;
        m3u8?: string;
      }[];
    }[];
  };
}

function slugifySimple(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapNguonCItems(source: SourceConfig, rawItems: NguonCListItem[] | undefined): MovieSummary[] {
  if (!Array.isArray(rawItems)) return [];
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
        originName: String(item.original_name || item.name),
        year: Number.isFinite(yearNum) && yearNum! > 1900 ? yearNum : undefined,
        posterUrl: String(item.poster_url_webp || item.poster_url || item.thumb_url_webp || item.thumb_url || ''),
        thumbUrl: String(item.thumb_url_webp || item.thumb_url || item.poster_url_webp || item.poster_url || ''),
        quality: item.quality || undefined,
        lang: item.language || undefined,
        episodeCurrent: item.current_episode || undefined,
        time: item.time || undefined,
        imdbId: normalizeImdbId(item.imdb?.id || item.imdb?.url),
        imdbScore: parseRatingScore(item.imdb?.vote_average),
        imdbVotes: parseVoteCount(item.imdb?.vote_count),
        tmdbScore: parseRatingScore(item.tmdb?.vote_average),
      };
    });
}

function buildNguonCCatalogUrl(
  baseUrl: string,
  category: string,
  page: number,
  filters?: CatalogFilters
): string {
  const base = baseUrl.replace(/\/+$/, '');
  if (filters?.genre) {
    return `${base}/api/films/the-loai/${encodeURIComponent(filters.genre)}?page=${page}`;
  }
  if (filters?.country) {
    return `${base}/api/films/quoc-gia/${encodeURIComponent(filters.country)}?page=${page}`;
  }
  if (filters?.year) {
    return `${base}/api/films/nam-phat-hanh/${encodeURIComponent(String(filters.year))}?page=${page}`;
  }

  const effectiveCat = filters?.type || category;
  if (effectiveCat === 'moi-cap-nhat') {
    return `${base}/api/films/phim-moi-cap-nhat?page=${page}`;
  }
  if (effectiveCat === 'hoat-hinh') {
    return `${base}/api/films/the-loai/hoat-hinh?page=${page}`;
  }
  if (effectiveCat.startsWith('the-loai:')) {
    const slug = encodeURIComponent(effectiveCat.slice('the-loai:'.length));
    return `${base}/api/films/the-loai/${slug}?page=${page}`;
  }
  if (effectiveCat.startsWith('quoc-gia:')) {
    const slug = encodeURIComponent(effectiveCat.slice('quoc-gia:'.length));
    return `${base}/api/films/quoc-gia/${slug}?page=${page}`;
  }
  if (effectiveCat.startsWith('nam:')) {
    const y = encodeURIComponent(effectiveCat.slice('nam:'.length));
    return `${base}/api/films/nam-phat-hanh/${y}?page=${page}`;
  }
  return `${base}/api/films/danh-sach/${encodeURIComponent(effectiveCat)}?page=${page}`;
}

export async function fetchNguonCCatalog(
  source: SourceConfig,
  category: string,
  page: number,
  filters?: CatalogFilters
): Promise<{ items: MovieSummary[]; hasMore: boolean }> {
  const url = buildNguonCCatalogUrl(source.baseUrl, category, page, filters);
  const data = await fetchJsonWithRetry<NguonCListResponse>(url);
  let items = mapNguonCItems(source, data.items);
  if (filters?.year && (filters.genre || filters.country)) {
    items = items.filter((item) => item.year === filters.year);
  }
  const totalPage = data.paginate?.total_page || 1;
  return {
    items,
    hasMore: page < totalPage,
  };
}

export async function searchNguonCMovies(
  source: SourceConfig,
  keyword: string,
  page = 1
): Promise<{ items: MovieSummary[]; hasMore: boolean }> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const url = `${base}/api/films/search?keyword=${encodeURIComponent(keyword)}&page=${page}`;
  const data = await fetchJsonWithRetry<NguonCListResponse>(url);
  const items = mapNguonCItems(source, data.items);
  const totalPage = data.paginate?.total_page || 1;
  return {
    items,
    hasMore: page < totalPage,
  };
}

export async function fetchNguonCDetail(
  source: SourceConfig,
  slug: string
): Promise<{ movie: MovieMetadata; servers: EpisodeServer[] } | null> {
  const base = source.baseUrl.replace(/\/+$/, '');
  const url = `${base}/api/film/${encodeURIComponent(slug)}`;
  const data = await fetchJsonWithRetry<NguonCDetailResponse>(url);

  if (!data?.movie || !data.movie.slug) {
    return null;
  }

  const m = data.movie;
  const yearNum = m.year ? Number(m.year) : undefined;
  const categories: { name: string; slug: string }[] = [];
  const countries: { name: string; slug: string }[] = [];

  if (m.category && typeof m.category === 'object') {
    for (const groupObj of Object.values(m.category)) {
      const groupName = (groupObj?.group?.name || '').toLowerCase();
      const list = Array.isArray(groupObj?.list) ? groupObj.list : [];
      for (const entry of list) {
        if (!entry?.name) continue;
        const mapped = {
          name: String(entry.name),
          slug: String(entry.slug || slugifySimple(entry.name)),
        };
        if (groupName.includes('quốc gia')) {
          countries.push(mapped);
        } else if (groupName.includes('thể loại')) {
          categories.push(mapped);
        }
      }
    }
  }

  const movie: MovieMetadata = {
    name: String(m.name || ''),
    originName: String(m.original_name || m.name || ''),
    slug: String(m.slug),
    content: stripHtmlTags(m.description),
    posterUrl: String(m.poster_url_webp || m.poster_url || m.thumb_url_webp || m.thumb_url || ''),
    thumbUrl: String(m.thumb_url_webp || m.thumb_url || m.poster_url_webp || m.poster_url || ''),
    time: m.time || undefined,
    episodeCurrent: m.current_episode || undefined,
    episodeTotal: m.total_episodes ? String(m.total_episodes) : undefined,
    quality: m.quality || undefined,
    lang: m.language || undefined,
    year: Number.isFinite(yearNum) && yearNum! > 1900 ? yearNum : undefined,
    actors: m.casts
      ? m.casts
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
    directors: m.director
      ? m.director
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
    categories,
    countries,
    imdbId: normalizeImdbId(m.imdb?.id || m.imdb?.url),
    imdbScore: parseRatingScore(m.imdb?.vote_average),
    imdbVotes: parseVoteCount(m.imdb?.vote_count),
    tmdbScore: parseRatingScore(m.tmdb?.vote_average),
  };

  const servers: EpisodeServer[] = Array.isArray(m.episodes)
    ? m.episodes
        .map((srv) => ({
          serverName: String(srv.server_name || 'Server'),
          episodes: Array.isArray(srv.items)
            ? srv.items
                .filter((ep) => ep && (ep.m3u8 || ep.embed))
                .map((ep) => ({
                  name: String(ep.name || ep.slug || 'Full'),
                  slug: String(ep.slug || ep.name || 'full').toLowerCase(),
                  linkM3u8: ep.m3u8 || undefined,
                  linkEmbed: ep.embed || undefined,
                }))
            : [],
        }))
        .filter((srv) => srv.episodes.length > 0)
    : [];

  return { movie, servers };
}

export async function checkNguonCHealth(source: SourceConfig): Promise<SourceHealthResult> {
  const started = Date.now();
  try {
    const res = await fetchNguonCCatalog(source, 'moi-cap-nhat', 1);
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
