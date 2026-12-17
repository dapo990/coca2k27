import { NextRequest, NextResponse } from 'next/server';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';
import { recordVercelTraffic } from '@/lib/server/trafficMetrics';
import { resolveEmbedToHls } from '@/lib/streamResolver';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!canUserAccessPlayback(user)) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để xem phim' },
      { status: 401 }
    );
  }
  const embedUrl = request.nextUrl.searchParams.get('embedUrl');
  if (!embedUrl) {
    return NextResponse.json({ error: 'Thiếu embedUrl' }, { status: 400 });
  }

  try {
    const result = await resolveEmbedToHls(embedUrl);
    void recordVercelTraffic('resolve', Buffer.byteLength(JSON.stringify(result), 'utf8'));
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể giải mã luồng phát' },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!canUserAccessPlayback(user)) {
      return NextResponse.json(
        { error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để xem phim' },
        { status: 401 }
      );
    }
    const body = (await request.json().catch(() => ({}))) as { embedUrl?: string };
    if (!body.embedUrl) {
      return NextResponse.json({ error: 'Thiếu embedUrl' }, { status: 400 });
    }
    const result = await resolveEmbedToHls(body.embedUrl);
    void recordVercelTraffic('resolve', Buffer.byteLength(JSON.stringify(result), 'utf8'));
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể giải mã luồng phát' },
      { status: 400 }
    );
  }
}
