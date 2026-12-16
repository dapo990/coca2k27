import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  determineNewUserRole,
  getUserIndex,
  hashPassword,
  isReservedAdminUsernameAsync,
  sanitizeUserCloudData,
  saveUserIndex,
  userDataKey,
  userKey,
  validateRegistrationUsername,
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

    const check = validateRegistrationUsername(body.username || '');
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    const username = check.username;
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim() || username;

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Mật khẩu phải có ít nhất 6 ký tự' },
        { status: 400 }
      );
    }

    if (await isReservedAdminUsernameAsync(username)) {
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
      status: 'pending',
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
    };

    await kvSetJson(userKey(username), record);
    await saveUserIndex([...index, username]);

    const initialCloudData = sanitizeUserCloudData(body.initialData);
    await kvSetJson(userDataKey(record.id), initialCloudData);

    return NextResponse.json(
      {
        pendingApproval: true,
        user: null,
        message:
          'Đăng ký thành công! Tài khoản đang chờ Admin xác nhận trước khi có thể đăng nhập và xem phim.',
        storageMode: getStorageMode(),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tạo tài khoản' },
      { status: 500 }
    );
  }
}
