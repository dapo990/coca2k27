import { NextRequest, NextResponse } from 'next/server';
import {
  getEffectiveUserStatus,
  isReservedAdminUsernameAsync,
  isValidUsername,
  normalizeUsername,
  sanitizeUserCloudData,
  setSessionCookie,
  toPublicUser,
  userDataKey,
  userKey,
  verifyAdminLoginAsync,
  verifyPassword,
  type StoredUserRecord,
} from '@/lib/server/auth';
import { getStorageMode, kvGetJson } from '@/lib/server/db';
import { recordUserLoginDevice } from '@/lib/server/loginAudit';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      username?: string;
      password?: string;
    };

    const username = normalizeUsername(body.username || '');
    const password = String(body.password || '');

    if (!isValidUsername(username) || !password) {
      return NextResponse.json(
        { error: 'Tên đăng nhập hoặc mật khẩu không hợp lệ' },
        { status: 400 }
      );
    }

    const adminUser = await verifyAdminLoginAsync(username, password);
    if (adminUser) {
      await recordUserLoginDevice(adminUser.id, request);
      const rawAdminData = await kvGetJson<unknown>(userDataKey(adminUser.id));
      const cloudData = sanitizeUserCloudData(rawAdminData);
      const res = NextResponse.json({
        user: adminUser,
        data: cloudData,
        storageMode: getStorageMode(),
      });
      setSessionCookie(res, adminUser, request);
      return res;
    }

    if (await isReservedAdminUsernameAsync(username)) {
      return NextResponse.json(
        { error: 'Sai tên đăng nhập hoặc mật khẩu' },
        { status: 401 }
      );
    }

    const record = await kvGetJson<StoredUserRecord>(userKey(username));
    if (!record || !verifyPassword(password, record.passwordHash)) {
      return NextResponse.json(
        { error: 'Sai tên đăng nhập hoặc mật khẩu' },
        { status: 401 }
      );
    }

    if (getEffectiveUserStatus(record) !== 'approved') {
      return NextResponse.json(
        {
          error:
            'Tài khoản đang chờ Admin xác nhận. Vui lòng chờ Admin duyệt trước khi đăng nhập.',
          pendingApproval: true,
        },
        { status: 403 }
      );
    }

    const rawData = await kvGetJson<unknown>(userDataKey(record.id));
    const cloudData = sanitizeUserCloudData(rawData);
    const publicUser = toPublicUser(record);
    await recordUserLoginDevice(record.id, request);

    const res = NextResponse.json({
      user: publicUser,
      data: cloudData,
      storageMode: getStorageMode(),
    });
    setSessionCookie(res, publicUser, request);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi đăng nhập' },
      { status: 500 }
    );
  }
}
