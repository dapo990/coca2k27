import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getGlobalSources } from '@/lib/server/db';
import { sanitizeMoviesForPublic } from '@/lib/server/publicSanitize';
import { fetchUnifiedSearch } from '@/lib/sources/aggregator';
import { sanitizeSourcesInput } from '@/lib/sources/validate';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  const isAdmin = user?.role === 'admin';
  const sources = await getGlobalSources();

  const sp = request.nextUrl.searchParams;
  const keyword = sp.get('keyword') || '';
  const page = Math.max(1, Number(sp.get('page') || 1) || 1);
  const merge = sp.get('merge') !== '0';

  const result = await fetchUnifiedSearch(sources, keyword, page, merge);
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
      keyword?: string;
      page?: number;
      merge?: boolean;
    };
    const sources =
      isAdmin && body.sources
        ? sanitizeSourcesInput(body.sources)
        : await getGlobalSources();
    const keyword = String(body.keyword || '');
    const page = Math.max(1, Number(body.page || 1) || 1);
    const merge = isAdmin ? body.merge !== false : true;

    const result = await fetchUnifiedSearch(sources, keyword, page, merge);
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
      { error: err instanceof Error ? err.message : 'Lỗi tìm kiếm' },
      { status: 500 }
    );
  }
}
