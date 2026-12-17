export type SourceAdapterType = 'ophim-v1' | 'nguonc-v1' | 'vsmov-v1';

export interface CatalogFilters {
  type?: string;
  genre?: string;
  country?: string;
  year?: number;
  sortField?: 'modified.time' | 'year' | '_id';
  sortType?: 'desc' | 'asc';
}

export interface SourceConfig {
  id: string;
  name: string;
  baseUrl: string;
  imageCdn?: string;
  adapter: SourceAdapterType;
  enabled: boolean;
  builtIn: boolean;
  priority: number;
  supportsHls: boolean;
}

export interface MovieSourceRef {
  sourceId: string;
  sourceName: string;
  slug: string;
  supportsHls: boolean;
  episodeCurrent?: string;
  quality?: string;
  lang?: string;
}

export interface MovieSummary {
  sourceId: string;
  sourceName: string;
  supportsHls: boolean;
  slug: string;
  name: string;
  originName: string;
  year?: number;
  posterUrl: string;
  thumbUrl: string;
  quality?: string;
  lang?: string;
  episodeCurrent?: string;
  time?: string;
  type?: string;
  imdbId?: string;
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
}

export interface UnifiedMovie {
  canonicalKey: string;
  primarySourceId: string;
  primarySlug: string;
  name: string;
  originName: string;
  year?: number;
  posterUrl: string;
  thumbUrl: string;
  quality?: string;
  lang?: string;
  episodeCurrent?: string;
  time?: string;
  type?: string;
  imdbId?: string;
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
  sources: MovieSourceRef[];
}

export interface EpisodeItem {
  name: string;
  slug: string;
  linkM3u8?: string;
  linkEmbed?: string;
}

export interface EpisodeServer {
  serverName: string;
  episodes: EpisodeItem[];
}

export interface SourceDetailMatch {
  sourceId: string;
  sourceName: string;
  slug: string;
  supportsHls: boolean;
  quality?: string;
  lang?: string;
  bitrateKbps?: number;
  servers: EpisodeServer[];
  latencyMs: number;
  error?: string;
}

export interface MovieMetadata {
  name: string;
  originName: string;
  slug: string;
  content: string;
  type?: string;
  status?: string;
  posterUrl: string;
  thumbUrl: string;
  time?: string;
  episodeCurrent?: string;
  episodeTotal?: string;
  quality?: string;
  lang?: string;
  year?: number;
  actors: string[];
  directors: string[];
  categories: { name: string; slug: string }[];
  countries: { name: string; slug: string }[];
  trailerUrl?: string;
  imdbId?: string;
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
}

export interface UnifiedMovieDetail {
  movie: MovieMetadata;
  matches: SourceDetailMatch[];
  primarySourceId: string;
  primarySlug: string;
}

export interface SourceStatus {
  sourceId: string;
  sourceName: string;
  ok: boolean;
  count: number;
  latencyMs: number;
  error?: string;
}

export interface SourceHealthResult {
  sourceId: string;
  ok: boolean;
  latencyMs: number;
  sampleCount: number;
  error?: string;
  checkedAt: number;
}

export interface WatchHistoryEntry {
  canonicalKey: string;
  sourceId: string;
  slug: string;
  name: string;
  originName: string;
  posterUrl: string;
  thumbUrl: string;
  episodeSlug: string;
  episodeName: string;
  serverName: string;
  currentTime: number;
  duration: number;
  updatedAt: number;
  year?: number;
}

export interface FavoriteEntry {
  canonicalKey: string;
  sourceId: string;
  slug: string;
  name: string;
  originName: string;
  posterUrl: string;
  thumbUrl: string;
  year?: number;
  quality?: string;
  episodeCurrent?: string;
  addedAt: number;
}

export type SubtitleFontKey = 'sans' | 'arial' | 'tahoma' | 'serif' | 'mono' | 'verdana';

export type SubtitleEdgeStyle = 'none' | 'shadow' | 'thin' | 'thick';

