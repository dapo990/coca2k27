import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getSiteSettings, saveSiteSettings } from '@/lib/server/db';

export async function GET() {
  const settings = await getSiteSettings();
  return NextResponse.json(
    { settings },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được chỉnh sửa cài đặt trang chủ' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { settings?: unknown };
    const settings = await saveSiteSettings(body.settings ?? body);
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi lưu cài đặt trang chủ' },
      { status: 500 }
    );
  }
}
