import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalKey,
  mergeUnifiedMovies,
  normalizeMatchKey,
} from '../src/lib/sources/aggregator';
import type { SourceConfig } from '../src/lib/types';

const KK: SourceConfig = {
  id: 'kkphim',
  name: 'KKPhim',
  baseUrl: 'https://phimapi.com',
  adapter: 'ophim-v1',
  enabled: true,
  builtIn: true,
  priority: 1,
  supportsHls: true,
};

const NC: SourceConfig = {
  id: 'nguonc',
  name: 'NguonC',
  baseUrl: 'https://phim.nguonc.com',
  adapter: 'nguonc-v1',
  enabled: true,
  builtIn: true,
  priority: 2,
  supportsHls: false,
};

test('normalizeMatchKey folds Vietnamese accents and removes noise tokens', () => {
  assert.equal(
    normalizeMatchKey('Vân Sơ Lệnh (Vietsub - FHD)'),
    'van so lenh'
  );
  assert.equal(
    normalizeMatchKey('Thám Tử Lừng Danh Conan'),
    'tham tu lung danh conan'
  );
});

test('buildCanonicalKey prefers originName and pairs with year', () => {
  assert.equal(
    buildCanonicalKey({
      name: 'Cổ Nhạc Phong Hoa Lục',
      originName: 'The Melody of Love',
      year: 2026,
    }),
    'the melody of love::2026'
  );
});

test('mergeUnifiedMovies deduplicates across sources and prefers HLS primary source', () => {
  const merged = mergeUnifiedMovies(
    [
      {
        source: NC,
        items: [
          {
            sourceId: 'nguonc',
            sourceName: 'NguonC',
            supportsHls: false,
            slug: 'van-so-lenh-nc',
            name: 'Vân Sơ Lệnh',
            originName: "Yunchu's Vengeance",
            year: 2026,
            posterUrl: 'https://img.nguonc.com/a.webp',
            thumbUrl: 'https://img.nguonc.com/t.webp',
          },
        ],
      },
      {
        source: KK,
        items: [
          {
            sourceId: 'kkphim',
            sourceName: 'KKPhim',
            supportsHls: true,
            slug: 'van-so-lenh',
            name: 'Vân Sơ Lệnh',
            originName: "Yunchu's Vengeance",
            year: 2026,
            posterUrl: 'https://phimimg.com/a.webp',
            thumbUrl: 'https://phimimg.com/t.webp',
          },
        ],
      },
    ],
    true
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0].sources.length, 2);
  assert.equal(merged[0].primarySourceId, 'kkphim');
  assert.equal(merged[0].primarySlug, 'van-so-lenh');
});

test('mergeUnifiedMovies with mergeDuplicates=false keeps entries separate', () => {
  const flat = mergeUnifiedMovies(
    [
      {
        source: KK,
        items: [
          {
            sourceId: 'kkphim',
            sourceName: 'KKPhim',
            supportsHls: true,
            slug: 'van-so-lenh',
            name: 'Vân Sơ Lệnh',
            originName: "Yunchu's Vengeance",
            year: 2026,
            posterUrl: 'p1',
            thumbUrl: 't1',
          },
        ],
      },
      {
        source: NC,
        items: [
          {
            sourceId: 'nguonc',
            sourceName: 'NguonC',
            supportsHls: false,
            slug: 'van-so-lenh',
            name: 'Vân Sơ Lệnh',
            originName: "Yunchu's Vengeance",
            year: 2026,
            posterUrl: 'p2',
            thumbUrl: 't2',
          },
        ],
      },
    ],
    false
  );
  assert.equal(flat.length, 2);
});