export interface SubtitleStylePrefs {
  fontSizePx: number;
  fontFamily: SubtitleFontKey;
  color: string;
  backgroundColor: string;
  backgroundOpacity: number;
  edgeStyle: SubtitleEdgeStyle;
  edgeColor: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

export interface PlayerPrefs {
  stripAds: boolean;
  proxyHls: boolean;
  forceProxySegments?: boolean;
  autoTranslateSub?: boolean;
  translateSubTarget?: 'vi' | 'en';
  bilingualSub?: boolean;
  bufferSeconds?: number;
  subtitleStyle?: SubtitleStylePrefs;
  autoNext: boolean;
  playbackRate: number;
  volume: number;
  muted: boolean;
  sandboxEmbed: boolean;
  skipIntroSeconds: number;
  autoSkipIntro: boolean;
  autoSkipOutroSeconds: number;
  autoPlayHeroTrailer: boolean;
  christmasTheme: boolean;
}

export type WatchedEpisodesMap = Record<string, string[]>;

export interface UserPlaylist {
  id: string;
  name: string;
  createdAt: number;
  items: FavoriteEntry[];
}

export interface ShowSkipRule {
  introSec: number;
  outroSec: number;
}

export type ShowSkipConfigMap = Record<string, ShowSkipRule>;

export type UserRole = 'admin' | 'user';

export type UserAccountStatus = 'pending' | 'approved';

export type StorageBackendMode = 'redis' | 'file' | 'ephemeral';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  status?: UserAccountStatus;
  createdAt: number;
}

export interface LoginDeviceRecord {
  ip: string;
  deviceName: string;
  userAgent: string;
  lastLoginAt: number;
  loginCount: number;
  country?: string;
  city?: string;
}

export interface AdminUserListItem extends PublicUser {
  status: UserAccountStatus;
  loginHistory?: LoginDeviceRecord[];
}

export type HomeRowSortMode = 'random' | 'imdb' | 'year' | 'name';

export type PlaybackStrategy = 'save-vercel' | 'best-quality';

export interface SiteSettings {
  homeRowSort: HomeRowSortMode;
  playbackStrategy: PlaybackStrategy;
  segmentProxyUrl: string;
}

export interface VercelTrafficMetrics {
  month: string;
  segmentRequests: number;
  segmentBytes: number;
  hlsRequests: number;
  hlsBytes: number;
  subtitleRequests: number;
  subtitleBytes: number;
  resolveRequests: number;
  resolveBytes: number;
  translateRequests: number;
  translateBytes: number;
  totalProxyBytes: number;
  totalProxyRequests: number;
  updatedAt: number;
}

export interface DailyTrafficPoint {
  date: string; // YYYY-MM-DD (UTC+7)
  segmentRequests: number;
  segmentBytes: number;
  hlsRequests: number;
  hlsBytes: number;
  subtitleRequests: number;
  subtitleBytes: number;
  resolveRequests: number;
  resolveBytes: number;
  translateRequests: number;
  translateBytes: number;
  totalProxyBytes: number;
  totalProxyRequests: number;
  deltaBytes: number;
  cumulativeBytes: number;
}

export interface TrafficHistorySummary {
  days: number;
  totalBytes: number;
  totalRequests: number;
  avgDailyBytes: number;
  peakDate: string | null;
  peakBytes: number;
  todayBytes: number;
  yesterdayBytes: number;
  todayDeltaBytes: number;
}

export interface VercelDeploymentSummary {
  uid: string;
  name: string;
  url: string;
  state: string;
  created: number;
  commitMessage?: string;
  target?: string;
}

export interface VercelAccountMonitorSnapshot {
  teamSlug: string;
  dashboardUrl: string;
  usageUrl: string;
  deploymentsUrl: string;
  apiConnected: boolean;
  deployments: VercelDeploymentSummary[];
  apiError?: string;
}

export interface UserCloudData {
  history: WatchHistoryEntry[];
  favorites: FavoriteEntry[];
  watchedEpisodes: WatchedEpisodesMap;
  playlists: UserPlaylist[];
  skipConfig: ShowSkipConfigMap;
  prefs: PlayerPrefs;
  updatedAt: number;
}

export interface BackupPayloadV1 {
  version: 1;
  exportedAt: string;
  sources: SourceConfig[];
  history: WatchHistoryEntry[];
  favorites: FavoriteEntry[];
  prefs: PlayerPrefs;
  watchedEpisodes?: WatchedEpisodesMap;
  playlists?: UserPlaylist[];
  skipConfig?: ShowSkipConfigMap;
}
