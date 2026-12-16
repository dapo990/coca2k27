import { NextRequest, NextResponse } from 'next/server';
import {
  getSessionUserFromRequest,
  sanitizeUserCloudData,
  userDataKey,
} from '@/lib/server/auth';
import { kvGetJson, kvSetJson } from '@/lib/server/db';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  const raw = await kvGetJson<unknown>(userDataKey(user.id));
  const data = sanitizeUserCloudData(raw);
  return NextResponse.json({ data });
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { data?: unknown };
    const clean = sanitizeUserCloudData(body.data ?? body);
    clean.updatedAt = Date.now();
    await kvSetJson(userDataKey(user.id), clean);
    return NextResponse.json({ ok: true, updatedAt: clean.updatedAt });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi đồng bộ dữ liệu' },
      { status: 500 }
    );
  }
}
