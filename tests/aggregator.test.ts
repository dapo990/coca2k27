import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseQualityFromReleaseTitle,
  parseQualityFromResolution,
  parseQualityRank,
  pickBestSourceMatch,
  pickHighestHlsLevel,
  sortSourceMatchesByBestQuality,
} from '../src/lib/qualityRank';
import {
  buildCanonicalKey,
  mergeUnifiedMovies,
  normalizeMatchKey,
} from '../src/lib/sources/aggregator';
import type { SourceConfig, SourceDetailMatch } from '../src/lib/types';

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

test('parseQualityRank orders 4K > 2K > FHD/1080p > HD/720p > unknown > SD > CAM > Trailer', () => {
  assert.ok(parseQualityRank('4K') > parseQualityRank('2K'));
  assert.ok(parseQualityRank('2K') > parseQualityRank('FHD'));
  assert.equal(parseQualityRank('FHD'), parseQualityRank('1080p'));
  assert.equal(parseQualityRank('Full HD'), parseQualityRank('BluRay'));
  assert.ok(parseQualityRank('FHD') > parseQualityRank('HD'));
  assert.equal(parseQualityRank('HD'), parseQualityRank('720p'));
  assert.ok(parseQualityRank('HD') > parseQualityRank(undefined));
  assert.ok(parseQualityRank('') > parseQualityRank('SD'));
  assert.ok(parseQualityRank('SD') > parseQualityRank('CAM'));
  assert.ok(parseQualityRank('HDTS') < parseQualityRank('SD'));
  assert.ok(parseQualityRank('CAM') > parseQualityRank('Trailer'));
});

test('mergeUnifiedMovies picks highest quality source and upgrades UnifiedMovie.quality', () => {
  const VSM: SourceConfig = {
    id: 'phim4k',
    name: 'Phim4K',
    baseUrl: 'https://vsmov.com/api',
    adapter: 'vsmov-v1',
    enabled: true,
    builtIn: true,
    priority: 2,
    supportsHls: true,
  };

  // Case 1: Phim4K 4K beats KKPhim FHD (even though KKPhim has higher source priority=1)
  const res4k = mergeUnifiedMovies([
    {
      source: KK,
      items: [
        {
          sourceId: 'kkphim',
          sourceName: 'KKPhim',
          supportsHls: true,
          slug: 'interstellar',
          name: 'Hố Đen Tử Thần',
          originName: 'Interstellar',
          year: 2014,
          quality: 'FHD',
          posterUrl: 'p1',
          thumbUrl: 't1',
        },
      ],
    },
    {
      source: VSM,
      items: [
        {
          sourceId: 'phim4k',
          sourceName: 'Phim4K',
          supportsHls: true,
          slug: 'ho-den-tu-than',
          name: 'Hố Đen Tử Thần',
          originName: 'Interstellar',
          year: 2014,
          quality: '4K',
          posterUrl: 'p2',
          thumbUrl: 't2',
        },
      ],
    },
  ]);
  assert.equal(res4k[0].primarySourceId, 'phim4k');
  assert.equal(res4k[0].quality, '4K');
  assert.equal(res4k[0].sources[0].sourceId, 'phim4k');

  // Case 2: FHD Embed beats CAM HLS
  const resCam = mergeUnifiedMovies([
    {
      source: KK,
      items: [
        {
          sourceId: 'kkphim',
          sourceName: 'KKPhim',
          supportsHls: true,
          slug: 'movie-cam',
          name: 'Phim Mới',
          originName: 'New Film',
          year: 2026,
          quality: 'CAM',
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
          slug: 'movie-fhd',
          name: 'Phim Mới',
          originName: 'New Film',
          year: 2026,
          quality: 'FHD',
          posterUrl: 'p2',
          thumbUrl: 't2',
        },
      ],
    },
  ]);
  assert.equal(resCam[0].primarySourceId, 'nguonc');
  assert.equal(resCam[0].quality, 'FHD');

  // Case 3: Equal quality (FHD HLS vs FHD Embed) prefers HLS
  const resTie = mergeUnifiedMovies([
    {
      source: NC,
      items: [
        {
          sourceId: 'nguonc',
          sourceName: 'NguonC',
          supportsHls: false,
          slug: 'tie-nc',
          name: 'Tie Film',
          originName: 'Tie Film',
          year: 2025,
          quality: 'FHD',
          posterUrl: 'p1',
          thumbUrl: 't1',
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
          slug: 'tie-kk',
          name: 'Tie Film',
          originName: 'Tie Film',
          year: 2025,
          quality: 'FHD',
          posterUrl: 'p2',
          thumbUrl: 't2',
        },
      ],
    },
  ]);
  assert.equal(resTie[0].primarySourceId, 'kkphim');
});

