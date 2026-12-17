import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLAYER_PREFS, DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../src/lib/storage';
import {
  areSameEpisode,
  findBestHistoryForMovie,
  normalizeEpisodeWatchKey,
  parseClockToSeconds,
  resolveResumeSeconds,
  shouldTriggerOutroSkip,
} from '../src/lib/watchUtils';
import type { WatchHistoryEntry } from '../src/lib/types';

test('normalizeEpisodeWatchKey unifies numeric episode labels across sources', () => {
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-01', name: 'Tập 01' }), 'num:1');
  assert.equal(normalizeEpisodeWatchKey({ slug: '1', name: '1' }), 'num:1');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-15', name: '15' }), 'num:15');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'Full', name: 'Full' }), 'full');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-full', name: 'Full HD Vietsub' }), 'full');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'full-1080p', name: 'Full 1080p' }), 'full');
  assert.equal(normalizeEpisodeWatchKey({ slug: '1', name: 'Full' }, true), 'full');
});

test('parseClockToSeconds parses mm:ss, h:mm:ss, minute/second shorthands and rejects invalid strings', () => {
  assert.equal(parseClockToSeconds('18:45'), 1125);
  assert.equal(parseClockToSeconds('1:05:20'), 3920);
  assert.equal(parseClockToSeconds('25p'), 1500);
  assert.equal(parseClockToSeconds('10m'), 600);
  assert.equal(parseClockToSeconds('90s'), 90);
  assert.equal(parseClockToSeconds('00:00'), 0);
  assert.equal(parseClockToSeconds('12:75'), null);
  assert.equal(parseClockToSeconds('abc'), null);
  assert.equal(parseClockToSeconds(''), null);
});

test('areSameEpisode, resolveResumeSeconds, and findBestHistoryForMovie match cross-source progress', () => {
  assert.equal(
    areSameEpisode({ slug: 'tap-03', name: 'Tập 03' }, { slug: '3', name: '3' }),
    true
  );
  assert.equal(
    areSameEpisode({ slug: 'full', name: 'Full' }, { slug: 'tap-dac-biet', name: 'HD' }, true),
    true
  );
  assert.equal(
    areSameEpisode({ slug: 'tap-1', name: '1' }, { slug: 'tap-2', name: '2' }, false),
    false
  );

  assert.equal(resolveResumeSeconds(2, 1000), 0);
  assert.equal(resolveResumeSeconds(120, 1000), 120);
  assert.equal(resolveResumeSeconds(970, 1000), 0);
  assert.equal(resolveResumeSeconds(65), 65);

  const hist: WatchHistoryEntry[] = [
    {
      canonicalKey: 'oppenheimer::2023',
      sourceId: 'phim4k',
      slug: 'oppenheimer-vsm',
      name: 'Oppenheimer',
      originName: 'Oppenheimer',
      posterUrl: 'p',
      thumbUrl: 't',
      episodeSlug: 'full',
      episodeName: 'Full',
      serverName: 'Phim4K · Vietsub',
      currentTime: 342,
      duration: 10800,
      updatedAt: 2000,
      year: 2023,
    },
    {
      canonicalKey: 'old-movie::2020',
      sourceId: 'kkphim',
      slug: 'cu-phim',
      name: 'Phim Cũ',
      originName: 'Old Movie',
      posterUrl: 'p',
      thumbUrl: 't',
      episodeSlug: 'tap-1',
      episodeName: '1',
      serverName: 'KKPhim',
      currentTime: 90,
      duration: 3600,
      updatedAt: 1000,
    },
  ];

  // Cross-source lookup via originName/matchSlugs even if primary slug in URL differs
  const bySlug = findBestHistoryForMovie(hist, {
    canonicalKey: 'other::2023',
    slug: 'oppenheimer-kk',
    matchSlugs: ['oppenheimer-kk', 'oppenheimer-vsm'],
  });
  assert.equal(bySlug?.currentTime, 342);

  const byOrigin = findBestHistoryForMovie(hist, {
    canonicalKey: 'different-key::2023',
    slug: 'oppenheimer-nguonc',
    name: 'Oppenheimer (2023)',
    originName: 'Oppenheimer',
  });
  assert.equal(byOrigin?.currentTime, 342);
});

test('shouldTriggerOutroSkip validates duration and outro threshold safely', () => {
  assert.equal(shouldTriggerOutroSkip(100, 1400, 0), false);
  assert.equal(shouldTriggerOutroSkip(100, 110, 90), false);
  assert.equal(shouldTriggerOutroSkip(1300, 1400, 90), false);
  assert.equal(shouldTriggerOutroSkip(1310, 1400, 90), true);
  assert.equal(shouldTriggerOutroSkip(1380, 1400, 90), true);
});

test('parseAndValidateBackupJson supports v1.0 payloads and v1.3 playlists/watched/skipConfig', () => {
  const legacyV10 = JSON.stringify({
    version: 1,
    exportedAt: '2026-12-15T00:00:00.000Z',
    sources: DEFAULT_SOURCES,
    history: [],
    favorites: [],
    prefs: { stripAds: true, proxyHls: true },
  });
  const parsedLegacy = parseAndValidateBackupJson(legacyV10);
  assert.equal(parsedLegacy.prefs.skipIntroSeconds, 85);
  assert.deepEqual(parsedLegacy.watchedEpisodes, {});
  assert.deepEqual(parsedLegacy.playlists, []);

  const v13Payload = buildBackupPayload({
    sources: DEFAULT_SOURCES,
    history: [],
    favorites: [],
    prefs: DEFAULT_PLAYER_PREFS,
    watchedEpisodes: { 'moonlit reunion::2025': ['num:1', 'num:2'] },
    playlists: [
      {
        id: 'dang-cay',
        name: 'Đang cày',
        createdAt: 1,
        items: [
          {
            canonicalKey: 'moonlit reunion::2025',
            sourceId: 'kkphim',
            slug: 'tu-da-quy',
            name: 'Tử Dạ Quy',
            originName: 'Moonlit Reunion',
            posterUrl: 'p',
            thumbUrl: 't',
            addedAt: 100,
          },
        ],
      },
    ],
    skipConfig: { 'moonlit reunion::2025': { introSec: 90, outroSec: 120 } },
  });

  const restored = parseAndValidateBackupJson(JSON.stringify(v13Payload));
  assert.deepEqual(restored.watchedEpisodes?.['moonlit reunion::2025'], ['num:1', 'num:2']);
  assert.equal(restored.playlists?.[0]?.items.length, 1);
  assert.equal(restored.skipConfig?.['moonlit reunion::2025']?.introSec, 90);
});
