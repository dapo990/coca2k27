import { NextRequest, NextResponse } from 'next/server';
import { resolveEmbedToHls } from '@/lib/streamResolver';

export async function GET(request: NextRequest) {
  const embedUrl = request.nextUrl.searchParams.get('embedUrl');
  if (!embedUrl) {
    return NextResponse.json({ error: 'Thiếu embedUrl' }, { status: 400 });
  }

  try {
    const result = await resolveEmbedToHls(embedUrl);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể giải mã luồng phát' },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { embedUrl?: string };
    if (!body.embedUrl) {
      return NextResponse.json({ error: 'Thiếu embedUrl' }, { status: 400 });
    }
    const result = await resolveEmbedToHls(body.embedUrl);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể giải mã luồng phát' },
      { status: 400 }
    );
  }
}
