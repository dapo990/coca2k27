import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateUniqueHomeRows,
  buildSearchKeywordsForSection,
  curateCollectionMovies,
  dedupeMoviesByKey,
  findHomeCollectionSection,
  getMovieDedupKeys,
  HOME_COLLECTION_SECTIONS,
  HOME_SECTIONS,
  isA24Movie,
  isAvengersMovie,
  isDcStudioMovie,
  isDisneyPixarMovie,
  isDreamWorksMovie,
  isFestivalAwardMovie,
  isMarvelStudioMovie,
  isOscarWinnerMovie,
  isSeriesMovie,
  isShortSpecial,
  isStudioGhibliMovie,
  isTvbSeriesMovie,
  isUnreleasedOrTrailer,
  limitSeriesSeasons,
  pickSearchKeywordsForRow,
  sortHomeRowMovies,
} from '../src/lib/homeDiscovery';
import { sanitizeSiteSettings } from '../src/lib/server/db';
import { MOVIE_GENRES } from '../src/lib/taxonomy';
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

test('HOME_SECTIONS defines 39 unique themed Netflix rows covering studios, awards, HK/TVB, and all 20 genres', () => {
  assert.equal(HOME_SECTIONS.length, 39);
  const ids = HOME_SECTIONS.map((s) => s.id);
  assert.equal(new Set(ids).size, 39);

  for (const required of [
    'top-imdb',
    'oscar-winners',
    'festival-awards',
    'marvel-studios',
    'dc-studios',
    'studio-ghibli',
    'disney-pixar',
    'dreamworks',
    'a24-studio',
    'hong-kong',
    'tvb-series',
    'han-quoc',
    'viet-nam',
    'tv-shows',
  ]) {
    assert.ok(ids.includes(required), `missing section ${required}`);
  }

  const catalogCats = new Set(
    HOME_SECTIONS.filter((s) => s.kind === 'catalog').map((s) => s.category)
  );
  for (const genre of MOVIE_GENRES) {
    assert.ok(
      catalogCats.has(`the-loai:${genre.slug}`),
      `missing genre row for ${genre.slug}`
    );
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

test('isOscarWinnerMovie accepts authentic Oscar winners and rejects knockoffs/non-winners', () => {
  const winners = [
    makeMovie('o1', 'Oppenheimer', 'Oppenheimer'),
    makeMovie('o2', 'Ký Sinh Trùng', 'Parasite'),
    makeMovie('o3', 'Cuộc Chiến Đa Vũ Trụ', 'Everything Everywhere All at Once'),
    makeMovie('o4', 'Bố Già', 'The Godfather'),
    { ...makeMovie('o5', 'Võ Sĩ Giác Đấu', 'Gladiator'), year: 2000 },
  ];
  const excluded = [
    makeMovie('x1', 'Titanic 666', 'Titanic 666'),
    makeMovie('x2', 'Ký Sinh Trùng Thú', 'Parasyte: The Grey'),
    makeMovie('x3', 'Võ Sĩ Giác Đấu II', 'Gladiator II'),
    makeMovie('x4', 'Joker: Điên Có Đôi', 'Joker: Folie à Deux'),
    makeMovie('x5', 'Nhà Tù Shawshank', 'The Shawshank Redemption'),
    { ...makeMovie('x6', 'Vân Tước Khiếu Thiên Lục', 'Gladiator In The Theater'), year: 2026 },
    { ...makeMovie('x7', 'Titanic: Sự Tái Sinh Kỹ Thuật Số', 'Titanic: The Digital Resurrection'), year: 2025 },
    { ...makeMovie('x8', 'To End All War: Oppenheimer & the Atomic Bomb', 'To End All War: Oppenheimer & the Atomic Bomb'), year: 2023 },
    { ...makeMovie('x9', 'Đấu Sĩ', 'Gladiator'), year: 1992 },
    { ...makeMovie('x10', 'Nhìn Qua Đôi Mắt Forrest Gump', 'Through the Eyes of Forrest Gump'), year: 1994 },
    { ...makeMovie('x11', 'Bố Già', 'Bo Gia'), year: 2021 },
    { ...makeMovie('x12', 'Bố Già 3', 'The Godfather Part III'), year: 1990 },
    { ...makeMovie('x13', 'Ký Sinh Trùng Ngoài Hành Tinh', 'The Faculty'), year: 1998 },
    { ...makeMovie('x14', 'Demetrius và Các Võ Sĩ Giác Đấu', 'Demetrius and the Gladiators'), year: 1954 },
    { ...makeMovie('x15', 'Ký Sinh Trùng Đang Yêu', 'Parasite In Love'), year: 2021 },
    { ...makeMovie('x16', 'Chúa Tể Những Chiếc Nhẫn: Nhẫn Quyền Năng', 'The Lord of the Rings: The Rings of Power (Season 1)'), type: 'series', episodeCurrent: 'Hoàn Tất (8/8)', year: 2022 },
    { ...makeMovie('x17', 'Chúa Tể Những Chiếc Nhẫn: Nhẫn Quyền Năng 3', 'The Lord of the Rings: The Rings of Power - Season 3'), type: 'tv', year: 2026 },
    { ...makeMovie('x18', 'Cuộc Chiến Của Rohirrim', 'The Lord Of The Rings: The War Of The Rohirrim'), type: 'hoathinh', year: 2024 },
    { ...makeMovie('x19', 'Ký Sinh Bóng Tối', 'Dark Parasite'), type: 'movie', year: 2023 },
    { ...makeMovie('x20', 'Dune: Lời Tiên Tri', 'Dune: Prophecy'), type: 'series', episodeCurrent: 'Hoàn Tất (6/6)', year: 2024 },
    { ...makeMovie('x21', 'Ký Sinh Trùng', 'Parasite'), episodeCurrent: 'Trailer', year: 2019 },
  ];

  for (const m of winners) {
    assert.equal(isOscarWinnerMovie(m), true, `expected Oscar winner: ${m.name}`);
  }
  for (const m of excluded) {
    assert.equal(isOscarWinnerMovie(m), false, `expected excluded: ${m.name}`);
  }
});

test('sortHomeRowMovies, curateCollectionMovies(top-imdb), and sanitizeSiteSettings work cleanly', () => {
  const pool: UnifiedMovie[] = [
    { ...makeMovie('a', 'Anora', 'Anora'), year: 2024, imdbScore: 7.7 },
    { ...makeMovie('b', 'Bố Già', 'The Godfather'), year: 1972, imdbScore: 9.2 },
    { ...makeMovie('c', 'Chí Phèo', 'Chi Pheo'), year: 1982, tmdbScore: 8.1 },
    { ...makeMovie('d', 'Dune: Phần Hai', 'Dune: Part Two'), year: 2024, imdbScore: 8.5 },
    { ...makeMovie('e', 'Ếch Xanh', 'Frog'), year: 2020, imdbScore: 6.1 },
  ];

  assert.deepEqual(
    sortHomeRowMovies(pool, 'random').map((m) => m.canonicalKey),
    ['a', 'b', 'c', 'd', 'e']
  );
  assert.deepEqual(
    sortHomeRowMovies(pool, 'imdb').map((m) => m.canonicalKey),
    ['b', 'd', 'c', 'a', 'e']
  );
  assert.deepEqual(
    sortHomeRowMovies(pool, 'year').map((m) => m.canonicalKey),
    ['d', 'a', 'e', 'c', 'b']
  );
  assert.deepEqual(
    sortHomeRowMovies(pool, 'name').map((m) => m.canonicalKey),
    ['a', 'b', 'c', 'd', 'e']
  );

  const topPool: UnifiedMovie[] = [
    ...pool,
    { ...makeMovie('f', 'Forrest Gump', 'Forrest Gump'), year: 1994, imdbScore: 8.8 },
    { ...makeMovie('g', 'Gladiator', 'Gladiator'), year: 2000, imdbScore: 8.5 },
    { ...makeMovie('h', 'Inception', 'Inception'), year: 2010, imdbScore: 8.8 },
  ];
  const topImdb = curateCollectionMovies('top-imdb', topPool);
  assert.ok(!topImdb.some((m) => m.canonicalKey === 'e'));
  assert.deepEqual(
    topImdb.map((m) => m.canonicalKey),
    ['b', 'h', 'f', 'd', 'g', 'c', 'a']
  );

  assert.deepEqual(sanitizeSiteSettings({ homeRowSort: 'imdb' }), {
    homeRowSort: 'imdb',
    playbackStrategy: 'save-vercel',
    segmentProxyUrl: '',
  });
  assert.deepEqual(sanitizeSiteSettings({ homeRowSort: 'invalid-mode' }), {
    homeRowSort: 'random',
    playbackStrategy: 'save-vercel',
    segmentProxyUrl: '',
  });
  assert.deepEqual(
    sanitizeSiteSettings({
      homeRowSort: 'year',
      playbackStrategy: 'best-quality',
      segmentProxyUrl: 'https://proxy.example.workers.dev/segment/',
    }),
    {
      homeRowSort: 'year',
      playbackStrategy: 'best-quality',
      segmentProxyUrl: 'https://proxy.example.workers.dev',
    }
  );
  assert.deepEqual(sanitizeSiteSettings(null), {
    homeRowSort: 'random',
    playbackStrategy: 'save-vercel',
    segmentProxyUrl: '',
  });
});

test('getMovieDedupKeys and allocateUniqueHomeRows prevent duplicate recommendations across all Home rows', () => {
  const spiritedAway = {
    ...makeMovie('spirited-2001', 'Vùng Đất Linh Hồn', 'Spirited Away'),
    year: 2001,
    imdbId: 'tt0245429',
    imdbScore: 8.6,
  };
  const spiritedDupAlias = {
    ...makeMovie('spirited-alt', 'Vùng Đất Linh Hồn', 'Spirited Away!'),
    primarySourceId: 'nguonc',
    primarySlug: 'vung-dat-linh-hon-2001',
    year: 2001,
    imdbId: 'TT0245429',
    imdbScore: 8.6,
  };
  const avengers = {
    ...makeMovie('avengers-2019', 'Biệt Đội Siêu Anh Hùng 4: Hồi Kết', 'Avengers: Endgame'),
    year: 2019,
    imdbId: 'tt4154796',
    imdbScore: 8.4,
  };
  const oppenheimer = {
    ...makeMovie('opp-2023', 'Oppenheimer', 'Oppenheimer'),
    year: 2023,
    imdbId: 'tt15398776',
    imdbScore: 8.3,
  };
  const shawshank = {
    ...makeMovie('shawshank-1994', 'Nhà Tù Shawshank', 'The Shawshank Redemption'),
    year: 1994,
    imdbId: 'tt0111161',
    imdbScore: 9.3,
  };
  const totoro = {
    ...makeMovie('totoro-1988', 'Hàng Xóm Của Tôi Là Totoro', 'My Neighbor Totoro'),
    year: 1988,
    imdbScore: 8.1,
  };
  const ponyo = {
    ...makeMovie('ponyo-2008', 'Cô Bé Người Cá Ponyo', 'Ponyo'),
    year: 2008,
    imdbScore: 7.6,
  };
  const matrix = {
    ...makeMovie('matrix-1999', 'Ma Trận', 'The Matrix'),
    year: 1999,
    imdbScore: 8.7,
  };
  const freshNew1 = {
    ...makeMovie('fresh-1', 'Phim Mới 1', 'Fresh One'),
    year: 2026,
    imdbScore: 7.4,
    sources: [{ sourceId: 'kkphim', sourceName: 'KKPhim', slug: 'fresh-1', supportsHls: true }],
  };
  const freshNew2 = {
    ...makeMovie('fresh-2', 'Phim Mới 2', 'Fresh Two'),
    year: 2025,
    imdbScore: 7.8,
  };
  const indieFilm = {
    ...makeMovie('indie-1', 'Phim Lẻ Riêng', 'Indie Film'),
    year: 2024,
    imdbScore: 7.1,
  };

  const keysA = getMovieDedupKeys(spiritedAway);
  const keysB = getMovieDedupKeys(spiritedDupAlias);
  assert.ok(keysA.some((k) => keysB.includes(k)), 'expected shared dedup keys by imdbId and origin+year');

  const { topTrending, rowsById } = allocateUniqueHomeRows(
    {
      'studio-ghibli': [spiritedAway, totoro, ponyo],
      'marvel-studios': [avengers],
      'oscar-winners': [spiritedDupAlias, oppenheimer],
      'top-imdb': [shawshank, oppenheimer, matrix],
      'moi-cap-nhat': [shawshank, avengers, freshNew1, freshNew2],
      'phim-le': [oppenheimer, matrix, indieFilm],
      'hoat-hinh': [spiritedAway, ponyo],
    },
    'imdb',
    { rowLimit: 2, trendingLimit: 3 }
  );

  // Studio Ghibli claims top 2 (Spirited Away + Totoro); surplus Ponyo stays available
  assert.deepEqual(
    rowsById['studio-ghibli']?.map((m) => m.canonicalKey),
    ['spirited-2001', 'totoro-1988']
  );
  // Oscar skips Spirited Away (same imdbId/title claimed by Ghibli) and takes Oppenheimer
  assert.deepEqual(
    rowsById['oscar-winners']?.map((m) => m.canonicalKey),
    ['opp-2023']
  );
  // Top IMDb skips Oppenheimer (claimed by Oscar) and keeps Shawshank + Matrix
  assert.deepEqual(
    rowsById['top-imdb']?.map((m) => m.canonicalKey),
    ['shawshank-1994', 'matrix-1999']
  );
  // Top Trending picks unclaimed items (freshNew1, freshNew2, and surplus Ponyo)
  assert.equal(topTrending.length, 3);
  assert.ok(topTrending.some((m) => m.canonicalKey === 'ponyo-2008'));
  // Moi Cap Nhat & Phim Le & Hoat Hinh do not repeat any already-claimed movie
  assert.deepEqual(rowsById['moi-cap-nhat'], []);
  assert.deepEqual(
    rowsById['phim-le']?.map((m) => m.canonicalKey),
    ['indie-1']
  );
  assert.deepEqual(rowsById['hoat-hinh'], []);
  // Unloaded lazy section remains undefined
  assert.equal(rowsById['han-quoc'], undefined);

  // Verify zero duplicate canonicalKeys across all allocated rows + topTrending
  const allRendered = [
    ...topTrending,
    ...Object.values(rowsById).flatMap((list) => list || []),
  ];
  assert.equal(
    new Set(allRendered.map((m) => m.canonicalKey)).size,
    allRendered.length
  );

  // Verify sortMode='name' is respected before claiming
  const { rowsById: namedRows } = allocateUniqueHomeRows(
    {
      'phim-le': [
        { ...makeMovie('z-key', 'Zebra', 'Zebra'), year: 2024 },
        { ...makeMovie('a-key', 'Alpha', 'Alpha'), year: 2020 },
      ],
    },
    'name',
    { rowLimit: 2, trendingLimit: 2 }
  );
  assert.deepEqual(
    namedRows['phim-le']?.map((m) => m.canonicalKey),
    ['a-key', 'z-key']
  );

  // Lazy curated rows (dc-studios, tvb-series, festival-awards) claim ahead of generic rows
  // without mutating eager rows (top-imdb, topTrending, moi-cap-nhat)
  const batman = { ...makeMovie('dc-bat', 'The Batman', 'The Batman'), year: 2022, imdbScore: 7.8 };
  const forensic = { ...makeMovie('tvb-fh6', 'Bằng Chứng Thép 6', 'Forensic Heroes VI'), year: 2024, imdbScore: 7.2 };
  const oldboy = { ...makeMovie('aw-oldboy', 'Báo Thù', 'Oldboy'), year: 2003, imdbScore: 8.3 };
  const hkExtra = { ...makeMovie('hk-1', 'Sát Phá Lang', 'SPL'), year: 2005, imdbScore: 7.5 };
  const { topTrending: t2, rowsById: lazyFirst } = allocateUniqueHomeRows(
    {
      'top-imdb': [shawshank],
      'moi-cap-nhat': [freshNew1],
      'dc-studios': [batman],
      'tvb-series': [forensic],
      'festival-awards': [oldboy],
      'hong-kong': [forensic, hkExtra],
      'hanh-dong': [batman, oldboy, freshNew2],
    },
    'imdb',
    { rowLimit: 2, trendingLimit: 2 }
  );
  assert.deepEqual(lazyFirst['top-imdb']?.map((m) => m.canonicalKey), ['shawshank-1994']);
  assert.deepEqual(t2.map((m) => m.canonicalKey), ['fresh-1']);
  assert.deepEqual(lazyFirst['dc-studios']?.map((m) => m.canonicalKey), ['dc-bat']);
  assert.deepEqual(lazyFirst['tvb-series']?.map((m) => m.canonicalKey), ['tvb-fh6']);
  assert.deepEqual(lazyFirst['festival-awards']?.map((m) => m.canonicalKey), ['aw-oldboy']);
  assert.deepEqual(lazyFirst['hong-kong']?.map((m) => m.canonicalKey), ['hk-1']);
  assert.deepEqual(lazyFirst['hanh-dong']?.map((m) => m.canonicalKey), ['fresh-2']);
});

test('Studio, Festival Awards, and TVB curations accept authentic hits and reject homonyms', () => {
  // DC Studios
  assert.equal(isDcStudioMovie({ ...makeMovie('dc1', 'The Penguin', 'The Penguin'), year: 2024 }), true);
  assert.equal(isDcStudioMovie({ ...makeMovie('dc2', 'The Flash', 'The Flash'), year: 2023 }), true);
  assert.equal(isDcStudioMovie({ ...makeMovie('dcx1', 'Biệt Đội Cánh Cụt Madagascar', 'Penguins of Madagascar'), year: 2014 }), false);
  assert.equal(isDcStudioMovie({ ...makeMovie('dcx2', 'Đạo Hỏa Tuyến', 'Flash Point'), year: 2007 }), false);
  assert.equal(isDcStudioMovie({ ...makeMovie('dcx3', 'Người Phụ Nữ Tuyệt Vời', 'The Wonder Woman'), year: 2020 }), false);

  // Disney & Pixar
  assert.equal(isDisneyPixarMovie({ ...makeMovie('px1', 'Coco', 'Coco'), year: 2017 }), true);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('px2', 'Vút Bay', 'Up'), year: 2009 }), true);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('pxx1', 'Coco Avant Chanel', 'Coco Before Chanel'), year: 2009 }), false);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('pxx2', 'Up In The Air', 'Up In The Air'), year: 2009 }), false);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('pxx3', 'Trái Tim Dũng Cảm', 'Braveheart'), year: 1995 }), false);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('pxx4', 'Con Đường Hoàn Lương', 'Inside Out'), year: 2010 }), false);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('pxx5', 'Xích Hồ Thư Đồng', 'Soul Snatcher'), year: 2020 }), false);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('pxx6', 'Tuổi Trẻ Vút Bay', 'Genius Comes First'), year: 2024 }), false);

  // DreamWorks
  assert.equal(isDreamWorksMovie({ ...makeMovie('dw1', 'Robot Hoang Dã', 'The Wild Robot'), year: 2024 }), true);
  assert.equal(isDreamWorksMovie({ ...makeMovie('dw2', 'Những Kẻ Xấu Xa', 'The Bad Guys'), year: 2022 }), true);
  assert.equal(isDreamWorksMovie({ ...makeMovie('dwx1', 'Những Gã Tồi', 'Bad Guys'), year: 2014 }), false);

  // A24
  assert.equal(isA24Movie({ ...makeMovie('a1', 'Midsommar: Lễ Hội Hạ Chí', 'Midsommar'), year: 2019 }), true);
  assert.equal(isA24Movie({ ...makeMovie('a2', 'Ngày Tàn Đế Chế', 'Civil War'), year: 2024 }), true);
  assert.equal(isA24Movie({ ...makeMovie('ax1', 'Em Đến Cùng Mùa Hè', 'Midsummer is Full of Love'), year: 2020 }), false);
  assert.equal(isA24Movie({ ...makeMovie('ax2', 'Captain America: Nội Chiến Siêu Anh Hùng', 'Captain America: Civil War'), year: 2016 }), false);
  assert.equal(isA24Movie({ ...makeMovie('ax3', 'Hạt Táo: Người Máy Nổi Dậy', 'Appleseed: Ex Machina'), year: 2007 }), false);
  assert.equal(isA24Movie({ ...makeMovie('ax4', 'Ngọn Hải Đăng Bên Kia Bờ', 'Fancy Land'), year: 2025 }), false);

  // Festival & Golden Globe Awards
  assert.equal(isFestivalAwardMovie({ ...makeMovie('aw1', 'Kỳ Án Trên Đồi Tuyết', 'Anatomy Of A Fall'), year: 2023 }), true);
  assert.equal(isFestivalAwardMovie({ ...makeMovie('aw2', 'Báo Thù', 'Oldboy'), year: 2003 }), true);
  assert.equal(isFestivalAwardMovie({ ...makeMovie('awx1', 'Nhật Ký Của Mẹ', 'My Little Old Boy'), year: 2016 }), false);
  assert.equal(isFestivalAwardMovie({ ...makeMovie('awx2', 'Tài Xế Taxi', 'A Taxi Driver'), year: 2017 }), false);
  assert.equal(isFestivalAwardMovie({ ...makeMovie('awx3', 'Ngọa Hổ Tàng Long 2: Mệnh Kiếm', 'Crouching Tiger, Hidden Dragon: Sword Of Destiny'), year: 2016 }), false);

  // TVB
  assert.equal(isTvbSeriesMovie(makeMovie('tvb1', 'Bằng Chứng Thép (Phần 6)', 'Forensic Heroes (Season 6)')), true);
  assert.equal(isTvbSeriesMovie({ ...makeMovie('tvb2', 'Sứ Đồ Hành Giả', 'Line Walker'), type: 'series', episodeCurrent: 'Hoàn Tất (31/31)' }), true);
  assert.equal(isTvbSeriesMovie(makeMovie('tvbx1', 'Biệt Đội Siêu Anh Hùng', 'The Avengers')), false);
  assert.equal(isTvbSeriesMovie({ ...makeMovie('tvbx2', 'Cỗ Máy Thời Gian Mùa Hè Xanh Thẳm', 'Summer Time Machine Blues'), year: 2005 }), false);
  assert.equal(isTvbSeriesMovie({ ...makeMovie('tvbx3', 'Lộc Đỉnh Ký I: Vi Tiểu Bảo', 'Royal Tramp'), year: 1992 }), false);
  assert.equal(isTvbSeriesMovie({ ...makeMovie('tvbx4', 'Bằng Chứng Thép', 'Sentence Me Guilty'), type: 'single', episodeCurrent: 'Full', year: 2016 }), false);
});

