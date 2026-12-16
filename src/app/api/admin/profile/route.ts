import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_OVERRIDE_KEY,
  ADMIN_OWNER_ID,
  getEffectiveAdminProfile,
  getSessionUserFromRequest,
  hashPassword,
  setSessionCookie,
  userKey,
  validateRegistrationUsername,
  type StoredAdminOverride,
  type StoredUserRecord,
} from '@/lib/server/auth';
import { kvGetJson, kvSetJson } from '@/lib/server/db';
import type { PublicUser } from '@/lib/types';

export async function PATCH(request: NextRequest) {
  const sessionUser = await getSessionUserFromRequest(request);
  if (!sessionUser || sessionUser.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được chỉnh sửa hồ sơ Admin' },
      { status: 403 }
    );
  }

  try {
    const currentProfile = await getEffectiveAdminProfile();
    if (!currentProfile) {
      return NextResponse.json(
        { error: 'Chưa cấu hình tài khoản Admin' },
        { status: 500 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      username?: string;
      displayName?: string;
      password?: string;
    };

    let nextUsername = currentProfile.username;
    if (typeof body.username === 'string') {
      const trimmed = body.username.trim();
      if (trimmed && trimmed !== currentProfile.username) {
        const check = validateRegistrationUsername(trimmed);
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
        const userCollision = await kvGetJson<StoredUserRecord>(userKey(check.username));
        if (userCollision) {
          return NextResponse.json(
            { error: 'Tên đăng nhập này đang thuộc một tài khoản người dùng' },
            { status: 409 }
          );
        }
        nextUsername = check.username;
      }
    }

    let nextPasswordHash = currentProfile.passwordHash;
    if (typeof body.password === 'string' && body.password.length > 0) {
      if (body.password.length < 4) {
        return NextResponse.json(
          { error: 'Mật khẩu Admin phải có ít nhất 4 ký tự' },
          { status: 400 }
        );
      }
      nextPasswordHash = hashPassword(body.password);
    } else if (!nextPasswordHash) {
      nextPasswordHash = hashPassword(currentProfile.password);
    }

    const nextDisplayName =
      typeof body.displayName === 'string'
        ? (body.displayName.trim() || nextUsername).slice(0, 40)
        : currentProfile.displayName;

    const override: StoredAdminOverride = {
      username: nextUsername,
      displayName: nextDisplayName,
      passwordHash: nextPasswordHash,
      updatedAt: Date.now(),
    };
    await kvSetJson(ADMIN_OVERRIDE_KEY, override);

    const updatedAdmin: PublicUser = {
      id: ADMIN_OWNER_ID,
      username: nextUsername,
      displayName: nextDisplayName,
      role: 'admin',
      status: 'approved',
      createdAt: 0,
    };

    const res = NextResponse.json({ user: updatedAdmin });
    setSessionCookie(res, updatedAdmin, request);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản Admin' },
      { status: 500 }
    );
  }
}
