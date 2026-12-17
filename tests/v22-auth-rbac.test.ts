import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_OWNER_ID,
  canUserAccessPlayback,
  determineNewUserRole,
  getEffectiveUserStatus,
  hashPassword,
  isReservedAdminUsername,
  isValidUsername,
  normalizeUsername,
  signSessionToken,
  toPublicUser,
  validateRegistrationUsername,
  verifyAdminLogin,
  verifyPassword,
  verifySessionToken,
} from '../src/lib/server/auth';
import {
  clearGlobalConfigCache,
  getGlobalSources,
  getSiteSettings,
  saveGlobalSources,
  saveSiteSettings,
} from '../src/lib/server/db';
import {
  sanitizeDetailForPublic,
  sanitizeMoviesForPublic,
} from '../src/lib/server/publicSanitize';
import { DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import {
  formatBytes,
  getCurrentMetricsDay,
  getCurrentMetricsMonth,
  getDailyVercelTrafficHistory,
  getMonthlyVercelTraffic,
  getRecentMetricsDays,
  recordVercelTraffic,
  resetDailyVercelTraffic,
  resetMonthlyVercelTraffic,
} from '../src/lib/server/trafficMetrics';
import {
  deleteUserLoginHistory,
  extractClientIp,
  getUserLoginHistory,
  parseDeviceName,
  recordUserLoginDevice,
} from '../src/lib/server/loginAudit';
import type { NextRequest } from 'next/server';
import type { UnifiedMovie, UnifiedMovieDetail } from '../src/lib/types';

test('password hashing & scrypt verification validate matching passwords only', () => {
  const hash = hashPassword('supersecret123');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('supersecret123', hash), true);
  assert.equal(verifyPassword('wrongpass', hash), false);
  assert.equal(verifyPassword('supersecret123', 'malformed'), false);
});

test('HMAC session tokens sign, verify, and reject tampering or expiration', () => {
  const now = 1_700_000_000_000;
  const token = signSessionToken(
    { id: 'usr_1', username: 'dapo990', role: 'admin' },
    now
  );
  const decoded = verifySessionToken(token, now + 1000);
  assert.equal(decoded?.uid, 'usr_1');
  assert.equal(decoded?.username, 'dapo990');
  assert.equal(decoded?.role, 'admin');

  // Expired after 31 days
  assert.equal(verifySessionToken(token, now + 31 * 24 * 60 * 60 * 1000), null);

  // Tampered token signature fails
  const tampered = token.slice(0, -3) + 'xxx';
  assert.equal(verifySessionToken(tampered, now + 1000), null);
});

