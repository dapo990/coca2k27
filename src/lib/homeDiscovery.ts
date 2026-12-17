import { selectTopTrending } from './trending';
import type { HomeRowSortMode, UnifiedMovie } from './types';

export const HOVER_TRAILER_DELAY_MS = 5000;
export const HOVER_PREFETCH_DELAY_MS = 1200;
export const HOME_ROW_VISIBLE_LIMIT = 16;

export type HomeBadgeTone =
  | 'marvel'
  | 'dc'
  | 'ghibli'
  | 'pixar'
  | 'dreamworks'
  | 'a24'
  | 'imdb'
  | 'oscar'
  | 'awards'
  | 'tvb';

export type HomeCollectionFilter =
  | 'marvel'
  | 'dc'
  | 'ghibli'
  | 'pixar'
  | 'dreamworks'
  | 'a24'
  | 'top-imdb'
  | 'oscar'
  | 'festival-awards'
  | 'tvb';

export type HomeSectionDef =
  | {
      id: string;
      title: string;
      shortLabel: string;
      badge?: string;
      badgeTone?: HomeBadgeTone;
      href: string;
      eager?: boolean;
      kind: 'catalog';
      category: string;
      maxRandomPage: number;
    }
  | {
      id: string;
      title: string;
      shortLabel: string;
      badge?: string;
      badgeTone?: HomeBadgeTone;
      href: string;
      eager?: boolean;
      kind: 'search';
      anchorKeywords: readonly string[];
      extraKeywords: readonly string[];
      extraCount: number;
      collectionFilter: HomeCollectionFilter;
    };

export type HomeSearchSectionDef = Extract<HomeSectionDef, { kind: 'search' }>;

