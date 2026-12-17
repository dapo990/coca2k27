import { NextRequest, NextResponse } from 'next/server';
import { fetchWithRetry } from '@/lib/http';
import { assertSafeExternalUrl } from '@/lib/security';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';
import { recordVercelTraffic } from '@/lib/server/trafficMetrics';
import { stripDisguisedTsHeader } from '@/lib/tsStrip';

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
      timeoutMs: 15_000,
      headers: {
        Referer: `${parsedUrl.origin}/`,
      },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Segment trả về HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const upstreamCt = upstream.headers.get('content-type') || 'video/mp2t';
    const rawBuf = new Uint8Array(await upstream.arrayBuffer());
    const { data: cleanBytes, strippedBytes } = stripDisguisedTsHeader(rawBuf);

    const contentType =
      strippedBytes > 0 || upstreamCt.startsWith('image/') ? 'video/mp2t' : upstreamCt;

    const headers = new Headers({
      'Content-Type': contentType,
      'Content-Length': String(cleanBytes.byteLength),
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    });

    void recordVercelTraffic('segment', cleanBytes.byteLength);

    return new NextResponse(new Uint8Array(cleanBytes), {
      status: 200,
      headers,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể tải phân đoạn video' },
      { status: 502 }
    );
  }
}
