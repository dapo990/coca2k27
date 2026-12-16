import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextRequest, NextResponse } from 'next/server';
import { kvGetJson, kvSetJson } from './db';
import { DEFAULT_PLAYER_PREFS, DEFAULT_PLAYLISTS } from '@/lib/sources/defaults';
import type { PublicUser, UserAccountStatus, UserCloudData, UserRole } from '@/lib/types';

export const SESSION_COOKIE_NAME = 'phimgop_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const USERS_INDEX_KEY = 'phimgop:users:index';
export const ADMIN_OWNER_ID = 'usr_admin_owner';
export const ADMIN_OVERRIDE_KEY = 'phimgop:admin:override';

export interface ConfiguredAdminCredentials {
  username: string;
  password: string;
  passwordHash: string;
  displayName: string;
}

export interface StoredAdminOverride {
  username: string;
  displayName: string;
  passwordHash: string;
  updatedAt: number;
}

export interface StoredUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  status?: UserAccountStatus;
  passwordHash: string;
  createdAt: number;
}

export interface SessionPayload {
  uid: string;
  username: string;
  role: UserRole;
  exp: number;
}

let cachedSecret: string | null = null;

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  if (cachedSecret) return cachedSecret;

  if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
    const secretPath = path.join(process.cwd(), '.data', '.secret');
    try {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 16) {
        cachedSecret = existing;
        return cachedSecret;
      }
    } catch {
      // Generate below
    }
    try {
      const generated = crypto.randomBytes(32).toString('hex');
      fs.mkdirSync(path.dirname(secretPath), { recursive: true });
      fs.writeFileSync(secretPath, generated, 'utf8');
      cachedSecret = generated;
      return cachedSecret;
    } catch {
      // Fall through to deterministic runtime fallback
    }
  }

  const seed =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    'phimgop-coca2k27-default-signing-secret';
  cachedSecret = crypto.createHash('sha256').update(seed).digest('hex');
  return cachedSecret;
}

export function normalizeUsername(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9_.-]{3,24}$/.test(username);
}

