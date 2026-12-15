import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLAYER_PREFS, DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../src/lib/storage';

test('buildBackupPayload and parseAndValidateBackupJson round-trip cleanly', () => {
  const payload = buildBackupPayload({
    sources: DEFAULT_SOURCES,
    history: [
      {
        canonicalKey: 'test::2026',
        sourceId: 'kkphim',
        slug: 'test-movie',
        name: 'Phim Test',
        originName: 'Test Movie',
        posterUrl: 'https://phimimg.com/p.webp',
        thumbUrl: 'https://phimimg.com/t.webp',
        episodeSlug: 'tap-1',
        episodeName: 'Tập 1',
        serverName: 'KKPhim · Vietsub',
        currentTime: 120,
        duration: 2400,
        updatedAt: 1700000000000,
        year: 2026,
      },
    ],
    favorites: [],
    prefs: DEFAULT_PLAYER_PREFS,
  });

  const json = JSON.stringify(payload);
  const restored = parseAndValidateBackupJson(json);
  assert.equal(restored.version, 1);
  assert.equal(restored.sources.length, DEFAULT_SOURCES.length);
  assert.equal(restored.history.length, 1);
  assert.equal(restored.history[0].currentTime, 120);
});

test('parseAndValidateBackupJson rejects malformed or wrong-version JSON', () => {
  assert.throws(() => parseAndValidateBackupJson('{bad-json'));
  assert.throws(() => parseAndValidateBackupJson(JSON.stringify({ version: 2 })));
});
