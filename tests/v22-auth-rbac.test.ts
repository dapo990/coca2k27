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
  sanitizeDetailForPublic,
  sanitizeMoviesForPublic,
} from '../src/lib/server/publicSanitize';
import { DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import {
  formatBytes,
  getCurrentMetricsMonth,
  getMonthlyVercelTraffic,
  recordVercelTraffic,
  resetMonthlyVercelTraffic,
} from '../src/lib/server/trafficMetrics';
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

  const metrics = await getMonthlyVercelTraffic(testMonth);
  assert.equal(metrics.month, testMonth);
  assert.equal(metrics.hlsRequests, 1);
  assert.equal(metrics.hlsBytes, 12000);
  assert.equal(metrics.segmentRequests, 1);
  assert.equal(metrics.segmentBytes, 1_500_000);
  assert.equal(metrics.subtitleRequests, 1);
  assert.equal(metrics.resolveRequests, 1);
  assert.equal(metrics.totalProxyRequests, 4);
  assert.equal(metrics.totalProxyBytes, 1_522_000);
  assert.ok(metrics.updatedAt > 0);

  const afterReset = await resetMonthlyVercelTraffic(testMonth);
  assert.equal(afterReset.totalProxyRequests, 0);
  assert.equal(afterReset.totalProxyBytes, 0);
});