test('public registration always returns user role & sole Admin authenticates only via env credentials', () => {
  assert.equal(normalizeUsername('  DaPo_990 '), 'dapo_990');
  assert.equal(isValidUsername('dapo_990'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('bad name!'), false);

  assert.equal(determineNewUserRole('firstuser', 0), 'user');
  assert.equal(determineNewUserRole('admin', 0), 'user');
  assert.equal(determineNewUserRole('seconduser', 5), 'user');

  assert.equal(isReservedAdminUsername('admin', {}), true);
  assert.equal(
    isReservedAdminUsername('owner', {
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'pw',
    } as unknown as NodeJS.ProcessEnv),
    true
  );
  assert.equal(
    isReservedAdminUsername('guest1', {
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'pw',
    } as unknown as NodeJS.ProcessEnv),
    false
  );

  const envPlain = {
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: '@dm1n',
    ADMIN_DISPLAY_NAME: 'Chủ rạp',
  } as unknown as NodeJS.ProcessEnv;

  const okAdmin = verifyAdminLogin('admin', '@dm1n', envPlain);
  assert.equal(okAdmin?.id, ADMIN_OWNER_ID);
  assert.equal(okAdmin?.role, 'admin');
  assert.equal(okAdmin?.username, 'admin');
  assert.equal(okAdmin?.displayName, 'Chủ rạp');

  assert.equal(verifyAdminLogin('admin', 'wrong', envPlain), null);
  assert.equal(verifyAdminLogin('other', '@dm1n', envPlain), null);
  assert.equal(verifyAdminLogin('admin', '@dm1n', {} as NodeJS.ProcessEnv), null);

  const envHashed = {
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD_HASH: hashPassword('@dm1n'),
  } as unknown as NodeJS.ProcessEnv;
  assert.equal(verifyAdminLogin('admin', '@dm1n', envHashed)?.role, 'admin');
  assert.equal(verifyAdminLogin('admin', 'wrong', envHashed), null);

  const forcedUser = toPublicUser({
    id: 'usr_db_1',
    username: 'someone',
    displayName: 'Someone',
    role: 'admin',
    passwordHash: 'x:y',
    createdAt: 123,
  });
  assert.equal(forcedUser.role, 'user');
});

test('validateRegistrationUsername rejects uppercase letters and invalid formats', () => {
  for (const bad of ['TestUser', 'ADMIN', 'Minh2007']) {
    const res = validateRegistrationUsername(bad);
    assert.equal(res.ok, false);
    if (!res.ok) assert.ok(res.error.includes('chữ in hoa'));
  }

  for (const invalid of ['ab', 'bad name!', 'tiếngviệt']) {
    assert.equal(validateRegistrationUsername(invalid).ok, false);
  }

  assert.deepEqual(validateRegistrationUsername('minh_2007'), {
    ok: true,
    username: 'minh_2007',
  });
  assert.deepEqual(validateRegistrationUsername(' user.test-1 '), {
    ok: true,
    username: 'user.test-1',
  });
});

test('approval status and playback access control enforce pending vs approved and admin bypass', () => {
  assert.equal(getEffectiveUserStatus({ status: 'pending' }), 'pending');
  assert.equal(getEffectiveUserStatus({ status: 'approved' }), 'approved');
  assert.equal(getEffectiveUserStatus({}), 'approved');

  const pendingPublic = toPublicUser({
    id: 'usr_p1',
    username: 'cho_duyet',
    displayName: 'Cho Duyet',
    role: 'user',
    status: 'pending',
    passwordHash: 'x:y',
    createdAt: 100,
  });
  assert.equal(pendingPublic.status, 'pending');
  assert.equal(canUserAccessPlayback(null), false);
  assert.equal(canUserAccessPlayback(pendingPublic), false);

  const approvedPublic = { ...pendingPublic, status: 'approved' as const };
  assert.equal(canUserAccessPlayback(approvedPublic), true);
  assert.equal(
    canUserAccessPlayback({
      id: ADMIN_OWNER_ID,
      username: 'admin',
      displayName: 'Admin',
      role: 'admin',
      status: 'approved',
      createdAt: 0,
    }),
    true
  );
});

test('public sanitizer replaces KKPhim/Phim4K/NguonC with neutral Server 1/2/3 labels', () => {
  const movie: UnifiedMovie = {
    canonicalKey: 'iron-man::2008',
    primarySourceId: 'kkphim',
    primarySlug: 'nguoi-sat',
    name: 'Người Sắt',
    originName: 'Iron Man',
    year: 2008,
    posterUrl: '',
    thumbUrl: '',
    sources: [
      { sourceId: 'kkphim', sourceName: 'KKPhim', slug: 'nguoi-sat', supportsHls: true },
      { sourceId: 'phim4k', sourceName: 'Phim4K', slug: 'iron-man', supportsHls: true },
      { sourceId: 'nguonc', sourceName: 'NguonC', slug: 'nguoi-sat', supportsHls: false },
    ],
  };

  const sanitizedList = sanitizeMoviesForPublic([movie], DEFAULT_SOURCES);
  assert.deepEqual(
    sanitizedList[0].sources.map((s) => s.sourceName),
    ['Server 1', 'Server 2', 'Server 3']
  );

  const detail: UnifiedMovieDetail = {
    primarySourceId: 'kkphim',
    primarySlug: 'nguoi-sat',
    movie: {
      name: 'Người Sắt',
      originName: 'Iron Man',
      slug: 'nguoi-sat',
      content: '',
      posterUrl: '',
      thumbUrl: '',
      actors: [],
      directors: [],
      categories: [],
      countries: [],
    },
    matches: [
      {
        sourceId: 'kkphim',
        sourceName: 'KKPhim',
        slug: 'nguoi-sat',
        supportsHls: true,
        servers: [],
        latencyMs: 120,
      },
      {
        sourceId: 'nguonc',
        sourceName: 'NguonC',
        slug: 'nguoi-sat',
        supportsHls: false,
        servers: [],
        latencyMs: 90,
      },
    ],
  };

  const sanitizedDetail = sanitizeDetailForPublic(detail, DEFAULT_SOURCES);
  assert.deepEqual(
    sanitizedDetail.matches.map((m) => m.sourceName),
    ['Server 1', 'Server 3']
  );
});

test('trafficMetrics records, aggregates, formats, and resets monthly Vercel proxy traffic cleanly', async () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2.5 * 1024 * 1024), '2.50 MB');
  assert.match(getCurrentMetricsMonth(), /^\d{4}-\d{2}$/);

  const testMonth = '2099-12';
  await resetMonthlyVercelTraffic(testMonth);

  await recordVercelTraffic('hls', 12000, testMonth);
  await recordVercelTraffic('segment', 1_500_000, testMonth);
  await recordVercelTraffic('subtitle', 8000, testMonth);
  await recordVercelTraffic('resolve', 2000, testMonth);
  await recordVercelTraffic('translate', 3000, testMonth);

  const metrics = await getMonthlyVercelTraffic(testMonth);
  assert.equal(metrics.month, testMonth);
  assert.equal(metrics.hlsRequests, 1);
  assert.equal(metrics.hlsBytes, 12000);
  assert.equal(metrics.segmentRequests, 1);
  assert.equal(metrics.segmentBytes, 1_500_000);
  assert.equal(metrics.subtitleRequests, 1);
  assert.equal(metrics.resolveRequests, 1);
  assert.equal(metrics.translateRequests, 1);
  assert.equal(metrics.translateBytes, 3000);
  assert.equal(metrics.totalProxyRequests, 5);
  assert.equal(metrics.totalProxyBytes, 1_525_000);
  assert.ok(metrics.updatedAt > 0);

  const afterReset = await resetMonthlyVercelTraffic(testMonth);
  assert.equal(afterReset.totalProxyRequests, 0);
  assert.equal(afterReset.totalProxyBytes, 0);

  // Daily time-series metrics (UTC+7 day buckets, deltas, cumulative totals, peak day)
  const fixedNow = new Date('2099-12-17T06:00:00Z'); // 2099-12-17 13:00 UTC+7
  const recent3 = getRecentMetricsDays(3, fixedNow);
  assert.deepEqual(recent3, ['2099-12-15', '2099-12-16', '2099-12-17']);
  assert.equal(getCurrentMetricsDay(fixedNow), '2099-12-17');

  for (const d of recent3) await resetDailyVercelTraffic(d);
  await recordVercelTraffic('hls', 100_000, testMonth, '2099-12-15');
  await recordVercelTraffic('segment', 500_000, testMonth, '2099-12-16');
  await recordVercelTraffic('resolve', 2000, testMonth, '2099-12-17');

  const daily = await getDailyVercelTrafficHistory(3, fixedNow);
  assert.equal(daily.points.length, 3);
  assert.equal(daily.points[0].totalProxyBytes, 100_000);
  assert.equal(daily.points[0].deltaBytes, 0);
  assert.equal(daily.points[1].totalProxyBytes, 500_000);
  assert.equal(daily.points[1].deltaBytes, 400_000);
  assert.equal(daily.points[1].cumulativeBytes, 600_000);
  assert.equal(daily.points[2].totalProxyBytes, 2000);
  assert.equal(daily.points[2].deltaBytes, -498_000);
  assert.equal(daily.summary.peakDate, '2099-12-16');
  assert.equal(daily.summary.peakBytes, 500_000);
  assert.equal(daily.summary.todayBytes, 2000);
  assert.equal(daily.summary.yesterdayBytes, 500_000);
  assert.equal(daily.summary.todayDeltaBytes, -498_000);

  for (const d of recent3) await resetDailyVercelTraffic(d);
  await resetMonthlyVercelTraffic(testMonth);
});

