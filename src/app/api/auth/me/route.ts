import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getStorageMode } from '@/lib/server/db';
import { recordUserLoginDevice } from '@/lib/server/loginAudit';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (user) {
    void recordUserLoginDevice(user.id, request, {
      throttleMs: 15 * 60 * 1000,
    });
  }
  return NextResponse.json({
    user,
    storageMode: getStorageMode(),
  });
}
