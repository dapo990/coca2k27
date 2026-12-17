import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getGlobalSources } from '@/lib/server/db';
import { sanitizeMoviesForPublic } from '@/lib/server/publicSanitize';
import {
  fetchCuratedCollectionCatalog,
  fetchUnifiedCatalog,
} from '@/lib/sources/aggregator';
import { sanitizeSourcesInput } from '@/lib/sources/validate';
import type { CatalogFilters } from '@/lib/types';

function sanitizeFilters(raw: unknown): CatalogFilters | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const f = raw as Record<string, unknown>;
  const out: CatalogFilters = {};
  if (typeof f.type === 'string' && f.type.trim()) out.type = f.type.trim();
  if (typeof f.genre === 'string' && f.genre.trim()) out.genre = f.genre.trim();
  if (typeof f.country === 'string' && f.country.trim()) out.country = f.country.trim();
  const yr = Number(f.year);
  if (Number.isFinite(yr) && yr >= 1950 && yr <= 2035) out.year = yr;
  if (f.sortField === 'modified.time' || f.sortField === 'year' || f.sortField === '_id') {
    out.sortField = f.sortField;
  }
  if (f.sortType === 'asc' || f.sortType === 'desc') {
    out.sortType = f.sortType;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  const isAdmin = user?.role === 'admin';
  const sources = await getGlobalSources();

  const sp = request.nextUrl.searchParams;
  const category = sp.get('category') || 'moi-cap-nhat';
  const page = Math.max(1, Number(sp.get('page') || 1) || 1);
  const merge = sp.get('merge') !== '0';
  const filters = sanitizeFilters({
    genre: sp.get('genre') || undefined,
    country: sp.get('country') || undefined,
    year: sp.get('year') ? Number(sp.get('year')) : undefined,
    sortField: sp.get('sortField') || undefined,
    sortType: sp.get('sortType') || undefined,
  });

  const result = category.startsWith('bo-suu-tap:')
    ? await fetchCuratedCollectionCatalog(
        sources,
        category.slice('bo-suu-tap:'.length),
        page,
        merge,
        filters
      )
    : await fetchUnifiedCatalog(sources, category, page, merge, filters);
  if (!isAdmin) {
    return NextResponse.json({
      ...result,
      items: sanitizeMoviesForPublic(result.items, sources),
      sourceStatuses: [],
    });
  }
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    const isAdmin = user?.role === 'admin';

    const body = (await request.json().catch(() => ({}))) as {
      sources?: unknown;
      category?: string;
      page?: number;
      merge?: boolean;
      filters?: unknown;
    };
    const sources =
      isAdmin && body.sources
        ? sanitizeSourcesInput(body.sources)
        : await getGlobalSources();
    const category = body.category || 'moi-cap-nhat';
    const page = Math.max(1, Number(body.page || 1) || 1);
    const merge = isAdmin ? body.merge !== false : true;
    const filters = sanitizeFilters(body.filters);

    const result = category.startsWith('bo-suu-tap:')
      ? await fetchCuratedCollectionCatalog(
          sources,
          category.slice('bo-suu-tap:'.length),
          page,
          merge,
          filters
        )
      : await fetchUnifiedCatalog(sources, category, page, merge, filters);
    if (!isAdmin) {
      return NextResponse.json({
        ...result,
        items: sanitizeMoviesForPublic(result.items, sources),
        sourceStatuses: [],
      });
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tải danh sách' },
      { status: 500 }
    );
  }
}
