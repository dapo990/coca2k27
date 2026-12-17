import { DEFAULT_SUBTITLE_STYLE } from '../subtitleStyle';
import type { PlayerPrefs, SourceConfig, UserPlaylist } from '../types';

export const DEFAULT_SOURCES: SourceConfig[] = [
  {
    id: 'kkphim',
    name: 'KKPhim',
    baseUrl: 'https://phimapi.com',
    imageCdn: 'https://phimimg.com',
    adapter: 'ophim-v1',
    enabled: true,
    builtIn: true,
    priority: 1,
    supportsHls: true,
  },
  {
    id: 'phim4k',
    name: 'Phim4K',
    baseUrl: 'https://vsmov.com/api',
    adapter: 'vsmov-v1',
    enabled: true,
    builtIn: true,
    priority: 2,
    supportsHls: true,
  },
  {
    id: 'nguonc',
    name: 'NguonC',
    baseUrl: 'https://phim.nguonc.com',
    adapter: 'nguonc-v1',
    enabled: true,
    builtIn: true,
    priority: 3,
    supportsHls: false,
  },
  {
    id: 'ophim',
    name: 'OPhim',
    baseUrl: 'https://ophim1.com',
    imageCdn: 'https://img.ophim.live',
    adapter: 'ophim-v1',
    enabled: false,
    builtIn: true,
    priority: 4,
    supportsHls: true,
  },
];

export const DEFAULT_PLAYER_PREFS: PlayerPrefs = {
  stripAds: true,
  proxyHls: true,
  forceProxySegments: false,
  autoTranslateSub: true,
  translateSubTarget: 'vi',
  bilingualSub: false,
  dubbingEnabled: false,
  dubbingVoiceUri: '',
  dubbingRate: 1.15,
  dubbingVolume: 1,
  dubbingDuckVolume: 0.3,
  subtitleStyle: DEFAULT_SUBTITLE_STYLE,
  autoNext: true,
  playbackRate: 1,
  volume: 1,
  muted: false,
  sandboxEmbed: true,
  skipIntroSeconds: 85,
  autoSkipIntro: false,
  autoSkipOutroSeconds: 0,
  autoPlayHeroTrailer: true,
  christmasTheme: true,
};

export const DEFAULT_PLAYLISTS: UserPlaylist[] = [
  {
    id: 'dang-cay',
    name: 'Đang cày',
    createdAt: 1,
    items: [],
  },
  {
    id: 'xem-sau',
    name: 'Xem sau',
    createdAt: 2,
    items: [],
  },
  {
    id: 'phim-hay',
    name: 'Phim hay cất giữ',
    createdAt: 3,
    items: [],
  },
];
