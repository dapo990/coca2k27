import { NextRequest, NextResponse } from 'next/server';
import { checkSourceHealth } from '@/lib/sources/aggregator';
import { sanitizeSourcesInput } from '@/lib/sources/validate';
import type { SourceHealthResult } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { sources?: unknown };
    const sources = sanitizeSourcesInput(body.sources);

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
