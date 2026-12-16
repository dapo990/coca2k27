import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  determineNewUserRole,
  getUserIndex,
  hashPassword,
  isReservedAdminUsername,
  isValidUsername,
  normalizeUsername,
  sanitizeUserCloudData,
  saveUserIndex,
  setSessionCookie,
  toPublicUser,
  userDataKey,
  userKey,
  type StoredUserRecord,
} from '@/lib/server/auth';
import { getStorageMode, kvGetJson, kvSetJson } from '@/lib/server/db';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      username?: string;
      password?: string;
      displayName?: string;
      initialData?: unknown;
    };

    const username = normalizeUsername(body.username || '');
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim() || username;

    if (!isValidUsername(username)) {
      return NextResponse.json(
        {
          error:
            'Tên đăng nhập dài 3–24 ký tự, chỉ gồm chữ thường, số hoặc dấu . _ -',
        },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Mật khẩu phải có ít nhất 6 ký tự' },
        { status: 400 }
      );
    }

    if (isReservedAdminUsername(username)) {
      return NextResponse.json(
        { error: 'Tên đăng nhập này đã tồn tại' },
        { status: 409 }
      );
    }

    const existing = await kvGetJson<StoredUserRecord>(userKey(username));
    if (existing) {
      return NextResponse.json(
        { error: 'Tên đăng nhập này đã tồn tại' },
        { status: 409 }
      );
    }

    const index = await getUserIndex();
    const role = determineNewUserRole(username, index.length);
    const record: StoredUserRecord = {
      id: `usr_${crypto.randomUUID()}`,
      username,
      displayName: displayName.slice(0, 40),
      role,
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
    };

    await kvSetJson(userKey(username), record);
    await saveUserIndex([...index, username]);

    const initialCloudData = sanitizeUserCloudData(body.initialData);
    await kvSetJson(userDataKey(record.id), initialCloudData);

    const publicUser = toPublicUser(record);
    const res = NextResponse.json({
      user: publicUser,
      data: initialCloudData,
      storageMode: getStorageMode(),
    });
    setSessionCookie(res, publicUser, request);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tạo tài khoản' },
      { status: 500 }
    );
  }
}
