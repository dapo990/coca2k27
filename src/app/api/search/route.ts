import { NextRequest, NextResponse } from 'next/server';
import { fetchUnifiedSearch } from '@/lib/sources/aggregator';
import { DEFAULT_SOURCES } from '@/lib/sources/defaults';
import { sanitizeSourcesInput } from '@/lib/sources/validate';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const keyword = sp.get('keyword') || '';
  const page = Math.max(1, Number(sp.get('page') || 1) || 1);
  const merge = sp.get('merge') !== '0';

  const result = await fetchUnifiedSearch(DEFAULT_SOURCES, keyword, page, merge);
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      sources?: unknown;
      keyword?: string;
      page?: number;
      merge?: boolean;
    };
    const sources = sanitizeSourcesInput(body.sources);
    const keyword = String(body.keyword || '');
    const page = Math.max(1, Number(body.page || 1) || 1);
    const merge = body.merge !== false;

    const result = await fetchUnifiedSearch(sources, keyword, page, merge);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tìm kiếm' },
      { status: 500 }
    );
  }
}
