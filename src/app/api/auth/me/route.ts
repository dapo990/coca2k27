import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getStorageMode } from '@/lib/server/db';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  return NextResponse.json({
    user,
    storageMode: getStorageMode(),
  });
}
