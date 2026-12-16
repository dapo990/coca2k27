import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getGlobalSources } from '@/lib/server/db';
import { checkSourceHealth } from '@/lib/sources/aggregator';
import { sanitizeSourcesInput } from '@/lib/sources/validate';
import type { SourceHealthResult } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user || user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Chỉ tài khoản Admin mới được kiểm tra sức khỏe nguồn' },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { sources?: unknown };
    const sources = body.sources
      ? sanitizeSourcesInput(body.sources)
      : await getGlobalSources();

    const checks = await Promise.all(sources.map((s) => checkSourceHealth(s)));
    const results: Record<string, SourceHealthResult> = {};
    for (const r of checks) {
      results[r.sourceId] = r;
    }

    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi kiểm tra nguồn' },
      { status: 500 }
    );
  }
}
