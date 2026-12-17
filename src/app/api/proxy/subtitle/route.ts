import { NextRequest, NextResponse } from 'next/server';
import { fetchWithRetry } from '@/lib/http';
import { assertSafeExternalUrl } from '@/lib/security';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';
import { recordVercelTraffic } from '@/lib/server/trafficMetrics';
import { srtToVtt } from '@/lib/subtitles';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!canUserAccessPlayback(user)) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để xem phim' },
      { status: 401 }
    );
  }
  const rawUrl = request.nextUrl.searchParams.get('url');
  if (!rawUrl) {
    return NextResponse.json({ error: 'Thiếu tham số url' }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = assertSafeExternalUrl(rawUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'URL không hợp lệ' },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetchWithRetry(parsedUrl.toString(), {
      timeoutMs: 8000,
      headers: {
        Referer: `${parsedUrl.origin}/`,
      },
    });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Subtitle trả về HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const rawText = await upstream.text();
    const vttText = srtToVtt(rawText);

    void recordVercelTraffic('subtitle', Buffer.byteLength(vttText, 'utf8'));

    return new NextResponse(vttText, {
      status: 200,
      headers: {
        'Content-Type': 'text/vtt; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể tải phụ đề' },
      { status: 502 }
    );
  }
}