test('loginAudit extracts IP, parses device names, deduplicates and throttles device history', async () => {
  const ipHeaders = new Headers({ 'x-forwarded-for': '113.161.42.88, 10.0.0.1' });
  assert.equal(extractClientIp(ipHeaders), '113.161.42.88');
  assert.equal(extractClientIp(new Headers({ 'x-real-ip': '::ffff:14.231.12.9' })), '14.231.12.9');
  assert.equal(extractClientIp(new Headers({ 'x-real-ip': '::1' })), '127.0.0.1');

  assert.equal(
    parseDeviceName(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    ),
    'iPhone iOS 18.1 · Safari'
  );
  assert.equal(
    parseDeviceName(
      'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
    ),
    'Android 14 SM-S918B · Chrome'
  );
  assert.equal(
    parseDeviceName(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
    ),
    'Windows 10/11 · Edge'
  );

  const testUid = 'usr_test_login_audit_999';
  await deleteUserLoginHistory(testUid);

  const makeMockReq = (ip: string, ua: string, city?: string) =>
    ({
      headers: new Headers({
        'x-forwarded-for': ip,
        'user-agent': ua,
        ...(city ? { 'x-vercel-ip-city': encodeURIComponent(city), 'x-vercel-ip-country': 'VN' } : {}),
      }),
    }) as unknown as NextRequest;

  const iphoneUa =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile Safari/604.1';
  const winUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

  await recordUserLoginDevice(testUid, makeMockReq('113.161.42.88', iphoneUa, 'Ho Chi Minh'));
  // Throttled duplicate from /api/auth/me within 15 min should not increment count
  await recordUserLoginDevice(testUid, makeMockReq('113.161.42.88', iphoneUa), {
    throttleMs: 15 * 60 * 1000,
  });
  let hist = await getUserLoginHistory(testUid);
  assert.equal(hist.length, 1);
  assert.equal(hist[0].loginCount, 1);
  assert.equal(hist[0].city, 'Ho Chi Minh');

  // Unthrottled explicit login from same device increments count to 2
  await recordUserLoginDevice(testUid, makeMockReq('113.161.42.88', iphoneUa));
  // Explicit login from a second device adds a second entry
  await recordUserLoginDevice(testUid, makeMockReq('14.231.99.1', winUa));
  hist = await getUserLoginHistory(testUid);
  assert.equal(hist.length, 2);
  assert.equal(hist[0].ip, '14.231.99.1');
  assert.equal(hist[1].loginCount, 2);

  await deleteUserLoginHistory(testUid);
  assert.deepEqual(await getUserLoginHistory(testUid), []);
});

