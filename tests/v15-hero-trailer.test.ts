import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeHeroPreviewUrl,
  extractYouTubeVideoId,
  pickRandomTrailerCandidate,
} from '../src/lib/youtube';

test('extractYouTubeVideoId and buildYouTubeHeroPreviewUrl construct valid muted loop preview URLs', () => {
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'dQw4w9WgXcQ'
  );
  const preview = buildYouTubeHeroPreviewUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.ok(preview);
  const u = new URL(preview);
  assert.equal(u.hostname, 'www.youtube-nocookie.com');
  assert.equal(u.searchParams.get('autoplay'), '1');
  assert.equal(u.searchParams.get('mute'), '1');
  assert.equal(u.searchParams.get('controls'), '0');
  assert.equal(u.searchParams.get('enablejsapi'), '1');
  assert.equal(u.searchParams.get('loop'), '1');
  assert.equal(u.searchParams.get('playlist'), 'dQw4w9WgXcQ');
  assert.equal(buildYouTubeHeroPreviewUrl('https://example.com/no-yt'), null);
});

test('pickRandomTrailerCandidate excludes active index when multiple candidates exist', () => {
  assert.equal(pickRandomTrailerCandidate([]), null);

  const single = [{ index: 2, previewUrl: 'u2' }];
  assert.deepEqual(pickRandomTrailerCandidate(single, 2), single[0]);

  const multi = [
    { index: 0, previewUrl: 'u0' },
    { index: 1, previewUrl: 'u1' },
    { index: 4, previewUrl: 'u4' },
  ];
  const chosen = pickRandomTrailerCandidate(multi, 1, () => 0.1);
  assert.equal(chosen?.index, 0);
  const chosenLast = pickRandomTrailerCandidate(multi, 1, () => 0.99);
  assert.equal(chosenLast?.index, 4);
});
