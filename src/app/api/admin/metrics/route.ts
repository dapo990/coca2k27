import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getStorageMode } from '@/lib/server/db';
import {
  getMonthlyVercelTraffic,
  resetMonthlyVercelTraffic,
} from '@/lib/server/trafficMetrics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được xem thống kê lưu lượng Vercel' },
      { status: 403 }
    );
  }

  const metrics = await getMonthlyVercelTraffic();
  return NextResponse.json(
    {
      metrics,
      storageMode: getStorageMode(),
      serverTime: Date.now(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được đặt lại bộ đếm lưu lượng' },
      { status: 403 }
    );
  }

  const metrics = await resetMonthlyVercelTraffic();
  return NextResponse.json(
    {
      metrics,
      storageMode: getStorageMode(),
      serverTime: Date.now(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
