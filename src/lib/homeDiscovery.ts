import type { UnifiedMovie } from './types';

export const HOVER_TRAILER_DELAY_MS = 5000;
export const HOVER_PREFETCH_DELAY_MS = 1200;

export type HomeSectionDef =
  | {
      id: string;
      title: string;
      shortLabel: string;
      badge?: string;
      badgeTone?: 'marvel' | 'ghibli';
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
      badgeTone?: 'marvel' | 'ghibli';
      href: string;
      eager?: boolean;
      kind: 'search';
      anchorKeywords: readonly string[];
      extraKeywords: readonly string[];
      extraCount: number;
      collectionFilter: 'marvel' | 'ghibli';
    };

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
    id: 'marvel-studios',
    title: 'Vũ trụ Marvel Studios',
    shortLabel: 'Marvel Studios',
    badge: 'MARVEL',
    badgeTone: 'marvel',
    href: '/search?q=avengers',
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
    id: 'studio-ghibli',
    title: 'Thế giới Studio Ghibli',
    shortLabel: 'Studio Ghibli',
    badge: 'GHIBLI',
    badgeTone: 'ghibli',
    href: '/browse/hoat-hinh?country=nhat-ban',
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
    id: 'han-quoc',
    title: 'Phim Hàn Quốc tuyển chọn',
    shortLabel: 'Hàn Quốc',
    href: '/browse/quoc-gia%3Ahan-quoc',
    eager: true,
    kind: 'catalog',
    category: 'quoc-gia:han-quoc',
    maxRandomPage: 4,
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
    id: 'viet-nam',
    title: 'Phim Việt Nam đặc sắc',
    shortLabel: 'Việt Nam',
    href: '/browse/quoc-gia%3Aviet-nam',
    kind: 'catalog',
    category: 'quoc-gia:viet-nam',
    maxRandomPage: 3,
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
    id: 'vien-tuong',
    title: 'Khoa học & Viễn tưởng',
    shortLabel: 'Viễn tưởng',
    href: '/browse/the-loai%3Avien-tuong',
    kind: 'catalog',
    category: 'the-loai:vien-tuong',
    maxRandomPage: 4,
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

function getNormalizedTitleBlob(movie: Pick<UnifiedMovie, 'name' | 'originName'>): string {
  return normalizeCollectionText(`${movie.name || ''} ${movie.originName || ''}`);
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
  movie: Pick<UnifiedMovie, 'name' | 'originName'>
): boolean {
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
  movie: Pick<UnifiedMovie, 'name' | 'originName'>
): boolean {
  const text = getNormalizedTitleBlob(movie);
  if (!text) return false;
  if (GHIBLI_EXCLUDE_PATTERNS.some((re) => re.test(text))) return false;
  return GHIBLI_INCLUDE_PATTERNS.some((re) => re.test(text));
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

export function curateCollectionMovies(
  filter: 'marvel' | 'ghibli',
  movies: readonly UnifiedMovie[],
  rng: () => number = Math.random
): UnifiedMovie[] {
  if (filter === 'ghibli') {
    return shuffleMovies(
      movies.filter((m) => isStudioGhibliMovie(m)),
      rng
    );
  }

  const valid = movies.filter((m) => isMarvelStudioMovie(m));
  const avengers = shuffleMovies(
    valid.filter((m) => isAvengersMovie(m)),
    rng
  );
  const others = valid.filter((m) => !isAvengersMovie(m));

  const pinnedAvengers = avengers.slice(0, 5);
  const remaining = shuffleMovies([...avengers.slice(5), ...others], rng);
  return [...pinnedAvengers, ...remaining];
}