export function validateRegistrationUsername(
  raw: string
): { ok: true; username: string } | { ok: false; error: string } {
  const trimmed = String(raw || '').trim();
  if (/[A-Z]/.test(trimmed)) {
    return {
      ok: false,
      error:
        'Tên đăng nhập không được chứa chữ in hoa (chỉ gồm chữ thường a–z, số hoặc dấu . _ -)',
    };
  }
  if (!isValidUsername(trimmed)) {
    return {
      ok: false,
      error:
        'Tên đăng nhập dài 3–24 ký tự, chỉ gồm chữ thường, số hoặc dấu . _ -',
    };
  }
  return { ok: true, username: trimmed };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = String(stored || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signSessionToken(
  user: Pick<PublicUser, 'id' | 'username' | 'role'>,
  nowMs = Date.now()
): string {
  const payload: SessionPayload = {
    uid: user.id,
    username: user.username,
    role: user.role,
    exp: nowMs + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
  nowMs = Date.now()
): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.username !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'user') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowMs
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getConfiguredAdminCredentials(
  env: NodeJS.ProcessEnv = process.env
): ConfiguredAdminCredentials | null {
  const username = normalizeUsername(env.ADMIN_USERNAME || '');
  const password = String(env.ADMIN_PASSWORD || '');
  const passwordHash = String(env.ADMIN_PASSWORD_HASH || '').trim();
  const displayName = String(env.ADMIN_DISPLAY_NAME || '').trim() || 'Admin';

  if (!isValidUsername(username) || (!password && !passwordHash)) {
    return null;
  }

  return {
    username,
    password,
    passwordHash,
    displayName,
  };
}

export function isReservedAdminUsername(
  username: string,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const normalized = normalizeUsername(username);
  if (normalized === 'admin') return true;
  const cfg = getConfiguredAdminCredentials(env);
  return Boolean(cfg && normalized === cfg.username);
}

export function verifyAdminLogin(
  username: string,
  password: string,
  env: NodeJS.ProcessEnv = process.env
): PublicUser | null {
  const cfg = getConfiguredAdminCredentials(env);
  if (!cfg) return null;

  const normalized = normalizeUsername(username);
  if (!constantTimeStringEqual(normalized, cfg.username)) {
    return null;
  }

  const passwordValid = cfg.passwordHash
    ? verifyPassword(password, cfg.passwordHash)
    : constantTimeStringEqual(password, cfg.password);

  if (!passwordValid) return null;

  return {
    id: ADMIN_OWNER_ID,
    username: cfg.username,
    displayName: cfg.displayName,
    role: 'admin',
    status: 'approved',
    createdAt: 0,
  };
}

export interface EffectiveAdminProfile {
  username: string;
  displayName: string;
  passwordHash: string;
  password: string;
  isOverridden: boolean;
}

export async function getEffectiveAdminProfile(
  env: NodeJS.ProcessEnv = process.env
): Promise<EffectiveAdminProfile | null> {
  try {
    const override = await kvGetJson<StoredAdminOverride>(ADMIN_OVERRIDE_KEY);
    if (
      override &&
      typeof override.username === 'string' &&
      isValidUsername(normalizeUsername(override.username)) &&
      typeof override.passwordHash === 'string' &&
      override.passwordHash.includes(':')
    ) {
      return {
        username: normalizeUsername(override.username),
        displayName: String(override.displayName || '').trim() || 'Admin',
        passwordHash: override.passwordHash,
        password: '',
        isOverridden: true,
      };
    }
  } catch {
    // Fall back to environment credentials cleanly
  }

  const cfg = getConfiguredAdminCredentials(env);
  if (!cfg) return null;
  return {
    username: cfg.username,
    displayName: cfg.displayName,
    passwordHash: cfg.passwordHash,
    password: cfg.password,
    isOverridden: false,
  };
}

export async function isReservedAdminUsernameAsync(
  username: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<boolean> {
  if (isReservedAdminUsername(username, env)) return true;
  const profile = await getEffectiveAdminProfile(env);
  const normalized = normalizeUsername(username);
  return Boolean(profile && normalized === profile.username);
}

export async function verifyAdminLoginAsync(
  username: string,
  password: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<PublicUser | null> {
  const profile = await getEffectiveAdminProfile(env);
  if (!profile) return null;

  const normalized = normalizeUsername(username);
  if (!constantTimeStringEqual(normalized, profile.username)) {
    return null;
  }

  const passwordValid = profile.passwordHash
    ? verifyPassword(password, profile.passwordHash)
    : constantTimeStringEqual(password, profile.password);

  if (!passwordValid) return null;

  return {
    id: ADMIN_OWNER_ID,
    username: profile.username,
    displayName: profile.displayName,
    role: 'admin',
    status: 'approved',
    createdAt: 0,
  };
}

export function getEffectiveUserStatus(
  record: Pick<StoredUserRecord, 'status'>
): UserAccountStatus {
  return record.status === 'pending' ? 'pending' : 'approved';
}

export function canUserAccessPlayback(user: PublicUser | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return (user.status ?? 'approved') === 'approved';
}

export function determineNewUserRole(
  _username?: string,
  _existingUsersCount?: number,
  _unusedEnv?: string
): UserRole {
  return 'user';
}

export function userKey(username: string): string {
  return `phimgop:user:${normalizeUsername(username)}`;
}

export function userDataKey(uid: string): string {
  return `phimgop:userdata:${uid}`;
}

export async function getUserIndex(): Promise<string[]> {
  const index = await kvGetJson<string[]>(USERS_INDEX_KEY);
  return Array.isArray(index) ? index : [];
}

export async function saveUserIndex(index: string[]): Promise<void> {
  await kvSetJson(USERS_INDEX_KEY, Array.from(new Set(index)));
}

export function toPublicUser(record: StoredUserRecord): PublicUser {
  return {
    id: record.id,
    username: record.username,
    displayName: record.displayName,
    role: 'user',
    status: getEffectiveUserStatus(record),
    createdAt: record.createdAt,
  };
}

export async function getSessionUserFromRequest(
  request: NextRequest
): Promise<PublicUser | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.uid === ADMIN_OWNER_ID) {
    const profile = await getEffectiveAdminProfile();
    if (!profile || payload.role !== 'admin' || payload.username !== profile.username) {
      return null;
    }
    return {
      id: ADMIN_OWNER_ID,
      username: profile.username,
      displayName: profile.displayName,
      role: 'admin',
      status: 'approved',
      createdAt: 0,
    };
  }

  try {
    const record = await kvGetJson<StoredUserRecord>(userKey(payload.username));
    if (
      record &&
      record.id === payload.uid &&
      getEffectiveUserStatus(record) === 'approved'
    ) {
      return toPublicUser(record);
    }
  } catch {
    return null;
  }

  return null;
}

export function isSecureRequest(request?: NextRequest): boolean {
  if (!request) return Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
  const proto = request.headers.get('x-forwarded-proto') || request.nextUrl.protocol;
  return proto.includes('https');
}

export function setSessionCookie(
  res: NextResponse,
  user: PublicUser,
  request?: NextRequest
): void {
  const token = signSessionToken(user);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(request),
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(res: NextResponse, request?: NextRequest): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(request),
    path: '/',
    maxAge: 0,
  });
}

export function sanitizeUserCloudData(raw: unknown): UserCloudData {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const history = Array.isArray(obj.history) ? obj.history.slice(0, 120) : [];
  const favorites = Array.isArray(obj.favorites) ? obj.favorites.slice(0, 500) : [];
  const watchedEpisodes =
    obj.watchedEpisodes &&
    typeof obj.watchedEpisodes === 'object' &&
    !Array.isArray(obj.watchedEpisodes)
      ? (obj.watchedEpisodes as UserCloudData['watchedEpisodes'])
      : {};
  const playlists =
    Array.isArray(obj.playlists) && obj.playlists.length > 0
      ? obj.playlists.slice(0, 50)
      : DEFAULT_PLAYLISTS;
  const skipConfig =
    obj.skipConfig &&
    typeof obj.skipConfig === 'object' &&
    !Array.isArray(obj.skipConfig)
      ? (obj.skipConfig as UserCloudData['skipConfig'])
      : {};
  const prefs =
    obj.prefs && typeof obj.prefs === 'object'
      ? { ...DEFAULT_PLAYER_PREFS, ...(obj.prefs as Partial<UserCloudData['prefs']>) }
      : { ...DEFAULT_PLAYER_PREFS };
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
      ? obj.updatedAt
      : Date.now();

  return {
    history: history as UserCloudData['history'],
    favorites: favorites as UserCloudData['favorites'],
    watchedEpisodes,
    playlists: playlists as UserCloudData['playlists'],
    skipConfig,
    prefs,
    updatedAt,
  };
}
