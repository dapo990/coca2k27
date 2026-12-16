import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getGlobalSources, saveGlobalSources } from '@/lib/server/db';
import { sanitizeSourcesInput } from '@/lib/sources/validate';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ tài khoản Admin mới được xem nguồn phim' },
      { status: 403 }
    );
  }

  const sources = await getGlobalSources();
  return NextResponse.json({ sources });
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ tài khoản Admin mới được chỉnh sửa nguồn phim' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { sources?: unknown };
    const cleanSources = sanitizeSourcesInput(body.sources);
    const saved = await saveGlobalSources(cleanSources);
    return NextResponse.json({ sources: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi lưu nguồn phim' },
      { status: 500 }
    );
  }
}
