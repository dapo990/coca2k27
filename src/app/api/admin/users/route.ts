import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_OWNER_ID,
  getEffectiveAdminProfile,
  getEffectiveUserStatus,
  getSessionUserFromRequest,
  getUserIndex,
  hashPassword,
  isReservedAdminUsernameAsync,
  normalizeUsername,
  sanitizeUserCloudData,
  saveUserIndex,
  toPublicUser,
  userDataKey,
  userKey,
  validateRegistrationUsername,
  type StoredUserRecord,
} from '@/lib/server/auth';
import { kvDelete, kvGetJson, kvSetJson } from '@/lib/server/db';
import { deleteUserLoginHistory, getUserLoginHistory } from '@/lib/server/loginAudit';
import type { AdminUserListItem, UserAccountStatus } from '@/lib/types';

async function requireAdmin(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') return null;
  return user;
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) {
    return NextResponse.json(
      { error: 'Chỉ Admin mới có quyền quản lý tài khoản' },
      { status: 403 }
    );
  }

  const index = await getUserIndex();
  const validUsernames: string[] = [];
  const items: AdminUserListItem[] = [];

  const records: StoredUserRecord[] = [];
  for (const rawName of index) {
    const uname = normalizeUsername(rawName);
    if (!uname) continue;
    const record = await kvGetJson<StoredUserRecord>(userKey(uname));
    if (!record) continue;
    validUsernames.push(record.username);
    records.push(record);
  }

  const [loginHistories, adminLoginHistory] = await Promise.all([
    Promise.all(records.map((rec) => getUserLoginHistory(rec.id))),
    getUserLoginHistory(ADMIN_OWNER_ID),
  ]);

  records.forEach((record, idx) => {
    const pub = toPublicUser(record);
    items.push({
      ...pub,
      status: getEffectiveUserStatus(record),
      loginHistory: loginHistories[idx] || [],
    });
  });

  if (validUsernames.length !== index.length) {
    await saveUserIndex(validUsernames);
  }

  items.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  const pendingCount = items.filter((u) => u.status === 'pending').length;
  const adminProfile = await getEffectiveAdminProfile();

  return NextResponse.json({
    users: items,
    pendingCount,
    adminProfile: {
      username: adminProfile?.username || admin.username,
      displayName: adminProfile?.displayName || admin.displayName,
      loginHistory: adminLoginHistory,
    },
  });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được tạo tài khoản thường' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      username?: string;
      password?: string;
      displayName?: string;
      status?: UserAccountStatus;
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
        { error: 'Không thể dùng tên đăng nhập trùng Admin' },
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

    const status: UserAccountStatus = body.status === 'pending' ? 'pending' : 'approved';
    const record: StoredUserRecord = {
      id: `usr_${crypto.randomUUID()}`,
      username,
      displayName: displayName.slice(0, 40),
      role: 'user',
      status,
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
    };

    const index = await getUserIndex();
    await kvSetJson(userKey(username), record);
    await saveUserIndex([...index, username]);
    await kvSetJson(userDataKey(record.id), sanitizeUserCloudData({}));

    return NextResponse.json({ user: toPublicUser(record) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tạo tài khoản' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được chỉnh sửa tài khoản' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      targetUsername?: string;
      newUsername?: string;
      displayName?: string;
      password?: string;
      status?: UserAccountStatus;
    };

    const targetUsername = normalizeUsername(body.targetUsername || '');
    if (!targetUsername) {
      return NextResponse.json({ error: 'Thiếu tên tài khoản cần sửa' }, { status: 400 });
    }

    const existing = await kvGetJson<StoredUserRecord>(userKey(targetUsername));
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy tài khoản' }, { status: 404 });
    }

    let nextUsername = existing.username;
    if (typeof body.newUsername === 'string') {
      const trimmedNew = body.newUsername.trim();
      if (trimmedNew && trimmedNew !== existing.username) {
        const check = validateRegistrationUsername(trimmedNew);
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
        if (await isReservedAdminUsernameAsync(check.username)) {
          return NextResponse.json(
            { error: 'Không thể dùng tên đăng nhập trùng Admin' },
            { status: 409 }
          );
        }
        const collision = await kvGetJson<StoredUserRecord>(userKey(check.username));
        if (collision) {
          return NextResponse.json(
            { error: 'Tên đăng nhập mới đã tồn tại' },
            { status: 409 }
          );
        }
        nextUsername = check.username;
      }
    }

    let nextPasswordHash = existing.passwordHash;
    if (typeof body.password === 'string' && body.password.length > 0) {
      if (body.password.length < 6) {
        return NextResponse.json(
          { error: 'Mật khẩu mới phải có ít nhất 6 ký tự' },
          { status: 400 }
        );
      }
      nextPasswordHash = hashPassword(body.password);
    }

    const nextDisplayName =
      typeof body.displayName === 'string'
        ? (body.displayName.trim() || nextUsername).slice(0, 40)
        : existing.displayName;

    const nextStatus: UserAccountStatus =
      body.status === 'pending' || body.status === 'approved'
        ? body.status
        : getEffectiveUserStatus(existing);

    const updated: StoredUserRecord = {
      ...existing,
      username: nextUsername,
      displayName: nextDisplayName,
      role: 'user',
      status: nextStatus,
      passwordHash: nextPasswordHash,
    };

    await kvSetJson(userKey(nextUsername), updated);
    if (nextUsername !== existing.username) {
      await kvDelete(userKey(existing.username));
      const index = await getUserIndex();
      const replaced = index.map((u) =>
        normalizeUsername(u) === existing.username ? nextUsername : u
      );
      if (!replaced.includes(nextUsername)) replaced.push(nextUsername);
      await saveUserIndex(replaced);
    }

    return NextResponse.json({ user: toPublicUser(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được xóa tài khoản' },
      { status: 403 }
    );
  }

  try {
    const queryUser = request.nextUrl.searchParams.get('username') || '';
    const body = (await request.json().catch(() => ({}))) as { username?: string };
    const username = normalizeUsername(body.username || queryUser);
    if (!username) {
      return NextResponse.json({ error: 'Thiếu tên tài khoản cần xóa' }, { status: 400 });
    }

    const existing = await kvGetJson<StoredUserRecord>(userKey(username));
    if (existing) {
      await kvDelete(userKey(existing.username));
      await kvDelete(userDataKey(existing.id));
      await deleteUserLoginHistory(existing.id);
    } else {
      await kvDelete(userKey(username));
    }

    const index = await getUserIndex();
    await saveUserIndex(index.filter((u) => normalizeUsername(u) !== username));

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi xóa tài khoản' },
      { status: 500 }
    );
  }
}
