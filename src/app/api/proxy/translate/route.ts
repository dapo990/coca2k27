import { NextRequest, NextResponse } from 'next/server';
import { canUserAccessPlayback, getSessionUserFromRequest } from '@/lib/server/auth';
import { recordVercelTraffic } from '@/lib/server/trafficMetrics';
import { translateBatchViaGoogle } from '@/lib/subtitleTranslate';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!canUserAccessPlayback(user)) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập tài khoản đã được Admin xác nhận để dùng tính năng dịch phụ đề' },
      { status: 401 }
    );
  }

  let body: { texts?: unknown; targetLang?: unknown };
  try {
    body = (await request.json()) as { texts?: unknown; targetLang?: unknown };
  } catch {
    return NextResponse.json({ error: 'Payload không hợp lệ' }, { status: 400 });
  }

  if (!Array.isArray(body.texts) || body.texts.length === 0 || body.texts.length > 80) {
    return NextResponse.json(
      { error: 'Danh sách câu dịch phải từ 1 đến 80 dòng' },
      { status: 400 }
    );
  }

  const targetLang: 'vi' | 'en' = body.targetLang === 'en' ? 'en' : 'vi';
  const texts = body.texts.map((item) => (typeof item === 'string' ? item : String(item ?? '')));
  const totalChars = texts.reduce((sum, item) => sum + item.length, 0);
  if (totalChars > 6500) {
    return NextResponse.json({ error: 'Nội dung dịch vượt giới hạn cho phép' }, { status: 400 });
  }

  try {
    const translations = await translateBatchViaGoogle(texts, targetLang, request.signal);
    const payloadJson = JSON.stringify({ translations, provider: 'google-proxy' });
    void recordVercelTraffic('translate', Buffer.byteLength(payloadJson, 'utf8'));
    return new NextResponse(payloadJson, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Upstream translate unavailable' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
