import { NextRequest, NextResponse } from 'next/server';
import { fetchUnifiedDetail } from '@/lib/sources/aggregator';
import { DEFAULT_SOURCES } from '@/lib/sources/defaults';
import { sanitizeSourcesInput } from '@/lib/sources/validate';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const primarySourceId = sp.get('source') || 'kkphim';
  const slug = sp.get('slug') || '';
  if (!slug) {
    return NextResponse.json({ error: 'Thiếu slug phim' }, { status: 400 });
  }

  const detail = await fetchUnifiedDetail(DEFAULT_SOURCES, primarySourceId, slug, {
    title: sp.get('title') || undefined,
    originName: sp.get('originName') || undefined,
    year: sp.get('year') ? Number(sp.get('year')) : undefined,
  });

  if (!detail) {
    return NextResponse.json({ error: 'Không tìm thấy thông tin phim' }, { status: 404 });
  }
  return NextResponse.json(detail);
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      sources?: unknown;
      primarySourceId?: string;
      slug?: string;
      title?: string;
      originName?: string;
      year?: number;
    };

    if (!body.slug) {
      return NextResponse.json({ error: 'Thiếu slug phim' }, { status: 400 });
    }

    const sources = sanitizeSourcesInput(body.sources);
    const primarySourceId = body.primarySourceId || sources[0]?.id || 'kkphim';

    const detail = await fetchUnifiedDetail(sources, primarySourceId, body.slug, {
      title: body.title,
      originName: body.originName,
      year: body.year,
    });

    if (!detail) {
      return NextResponse.json({ error: 'Không tìm thấy thông tin phim' }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tải chi tiết phim' },
      { status: 500 }
    );
  }
}
