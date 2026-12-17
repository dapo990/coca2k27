import type { NextRequest } from 'next/server';
import { kvDelete, kvGetJson, kvSetJson } from './db';
import type { LoginDeviceRecord } from '@/lib/types';

const LOGIN_HISTORY_PREFIX = 'phimgop:user:logins:';
const MAX_DEVICE_HISTORY = 10;

function loginHistoryKey(userId: string): string {
  return `${LOGIN_HISTORY_PREFIX}${userId}`;
}

export function extractClientIp(headers: Headers): string {
  const candidates = [
    headers.get('x-forwarded-for')?.split(',')[0],
    headers.get('x-real-ip'),
    headers.get('cf-connecting-ip'),
    headers.get('x-vercel-forwarded-for')?.split(',')[0],
  ];

  for (const raw of candidates) {
    let ip = String(raw || '').trim();
    if (!ip) continue;
    if (ip.toLowerCase().startsWith('::ffff:')) {
      ip = ip.slice(7);
    }
    if (ip === '::1' || ip === '0:0:0:0:0:0:0:1') {
      ip = '127.0.0.1';
    }
    return ip.slice(0, 64);
  }

  return 'unknown';
}

export function parseDeviceName(
  userAgent: string,
  secChUaPlatform?: string | null
): string {
  const ua = String(userAgent || '').trim();
  const uaLower = ua.toLowerCase();

  let osLabel = '';
  if (uaLower.includes('iphone')) {
    const iosMatch = /os (\d+[._]\d+)/i.exec(ua);
    const ver = iosMatch ? ` iOS ${iosMatch[1].replace('_', '.')}` : '';
    osLabel = `iPhone${ver}`;
  } else if (uaLower.includes('ipad')) {
    const iosMatch = /os (\d+[._]\d+)/i.exec(ua);
    const ver = iosMatch ? ` iPadOS ${iosMatch[1].replace('_', '.')}` : '';
    osLabel = `iPad${ver}`;
  } else if (uaLower.includes('android')) {
    const verMatch = /android\s+([\d.]+)/i.exec(ua);
    const modelMatch = /android[^;)]*;\s*([^;)]+?)(?:\s+build\/|\))/i.exec(ua);
    const rawModel = modelMatch?.[1]?.trim();
    const model =
      rawModel && rawModel !== 'K' && !rawModel.startsWith('wv') ? ` ${rawModel}` : '';
    const ver = verMatch ? ` ${verMatch[1]}` : '';
    osLabel = `Android${ver}${model}`.trim();
  } else if (uaLower.includes('windows nt 10.0')) {
    osLabel = 'Windows 10/11';
  } else if (uaLower.includes('windows')) {
    osLabel = 'Windows';
  } else if (uaLower.includes('mac os x') || uaLower.includes('macintosh')) {
    osLabel = 'macOS';
  } else if (uaLower.includes('cros')) {
    osLabel = 'ChromeOS';
  } else if (uaLower.includes('linux')) {
    osLabel = 'Linux';
  } else if (secChUaPlatform) {
    osLabel = secChUaPlatform.replace(/^"|"$/g, '').trim();
  } else {
    osLabel = 'Thiết bị khác';
  }

  let browser = '';
  if (uaLower.includes('coc_coc_browser') || uaLower.includes('coccoc')) {
    browser = 'Cốc Cốc';
  } else if (uaLower.includes('edg/') || uaLower.includes('edga/') || uaLower.includes('edgios/')) {
    browser = 'Edge';
  } else if (uaLower.includes('samsungbrowser/')) {
    browser = 'Samsung Internet';
  } else if (uaLower.includes('opr/') || uaLower.includes('opera')) {
    browser = 'Opera';
  } else if (uaLower.includes('firefox/') || uaLower.includes('fxios/')) {
    browser = 'Firefox';
  } else if (uaLower.includes('crios/') || (uaLower.includes('chrome/') && !uaLower.includes('chromium'))) {
    browser = 'Chrome';
  } else if (uaLower.includes('safari/') && !uaLower.includes('chrome/')) {
    browser = 'Safari';
  } else if (uaLower.includes('node')) {
    browser = 'Node CLI';
  }

  return browser ? `${osLabel} · ${browser}` : osLabel;
}

export function extractLoginMetaFromRequest(request: NextRequest): {
  ip: string;
  deviceName: string;
  userAgent: string;
  country?: string;
  city?: string;
} {
  const userAgent = request.headers.get('user-agent') || '';
  const platform = request.headers.get('sec-ch-ua-platform');
  const ip = extractClientIp(request.headers);
  const deviceName = parseDeviceName(userAgent, platform);
  const country = request.headers.get('x-vercel-ip-country')?.trim() || undefined;
  const rawCity = request.headers.get('x-vercel-ip-city')?.trim();
  let city: string | undefined;
  if (rawCity) {
    try {
      city = decodeURIComponent(rawCity);
    } catch {
      city = rawCity;
    }
  }

  return {
    ip,
    deviceName,
    userAgent: userAgent.slice(0, 260),
    ...(country ? { country } : {}),
    ...(city ? { city } : {}),
  };
}

export async function getUserLoginHistory(
  userId: string
): Promise<LoginDeviceRecord[]> {
  if (!userId) return [];
  try {
    const list = await kvGetJson<unknown>(loginHistoryKey(userId));
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (item): item is LoginDeviceRecord =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as LoginDeviceRecord).ip === 'string' &&
          typeof (item as LoginDeviceRecord).deviceName === 'string'
      )
      .sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0))
      .slice(0, MAX_DEVICE_HISTORY);
  } catch {
    return [];
  }
}

export async function recordUserLoginDevice(
  userId: string,
  request: NextRequest,
  options?: { throttleMs?: number }
): Promise<void> {
  if (!userId) return;
  try {
    const meta = extractLoginMetaFromRequest(request);
    const now = Date.now();
    const existing = await getUserLoginHistory(userId);
    const matchIdx = existing.findIndex(
      (entry) => entry.ip === meta.ip && entry.deviceName === meta.deviceName
    );

    if (
      matchIdx >= 0 &&
      options?.throttleMs &&
      now - (existing[matchIdx]?.lastLoginAt || 0) < options.throttleMs
    ) {
      return;
    }

    const updated = [...existing];
    if (matchIdx >= 0) {
      const prev = updated[matchIdx];
      updated[matchIdx] = {
        ...prev,
        ...meta,
        lastLoginAt: now,
        loginCount: (prev.loginCount || 1) + (options?.throttleMs ? 0 : 1),
      };
    } else {
      updated.unshift({
        ...meta,
        lastLoginAt: now,
        loginCount: 1,
      });
    }

    const normalized = updated
      .sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0))
      .slice(0, MAX_DEVICE_HISTORY);

    await kvSetJson(loginHistoryKey(userId), normalized);
  } catch {
    // Login audit failures must never block authentication
  }
}

export async function deleteUserLoginHistory(userId: string): Promise<void> {
  if (!userId) return;
  try {
    await kvDelete(loginHistoryKey(userId));
  } catch {
    // Ignore cleanup errors gracefully
  }
}
