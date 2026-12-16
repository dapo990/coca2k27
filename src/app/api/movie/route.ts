import { NextRequest, NextResponse } from 'next/server';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';
import { getGlobalSources } from '@/lib/server/db';
import { sanitizeDetailForPublic } from '@/lib/server/publicSanitize';
import { fetchUnifiedDetail } from '@/lib/sources/aggregator';
import { sanitizeSourcesInput } from '@/lib/sources/validate';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!canUserAccessPlayback(user)) {
    return NextResponse.json(
      {
        error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để xem phim',
        requireAuth: true,
      },
      { status: 401 }
    );
  }
  const isAdmin = user?.role === 'admin';
  const sources = await getGlobalSources();

  const sp = request.nextUrl.searchParams;
  const primarySourceId = sp.get('source') || 'kkphim';
  const slug = sp.get('slug') || '';
  if (!slug) {
    return NextResponse.json({ error: 'Thiếu slug phim' }, { status: 400 });
  }

  const detail = await fetchUnifiedDetail(sources, primarySourceId, slug, {
    title: sp.get('title') || undefined,
    originName: sp.get('originName') || undefined,
    year: sp.get('year') ? Number(sp.get('year')) : undefined,
  });

  if (!detail) {
    return NextResponse.json({ error: 'Không tìm thấy thông tin phim' }, { status: 404 });
  }
  return NextResponse.json(isAdmin ? detail : sanitizeDetailForPublic(detail, sources));
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    const canWatch = canUserAccessPlayback(user);
    const isAdmin = user?.role === 'admin';

    const body = (await request.json().catch(() => ({}))) as {
      sources?: unknown;
      primarySourceId?: string;
      slug?: string;
      title?: string;
      originName?: string;
      year?: number;
      previewOnly?: boolean;
    };

    const previewOnly = Boolean(body.previewOnly);
    if (!canWatch && !previewOnly) {
      return NextResponse.json(
        {
          error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để xem phim',
          requireAuth: true,
        },
        { status: 401 }
      );
    }

    if (!body.slug) {
      return NextResponse.json({ error: 'Thiếu slug phim' }, { status: 400 });
    }

    const sources =
      isAdmin && body.sources
        ? sanitizeSourcesInput(body.sources)
        : await getGlobalSources();
    const primarySourceId = body.primarySourceId || sources[0]?.id || 'kkphim';

    const detail = await fetchUnifiedDetail(sources, primarySourceId, body.slug, {
      title: body.title,
      originName: body.originName,
      year: body.year,
      probeStreamQuality: !previewOnly,
    });

    if (!detail) {
      return NextResponse.json({ error: 'Không tìm thấy thông tin phim' }, { status: 404 });
    }
    if (!canWatch) {
      const sanitized = sanitizeDetailForPublic(detail, sources);
      return NextResponse.json({ ...sanitized, matches: [] });
    }
    return NextResponse.json(isAdmin ? detail : sanitizeDetailForPublic(detail, sources));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tải chi tiết phim' },
      { status: 500 }
    );
  }
}
