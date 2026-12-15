import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchKeywordsForSection,
  curateCollectionMovies,
  dedupeMoviesByKey,
  HOME_SECTIONS,
  isAvengersMovie,
  isMarvelStudioMovie,
  isStudioGhibliMovie,
  pickSearchKeywordsForRow,
} from '../src/lib/homeDiscovery';
import type { UnifiedMovie } from '../src/lib/types';

function makeMovie(key: string, name: string, originName = name): UnifiedMovie {
  return {
    canonicalKey: key,
    primarySourceId: 'kkphim',
    primarySlug: key,
    name,
    originName,
    posterUrl: '',
    thumbUrl: '',
    sources: [],
  };
}

test('HOME_SECTIONS defines 15 unique themed Netflix rows including Marvel Studios and Studio Ghibli', () => {
  assert.equal(HOME_SECTIONS.length, 15);
  const ids = HOME_SECTIONS.map((s) => s.id);
  assert.equal(new Set(ids).size, 15);

  for (const required of [
    'marvel-studios',
    'studio-ghibli',
    'han-quoc',
    'hanh-dong',
    'kinh-di',
    'viet-nam',
  ]) {
    assert.ok(ids.includes(required), `missing section ${required}`);
  }
});

test('dedupeMoviesByKey merges unique canonicalKey items without mutating inputs', () => {
  const listA = [makeMovie('m1', 'Iron Man'), makeMovie('m2', 'Avengers')];
  const listB = [makeMovie('m2', 'Avengers Dup'), makeMovie('m3', 'Thor')];

  const merged = dedupeMoviesByKey([listA, listB]);
  assert.deepEqual(
    merged.map((m) => m.canonicalKey),
    ['m1', 'm2', 'm3']
  );
  assert.equal(listA.length, 2);
  assert.equal(listB.length, 2);
});

test('pickSearchKeywordsForRow preserves anchor keyword and returns distinct keywords', () => {
  const kw = ['marvel', 'avengers', 'spider-man', 'iron man', 'thor'] as const;
  const picked = pickSearchKeywordsForRow(kw, 2, () => 0.4);
  assert.equal(picked.length, 2);
  assert.equal(picked[0], 'marvel');
  assert.equal(new Set(picked).size, 2);

  assert.deepEqual(pickSearchKeywordsForRow(['marvel'], 3), ['marvel']);
  assert.deepEqual(pickSearchKeywordsForRow([], 2), []);
});

test('isMarvelStudioMovie & curateCollectionMovies guarantee Avengers and exclude false positives', () => {
  const marvelSection = HOME_SECTIONS.find((s) => s.id === 'marvel-studios');
  assert.ok(marvelSection && marvelSection.kind === 'search');
  const kws = buildSearchKeywordsForSection(marvelSection, () => 0.2);
  assert.ok(kws.includes('avengers'));
  assert.ok(kws.includes('marvel'));

  const pool = [
    makeMovie('maisel', 'Cô Maisel Kỳ Diệu', 'The Marvelous Mrs. Maisel'),
    makeMovie('thorns', 'Cuộc Chiến Hoa Hồng', 'War Of Thorns'),
    makeMovie('dr-stranger', 'Bác Sĩ Xứ Lạ', 'Doctor Stranger'),
    makeMovie('giang-ho', 'Người Nhện Giang Hồ', 'Spider Gangster'),
    makeMovie('toxic', 'Người Hùng Nhiễm Độc Báo Thù', 'The Toxic Avenger'),
    makeMovie('farce', 'Biệt Đội Công Lý: Chiến Tranh Hài Hước', 'Avengers of Justice: Farce Wars'),
    makeMovie('iron1', 'Người Sắt', 'Iron Man'),
    makeMovie('thor3', 'Thần Sấm III: Tận Thế Ragnarok', 'Thor: Ragnarok'),
    makeMovie('dr', 'Phù Thủy Tối Thượng', 'Doctor Strange'),
    makeMovie('spidey', 'Người Nhện: Khởi Đầu Mới', 'Spider-Man'),
    makeMovie('cap', 'Captain America: Chiến Binh Mùa Đông', 'Captain America: The Winter Soldier'),
    makeMovie('endgame', 'Biệt Đội Siêu Anh Hùng 4: Hồi Kết', 'Avengers: Endgame'),
    makeMovie('inf', 'Biệt Đội Siêu Anh Hùng 3: Cuộc Chiến Vô Cực', 'Avengers: Infinity War'),
  ];

  assert.equal(isMarvelStudioMovie(pool[0]), false);
  assert.equal(isMarvelStudioMovie(pool[1]), false);
  assert.equal(isMarvelStudioMovie(pool[2]), false);
  assert.equal(isMarvelStudioMovie(pool[3]), false);
  assert.equal(isMarvelStudioMovie(pool[4]), false);
  assert.equal(isMarvelStudioMovie(pool[5]), false);

  const curated = curateCollectionMovies('marvel', pool, () => 0.35);
  assert.equal(curated.length, 7);
  assert.ok(isAvengersMovie(curated[0]));
  assert.ok(isAvengersMovie(curated[1]));
});

test('isStudioGhibliMovie & curateCollectionMovies accept authentic Ghibli and reject false positives', () => {
  const validGhibli = [
    makeMovie('g1', 'Vùng Đất Linh Hồn', 'Spirited Away'),
    makeMovie('g2', 'Hàng Xóm Của Tôi Là Totoro', 'My Neighbor Totoro'),
    makeMovie('g3', 'Lâu Đài Bay Của Pháp Sư Howl', "Howl's Moving Castle"),
    makeMovie('g4', 'Công Chúa Sói Mononoke', 'Princess Mononoke'),
    makeMovie('g5', 'Cô Bé Người Cá Ponyo', 'Ponyo'),
    makeMovie('g6', 'Mộ Đom Đóm', 'Grave Of The Fireflies'),
    makeMovie('g7', 'Dịch Vụ Giao Hàng Kiki', "Kiki's Delivery Service"),
    makeMovie('g8', 'Laputa: Lâu Đài Trên Không', 'Castle In The Sky'),
  ];

  const junk = [
    makeMovie('j1', 'Pony Bé Nhỏ: Tạo Dấu Ấn Riêng', 'My Little Pony: Make Your Mark'),
    makeMovie('j2', 'Nhà Trọ Waikiki', 'Welcome to Waikiki'),
    makeMovie('j3', 'Mononoke: Chương II - Tro Tàn Cuồng Nộ', 'Mononoke The Movie: Chapter II'),
    makeMovie('j4', 'Shin - Cậu Bé Bút Chì 30', 'Crayon Shinchan the Movie: Mononoke'),
    makeMovie('j5', 'Doraemon: Nobita và Lâu Đài Dưới Đáy Biển', 'Doraemon Castle'),
    makeMovie('j6', 'Tiêu Nhân: Phong Khởi Đại Mạc', 'Blades of the Guardians: Wind Rises In the Desert'),
    makeMovie('j7', 'Kaguya-sama: Cuộc Chiến Tỏ Tình', 'Kaguya-sama: Love Is War'),
  ];

  for (const m of validGhibli) {
    assert.equal(isStudioGhibliMovie(m), true, `expected valid Ghibli: ${m.name}`);
  }
  for (const m of junk) {
    assert.equal(isStudioGhibliMovie(m), false, `expected rejected non-Ghibli: ${m.name}`);
  }

  const curated = curateCollectionMovies('ghibli', [...validGhibli, ...junk], () => 0.4);
  assert.equal(curated.length, validGhibli.length);
});