test('Netflix-style smart metadata classifiers, season diversity capping, and cross-alias deduplication work cleanly', () => {
  // Format, release status, short special classifiers
  assert.equal(isSeriesMovie({ ...makeMovie('s1', 'Phim Bộ A', 'Series A'), episodeCurrent: 'Hoàn Tất (8/8)' }), true);
  assert.equal(isSeriesMovie({ ...makeMovie('s2', 'Phim Bộ B', 'Series B'), time: '45 phút/tập' }), true);
  assert.equal(isSeriesMovie({ ...makeMovie('m1', 'Phim Lẻ A', 'Movie A'), type: 'single', episodeCurrent: 'Full', time: '120 phút' }), false);
  assert.equal(isSeriesMovie({ ...makeMovie('m2', 'Batman: Phần 2', 'Batman: The Dark Knight Returns, Part 2 (Phần 2)'), type: 'hoathinh', episodeCurrent: 'Full' }), false);

  assert.equal(isUnreleasedOrTrailer({ ...makeMovie('u1', 'Gia Đình Siêu Nhân 3', 'Incredibles 3'), year: 2028 }, 2026), true);
  assert.equal(isUnreleasedOrTrailer({ ...makeMovie('u2', 'Oppenheimer', 'Oppenheimer'), episodeCurrent: 'Trailer', year: 2023 }, 2026), true);
  assert.equal(isUnreleasedOrTrailer({ ...makeMovie('ok1', 'Oppenheimer', 'Oppenheimer'), episodeCurrent: 'Full', year: 2023 }, 2026), false);

  assert.equal(isShortSpecial({ ...makeMovie('sp1', 'Kung Fu Panda Holiday', 'Kung Fu Panda Holiday'), time: '25 phút' }), true);
  assert.equal(isShortSpecial({ ...makeMovie('sp2', 'Toy Story of Terror!', 'Toy Story of Terror!'), time: '22 phút' }), true);
  assert.equal(isShortSpecial({ ...makeMovie('ok2', 'Toy Story 4', 'Toy Story 4'), time: '100 phút' }), false);

  // Additional studio & A24 guards
  assert.equal(isDisneyPixarMovie({ ...makeMovie('px-inc3', 'Gia Đình Siêu Nhân 3', 'Incredibles 3'), year: 2028 }), false);
  assert.equal(isDisneyPixarMovie({ ...makeMovie('px-tot', 'Câu Chuyện Đồ Chơi: Trò Chơi Kinh Hãi', 'Toy Story of Terror!'), year: 2013 }), false);
  assert.equal(isDreamWorksMovie({ ...makeMovie('dw-hol', 'Gấu Trúc Kung Fu: Kỳ Nghỉ Lễ', 'Kung Fu Panda Holiday'), time: '25 phút', year: 2010 }), false);
  assert.equal(isDreamWorksMovie({ ...makeMovie('dw-ser', 'Kung Fu Panda: Hiệp Sĩ Rồng (Phần 2)', 'Kung Fu Panda: The Dragon Knight (Season 2)'), type: 'hoathinh', episodeCurrent: 'Hoàn Tất (12/12)', year: 2023 }), false);
  assert.equal(isDcStudioMovie({ ...makeMovie('dc-nv', 'Người Vợ Đa Năng', 'Wonder Woman'), year: 2019 }), false);
  assert.equal(isDcStudioMovie({ ...makeMovie('dc-lego', 'LEGO DC Shazam!', 'LEGO DC Shazam!'), year: 2019 }), false);
  assert.equal(isDcStudioMovie({ ...makeMovie('dc-doc', 'Nhìn Kìa, Trên Bầu Trời!', 'Look, Up in the Sky! The Amazing Story of Superman'), year: 2006 }), false);
  assert.equal(isA24Movie({ ...makeMovie('a24-boon', 'Uncle Boonmee Who Can Recall His Past Lives', 'Uncle Boonmee Who Can Recall His Past Lives'), year: 2010 }), false);

  // Breaking Bad capped to 1 season in top-imdb
  const bb5 = { ...makeMovie('bb5', 'Tập làm người xấu (Phần 5)', 'Breaking Bad (Season 5)'), type: 'series', episodeCurrent: 'Hoàn tất (16/16)', imdbScore: 9.5, imdbVotes: 2000000, year: 2012 };
  const bb4 = { ...makeMovie('bb4', 'Tập làm người xấu (Phần 4)', 'Breaking Bad (Season 4)'), type: 'series', episodeCurrent: 'Hoàn Tất (13/13)', imdbScore: 9.4, imdbVotes: 1500000, year: 2011 };
  const shaw = { ...makeMovie('shaw', 'Nhà Tù Shawshank', 'The Shawshank Redemption'), type: 'single', episodeCurrent: 'Full', imdbScore: 9.3, imdbVotes: 3000000, year: 1994 };
  const topCurated = curateCollectionMovies('top-imdb', [bb5, bb4, shaw]);
  assert.deepEqual(topCurated.map((m) => m.canonicalKey), ['bb5', 'shaw']);

  const capped = limitSeriesSeasons([bb5, bb4, shaw], 1);
  assert.deepEqual(capped.map((m) => m.canonicalKey), ['bb5', 'shaw']);

  // allocateUniqueHomeRows: season alias, repeated WALL-E, +/-1 year Talk to Me, unreleased stripping, phim-bo/phim-le purity
  const walle1 = { ...makeMovie('walle-1', 'Rô-bốt Biết Yêu', 'WALL-E'), type: 'hoathinh', episodeCurrent: 'Full', year: 2008 };
  const walle2 = { ...makeMovie('walle-2', 'Robot Biết Yêu', 'WALL·E (WALL-E)'), type: 'hoathinh', episodeCurrent: 'Full', year: 2008 };
  const talk22 = { ...makeMovie('talk-22', 'Gọi Hồn Quỷ Dữ', 'Talk to Me'), type: 'single', episodeCurrent: 'Full', year: 2022 };
  const talk23 = { ...makeMovie('talk-23', 'Gọi Hồn Quỷ Dữ', 'Talk to Me'), type: 'single', episodeCurrent: 'Full', year: 2023 };
  const fhA = { ...makeMovie('fh-a', 'Bằng Chứng Thép (Phần 6)', 'Forensic Heroes (Season 6)'), type: 'series', episodeCurrent: 'Hoàn Tất (24/24)', year: 2024 };
  const fhB = { ...makeMovie('fh-b', 'Bằng Chứng Thép 6', 'Forensic Heroes VI'), type: 'series', episodeCurrent: 'Hoàn Tất (24/24)', year: 2024 };
  const singleStub = { ...makeMovie('sin-1', 'Phim Lẻ Chuẩn', 'Single Valid'), type: 'single', episodeCurrent: 'Full', year: 2024 };
  const seriesStub = { ...makeMovie('ser-1', 'Phim Bộ Chuẩn', 'Series Valid'), type: 'series', episodeCurrent: 'Hoàn Tất (12/12)', year: 2024 };
  const extraSingles = Array.from({ length: 6 }, (_, i) => ({
    ...makeMovie(`es-${i}`, `Phim Lẻ ${i}`, `Single Extra ${i}`),
    type: 'single',
    episodeCurrent: 'Full',
    year: 2020 + (i % 4),
  }));
  const extraSeries = Array.from({ length: 6 }, (_, i) => ({
    ...makeMovie(`eb-${i}`, `Phim Bộ ${i}`, `Series Extra ${i}`),
    type: 'series',
    episodeCurrent: 'Hoàn Tất (10/10)',
    year: 2020 + (i % 4),
  }));
  const trailerItem = { ...makeMovie('tr-1', 'Phim Sắp Chiếu', 'Upcoming Trailer'), episodeCurrent: 'Trailer', year: 2025 };

  const { rowsById } = allocateUniqueHomeRows(
    {
      'disney-pixar': [walle1, walle2, trailerItem],
      'a24-studio': [talk22, talk23],
      'tvb-series': [fhA, fhB],
      'phim-bo': [singleStub, seriesStub, ...extraSeries],
      'phim-le': [seriesStub, singleStub, ...extraSingles],
    },
    'random',
    { rowLimit: 10, trendingLimit: 5 }
  );

  assert.deepEqual(rowsById['disney-pixar']?.map((m) => m.canonicalKey), ['walle-1']);
  assert.deepEqual(rowsById['a24-studio']?.map((m) => m.canonicalKey), ['talk-22']);
  assert.deepEqual(rowsById['tvb-series']?.map((m) => m.canonicalKey), ['fh-a']);
  assert.ok((rowsById['phim-bo'] || []).every((m) => isSeriesMovie(m)));
  assert.ok((rowsById['phim-le'] || []).every((m) => !isSeriesMovie(m)));
});

test('v2.21 curated collection hrefs point to dedicated /browse/bo-suu-tap routes instead of single-title search', () => {
  assert.equal(HOME_COLLECTION_SECTIONS.length, 10);
  for (const sec of HOME_COLLECTION_SECTIONS) {
    assert.equal(
      sec.href,
      `/browse/bo-suu-tap%3A${sec.id}`,
      `Section ${sec.id} should route to curated collection browse`
    );
    assert.equal(sec.href.startsWith('/search'), false);
  }
  const oscar = findHomeCollectionSection('oscar-winners');
  assert.equal(oscar?.title, 'Phim đoạt giải Oscar');
  const imdb = findHomeCollectionSection('top-imdb');
  assert.equal(imdb?.badge, 'TOP IMDb');
  assert.equal(findHomeCollectionSection('nonexistent'), undefined);
});