export const HOME_SECTIONS: HomeSectionDef[] = [
  {
    id: 'moi-cap-nhat',
    title: 'Mới cập nhật đa nguồn',
    shortLabel: 'Mới cập nhật',
    href: '/browse/moi-cap-nhat',
    eager: true,
    kind: 'catalog',
    category: 'moi-cap-nhat',
    maxRandomPage: 4,
  },
  {
    id: 'top-imdb',
    title: 'Top điểm cao nhất IMDb',
    shortLabel: 'Top IMDb',
    badge: 'TOP IMDb',
    badgeTone: 'imdb',
    href: '/browse/bo-suu-tap%3Atop-imdb',
    eager: true,
    kind: 'search',
    anchorKeywords: [
      'shawshank',
      'the dark knight',
      'interstellar',
      'inception',
      'pulp fiction',
      'fight club',
      'the matrix',
      'breaking bad',
      'chernobyl',
      'green mile',
    ],
    extraKeywords: [
      'se7en',
      'goodfellas',
      'saving private ryan',
      'the prestige',
      'memento',
      'django unchained',
      'inglourious basterds',
      'wall-e',
      'coco',
      'your name',
      'attack on titan',
      'sherlock',
      'game of thrones',
      'better call saul',
      'dune',
      'departed',
    ],
    extraCount: 6,
    collectionFilter: 'top-imdb',
  },
  {
    id: 'oscar-winners',
    title: 'Phim đoạt giải Oscar',
    shortLabel: 'Giải Oscar',
    badge: 'OSCAR',
    badgeTone: 'oscar',
    href: '/browse/bo-suu-tap%3Aoscar-winners',
    eager: true,
    kind: 'search',
    anchorKeywords: [
      'oppenheimer',
      'parasite',
      'everything everywhere',
      'titanic',
      'forrest gump',
      'gladiator',
      'the godfather',
      'green book',
      'schindler',
      'lord of the rings',
    ],
    extraKeywords: [
      'la la land',
      'whiplash',
      'joker',
      'silence of the lambs',
      'slumdog millionaire',
      'nomadland',
      'anora',
      'poor things',
      'braveheart',
      'beautiful mind',
      'the departed',
      'no country for old men',
      'all quiet on the western front',
      'spider-verse',
      'moonlight',
      'shape of water',
      'life is beautiful',
      '12 years a slave',
    ],
    extraCount: 6,
    collectionFilter: 'oscar',
  },
  {
    id: 'festival-awards',
    title: 'Giải Cannes, Quả Cầu Vàng & LHP',
    shortLabel: 'Cannes & Quả Cầu Vàng',
    badge: 'AWARDS',
    badgeTone: 'awards',
    href: '/browse/bo-suu-tap%3Afestival-awards',
    kind: 'search',
    anchorKeywords: [
      'anatomy of a fall',
      'shoplifters',
      'decision to leave',
      'oldboy',
      'triangle of sadness',
      'zone of interest',
      'drive my car',
      'the pianist',
      'in the mood for love',
      'crouching tiger',
    ],
    extraKeywords: [
      'handmaiden',
      'roma',
      'taxi driver',
      'banshees of inisherin',
      'the holdovers',
      'capernaum',
      'city of god',
      'pan labyrinth',
      'portrait of a lady on fire',
      'burning',
      'apocalypse now',
      'farewell my concubine',
      'perfect days',
      'broker',
    ],
    extraCount: 6,
    collectionFilter: 'festival-awards',
  },
  {
    id: 'marvel-studios',
    title: 'Vũ trụ Marvel Studios',
    shortLabel: 'Marvel Studios',
    badge: 'MARVEL',
    badgeTone: 'marvel',
    href: '/browse/bo-suu-tap%3Amarvel-studios',
    eager: true,
    kind: 'search',
    anchorKeywords: ['avengers', 'marvel'],
    extraKeywords: [
      'iron man',
      'captain america',
      'thor',
      'spider-man',
      'doctor strange',
      'guardians of the galaxy',
      'black panther',
      'ant-man',
      'deadpool',
      'loki',
    ],
    extraCount: 3,
    collectionFilter: 'marvel',
  },
  {
    id: 'dc-studios',
    title: 'Vũ trụ DC Studios',
    shortLabel: 'DC Studios',
    badge: 'DC',
    badgeTone: 'dc',
    href: '/browse/bo-suu-tap%3Adc-studios',
    kind: 'search',
    anchorKeywords: [
      'batman',
      'superman',
      'justice league',
      'wonder woman',
      'aquaman',
      'the flash',
      'suicide squad',
      'shazam',
    ],
    extraKeywords: [
      'peacemaker',
      'the penguin',
      'black adam',
      'blue beetle',
      'green lantern',
      'watchmen',
      'constantine',
      'harley quinn',
      'gotham',
      'teen titans',
    ],
    extraCount: 4,
    collectionFilter: 'dc',
  },
  {
    id: 'studio-ghibli',
    title: 'Thế giới Studio Ghibli',
    shortLabel: 'Studio Ghibli',
    badge: 'GHIBLI',
    badgeTone: 'ghibli',
    href: '/browse/bo-suu-tap%3Astudio-ghibli',
    eager: true,
    kind: 'search',
    anchorKeywords: [
      'vung dat linh hon',
      'totoro',
      'lau dai bay',
      'mononoke',
      'ponyo',
      'kiki',
      'mo dom dom',
      'laputa',
    ],
    extraKeywords: [
      'chim diec',
      'the wind rises',
      'arrietty',
      'porco rosso',
      'nausicaa',
      'poppy hill',
      'marnie',
      'whisper of the heart',
      'cat returns',
      'only yesterday',
      'pom poko',
      'tales from earthsea',
    ],
    extraCount: 4,
    collectionFilter: 'ghibli',
  },
  {
    id: 'disney-pixar',
    title: 'Thế giới Disney & Pixar',
    shortLabel: 'Disney & Pixar',
    badge: 'PIXAR',
    badgeTone: 'pixar',
    href: '/browse/bo-suu-tap%3Adisney-pixar',
    kind: 'search',
    anchorKeywords: [
      'toy story',
      'inside out',
      'finding nemo',
      'incredibles',
      'ratatouille',
      'wall-e',
      'zootopia',
      'moana',
      'encanto',
      'tangled',
    ],
    extraKeywords: [
      'monsters inc',
      'finding dory',
      'big hero 6',
      'turning red',
      'luca',
      'elemental',
      'coco',
      'soul',
      'frozen',
      'lion king',
      'wreck-it ralph',
      'vut bay',
    ],
    extraCount: 5,
    collectionFilter: 'pixar',
  },
  {
    id: 'dreamworks',
    title: 'Hãng phim DreamWorks',
    shortLabel: 'DreamWorks',
    badge: 'DREAMWORKS',
    badgeTone: 'dreamworks',
    href: '/browse/bo-suu-tap%3Adreamworks',
    kind: 'search',
    anchorKeywords: [
      'shrek',
      'kung fu panda',
      'how to train your dragon',
      'madagascar',
      'puss in boots',
      'megamind',
      'croods',
      'wild robot',
    ],
    extraKeywords: [
      'bad guys',
      'boss baby',
      'trolls',
      'rise of the guardians',
      'abominable',
      'chicken run',
      'prince of egypt',
    ],
    extraCount: 4,
    collectionFilter: 'dreamworks',
  },
  {
    id: 'a24-studio',
    title: 'Điện ảnh nghệ thuật A24',
    shortLabel: 'A24',
    badge: 'A24',
    badgeTone: 'a24',
    href: '/browse/bo-suu-tap%3Aa24-studio',
    kind: 'search',
    anchorKeywords: [
      'hereditary',
      'midsommar',
      'ex machina',
      'past lives',
      'talk to me',
      'the whale',
      'uncut gems',
      'lady bird',
      'lighthouse',
      'civil war',
    ],
    extraKeywords: [
      'minari',
      'aftersun',
      'the witch',
      'iron claw',
      'beau is afraid',
      'green knight',
      'heretic',
      'bodies bodies bodies',
      'pearl',
      'maxxxine',
      'florida project',
      'we live in time',
    ],
    extraCount: 6,
    collectionFilter: 'a24',
  },
  {
    id: 'hong-kong',
    title: 'Phim Hồng Kông đặc sắc',
    shortLabel: 'Hồng Kông',
    href: '/browse/quoc-gia%3Ahong-kong',
    kind: 'catalog',
    category: 'quoc-gia:hong-kong',
    maxRandomPage: 4,
  },
  {
    id: 'tvb-series',
    title: 'Phim bộ TVB kinh điển',
    shortLabel: 'Phim bộ TVB',
    badge: 'TVB',
    badgeTone: 'tvb',
    href: '/browse/bo-suu-tap%3Atvb-series',
    kind: 'search',
    anchorKeywords: [
      'bang chung thep',
      'ho so trinh sat',
      'su do hanh gia',
      'tham cung noi chien',
      'cung tam ke',
      'song gio gia toc',
      'co may thoi gian',
      'luc luong phan ung',
    ],
    extraKeywords: [
      'nghia hai hao tinh',
      'bao la vung troi',
      'ban tay nhan ai',
      'nu hoang tin tuc',
      'anh hung thanh trai',
      'phap su bat ma',
      'phi ho',
      'than dieu dai hiep',
      'thien long bat bo',
      'loc dinh ky',
      'tvb',
    ],
    extraCount: 5,
    collectionFilter: 'tvb',
  },
  {
    id: 'han-quoc',
    title: 'Phim Hàn Quốc tuyển chọn',
    shortLabel: 'Hàn Quốc',
    href: '/browse/quoc-gia%3Ahan-quoc',
    kind: 'catalog',
    category: 'quoc-gia:han-quoc',
    maxRandomPage: 4,
  },
  {
    id: 'viet-nam',
    title: 'Phim Việt Nam đặc sắc',
    shortLabel: 'Việt Nam',
    href: '/browse/quoc-gia%3Aviet-nam',
    kind: 'catalog',
    category: 'quoc-gia:viet-nam',
    maxRandomPage: 3,
  },
  {
    id: 'au-my',
    title: 'Phim Âu Mỹ đỉnh cao',
    shortLabel: 'Âu Mỹ',
    href: '/browse/quoc-gia%3Aau-my',
    kind: 'catalog',
    category: 'quoc-gia:au-my',
    maxRandomPage: 4,
  },
  {
    id: 'phim-bo',
    title: 'Phim bộ cày đêm',
    shortLabel: 'Phim bộ',
    href: '/browse/phim-bo',
    kind: 'catalog',
    category: 'phim-bo',
    maxRandomPage: 4,
  },
  {
    id: 'phim-le',
    title: 'Phim lẻ chiếu rạp',
    shortLabel: 'Phim lẻ',
    href: '/browse/phim-le',
    kind: 'catalog',
    category: 'phim-le',
    maxRandomPage: 4,
  },
  {
    id: 'hoat-hinh',
    title: 'Hoạt hình & Anime',
    shortLabel: 'Anime',
    href: '/browse/hoat-hinh',
    kind: 'catalog',
    category: 'hoat-hinh',
    maxRandomPage: 4,
  },
  {
    id: 'tv-shows',
    title: 'TV Shows & Giải trí',
    shortLabel: 'TV Shows',
    href: '/browse/tv-shows',
    kind: 'catalog',
    category: 'tv-shows',
    maxRandomPage: 3,
  },
  {
    id: 'hanh-dong',
    title: 'Bom tấn Hành động',
    shortLabel: 'Hành động',
    href: '/browse/the-loai%3Ahanh-dong',
    kind: 'catalog',
    category: 'the-loai:hanh-dong',
    maxRandomPage: 4,
  },
  {
    id: 'kinh-di',
    title: 'Phim Kinh dị & Giật gân',
    shortLabel: 'Kinh dị',
    href: '/browse/the-loai%3Akinh-di',
    kind: 'catalog',
    category: 'the-loai:kinh-di',
    maxRandomPage: 4,
  },
  {
    id: 'vien-tuong',
    title: 'Khoa học & Viễn tưởng',
    shortLabel: 'Viễn tưởng',
    href: '/browse/the-loai%3Avien-tuong',
    kind: 'catalog',
    category: 'the-loai:vien-tuong',
    maxRandomPage: 4,
  },
  {
    id: 'co-trang',
    title: 'Cổ trang & Kiếm hiệp',
    shortLabel: 'Cổ trang',
    href: '/browse/the-loai%3Aco-trang',
    kind: 'catalog',
    category: 'the-loai:co-trang',
    maxRandomPage: 4,
  },
  {
    id: 'tinh-cam',
    title: 'Tình cảm & Lãng mạn',
    shortLabel: 'Tình cảm',
    href: '/browse/the-loai%3Atinh-cam',
    kind: 'catalog',
    category: 'the-loai:tinh-cam',
    maxRandomPage: 4,
  },
  {
    id: 'hai-huoc',
    title: 'Hài hước xả stress',
    shortLabel: 'Hài hước',
    href: '/browse/the-loai%3Ahai-huoc',
    kind: 'catalog',
    category: 'the-loai:hai-huoc',
    maxRandomPage: 3,
  },
  {
    id: 'tam-ly',
    title: 'Tâm lý sâu sắc',
    shortLabel: 'Tâm lý',
    href: '/browse/the-loai%3Atam-ly',
    kind: 'catalog',
    category: 'the-loai:tam-ly',
    maxRandomPage: 4,
  },
  {
    id: 'hinh-su',
    title: 'Hình sự & Phá án',
    shortLabel: 'Hình sự',
    href: '/browse/the-loai%3Ahinh-su',
    kind: 'catalog',
    category: 'the-loai:hinh-su',
    maxRandomPage: 4,
  },
  {
    id: 'phieu-luu',
    title: 'Phiêu lưu & Kỳ thú',
    shortLabel: 'Phiêu lưu',
    href: '/browse/the-loai%3Aphieu-luu',
    kind: 'catalog',
    category: 'the-loai:phieu-luu',
    maxRandomPage: 4,
  },
  {
    id: 'vo-thuat',
    title: 'Võ thuật đỉnh cao',
    shortLabel: 'Võ thuật',
    href: '/browse/the-loai%3Avo-thuat',
    kind: 'catalog',
    category: 'the-loai:vo-thuat',
    maxRandomPage: 4,
  },
  {
    id: 'bi-an',
    title: 'Bí ẩn & Trinh thám',
    shortLabel: 'Bí ẩn',
    href: '/browse/the-loai%3Abi-an',
    kind: 'catalog',
    category: 'the-loai:bi-an',
    maxRandomPage: 4,
  },
  {
    id: 'chien-tranh',
    title: 'Phim Chiến tranh',
    shortLabel: 'Chiến tranh',
    href: '/browse/the-loai%3Achien-tranh',
    kind: 'catalog',
    category: 'the-loai:chien-tranh',
    maxRandomPage: 3,
  },
  {
    id: 'than-thoai',
    title: 'Thần thoại & Kỳ ảo',
    shortLabel: 'Thần thoại',
    href: '/browse/the-loai%3Athan-thoai',
    kind: 'catalog',
    category: 'the-loai:than-thoai',
    maxRandomPage: 3,
  },
  {
    id: 'khoa-hoc',
    title: 'Phim Khoa học',
    shortLabel: 'Khoa học',
    href: '/browse/the-loai%3Akhoa-hoc',
    kind: 'catalog',
    category: 'the-loai:khoa-hoc',
    maxRandomPage: 3,
  },
  {
    id: 'gia-dinh',
    title: 'Phim Gia đình',
    shortLabel: 'Gia đình',
    href: '/browse/the-loai%3Agia-dinh',
    kind: 'catalog',
    category: 'the-loai:gia-dinh',
    maxRandomPage: 4,
  },
  {
    id: 'hoc-duong',
    title: 'Thanh xuân & Học đường',
    shortLabel: 'Học đường',
    href: '/browse/the-loai%3Ahoc-duong',
    kind: 'catalog',
    category: 'the-loai:hoc-duong',
    maxRandomPage: 4,
  },
  {
    id: 'chinh-kich',
    title: 'Chính kịch xuất sắc',
    shortLabel: 'Chính kịch',
    href: '/browse/the-loai%3Achinh-kich',
    kind: 'catalog',
    category: 'the-loai:chinh-kich',
    maxRandomPage: 4,
  },
  {
    id: 'lich-su',
    title: 'Phim Lịch sử',
    shortLabel: 'Lịch sử',
    href: '/browse/the-loai%3Alich-su',
    kind: 'catalog',
    category: 'the-loai:lich-su',
    maxRandomPage: 3,
  },
  {
    id: 'am-nhac',
    title: 'Phim Âm nhạc',
    shortLabel: 'Âm nhạc',
    href: '/browse/the-loai%3Aam-nhac',
    kind: 'catalog',
    category: 'the-loai:am-nhac',
    maxRandomPage: 3,
  },
  {
    id: 'tai-lieu',
    title: 'Phim Tài liệu',
    shortLabel: 'Tài liệu',
    href: '/browse/the-loai%3Atai-lieu',
    kind: 'catalog',
    category: 'the-loai:tai-lieu',
    maxRandomPage: 3,
  },
];

