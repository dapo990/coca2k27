import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLAYER_PREFS, DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../src/lib/storage';
import {
  normalizeEpisodeWatchKey,
  shouldTriggerOutroSkip,
} from '../src/lib/watchUtils';

test('normalizeEpisodeWatchKey unifies numeric episode labels across sources', () => {
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-01', name: 'Tập 01' }), 'num:1');
  assert.equal(normalizeEpisodeWatchKey({ slug: '1', name: '1' }), 'num:1');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-15', name: '15' }), 'num:15');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'Full', name: 'Full' }), 'full');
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
