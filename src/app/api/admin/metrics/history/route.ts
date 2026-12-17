import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getDailyVercelTrafficHistory } from '@/lib/server/trafficMetrics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được xem thống kê lưu lượng theo thời gian' },
      { status: 403 }
    );
  }

  const rawDays = Number(request.nextUrl.searchParams.get('days') || 14);
  const days = Number.isFinite(rawDays)
    ? Math.min(31, Math.max(1, Math.floor(rawDays)))
    : 14;

  const history = await getDailyVercelTrafficHistory(days);
  return NextResponse.json(
    {
      days: history.summary.days,
      points: history.points,
      summary: history.summary,
      serverTime: Date.now(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
