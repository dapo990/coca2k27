import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRelatedSearchChips,
  POPULAR_SEARCH_CHIPS,
} from '../src/lib/searchSuggestions';
import type { UnifiedMovie } from '../src/lib/types';

function makeMovie(name: string, originName = name): UnifiedMovie {
  return {
    canonicalKey: `${name}::2024`,
    primarySourceId: 'kkphim',
    primarySlug: name.toLowerCase().replace(/\s+/g, '-'),
    name,
    originName,
    posterUrl: '',
    thumbUrl: '',
    sources: [],
  };
}

test('buildRelatedSearchChips cleans subtitles, deduplicates, skips exact query, and falls back cleanly', () => {
  assert.deepEqual(
    buildRelatedSearchChips('avengers', [], 5),
    POPULAR_SEARCH_CHIPS.slice(0, 5)
  );

  const items = [
    makeMovie('Avengers'),
    makeMovie('Biệt Đội Siêu Anh Hùng 4: Hồi Kết'),
    makeMovie('Biệt Đội Siêu Anh Hùng 4 (Phần 2): Hồi Kết 2'),
    makeMovie('Người Sắt: Phần Đầu'),
    makeMovie('nguoi sat'),
    makeMovie('Captain America: Nội Chiến'),
  ];

  const chips = buildRelatedSearchChips('avengers', items, 4);
  assert.deepEqual(chips, [
    'Biệt Đội Siêu Anh Hùng 4',
    'Người Sắt',
    'nguoi sat',
    'Captain America',
  ]);
});
