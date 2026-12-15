import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCompactVotes,
  normalizeImdbId,
  parseRatingScore,
  resolveDisplayRating,
} from '../src/lib/ratings';
import { mergeUnifiedMovies } from '../src/lib/sources/aggregator';
import type { MovieSummary, SourceConfig } from '../src/lib/types';

test('parseRatingScore and normalizeImdbId handle valid and invalid inputs', () => {
  assert.equal(parseRatingScore(7.84), 7.8);
  assert.equal(parseRatingScore('8.1'), 8.1);
  assert.equal(parseRatingScore(0), undefined);
  assert.equal(parseRatingScore('0.0'), undefined);
  assert.equal(parseRatingScore(11), undefined);

  assert.equal(normalizeImdbId('tt0371746'), 'tt0371746');
  assert.equal(
    normalizeImdbId('https://www.imdb.com/title/tt29356163/'),
    'tt29356163'
  );
  assert.equal(normalizeImdbId(''), undefined);
  assert.equal(formatCompactVotes(2493), '2.5k');
  assert.equal(formatCompactVotes(1_250_000), '1.3M');
});

test('resolveDisplayRating prefers IMDb and falls back to TMDB', () => {
  const imdbFirst = resolveDisplayRating({
    imdbId: 'tt0371746',
    imdbScore: 7.9,
    imdbVotes: 1_100_000,
    tmdbScore: 7.6,
  });
  assert.equal(imdbFirst?.label, 'IMDb');
  assert.equal(imdbFirst?.formatted, '7.9');
  assert.equal(imdbFirst?.votesText, '1.1M');
  assert.equal(imdbFirst?.imdbUrl, 'https://www.imdb.com/title/tt0371746/');

  const tmdbFallback = resolveDisplayRating({
    imdbId: 'tt29356163',
    tmdbScore: 8.1,
  });
  assert.equal(tmdbFallback?.label, 'TMDB');
  assert.equal(tmdbFallback?.formatted, '8.1');
  assert.equal(tmdbFallback?.imdbUrl, 'https://www.imdb.com/title/tt29356163/');

  assert.equal(resolveDisplayRating({}), null);
});

test('mergeUnifiedMovies combines IMDb and TMDB scores across duplicate sources', () => {
  const kkphim: SourceConfig = {
    id: 'kkphim',
    name: 'KKPhim',
    baseUrl: 'https://phimapi.com',
    adapter: 'ophim-v1',
    enabled: true,
    builtIn: true,
    priority: 1,
    supportsHls: true,
  };
  const phim4k: SourceConfig = {
    id: 'phim4k',
    name: 'Phim4K',
    baseUrl: 'https://vsmov.com/api',
    adapter: 'vsmov-v1',
    enabled: true,
    builtIn: true,
    priority: 2,
    supportsHls: true,
  };

  const itemA: MovieSummary = {
    sourceId: 'kkphim',
    sourceName: 'KKPhim',
    supportsHls: true,
    slug: 'nguoi-sat',
    name: 'Người Sắt',
    originName: 'Iron Man',
    year: 2008,
    posterUrl: 'a.jpg',
    thumbUrl: 'a.jpg',
    imdbId: 'tt0371746',
    imdbScore: 7.9,
    imdbVotes: 1100000,
  };
  const itemB: MovieSummary = {
    sourceId: 'phim4k',
    sourceName: 'Phim4K',
    supportsHls: true,
    slug: 'iron-man',
    name: 'Người Sắt',
    originName: 'Iron Man',
    year: 2008,
    posterUrl: 'b.jpg',
    thumbUrl: 'b.jpg',
    tmdbScore: 7.6,
  };

  const merged = mergeUnifiedMovies([
    { source: kkphim, items: [itemA] },
    { source: phim4k, items: [itemB] },
  ]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0].imdbId, 'tt0371746');
  assert.equal(merged[0].imdbScore, 7.9);
  assert.equal(merged[0].tmdbScore, 7.6);
});