test('sortSourceMatchesByBestQuality, pickBestSourceMatch, and pickHighestHlsLevel select optimal playback', () => {
  const emptyMatch: SourceDetailMatch = {
    sourceId: 'empty',
    sourceName: 'Empty',
    slug: 's0',
    supportsHls: true,
    quality: '4K',
    servers: [],
    latencyMs: 50,
  };
  const hdEmbed: SourceDetailMatch = {
    sourceId: 'nguonc',
    sourceName: 'NguonC',
    slug: 's1',
    supportsHls: false,
    quality: 'HD',
    servers: [{ serverName: 'Vietsub', episodes: [{ name: 'Full', slug: 'full', linkEmbed: 'https://embed.test/1' }] }],
    latencyMs: 120,
  };
  const fhdHls: SourceDetailMatch = {
    sourceId: 'kkphim',
    sourceName: 'KKPhim',
    slug: 's2',
    supportsHls: true,
    quality: 'FHD',
    servers: [{ serverName: 'Vietsub', episodes: [{ name: 'Full', slug: 'full', linkM3u8: 'https://cdn.test/index.m3u8' }] }],
    latencyMs: 180,
  };
  const matchWithTap5: SourceDetailMatch = {
    sourceId: 'phim4k',
    sourceName: 'Phim4K',
    slug: 's3',
    supportsHls: true,
    quality: 'HD',
    servers: [
      {
        serverName: 'Vietsub',
        episodes: [
          { name: 'Tập 1', slug: 'tap-1', linkEmbed: 'https://v.test/1' },
          { name: 'Tập 5', slug: 'tap-5', linkM3u8: 'https://v.test/5.m3u8' },
        ],
      },
    ],
    latencyMs: 100,
  };

  const priorityMap = new Map([['kkphim', 1], ['phim4k', 2], ['nguonc', 3]]);
  const sorted = sortSourceMatchesByBestQuality([emptyMatch, hdEmbed, fhdHls], priorityMap);
  assert.deepEqual(sorted.map((m) => m.sourceId), ['kkphim', 'nguonc', 'empty']);
  assert.equal(pickBestSourceMatch([emptyMatch, hdEmbed, fhdHls], { priorityMap })?.sourceId, 'kkphim');

  // When requesting targetEpSlug='tap-5', even if HD vs HD tie, target episode match + direct m3u8 wins
  const bestEp = pickBestSourceMatch([hdEmbed, matchWithTap5], {
    priorityMap,
    targetEpSlug: 'tap-5',
  });
  assert.equal(bestEp?.sourceId, 'phim4k');

  assert.equal(pickHighestHlsLevel([]), -1);
  assert.equal(
    pickHighestHlsLevel([
      { height: 480, bitrate: 800_000 },
      { height: 1080, bitrate: 3_000_000 },
      { height: 720, bitrate: 1_500_000 },
    ]),
    1
  );
  assert.equal(
    pickHighestHlsLevel([
      { height: 1080, bitrate: 2_500_000 },
      { height: 1080, bitrate: 4_200_000 },
    ]),
    1
  );
});

test('parseQualityFromResolution & parseQualityFromReleaseTitle resolve real stream fidelity accurately', () => {
  assert.equal(parseQualityFromResolution('1280x536'), '720p');
  assert.equal(parseQualityFromResolution('1920x800'), '1080p');
  assert.equal(parseQualityFromResolution('1920x1080'), '1080p');
  assert.equal(parseQualityFromResolution('2560x1440'), '2K');
  assert.equal(parseQualityFromResolution('3840x1600'), '4K');

  assert.equal(
    parseQualityFromReleaseTitle(
      '(Thuyet Minh - Sub Viet) Oppenheimer 2023 ViE IMAX 1080p.BluRay.DTS.x264-WiKi.mkv [Vietsub]'
    ),
    '1080p BluRay'
  );
  assert.equal(
    parseQualityFromReleaseTitle('Interstellar.2014.ViE.IMAX.Ed.BluRay.1080p.DD5.1.H265.mkv'),
    '1080p BluRay'
  );
  assert.equal(parseQualityFromReleaseTitle('Movie.2025.2160p.WEB-DL.mkv'), '4K');

  assert.ok(parseQualityRank('1080p BluRay') > parseQualityRank('1080p'));
  assert.ok(parseQualityRank('4K BluRay') > parseQualityRank('4K'));

  const oppenheimerKk: SourceDetailMatch = {
    sourceId: 'kkphim',
    sourceName: 'KKPhim',
    slug: 'oppenheimer',
    supportsHls: true,
    quality: parseQualityFromResolution('1280x536'),
    bitrateKbps: 2000,
    servers: [{ serverName: 'Vietsub', episodes: [{ name: 'Full', slug: 'full', linkM3u8: 'https://cdn.test/index.m3u8' }] }],
    latencyMs: 300,
  };
  const oppenheimer4k: SourceDetailMatch = {
    sourceId: 'phim4k',
    sourceName: 'Phim4K',
    slug: 'oppenheimer',
    supportsHls: true,
    quality: parseQualityFromReleaseTitle('Oppenheimer 2023 ViE IMAX 1080p.BluRay.mkv'),
    servers: [{ serverName: 'Vietsub #1', episodes: [{ name: 'Full', slug: 'full', linkEmbed: 'https://vsmov.test/video/123' }] }],
    latencyMs: 250,
  };
  const oppenheimerNc: SourceDetailMatch = {
    sourceId: 'nguonc',
    sourceName: 'NguonC',
    slug: 'oppenheimer',
    supportsHls: false,
    quality: 'HD',
    servers: [{ serverName: 'Vietsub #1', episodes: [{ name: 'Full', slug: 'full', linkEmbed: 'https://nc.test/123' }] }],
    latencyMs: 120,
  };

  const pMap = new Map([['kkphim', 1], ['phim4k', 2], ['nguonc', 3]]);
  const picked = pickBestSourceMatch([oppenheimerKk, oppenheimer4k, oppenheimerNc], {
    priorityMap: pMap,
  });
  assert.equal(picked?.sourceId, 'phim4k');
  assert.equal(picked?.quality, '1080p BluRay');

  const pickedSaveVercel = pickBestSourceMatch(
    [oppenheimerKk, oppenheimer4k, oppenheimerNc],
    {
      priorityMap: pMap,
      preferDirectHls: true,
    }
  );
  assert.equal(pickedSaveVercel?.sourceId, 'kkphim');
});
