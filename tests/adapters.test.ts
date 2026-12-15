import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOphimImageUrl,
  stripHtmlTags,
} from '../src/lib/sources/adapters/ophimAdapter';

test('normalizeOphimImageUrl handles absolute and relative URLs', () => {
  assert.equal(
    normalizeOphimImageUrl('https://phimimg.com/uploads/movies/a.webp', 'https://img.ophim.live'),
    'https://phimimg.com/uploads/movies/a.webp'
  );
  assert.equal(
    normalizeOphimImageUrl('uploads/movies/2026/b.webp', 'https://phimimg.com/'),
    'https://phimimg.com/uploads/movies/2026/b.webp'
  );
  assert.equal(
    normalizeOphimImageUrl('/uploads/movies/c.webp', 'https://phimimg.com'),
    'https://phimimg.com/uploads/movies/c.webp'
  );
  assert.equal(normalizeOphimImageUrl(''), '');
  assert.equal(normalizeOphimImageUrl({} as unknown as string), '');
});

test('stripHtmlTags removes tags and decodes common entities', () => {
  const input = '<p>Nội dung &amp; <b>phim</b>&nbsp;mới &#39;hay&#39;</p>';
  assert.equal(stripHtmlTags(input), "Nội dung & phim mới 'hay'");
});
