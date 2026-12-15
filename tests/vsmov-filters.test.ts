import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOphimFilterUrl } from '../src/lib/sources/adapters/ophimAdapter';
import {
  buildVsmovCatalogUrl,
  cleanVsmovServerName,
} from '../src/lib/sources/adapters/vsmovAdapter';
import { sanitizeSourcesInput } from '../src/lib/sources/validate';

test('buildOphimFilterUrl builds multi-axis query params cleanly', () => {
  const [url] = buildOphimFilterUrl('https://phimapi.com', 'phim-bo', 2, {
    genre: 'co-trang',
    country: 'trung-quoc',
    year: 2025,
    sortField: 'year',
    sortType: 'desc',
  });

  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/v1/api/danh-sach/phim-bo');
  assert.equal(parsed.searchParams.get('page'), '2');
  assert.equal(parsed.searchParams.get('category'), 'co-trang');
  assert.equal(parsed.searchParams.get('country'), 'trung-quoc');
  assert.equal(parsed.searchParams.get('year'), '2025');
  assert.equal(parsed.searchParams.get('sort_field'), 'year');
});

test('VSMov helpers clean server names and map anime to the-loai/hoat-hinh', () => {
  assert.equal(cleanVsmovServerName('Vietsub\r\n                        #1'), 'Vietsub #1');
  assert.equal(
    buildVsmovCatalogUrl('https://vsmov.com/api', 'hoat-hinh', 1),
    'https://vsmov.com/api/the-loai/hoat-hinh?page=1'
  );
  assert.equal(
    buildVsmovCatalogUrl('https://vsmov.com/api', 'phim-bo', 1, { country: 'trung-quoc' }),
    'https://vsmov.com/api/quoc-gia/trung-quoc?page=1'
  );
});

test('sanitizeSourcesInput accepts vsmov-v1 sources and rejects unsafe URLs', () => {
  const out = sanitizeSourcesInput([
    {
      id: 'phim4k',
      name: 'Phim4K',
      baseUrl: 'https://vsmov.com/api',
      adapter: 'vsmov-v1',
      enabled: true,
      builtIn: true,
      priority: 2,
      supportsHls: false,
    },
    {
      id: 'bad',
      name: 'Bad',
      baseUrl: 'http://127.0.0.1:8080',
      adapter: 'vsmov-v1',
      enabled: true,
      builtIn: false,
      priority: 3,
      supportsHls: false,
    },
  ]);

  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'phim4k');
  assert.equal(out[0].adapter, 'vsmov-v1');
});
