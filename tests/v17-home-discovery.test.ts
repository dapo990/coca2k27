import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOVER_TRAILER_DELAY_MS,
  pickRandomCatalogPage,
  shuffleMovies,
} from '../src/lib/homeDiscovery';

test('shuffleMovies preserves items without mutating input array', () => {
  const input = [1, 2, 3, 4, 5, 6];
  const snapshot = [...input];
  const shuffled = shuffleMovies(input, () => 0.15);

  assert.deepEqual(input, snapshot);
  assert.equal(shuffled.length, input.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), snapshot);
  assert.notDeepEqual(shuffled, input);
});

test('pickRandomCatalogPage respects bounds and clamps invalid maxPage', () => {
  assert.equal(pickRandomCatalogPage(4, () => 0), 1);
  assert.equal(pickRandomCatalogPage(4, () => 0.9999), 4);
  assert.equal(pickRandomCatalogPage(0, () => 0.5), 1);
  assert.equal(HOVER_TRAILER_DELAY_MS, 5000);
});
