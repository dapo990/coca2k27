import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLAYER_PREFS, DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import { buildBackupPayload, parseAndValidateBackupJson } from '../src/lib/storage';
import { generateSnowflakes, shouldShowSnowfall } from '../src/lib/christmas';

test('christmasTheme defaults to true and round-trips through backup payload', () => {
  assert.equal(DEFAULT_PLAYER_PREFS.christmasTheme, true);

  const disabledPayload = buildBackupPayload({
    sources: DEFAULT_SOURCES,
    history: [],
    favorites: [],
    prefs: { ...DEFAULT_PLAYER_PREFS, christmasTheme: false },
  });
  const parsedDisabled = parseAndValidateBackupJson(JSON.stringify(disabledPayload));
  assert.equal(parsedDisabled.prefs.christmasTheme, false);

  const legacyObj = JSON.parse(JSON.stringify(disabledPayload));
  delete legacyObj.prefs.christmasTheme;
  const parsedLegacy = parseAndValidateBackupJson(JSON.stringify(legacyObj));
  assert.equal(parsedLegacy.prefs.christmasTheme, true);
});

test('generateSnowflakes is deterministic with valid ranges', () => {
  const first = generateSnowflakes(28);
  const second = generateSnowflakes(28);

  assert.equal(first.length, 28);
  assert.deepEqual(first, second);

  for (const flake of first) {
    assert.ok(flake.leftPct >= 2 && flake.leftPct <= 98);
    assert.ok(flake.durationSec >= 9 && flake.durationSec <= 19);
    assert.ok(flake.delaySec <= 0 && flake.delaySec >= -18);
    assert.ok(flake.driftPx >= -28 && flake.driftPx <= 28);
    assert.ok(flake.opacity >= 0.25 && flake.opacity <= 0.68);
  }
});

test('shouldShowSnowfall pauses on /watch routes and when disabled', () => {
  assert.equal(shouldShowSnowfall(true, '/'), true);
  assert.equal(shouldShowSnowfall(true, '/browse/phim-bo'), true);
  assert.equal(shouldShowSnowfall(true, '/watch/kkphim/naruto'), false);
  assert.equal(shouldShowSnowfall(false, '/'), false);
});