test('global:sources & global:settings RAM cache serves cloned reads, updates on save, and clears cleanly', async () => {
  clearGlobalConfigCache();
  const prevSettings = await getSiteSettings();
  const prevSources = await getGlobalSources();

  try {
    // Mutating returned object/array must not poison the in-memory cache
    const firstSettings = await getSiteSettings();
    firstSettings.segmentProxyUrl = 'https://mutated-only-in-caller.invalid';
    const secondSettings = await getSiteSettings();
    assert.notEqual(secondSettings.segmentProxyUrl, 'https://mutated-only-in-caller.invalid');

    const firstSources = await getGlobalSources();
    const originalName = firstSources[0]?.name;
    if (firstSources[0]) {
      firstSources[0].name = 'Mutated Caller Name';
    }
    const secondSources = await getGlobalSources();
    assert.equal(secondSources[0]?.name, originalName);

    // saveSiteSettings immediately updates cached state and preserves untouched fields
    await saveSiteSettings({
      segmentProxyUrl: 'https://cache-test.workers.dev',
      homeRowSort: 'imdb',
    });
    const afterPartialSave = await saveSiteSettings({ homeRowSort: 'year' });
    assert.equal(afterPartialSave.segmentProxyUrl, 'https://cache-test.workers.dev');
    assert.equal(afterPartialSave.homeRowSort, 'year');

    const cachedRead = await getSiteSettings();
    assert.equal(cachedRead.segmentProxyUrl, 'https://cache-test.workers.dev');
    assert.equal(cachedRead.homeRowSort, 'year');

    clearGlobalConfigCache();
    const freshFromDisk = await getSiteSettings();
    assert.equal(freshFromDisk.segmentProxyUrl, 'https://cache-test.workers.dev');
    assert.equal(freshFromDisk.homeRowSort, 'year');
  } finally {
    await saveSiteSettings(prevSettings);
    await saveGlobalSources(prevSources);
    clearGlobalConfigCache();
  }
});