export function shuffleMovies<T>(
  items: readonly T[],
  rng: () => number = Math.random
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickRandomCatalogPage(
  maxPage = 4,
  rng: () => number = Math.random
): number {
  const safeMax = Math.max(1, Math.floor(maxPage));
  const raw = Math.floor(rng() * safeMax) + 1;
  return Math.min(safeMax, Math.max(1, raw));
}

export function dedupeMoviesByKey(
  lists: readonly (readonly UnifiedMovie[])[]
): UnifiedMovie[] {
  const seen = new Set<string>();
  const out: UnifiedMovie[] = [];

  for (const list of lists) {
    for (const movie of list) {
      if (!movie?.canonicalKey || seen.has(movie.canonicalKey)) continue;
      seen.add(movie.canonicalKey);
      out.push(movie);
    }
  }

  return out;
}

export function pickSearchKeywordsForRow(
  keywords: readonly string[],
  count = 2,
  rng: () => number = Math.random
): string[] {
  if (keywords.length === 0 || count <= 0) return [];
  const target = Math.min(count, keywords.length);
  const [anchor, ...rest] = keywords;
  const pickedRest = shuffleMovies(rest, rng).slice(0, Math.max(0, target - 1));
  return [anchor, ...pickedRest];
}

export function normalizeCollectionText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

type CuratableMovie = Pick<UnifiedMovie, 'name' | 'originName'> &
  Partial<
    Pick<
      UnifiedMovie,
      'year' | 'type' | 'episodeCurrent' | 'time' | 'quality' | 'sources'
    >
  >;

function getNormalizedTitleBlob(movie: Pick<UnifiedMovie, 'name' | 'originName'>): string {
  return normalizeCollectionText(`${movie.name || ''} ${movie.originName || ''}`);
}

export function isSeriesMovie(movie: CuratableMovie): boolean {
  const t = String(movie.type || '').trim().toLowerCase();
  if (t === 'series' || t === 'tv' || t === 'tvshows') return true;

  const timeNorm = normalizeCollectionText(movie.time || '');
  if (/\/\s*tap\b/.test(timeNorm)) return true;

  const epList = [
    movie.episodeCurrent,
    ...(movie.sources || []).map((s) => s.episodeCurrent),
  ];
  let hasFullSingleBadge = false;
  for (const rawEp of epList) {
    const ep = normalizeCollectionText(rawEp || '');
    if (!ep) continue;
    if (ep === 'full') hasFullSingleBadge = true;
    if (/\(\s*\d+\s*\/\s*([2-9]|\d{2,})\s*\)/.test(ep)) return true;
    if (/\(\s*([2-9]|\d{2,})\s*\/\s*\d+\s*\)/.test(ep)) return true;
    if (/\btap\s*([2-9]|\d{2,})\b/.test(ep)) return true;
    if (/\btap\s*1\s*\/\s*([2-9]|\d{2,})\b/.test(ep)) return true;
    if (/\btap\s*1\b/.test(ep) && t !== 'single' && t !== 'movie') return true;
    if (/\bseason\s*\d+\b|\bepisodes?\b/.test(ep)) return true;
  }

  const blob = getNormalizedTitleBlob(movie);
  if (/\bseason\s*\d+\b|\bmini[\s-]*series\b|\btv\s*series\b/.test(blob)) {
    return true;
  }
  if (
    /\(\s*phan\s*\d+\s*\)/.test(blob) &&
    t !== 'single' &&
    t !== 'movie' &&
    !hasFullSingleBadge
  ) {
    return true;
  }
  return false;
}

export function isUnreleasedOrTrailer(
  movie: CuratableMovie,
  currentYear = new Date().getFullYear()
): boolean {
  if (typeof movie.year === 'number' && movie.year > currentYear) {
    return true;
  }
  const qualityNorm = normalizeCollectionText(movie.quality || '');
  if (qualityNorm === 'trailer' || /\btrailer\b/.test(qualityNorm)) {
    return true;
  }
  const epList = [
    movie.episodeCurrent,
    ...(movie.sources || []).map((s) => s.episodeCurrent),
  ];
  for (const rawEp of epList) {
    const ep = normalizeCollectionText(rawEp || '');
    if (!ep) continue;
    if (ep === 'trailer' || /\btrailer\b|sap chieu/.test(ep)) {
      return true;
    }
  }
  return false;
}

export function isShortSpecial(movie: CuratableMovie): boolean {
  const timeNorm = normalizeCollectionText(movie.time || '');
  const minMatch = timeNorm.match(/^(\d+)\s*phut$/);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins > 0 && mins < 55) return true;
  }
  const blob = getNormalizedTitleBlob(movie);
  return /\b(holiday|the halls|that time forgot|of terror|partysaurus|madly madagascar|awesome secrets|at the hollywood bowl|goose chase|short film)\b/.test(
    blob
  );
}

export function getSeriesBaseKey(movie: Pick<UnifiedMovie, 'name' | 'originName'>): string {
  const raw = movie.originName || movie.name || '';
  return normalizeCollectionText(raw)
    .replace(/\(\s*(season|phan|mua|part)\s*\d+\s*\)/g, ' ')
    .replace(/\b(season|phan|mua|part)\s*\d+\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/(?:\s+(?:ii|iii|iv|v|vi|vii|viii|\d+))+$/g, '')
    .trim();
}

