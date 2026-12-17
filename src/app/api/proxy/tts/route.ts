import { NextRequest, NextResponse } from 'next/server';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';
import { recordVercelTraffic } from '@/lib/server/trafficMetrics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!canUserAccessPlayback(user)) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để dùng tính năng thuyết minh' },
      { status: 401 }
    );
  }

  const q = (request.nextUrl.searchParams.get('q') || '').trim();
  const tl: 'vi' | 'en' = request.nextUrl.searchParams.get('tl') === 'en' ? 'en' : 'vi';

  if (q.length < 1 || q.length > 220) {
    return NextResponse.json(
      { error: 'Đoạn văn bản đọc phải từ 1 đến 220 ký tự' },
      { status: 400 }
    );
  }

  const targetUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
    q
  )}&tl=${tl}&client=gtx`;

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Google TTS trả về HTTP ${upstream.status}` },
        { status: 502 }
      );
    }

    const buf = await upstream.arrayBuffer();
    void recordVercelTraffic('tts', buf.byteLength);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(buf.byteLength),
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không tải được âm thanh TTS' },
      { status: 502 }
    );
  }
}
