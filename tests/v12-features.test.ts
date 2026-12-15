import test from 'node:test';
import assert from 'node:assert/strict';
import { selectTopTrending } from '../src/lib/trending';
import { extractYouTubeEmbedUrl } from '../src/lib/youtube';
import type { UnifiedMovie } from '../src/lib/types';

test('extractYouTubeEmbedUrl parses watch, youtu.be, embed, shorts, and rejects invalid URLs', () => {
  assert.equal(
    extractYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0'
  );
  assert.equal(
    extractYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=12'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0'
  );
  assert.equal(
    extractYouTubeEmbedUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0'
  );
  assert.equal(extractYouTubeEmbedUrl('https://vimeo.com/123456'), null);
  assert.equal(extractYouTubeEmbedUrl(''), null);
});

test('selectTopTrending deduplicates and prioritizes multi-source movies within limit', () => {
  const makeMovie = (key: string, sourceCount: number, year = 2025): UnifiedMovie => ({
    canonicalKey: key,
    primarySourceId: 'kkphim',
    primarySlug: key,
    name: key,
    originName: key,
    year,
    posterUrl: 'https://phimimg.com/p.webp',
    thumbUrl: 'https://phimimg.com/t.webp',
    sources: Array.from({ length: sourceCount }, (_, i) => ({
      sourceId: `s${i}`,
      sourceName: `S${i}`,
      slug: key,
      supportsHls: i === 0,
    })),
  });

  const listA = [makeMovie('m1', 1), makeMovie('m2', 3), makeMovie('m3', 1)];
  const listB = [makeMovie('m2', 3), makeMovie('m4', 2), makeMovie('m5', 1)];

  const top = selectTopTrending([listA, listB], 3);
  assert.equal(top.length, 3);
  assert.equal(top[0].canonicalKey, 'm2');
  assert.equal(top[1].canonicalKey, 'm4');
  assert.equal(new Set(top.map((m) => m.canonicalKey)).size, 3);
});
