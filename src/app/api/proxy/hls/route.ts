import { NextRequest, NextResponse } from 'next/server';
import { rewriteM3u8Manifest } from '@/lib/hls';
import { fetchWithRetry } from '@/lib/http';
import { assertSafeExternalUrl } from '@/lib/security';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!canUserAccessPlayback(user)) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để xem phim' },
      { status: 401 }
    );
  }
  const sp = request.nextUrl.searchParams;
  const rawUrl = sp.get('url');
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

  const stripAds = sp.get('stripAds') !== '0';
  const proxySegments = sp.get('proxySegments') !== '0';

  try {
    const upstream = await fetchWithRetry(parsedUrl.toString(), {
      timeoutMs: 10_000,
      headers: {
        Referer: `${parsedUrl.origin}/`,
        Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, text/plain, */*',
      },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Nguồn phát trả về HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const manifestText = await upstream.text();
    const finalUrl = upstream.url || parsedUrl.toString();
    const rewritten = rewriteM3u8Manifest(manifestText, finalUrl, {
      proxyBase: '/api/proxy/hls',
      segmentProxyBase: '/api/proxy/segment',
      proxySegments,
      stripAds,
    });

    return new NextResponse(rewritten, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể tải playlist HLS' },
      { status: 502 }
    );
  }
}