export function limitSeriesSeasons<T extends CuratableMovie & { canonicalKey?: string }>(
  movies: readonly T[],
  maxPerSeries = 1
): T[] {
  const counts = new Map<string, number>();
  const out: T[] = [];
  for (const movie of movies) {
    if (!isSeriesMovie(movie)) {
      out.push(movie);
      continue;
    }
    const base = getSeriesBaseKey(movie) || movie.canonicalKey || '';
    if (!base) {
      out.push(movie);
      continue;
    }
    const count = counts.get(base) || 0;
    if (count >= maxPerSeries) continue;
    counts.set(base, count + 1);
    out.push(movie);
  }
  return out;
}

export function isAvengersMovie(
  movie: Pick<UnifiedMovie, 'name' | 'originName'>
): boolean {
  if (!isMarvelStudioMovie(movie)) return false;
  const text = getNormalizedTitleBlob(movie);
  return /\bavengers\b/.test(text) || /biet doi sieu anh hung/.test(text);
}

const MARVEL_EXCLUDE_PATTERNS = [
  /\bmarvelous\b/,
  /\bmaisel\b/,
  /\bthorns?\b/,
  /\bdoctor stranger\b/,
  /giang ho/,
  /toxic avenger/,
  /avengers of justice/,
];

const MARVEL_INCLUDE_PATTERNS = [
  /\bavengers\b/,
  /biet doi sieu anh hung/,
  /\bmarvel('s|s)?\b/,
  /\biron\s*man\b/,
  /\bnguoi sat\b/,
  /\bcaptain america\b/,
  /\bdoi truong my\b/,
  /falcon and the winter soldier/,
  /\bthor\b/,
  /\bthan sam\b/,
  /\bspider[\s-]*man\b/,
  /\bnguoi nhen\b/,
  /\bdoctor strange\b(?!r)/,
  /\bphu thuy toi thuong\b/,
  /guardians of the galaxy/,
  /ve binh dai ngan ha/,
  /\bblack panther\b/,
  /chien binh bao den/,
  /\bant[\s-]*man\b/,
  /\bnguoi kien\b/,
  /\bblack widow\b/,
  /goa phu den/,
  /\bdeadpool\b/,
  /\bloki\b/,
  /wanda\s*vision/,
  /\bshang[\s-]*chi\b/,
  /\beternals\b/,
  /\bhawkeye\b/,
  /\bmoon knight\b/,
  /\bshe[\s-]*hulk\b/,
  /\bdaredevil\b/,
  /\bpunisher\b/,
  /\bjessica jones\b/,
  /\bluke cage\b/,
  /\biron fist\b/,
  /agents? of s\.?h\.?i\.?e\.?l\.?d/,
  /doi dac nhiem shield/,
  /\bvenom\b/,
  /\bwolverine\b/,
  /\bx[\s-]*men\b/,
  /\bthunderbolts\b/,
  /\bfantastic four\b/,
  /bo tu sieu dang/,
];

export function isMarvelStudioMovie(
  movie: CuratableMovie
): boolean {
  if (isUnreleasedOrTrailer(movie)) return false;
  const text = getNormalizedTitleBlob(movie);
  if (!text) return false;
  if (MARVEL_EXCLUDE_PATTERNS.some((re) => re.test(text))) return false;
  return MARVEL_INCLUDE_PATTERNS.some((re) => re.test(text));
}

const GHIBLI_EXCLUDE_PATTERNS = [
  /my little pony/,
  /pinecone/,
  /waikiki/,
  /crayon shinchan/,
  /doraemon/,
  /looop lapeta/,
  /wind rises in the desert/,
  /kaguya-sama/,
  /cosmic princess kaguya/,
  /mononoke the movie/,
  /lecture logs/,
  /papakiki/,
  /ki no saka/,
  /japanese movie/,
];

const GHIBLI_INCLUDE_PATTERNS = [
  /spirited away|vung dat linh hon/,
  /my neighbor totoro|hang xom cua toi la totoro/,
  /howl'?s moving castle|lau dai bay cua phap su howl/,
  /princess mononoke|cong chua soi mononoke/,
  /^ponyo\b|\bponyo\b.*ponyo|co be nguoi ca ponyo/,
  /grave of the fireflies/,
  /kiki'?s delivery service|dich vu giao hang kiki/,
  /castle in the sky|\blaputa\b/,
  /the boy and the heron|thieu nien va chim diec|hayao miyazaki|miyazaki hayao/,
  /the wind rises|\bgio noi\b/,
  /\barrietty\b/,
  /porco rosso|chu heo mau do/,
  /nausicaa|thung lung gio/,
  /from up on poppy hill|ngon doi hoa hong anh/,
  /when marnie was there|marnie trong ky uc/,
  /whisper of the heart|loi thi tham cua trai tim/,
  /the cat returns|loai meo tra on/,
  /only yesterday|chi con ngay hom qua/,
  /pom poko|cuoc chien gau truc/,
  /tales from earthsea|huyen thoai dat lien va dai duong/,
  /the tale of the princess kaguya|chuyen nang cong chua kaguya/,
  /kingdom of dreams and madness|\bghibli\b/,
];

export function isStudioGhibliMovie(
  movie: CuratableMovie
): boolean {
  if (isSeriesMovie(movie) || isUnreleasedOrTrailer(movie)) return false;
  const text = getNormalizedTitleBlob(movie);
  if (!text) return false;
  if (GHIBLI_EXCLUDE_PATTERNS.some((re) => re.test(text))) return false;
  return GHIBLI_INCLUDE_PATTERNS.some((re) => re.test(text));
}

const OSCAR_EXCLUDE_PATTERNS = [
  /titanic\s*(ii|2|666|rising)/,
  /\bparasyte\b/,
  /\bmaking of\b/,
  /\bbehind the\b/,
  /\bparody\b/,
  /my little pony/,
  /crayon shinchan/,
  /doraemon/,
  /waikiki/,
  /gladiator\s*(ii|2)\b/,
  /joker:\s*folie/,
  /the real oppenheimer/,
  /return of the godfather/,
  /gladiator in the theater|van tuoc khieu thien luc/,
  /digital resurrection|tai sinh ky thuat so/,
  /to end all war|atomic bomb/,
  /through the eyes of|nhin qua doi mat/,
  /\bdocumentary\b/,
  /the godfather part iii|bo gia 3/,
  /the faculty|ky sinh trung ngoai hanh tinh/,
  /\bdemetrius\b/,
  /parasite in love|ky sinh trung dang yeu/,
  /rings of power|nhung chiec nhan quyen nang/,
  /war of the rohirrim|cuoc chien cua rohirrim/,
  /dark parasite|ky sinh bong toi/,
  /dune:\s*prophecy|loi tien tri/,
];

const OSCAR_INCLUDE_PATTERNS = [
  /\boppenheimer\b/,
  /\bparasite\b|ky sinh trung/,
  /everything everywhere all at once|cuoc chien da vu tru/,
  /\btitanic\b/,
  /\bthe godfather\b/,
  /schindler'?s list|ban danh sach cua schindler/,
  /\bforrest gump\b/,
  /\bgladiator\b|vo si giac dau/,
  /lord of the rings|chua te nhung chiec nhan/,
  /\bgreen book\b|cuon sach xanh/,
  /\bnomadland\b/,
  /\bcoda\b/,
  /\banora\b/,
  /\bla la land\b|nhung ke kho mong mo/,
  /\bwhiplash\b|khat vong nhip dieu/,
  /\bjoker\b/,
  /silence of the lambs|su im lang cua bay cuu/,
  /slumdog millionaire|trieu phu o chuot/,
  /12 years a slave|12 nam no le/,
  /\bmoonlight\b/,
  /the shape of water|nguoi dep va thuy quai/,
  /no country for old men|khong chon dung than/,
  /\bthe departed\b|diep vu boston/,
  /a beautiful mind|mot tam hon dep/,
  /\bbraveheart\b|trai tim dung cam/,
  /life is beautiful|cuoc song tuoi dep/,
  /all quiet on the western front|phia tay khong co gi la/,
  /\bpoor things\b/,
  /into the spider[\s-]*verse|vu tru moi/,
  /spirited away|vung dat linh hon/,
  /the boy and the heron|thieu nien va chim diec/,
  /\bdune\b|hanh tinh cat/,
];

const OSCAR_YEAR_GUARDS: readonly [RegExp, readonly number[]][] = [
  [/lord of the rings|chua te nhung chiec nhan/, [2001, 2002, 2003]],
  [/\bparasite\b|ky sinh trung/, [2019]],
  [/\boppenheimer\b/, [2023]],
  [/\bthe godfather\b/, [1972, 1974]],
  [/\bgladiator\b|vo si giac dau/, [2000]],
  [/\btitanic\b/, [1997]],
  [/\bforrest gump\b/, [1994]],
  [/schindler'?s list|ban danh sach cua schindler/, [1993]],
  [/\bgreen book\b|cuon sach xanh/, [2018]],
  [/everything everywhere all at once|cuoc chien da vu tru/, [2022]],
  [/\bpoor things\b/, [2023]],
  [/\banora\b/, [2024]],
  [/\bnomadland\b/, [2020]],
  [/\bcoda\b/, [2021]],
  [/\bjoker\b/, [2019]],
  [/\bdune\b|hanh tinh cat/, [2021, 2024]],
  [/\bmoonlight\b/, [2016]],
  [/\bla la land\b|nhung ke kho mong mo/, [2016]],
  [/\bwhiplash\b|khat vong nhip dieu/, [2014]],
  [/\bbraveheart\b|trai tim dung cam/, [1995]],
  [/a beautiful mind|mot tam hon dep/, [2001]],
  [/\bthe departed\b|diep vu boston/, [2006]],
  [/no country for old men|khong chon dung than/, [2007]],
  [/slumdog millionaire|trieu phu o chuot/, [2008]],
  [/12 years a slave|12 nam no le/, [2013]],
  [/the shape of water|nguoi dep va thuy quai/, [2017]],
  [/silence of the lambs|su im lang cua bay cuu/, [1991]],
  [/life is beautiful|cuoc song tuoi dep/, [1997]],
  [/all quiet on the western front|phia tay khong co gi la/, [2022]],
  [/into the spider[\s-]*verse|vu tru moi/, [2018]],
  [/spirited away|vung dat linh hon/, [2001]],
  [/the boy and the heron|thieu nien va chim diec/, [2023]],
];

export function isOscarWinnerMovie(
  movie: CuratableMovie
): boolean {
  if (isSeriesMovie(movie) || isUnreleasedOrTrailer(movie)) return false;
  const text = getNormalizedTitleBlob(movie);
  if (!text) return false;
  if (OSCAR_EXCLUDE_PATTERNS.some((re) => re.test(text))) return false;
  if (!OSCAR_INCLUDE_PATTERNS.some((re) => re.test(text))) return false;
  if (typeof movie.year === 'number' && movie.year > 0) {
    for (const [re, allowedYears] of OSCAR_YEAR_GUARDS) {
      if (re.test(text) && !allowedYears.includes(movie.year)) {
        return false;
      }
    }
  }
  return true;
}

export function getMovieEffectiveScore(
  movie: Pick<UnifiedMovie, 'imdbScore' | 'tmdbScore'>
): number {
  if (typeof movie.imdbScore === 'number' && movie.imdbScore > 0) {
    return movie.imdbScore;
  }
  if (typeof movie.tmdbScore === 'number' && movie.tmdbScore > 0) {
    return movie.tmdbScore;
  }
  return -1;
}

export function sortHomeRowMovies(
  movies: readonly UnifiedMovie[],
  mode: HomeRowSortMode
): UnifiedMovie[] {
  const copy = [...movies];
  if (mode === 'random') return copy;

  if (mode === 'imdb') {
    return copy.sort((a, b) => {
      const scoreDiff = getMovieEffectiveScore(b) - getMovieEffectiveScore(a);
      if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
      const aHasImdb = typeof a.imdbScore === 'number' && a.imdbScore > 0 ? 1 : 0;
      const bHasImdb = typeof b.imdbScore === 'number' && b.imdbScore > 0 ? 1 : 0;
      if (bHasImdb !== aHasImdb) return bHasImdb - aHasImdb;
      const votesDiff = (b.imdbVotes || 0) - (a.imdbVotes || 0);
      if (votesDiff !== 0) return votesDiff;
      const yearDiff = (b.year || 0) - (a.year || 0);
      if (yearDiff !== 0) return yearDiff;
      return (a.name || a.originName || '').localeCompare(
        b.name || b.originName || '',
        'vi',
        { sensitivity: 'base', numeric: true }
      );
    });
  }

  if (mode === 'year') {
    return copy.sort((a, b) => {
      const yearDiff = (b.year || 0) - (a.year || 0);
      if (yearDiff !== 0) return yearDiff;
      const scoreDiff = getMovieEffectiveScore(b) - getMovieEffectiveScore(a);
      if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
      return (a.name || a.originName || '').localeCompare(
        b.name || b.originName || '',
        'vi',
        { sensitivity: 'base', numeric: true }
      );
    });
  }

  return copy.sort((a, b) =>
    (a.name || a.originName || '').localeCompare(
      b.name || b.originName || '',
      'vi',
      { sensitivity: 'base', numeric: true }
    )
  );
}

export function buildSearchKeywordsForSection(
  section: Extract<HomeSectionDef, { kind: 'search' }>,
  rng: () => number = Math.random
): string[] {
  const extras = shuffleMovies(section.extraKeywords, rng).slice(
    0,
    Math.max(0, section.extraCount)
  );
  return Array.from(new Set([...section.anchorKeywords, ...extras]));
}

function matchesCuratedRegexes(
  movie: Pick<UnifiedMovie, 'name' | 'originName'>,
  includePatterns: readonly RegExp[],
  excludePatterns: readonly RegExp[]
): string | null {
  const text = getNormalizedTitleBlob(movie);
  if (!text) return null;
  if (excludePatterns.some((re) => re.test(text))) return null;
  return includePatterns.some((re) => re.test(text)) ? text : null;
}

const DC_EXCLUDE_PATTERNS = [
  /penguins of madagascar|canh cut vung madagascar/,
  /happy feet/,
  /march of the penguins/,
  /penguin lessons/,
  /flash gordon/,
  /flashdance/,
  /flash point|dao hoa tuyen/,
  /nguoi phu nu tuyet voi|the wonder woman|nguoi vo da nang/,
  /look,?\s*up in the sky|amazing story of superman/,
  /\blego\b/,
  /\bmaking of\b|\bbehind the\b|\bdocumentary\b|\bparody\b/,
  /my little pony|crayon shinchan|doraemon|waikiki/,
];

const DC_INCLUDE_PATTERNS = [
  /\bbatman\b|nguoi doi/,
  /\bsuperman\b|sieu nhan/,
  /justice league|lien minh cong ly/,
  /wonder woman|nu than chien binh/,
  /\baquaman\b|de vuong atlantis/,
  /\bthe flash\b|nguoi hung tia chop/,
  /suicide squad|biet doi cam tu/,
  /\bshazam\b/,
  /\bpeacemaker\b/,
  /\bthe penguin\b/,
  /\bblack adam\b/,
  /\bblue beetle\b/,
  /green lantern|chien binh long den xanh/,
  /\bwatchmen\b/,
  /\bconstantine\b/,
  /harley quinn|birds of prey/,
  /\bgotham\b/,
  /teen titans/,
  /\bjoker\b|man of steel|nguoi dan ong thep|dark knight|ky si bong dem|\bsupergirl\b|\bsmallville\b|dc comics|dc studios/,
];

export function isDcStudioMovie(
  movie: CuratableMovie
): boolean {
  if (isUnreleasedOrTrailer(movie)) return false;
  const text = matchesCuratedRegexes(movie, DC_INCLUDE_PATTERNS, DC_EXCLUDE_PATTERNS);
  if (!text) return false;
  if (/\bpenguin\b/.test(text) && !/\bthe penguin\b|\bbatman\b/.test(text)) return false;
  if (/\bthe flash\b/.test(text) && !/\bdc\b|justice|tia chop/.test(text) && movie.year && movie.year < 2014) {
    return false;
  }
  if (/\bgotham\b/.test(text) && movie.year && movie.year < 2014) return false;
  return true;
}

const PIXAR_EXCLUDE_PATTERNS = [
  /\bmaking of\b|\bbehind the\b|\bdocumentary\b|\bparody\b/,
  /my little pony|crayon shinchan|doraemon|waikiki/,
  /coco before chanel/,
  /the soul of|lost soul|dark souls|demon'?s souls|soul plane|soulja/,
  /con duong hoan luong|soul snatcher|xich ho thu dong|tuoi tre vut bay|genius comes first/,
  /braveheart/,
  /up in the air|up in smoke|step up|grown ups/,
  /finding jesus/,
  /car\s*wash/,
];

const PIXAR_INCLUDE_PATTERNS = [
  /\btoy story\b|cau chuyen do choi/,
  /\binside out\b|nhung manh ghep cam xuc/,
  /finding nemo|di tim nemo|finding dory|di tim dory/,
  /the incredibles|gia dinh sieu nhan/,
  /\bratatouille\b|chu chuot dau bep/,
  /\bwall[\s-]*e\b/,
  /\bzootopia\b|phi vu dong troi/,
  /\bmoana\b|hanh trinh cua moana/,
  /\bencanto\b|vung dat than ky/,
  /\btangled\b|cong chua toc may/,
  /monsters,?\s*inc|monsters university|cong ty quai vat/,
  /\bbig hero 6\b|biet doi big hero/,
  /\bturning red\b|gau do bien hinh/,
  /\bluca\b|mua he cua luca/,
  /\belemental\b|xu so cac nguyen to/,
  /\bcoco\b/,
  /\bsoul\b|cuoc song nhiem mau/,
  /\bfrozen\b|nu hoang bang gia/,
  /the lion king|vua su tu/,
  /wreck[\s-]*it ralph|ralph breaks/,
  /\bup\b|vut bay/,
  /\bbrave\b|cong chua toc xu/,
  /\bcars\b|vuong quoc xe hoi/,
  /\baladdin\b/,
  /beauty and the beast|nguoi dep va quai vat/,
  /\bpixar\b|\bdisney\b/,
];

export function isDisneyPixarMovie(
  movie: CuratableMovie
): boolean {
  if (isSeriesMovie(movie) || isUnreleasedOrTrailer(movie) || isShortSpecial(movie)) {
    return false;
  }
  const text = matchesCuratedRegexes(movie, PIXAR_INCLUDE_PATTERNS, PIXAR_EXCLUDE_PATTERNS);
  if (!text) return false;
  if (/\binside out\b/.test(text) && movie.year && movie.year < 2015) return false;
  if (/vut bay/.test(text) && movie.year && movie.year !== 2009) return false;
  if (/\bcoco\b/.test(text) && movie.year && movie.year !== 2017) return false;
  if (/\bsoul\b/.test(text) && !/cuoc song nhiem mau|pixar/.test(text) && movie.year && movie.year !== 2020) {
    return false;
  }
  if (
    /\bfrozen\b/.test(text) &&
    !/nu hoang bang gia/.test(text) &&
    movie.year &&
    movie.year !== 2013 &&
    movie.year !== 2019
  ) {
    return false;
  }
  if (/\bup\b/.test(text) && !/vut bay/.test(text)) {
    const normOrig = normalizeCollectionText(movie.originName || '');
    if (normOrig !== 'up' || movie.year !== 2009) return false;
  }
  if (/\bluca\b/.test(text) && movie.year && movie.year !== 2021) return false;
  if (/\belemental\b/.test(text) && movie.year && movie.year !== 2023) return false;
  if (/\bcars\b/.test(text) && movie.year && ![2006, 2011, 2017].includes(movie.year)) return false;
  if (/\bbrave\b/.test(text) && !/cong chua toc xu/.test(text) && movie.year && movie.year !== 2012) {
    return false;
  }
  if (/\baladdin\b/.test(text) && movie.year && ![1992, 2019].includes(movie.year)) return false;
  if (/nguoi dep va quai vat/.test(text) && movie.year && ![1991, 2017].includes(movie.year)) {
    return false;
  }
  return true;
}

const DREAMWORKS_EXCLUDE_PATTERNS = [
  /\bmaking of\b|\bbehind the\b|\bdocumentary\b|\bparody\b/,
  /my little pony|crayon shinchan|doraemon|waikiki/,
  /nhung ga toi/,
];

const DREAMWORKS_INCLUDE_PATTERNS = [
  /\bshrek\b|ga chang tinh/,
  /kung fu panda/,
  /how to train your dragon|bi kip luyen rong/,
  /\bmadagascar\b/,
  /puss in boots|meo di hia/,
  /\bmegamind\b/,
  /the croods|nha croods/,
  /the wild robot|robot hoang da/,
  /the bad guys|nhung ke xau xa/,
  /the boss baby|nhoc trum/,
  /\btrolls\b|quy lun tinh nghich/,
  /rise of the guardians|su menh than ho ve/,
  /\babominable\b|em be nguoi tuyet/,
  /chicken run|phi doi ga bay/,
  /prince of egypt|hoang tu ai cap/,
  /\bdreamworks\b/,
];

export function isDreamWorksMovie(
  movie: CuratableMovie
): boolean {
  if (isSeriesMovie(movie) || isUnreleasedOrTrailer(movie) || isShortSpecial(movie)) {
    return false;
  }
  const text = matchesCuratedRegexes(movie, DREAMWORKS_INCLUDE_PATTERNS, DREAMWORKS_EXCLUDE_PATTERNS);
  if (!text) return false;
  if (/bad guys|nhung ke xau xa/.test(text) && movie.year && ![2022, 2025].includes(movie.year)) {
    return false;
  }
  return true;
}

const A24_EXCLUDE_PATTERNS = [
  /captain america/,
  /midsummer is full of love|em den cung mua he/,
  /midsummer'?s equation|phuong trinh mua he/,
  /whale rider|free willy/,
  /appleseed|hat tao|fancy land|ngon hai dang ben kia bo/,
  /uncle boonmee/,
  /\bmaking of\b|\bbehind the\b|\bdocumentary\b|\bparody\b/,
  /my little pony|crayon shinchan|doraemon|waikiki/,
];

const A24_INCLUDE_PATTERNS = [
  /\bhereditary\b|di truyen/,
  /\bmidsommar\b|le hoi ha chi/,
  /ex machina|nguoi may cam xuc/,
  /past lives|muon kiep nhan duyen/,
  /talk to me|goi hon quy du/,
  /\bthe whale\b/,
  /uncut gems/,
  /lady bird|tuoi noi loan/,
  /the lighthouse|ngon hai dang/,
  /\bcivil war\b|ngay tan de che/,
  /\bminari\b|khat vong doi doi/,
  /\baftersun\b/,
  /\bthe witch\b/,
  /the iron claw/,
  /beau is afraid/,
  /the green knight/,
  /\bheretic\b|ke di giao/,
  /bodies bodies bodies/,
  /\bpearl\b|\bmaxxxine\b/,
  /the florida project/,
  /we live in time/,
  /\ba24\b/,
];

export function isA24Movie(
  movie: CuratableMovie
): boolean {
  if (isSeriesMovie(movie) || isUnreleasedOrTrailer(movie)) return false;
  const text = matchesCuratedRegexes(movie, A24_INCLUDE_PATTERNS, A24_EXCLUDE_PATTERNS);
  if (!text) return false;
  if (/past lives|muon kiep nhan duyen/.test(text) && movie.year && movie.year !== 2023) {
    return false;
  }
  if (/\bcivil war\b/.test(text) && movie.year && movie.year !== 2024) return false;
  if (/\bthe whale\b/.test(text) && movie.year && movie.year !== 2022) return false;
  if (/the lighthouse|ngon hai dang/.test(text) && movie.year && movie.year !== 2019) {
    return false;
  }
  if (/ex machina/.test(text) && movie.year && ![2014, 2015].includes(movie.year)) {
    return false;
  }
  if (/\bminari\b/.test(text) && movie.year && movie.year !== 2020) return false;
  if (/\bthe witch\b/.test(text) && movie.year && movie.year !== 2015) return false;
  if (/\bpearl\b/.test(text) && !/\bmaxxxine\b/.test(text) && movie.year && movie.year !== 2022) {
    return false;
  }
  if (/\bheretic\b/.test(text) && movie.year && movie.year !== 2024) return false;
  if (/talk to me/.test(text) && movie.year && ![2022, 2023].includes(movie.year)) return false;
  return true;
}

const AWARD_EXCLUDE_PATTERNS = [
  /my little old boy|nhat ky cua me/,
  /a taxi driver|tai xe taxi/,
  /roman holiday|\bromeo\b/,
  /sword of destiny|menh kiem|ngoa ho tang long 2/,
  /\bmaking of\b|\bbehind the\b|\bdocumentary\b|\bparody\b/,
  /my little pony|crayon shinchan|doraemon|waikiki/,
];

const AWARD_INCLUDE_PATTERNS = [
  /anatomy of a fall|ky an tren doi tuyet/,
  /\bshoplifters\b|ke trom sieu thi/,
  /decision to leave|quyet tam chia tay/,
  /\boldboy\b/,
  /triangle of sadness|tam giac buon/,
  /zone of interest|vung quan tam/,
  /drive my car|lai xe cua toi/,
  /the handmaiden|co hau gai/,
  /\broma\b/,
  /the pianist|nghe si duong cam/,
  /\btaxi driver\b/,
  /in the mood for love|tam trang khi yeu/,
  /crouching tiger,?\s*hidden dragon|ngoa ho tang long/,
  /banshees of inisherin/,
  /the holdovers/,
  /\bcapernaum\b/,
  /city of god|thanh pho cua chua/,
  /pan'?s labyrinth|me cung cua than nong/,
  /portrait of a lady on fire|chan dung co gai trong lua/,
  /\bburning\b|thieu dot/,
  /apocalypse now/,
  /farewell my concubine|ba vuong biet co/,
  /perfect days|nhung ngay hoan hao/,
  /\bbroker\b|nguoi moi gioi/,
  /\bmonster\b|quai vat/,
];

export function isFestivalAwardMovie(
  movie: CuratableMovie
): boolean {
  if (isSeriesMovie(movie) || isUnreleasedOrTrailer(movie)) return false;
  const text = matchesCuratedRegexes(movie, AWARD_INCLUDE_PATTERNS, AWARD_EXCLUDE_PATTERNS);
  if (!text) return false;
  if (/\broma\b/.test(text) && movie.year && movie.year !== 2018) return false;
  if (/\boldboy\b/.test(text) && movie.year && movie.year !== 2003) return false;
  if (/the handmaiden/.test(text) && movie.year && movie.year !== 2016) return false;
  if (/taxi driver/.test(text) && movie.year && movie.year !== 1976) return false;
  if (/shoplifters/.test(text) && movie.year && movie.year !== 2018) return false;
  if (/the pianist/.test(text) && movie.year && movie.year !== 2002) return false;
  if (/\bbroker\b/.test(text) && movie.year && movie.year !== 2022) return false;
  if (/\bmonster\b/.test(text) && movie.year && movie.year !== 2023) return false;
  if (/\bburning\b/.test(text) && movie.year && movie.year !== 2018) return false;
  if (/crouching tiger|ngoa ho tang long/.test(text) && movie.year && movie.year !== 2000) {
    return false;
  }
  return true;
}

const TVB_EXCLUDE_PATTERNS = [
  /\bmaking of\b|\bbehind the\b|\bdocumentary\b|\bparody\b/,
  /summer time machine blues|mua he xanh tham|royal tramp/,
];

const TVB_INCLUDE_PATTERNS = [
  /\btvb\b/,
  /forensic heroes|bang chung thep/,
  /detective investigation files|ho so trinh sat/,
  /line walker|su do hanh gia/,
  /war and beauty|tham cung noi chien/,
  /beyond the realm of conscience|cung tam ke/,
  /heart of greed|song gio gia toc|suc manh tinh than/,
  /a step into the past|co may thoi gian/,
  /armed reaction|luc luong phan ung/,
  /rosy business|nghia hai hao tinh|xung danh tai nu/,
  /triumph in the skies|bao la vung troi/,
  /healing hands|ban tay nhan ai/,
  /the queen of news|nu hoang tin tuc/,
  /a fist within four walls|anh hung thanh trai/,
  /the exorcist'?s meter|phap su bat ma/,
  /flying tiger|phi ho/,
  /return of the condor heroes|than dieu dai hiep/,
  /demi[\s-]*gods and semi[\s-]*devils|thien long bat bo/,
  /the duke of mount deer|loc dinh ky/,
  /big white duel|bach sac cuong nhan/,
  /legal mavericks|thai luong/,
];

export function isTvbSeriesMovie(
  movie: CuratableMovie
): boolean {
  if (!isSeriesMovie(movie) || isUnreleasedOrTrailer(movie)) return false;
  return Boolean(matchesCuratedRegexes(movie, TVB_INCLUDE_PATTERNS, TVB_EXCLUDE_PATTERNS));
}

export function curateCollectionMovies(
  filter: HomeCollectionFilter,
  movies: readonly UnifiedMovie[],
  rng: () => number = Math.random
): UnifiedMovie[] {
  if (filter === 'top-imdb') {
    const eligible = movies.filter(
      (m) => !isUnreleasedOrTrailer(m) && !isShortSpecial(m)
    );
    const highImdb = eligible.filter(
      (m) => typeof m.imdbScore === 'number' && m.imdbScore >= 7.5
    );
    const trustedVotes = highImdb.filter(
      (m) => !m.imdbVotes || m.imdbVotes >= 500
    );
    const pool =
      trustedVotes.length >= 10
        ? trustedVotes
        : highImdb.length >= 8
          ? highImdb
          : (() => {
              const highAny = eligible.filter((m) => getMovieEffectiveScore(m) >= 7.5);
              return highAny.length >= 6
                ? highAny
                : eligible.filter((m) => getMovieEffectiveScore(m) > 0);
            })();
    const sorted = sortHomeRowMovies(pool.length > 0 ? pool : eligible, 'imdb');
    return limitSeriesSeasons(sorted, 1);
  }

  if (filter === 'oscar') {
    return sortHomeRowMovies(movies.filter((m) => isOscarWinnerMovie(m)), 'imdb');
  }

  if (filter === 'festival-awards') {
    return sortHomeRowMovies(movies.filter((m) => isFestivalAwardMovie(m)), 'imdb');
  }

  if (filter === 'dc') {
    const valid = limitSeriesSeasons(movies.filter((m) => isDcStudioMovie(m)), 1);
    const isAnimated = (m: UnifiedMovie) => String(m.type || '').toLowerCase() === 'hoathinh';
    const liveAction = shuffleMovies(valid.filter((m) => !isAnimated(m)), rng);
    const animated = shuffleMovies(valid.filter((m) => isAnimated(m)), rng);
    return [...liveAction, ...animated];
  }

  if (filter === 'pixar') {
    return shuffleMovies(movies.filter((m) => isDisneyPixarMovie(m)), rng);
  }

  if (filter === 'dreamworks') {
    return shuffleMovies(movies.filter((m) => isDreamWorksMovie(m)), rng);
  }

  if (filter === 'a24') {
    return shuffleMovies(movies.filter((m) => isA24Movie(m)), rng);
  }

  if (filter === 'tvb') {
    return limitSeriesSeasons(shuffleMovies(movies.filter((m) => isTvbSeriesMovie(m)), rng), 2);
  }

  if (filter === 'ghibli') {
    return shuffleMovies(
      movies.filter((m) => isStudioGhibliMovie(m)),
      rng
    );
  }

  const valid = limitSeriesSeasons(movies.filter((m) => isMarvelStudioMovie(m)), 1);
  const avengers = shuffleMovies(
    valid.filter((m) => isAvengersMovie(m)),
    rng
  );
  const others = valid.filter((m) => !isAvengersMovie(m));

  const pinnedAvengers = avengers.slice(0, 5);
  const remaining = shuffleMovies([...avengers.slice(5), ...others], rng);
  return [...pinnedAvengers, ...remaining];
}

function normalizeDedupTitle(raw: string): string {
  const norm = normalizeCollectionText(raw)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(phan|mua|season|part)\s*(\d+)\b/g, '$2')
    .replace(/\bii\b$/g, '2')
    .replace(/\biii\b$/g, '3')
    .replace(/\biv\b$/g, '4')
    .replace(/\bv\b$/g, '5')
    .replace(/\bvi\b$/g, '6')
    .replace(/\s+/g, ' ')
    .trim();
  const words = norm.split(' ');
  if (words.length >= 2 && words.length % 2 === 0) {
    const half = words.length / 2;
    const first = words.slice(0, half).join(' ');
    const second = words.slice(half).join(' ');
    if (first === second) return first;
  }
  return norm;
}

export function getMovieDedupKeys(
  movie: Pick<
    UnifiedMovie,
    'canonicalKey' | 'imdbId' | 'primarySourceId' | 'primarySlug' | 'name' | 'originName' | 'year' | 'sources'
  >
): string[] {
  const keys = new Set<string>();
  if (movie.canonicalKey) {
    keys.add(`ck:${movie.canonicalKey}`);
  }
  const imdb = movie.imdbId?.trim().toLowerCase();
  if (imdb) {
    keys.add(`imdb:${imdb}`);
  }
  if (movie.primarySourceId && movie.primarySlug) {
    keys.add(`src:${movie.primarySourceId}:${movie.primarySlug}`);
  }
  for (const s of movie.sources || []) {
    if (s.sourceId && s.slug) {
      keys.add(`src:${s.sourceId}:${s.slug}`);
    }
  }
  const yearTag = movie.year && movie.year > 0 ? String(movie.year) : 'any';
  const normOrigin = normalizeDedupTitle(movie.originName || '');
  if (normOrigin.length >= 3) {
    keys.add(`orig:${normOrigin}::${yearTag}`);
  }
  const normName = normalizeDedupTitle(movie.name || '');
  if (normName.length >= 3) {
    keys.add(`name:${normName}::${yearTag}`);
  }
  return Array.from(keys);
}

const PASS_1_EAGER_CURATED_IDS = [
  'studio-ghibli',
  'marvel-studios',
  'oscar-winners',
  'top-imdb',
] as const;

const PASS_4_LAZY_CURATED_IDS = [
  'dc-studios',
  'disney-pixar',
  'dreamworks',
  'a24-studio',
  'festival-awards',
  'tvb-series',
] as const;

const TRENDING_POOL_IDS = [
  'moi-cap-nhat',
  'top-imdb',
  'oscar-winners',
  'marvel-studios',
  'studio-ghibli',
] as const;

export function allocateUniqueHomeRows(
  sectionsData: Record<string, UnifiedMovie[] | undefined>,
  sortMode: HomeRowSortMode,
  options?: { rowLimit?: number; trendingLimit?: number }
): {
  topTrending: UnifiedMovie[];
  rowsById: Record<string, UnifiedMovie[] | undefined>;
} {
  const rowLimit = Math.max(1, options?.rowLimit ?? HOME_ROW_VISIBLE_LIMIT);
  const trendingLimit = Math.max(1, options?.trendingLimit ?? 10);
  const claimed = new Set<string>();
  const claimedTitleYears = new Map<string, number[]>();
  const rowsById: Record<string, UnifiedMovie[] | undefined> = {};

  const getFuzzyTitleKeys = (movie: UnifiedMovie): string[] => {
    const out: string[] = [];
    const normOrig = normalizeDedupTitle(movie.originName || '');
    if (normOrig.length >= 4) out.push(`orig:${normOrig}`);
    const normName = normalizeDedupTitle(movie.name || '');
    if (normName.length >= 4) out.push(`name:${normName}`);
    return out;
  };

  const isClaimed = (movie: UnifiedMovie): boolean => {
    if (getMovieDedupKeys(movie).some((k) => claimed.has(k))) return true;
    if (typeof movie.year === 'number' && movie.year > 0) {
      for (const tk of getFuzzyTitleKeys(movie)) {
        const years = claimedTitleYears.get(tk);
        if (years && years.some((y) => Math.abs(y - movie.year!) <= 1)) {
          return true;
        }
      }
    }
    return false;
  };

  const markClaimed = (movie: UnifiedMovie): void => {
    for (const k of getMovieDedupKeys(movie)) {
      claimed.add(k);
    }
    if (typeof movie.year === 'number' && movie.year > 0) {
      for (const tk of getFuzzyTitleKeys(movie)) {
        const existing = claimedTitleYears.get(tk) || [];
        existing.push(movie.year);
        claimedTitleYears.set(tk, existing);
      }
    }
  };

  const prepareSectionPool = (sectionId: string, raw: readonly UnifiedMovie[]): UnifiedMovie[] => {
    const playable = raw.filter((m) => !isUnreleasedOrTrailer(m));
    let scoped = playable;
    if (sectionId === 'phim-bo') {
      const seriesOnly = playable.filter((m) => isSeriesMovie(m));
      if (seriesOnly.length >= 6) scoped = seriesOnly;
    } else if (sectionId === 'phim-le') {
      const singlesOnly = playable.filter((m) => !isSeriesMovie(m));
      if (singlesOnly.length >= 6) scoped = singlesOnly;
    }
    return sortHomeRowMovies(scoped, sortMode);
  };

  const takeUnique = (movies: readonly UnifiedMovie[], limit: number): UnifiedMovie[] => {
    const picked: UnifiedMovie[] = [];
    for (const movie of movies) {
      if (isClaimed(movie)) continue;
      markClaimed(movie);
      picked.push(movie);
      if (picked.length >= limit) break;
    }
    return picked;
  };

  for (const id of PASS_1_EAGER_CURATED_IDS) {
    const raw = sectionsData[id];
    if (raw !== undefined) {
      rowsById[id] = takeUnique(prepareSectionPool(id, raw), rowLimit);
    }
  }

  const trendingPools = TRENDING_POOL_IDS.map((id) =>
    (sectionsData[id] || []).filter((m) => !isUnreleasedOrTrailer(m) && !isClaimed(m))
  );
  const candidateTrending = selectTopTrending(trendingPools, trendingLimit * 2);
  const topTrending = takeUnique(candidateTrending, trendingLimit);

  if (sectionsData['moi-cap-nhat'] !== undefined) {
    rowsById['moi-cap-nhat'] = takeUnique(
      prepareSectionPool('moi-cap-nhat', sectionsData['moi-cap-nhat']),
      rowLimit
    );
  }

  for (const id of PASS_4_LAZY_CURATED_IDS) {
    const raw = sectionsData[id];
    if (raw !== undefined) {
      rowsById[id] = takeUnique(prepareSectionPool(id, raw), rowLimit);
    }
  }

  const alreadyHandled = new Set<string>([
    ...PASS_1_EAGER_CURATED_IDS,
    'moi-cap-nhat',
    ...PASS_4_LAZY_CURATED_IDS,
  ]);
  for (const sec of HOME_SECTIONS) {
    if (alreadyHandled.has(sec.id)) continue;
    const raw = sectionsData[sec.id];
    if (raw !== undefined) {
      rowsById[sec.id] = takeUnique(prepareSectionPool(sec.id, raw), rowLimit);
    }
  }

  return { topTrending, rowsById };
}

export const HOME_COLLECTION_SECTIONS: HomeSearchSectionDef[] = HOME_SECTIONS.filter(
  (sec): sec is HomeSearchSectionDef => sec.kind === 'search'
);

export function findHomeCollectionSection(
  sectionId: string
): HomeSearchSectionDef | undefined {
  const cleanId = sectionId.trim().toLowerCase();
  if (!cleanId) return undefined;
  return HOME_COLLECTION_SECTIONS.find((sec) => sec.id === cleanId);
}
