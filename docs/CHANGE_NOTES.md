# CHANGE NOTES — PhimGộp

## Quick-Resume Snapshot
- **Status**: v2.25 (Watch Progress Bar & Watched / Last-Episode Badges Across All Movie Rows) verified & ready for commit/push to `origin/main` (`npm test` 74/74 pass, `npm run build` exit 0; live E2E on `http://localhost:3000` verified `Hố Đen Tử Thần` (`Đang xem · 11%`, `width: 11%`), `Oppenheimer` (`Đang xem · 4%`, `width: 4%`) on Home and Search with uniform card heights (`380px` Home / `383.52px` Search), zero overlap with Admin source pills, zero clipping, and `0` console/page errors; `.env.local`, `.data/`, and `phim4khls.JPG` excluded from git).
- **Tech Stack**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, `hls.js`, `mux.js`, `lucide-react`, PWA (`manifest.ts` + `sw.js`), Cloudflare Worker (`cloudflare-worker/`).
- **Verified Commands**:
  - `npm test` -> `74/74` passing (`tsx --test tests/*.test.ts`)
  - `npm run build` -> Next.js production build & typecheck passing (exit 0)
  - `npm run start -- -p 3000` -> Local production server verified (`http://localhost:3000`, stopped after verification); Vercel deploy at `coca2k27.vercel.app`
- **Key Entry Points**:
  - `src/lib/watchUtils.ts`, `src/components/MovieCard.tsx`, `src/components/TopTrendingRail.tsx` — Added `resolveMovieWatchBadge` (matches `history` + `watchedMap` across sources; outputs `Đang xem · X%`, `Tập X · Y%`, `Đã xem`, `Đã xem Tập X/Y`, or `Đã xem · Tập X`), rendered compact `[data-watch-status]` badge + `[data-watch-progress-bar="true"]` progress bar inside poster bounds, deep-links `buildWatchHref` to `resumeEpisodeSlug`, and shifts Admin source pills up to `bottom-8` to prevent overlap while keeping card heights uniform.
  - `src/lib/types.ts`, `src/lib/server/trafficMetrics.ts`, `src/app/api/admin/metrics/history/route.ts`, `src/components/AdminUsersDrawer.tsx` — Daily UTC+7 buckets (`phimgop:metrics:vercel:daily:YYYY-MM-DD`) updated alongside monthly metrics in `recordVercelTraffic`, Admin-only `GET /api/admin/metrics/history?days=7|14|30` returning `points` (`deltaBytes`, `cumulativeBytes`) & `summary` (`todayBytes`, `yesterdayBytes`, `todayDeltaBytes`, `avgDailyBytes`, `peakDate`), and on-demand collapsible chart + table card `[data-traffic-history-card="true"]` loaded strictly on button click.
  - `src/lib/server/db.ts`, `src/components/{StoreProvider,AdminUsersDrawer}.tsx` — Added 60s cloned in-memory server cache (`GLOBAL_CONFIG_CACHE_TTL_MS = 60_000`, `clearGlobalConfigCache`) on `getGlobalSources`/`saveGlobalSources` and `getSiteSettings`/`saveSiteSettings`; relaxed Admin background `/api/admin/metrics` polling from `30s` -> `5m` (`300_000`) and open-drawer `Mạng & Vercel` auto-watch polling from `15s` -> `60s` (`60_000`, label `Tự theo dõi: 60s`).
  - `cloudflare-worker/src/index.js`, `src/lib/hlsTransport.ts`, `src/components/VideoPlayer.tsx`, `src/lib/downloader.ts` — Extended Worker with `/hls` (ad-discontinuity stripping + Worker-origin `.m3u8`/`.ts` rewriting), `/subtitle` (upstream fetch + SRT->VTT normalization), and `/health` `routes` manifest; added `normalizeWorkerOriginBase`, `normalizeWorkerHlsBase`, `normalizeWorkerSubtitleBase`, and `SmartDirectHlsLoader` Worker-origin pass-through; routed `VideoPlayer` (Chrome `hls.js` + iOS Safari native + auto `.vtt`) and `downloader.ts` via Worker first with seamless 1-step fallback to Vercel `/api/proxy/hls` and `/api/proxy/subtitle`.
  - `src/lib/homeDiscovery.ts`, `src/lib/sources/aggregator.ts`, `src/app/api/catalog/route.ts`, `src/app/browse/[category]/page.tsx` — All 10 Home curated sections (`top-imdb`, `oscar-winners`, `festival-awards`, `marvel-studios`, `dc-studios`, `studio-ghibli`, `disney-pixar`, `dreamworks`, `a24-studio`, `tvb-series`) route `Xem thêm` to `/browse/bo-suu-tap%3A<id>`, served by `fetchCuratedCollectionCatalog` (`curateCollectionMovies` + `dedupeMoviesByKey` + IMDb/Year/Name sorting + 24/page pagination + Admin/public RBAC) and rendered with badge, `[data-collection-browse="true"]`, year/sort filters, and `HOME_COLLECTION_SECTIONS` quick-switch chips.
  - `src/components/VideoPlayer.tsx` — `isFullscreen` (`isNativeFullscreen || pseudoFullscreen`) synced via `fullscreenchange`/`webkitfullscreenchange`, non-blocking `handleToggleFullscreen` (races `requestFullscreen()` against 250ms timeout with CSS viewport fullscreen fallback + `Escape` listener + `pseudoFullscreenRef`), clickable `[data-exit-fullscreen-btn="true"]` ("Thu nhỏ") inside `containerRef`, and accurate toolbar `[data-fullscreen-toggle-btn="true"]` icon/label.
  - `src/lib/watchUtils.ts`, `src/components/VideoPlayer.tsx`, `src/lib/types.ts`, `src/lib/sources/defaults.ts` — In-player HLS pre-buffer control (`BUFFER_SECONDS_OPTIONS` `[15, 30, 45, 60, 90, 120, 180]`, `normalizeBufferSeconds`, `computeHlsBufferConfig`, persisted in `PlayerPrefs.bufferSeconds` default `45`, synced imperatively onto `hls.config` without reloading HLS).
  - `src/lib/server/trafficMetrics.ts`, `src/app/api/admin/metrics/route.ts`, `src/app/api/proxy/translate/route.ts`, `src/components/{StoreProvider,Navbar,AdminUsersDrawer}.tsx`, `src/lib/types.ts` — 5-route Vercel proxy byte tracking (`segment`, `hls`, `subtitle`, `translate`, `resolve`), `https://vercel.com/ak-1748` team/deploy monitor (`VERCEL_API_TOKEN` optional + direct links), 30s/15s background polling, optional browser Notification alerts, and Navbar + Admin `> 0 MB` warning badges/banner.
  - `src/lib/subtitleStyle.ts`, `src/app/globals.css`, `src/components/VideoPlayer.tsx`, `src/lib/types.ts`, `src/lib/sources/defaults.ts` — Persisted `PlayerPrefs.subtitleStyle` (`12–44px` size, 6 fonts, text color + swatches, background color + `0–100%` opacity, `none`/`shadow`/`thin`/`thick` border + edge color, `B`/`I`/`U`), live preview + reset panel (`Kiểu chữ`), and 8 CSS custom properties bound to `video::cue`.
  - `src/lib/subtitleTranslate.ts`, `src/app/api/proxy/translate/route.ts`, `src/components/VideoPlayer.tsx`, `src/lib/types.ts`, `src/lib/sources/defaults.ts` — 3-tier resilient subtitle translator (`google-direct` -> `POST /api/proxy/translate` -> browser-direct `api.mymemory.translated.net` `<= 400`-char chunks, `0 B` Vercel for direct & MyMemory), `translatedLinesCacheRef` caching, and `useMemo`-driven zero-network `Song ngữ` toggling (`buildVttFromTranslatedLines`), enabled by default (`autoTranslateSub: true`, `translateSubTarget: 'vi'`).
  - `src/app/api/proxy/hls/route.ts`, `src/lib/downloader.ts`, `src/components/{VideoPlayer,DownloadButton,BatchDownloadPanel}.tsx` — Zero-Vercel iOS Safari & Downloader Worker routing (`/api/proxy/hls` rewrites `proxySegments=1` segments to `SiteSettings.segmentProxyUrl` Worker; Safari native HLS routes directly via Worker or clean Embed; `downloadHlsEpisode` strips disguised PNG TS headers client-side and falls back to Worker).
  - `src/lib/server/loginAudit.ts`, `src/app/api/auth/{login,me}/route.ts`, `src/app/api/admin/users/route.ts`, `src/components/AdminUsersDrawer.tsx` — Per-account login IP, OS/browser device parser, & Vercel city/country audit (`phimgop:user:logins:<userId>`, capped at 10 newest entries, deduplicated by IP+device, 15-min throttled `/api/auth/me` session capture, Admin-only display inside user cards and Admin profile tab, and cascade cleanup via `deleteUserLoginHistory`).
  - `src/lib/qualityRank.ts`, `src/lib/streamResolver.ts`, `src/lib/sources/aggregator.ts`, `src/app/api/movie/route.ts`, `src/lib/types.ts`, `src/app/watch/[source]/[slug]/page.tsx`, `src/components/VideoPlayer.tsx` — Quality ranking + stream resolution/release-title parsers (`parseQualityRank`, `parseQualityFromResolution`, `parseQualityFromReleaseTitle`, `scoreMovieSourceRef`, `scoreSourceDetailMatch`, `sortSourceMatchesByBestQuality`, `pickBestSourceMatch`, `pickHighestHlsLevel`), parallel `.m3u8`/embed stream probing in `fetchUnifiedDetail` (`probeStreamQuality: !previewOnly`, cached 10 min via `apiCache`), default best-source auto-selection + `Tốt nhất` badge on Watch, and highest-resolution default `hls.startLevel`/`currentLevel`.
  - `src/lib/server/db.ts`, `src/lib/server/auth.ts`, `src/lib/server/publicSanitize.ts`, `src/app/api/auth/*`, `src/app/api/admin/{users,profile}/route.ts`, `src/app/api/settings/route.ts`, `src/app/api/user/data/route.ts`, `src/app/api/sources/global/route.ts` — Dual storage (`kvGetJson`/`kvSetJson`/`kvDelete` across Upstash Redis + local `.data/phimgop-db.json`), `HttpOnly` HMAC-SHA256 sessions, `pending`/`approved` public registration workflow, Admin user CRUD + self-profile override (`ADMIN_OVERRIDE_KEY`), global `SiteSettings` (`phimgop:global:settings` with `homeRowSort`: `random` | `imdb` | `year` | `name`), strict `canUserAccessPlayback` gate on `/api/movie`, `/api/resolve-stream`, and `/api/proxy/*`, and server-side RBAC stripping source names for non-admins.
  - `src/lib/homeDiscovery.ts`, `src/lib/sources/aggregator.ts`, `src/components/{AuthModal,AdminUsersDrawer,StoreProvider,Navbar,NetflixMovieRow,TopTrendingRail,SourcesDrawer,QuickViewModal,HoverTrailerOverlay}.tsx`, `src/app/{page,layout,browse/[category]/page,watch/[source]/[slug]/page,library/page}.tsx` — 39 Home sections (`top-imdb`, `oscar-winners`, `festival-awards`, `marvel-studios`, `dc-studios`, `studio-ghibli`, `disney-pixar`, `dreamworks`, `a24-studio`, `hong-kong`, `tvb-series`, `tv-shows`, countries/types, and all 20 `MOVIE_GENRES`), Netflix-grade format/release/short-special/season classifiers (`isSeriesMovie`, `isUnreleasedOrTrailer`, `isShortSpecial`, `limitSeriesSeasons`), `allocateUniqueHomeRows` with `±1`-year & season-alias dedup, `phim-bo`/`phim-le` purity, Admin 3-tab drawer, PhimGộp logo full reload, and Watch login-required gate.
  - `src/lib/searchSuggestions.ts`, `src/components/Navbar.tsx`, `src/app/search/page.tsx`, `src/app/globals.css` — Fixed-width Netflix desktop search box (`w-44..2xl:w-64`, 0px layout shift), native `::-webkit-search-cancel-button` hidden (single custom `X`), single unified search input on `/search` (page form `sm:hidden` + bidirectional Navbar URL sync), full-canvas live poster grid overlay (`top-16 bottom-0 z-[42]` outside `backdrop-blur-xl` header), and related search chips.
  - `src/lib/ratings.ts`, `src/components/ImdbBadge.tsx` — IMDb/TMDB score extraction (`parseRatingScore`, `normalizeImdbId`, `resolveDisplayRating`), merged across `ophimAdapter.ts`, `vsmovAdapter.ts`, `nguoncAdapter.ts`, and `aggregator.ts`, rendered on cards, Top 10, Hero, Hover Trailer, QuickView, and Watch (`imdb.com` link).
  - `src/components/MobileBottomNav.tsx`, `src/components/Navbar.tsx`, `src/app/layout.tsx`, `src/app/globals.css` — Mobile browser optimization: `viewportFit: 'cover'`, fixed bottom 5-tab bar (`lg:hidden`), expandable mobile search (`text-base` 16px anti-iOS-zoom), `pb-safe`, touch-only hover guard, mobile bottom-sheet `QuickViewModal`, and 2.5-card peek `NetflixMovieRow`.
  - `src/lib/homeDiscovery.ts`, `src/components/NetflixMovieRow.tsx`, `src/app/page.tsx`, `src/components/HoverTrailerOverlay.tsx` — 15 Netflix-style horizontal movie rows (`Moi cap nhat`, curated `Marvel Studios` with Avengers pinned + exclusion filters, curated `Studio Ghibli` with blue `GHIBLI` badge + strict title whitelist, `Han Quoc`, `Hanh dong`, `Kinh di`, `Viet Nam`, etc.) with quick-jump category pills, eager + IntersectionObserver lazy loading, and 5s hover cinema trailer spotlight.
  - `src/lib/sources/defaults.ts` — 4 built-in sources (`kkphim`, `phim4k`, `nguonc` enabled with `phim4k.supportsHls = true`; `ophim` disabled), 3 starter playlists, `autoPlayHeroTrailer: true`, `christmasTheme: true`.
  - `src/lib/christmas.ts`, `src/components/ChristmasDecor.tsx` — Deterministic 28-flake snowfall overlay (auto-hidden on `/watch/` and `prefers-reduced-motion`), Santa hat & fairy lights + `Noel` toggle in `Navbar.tsx`, festive Hero badge.
  - `vercel.json`, `README.md`, `package.json` (`coca2k7`), `src/app/layout.tsx` (`metadataBase: https://coca2k7.vercel.app`) — Git/Vercel deployment setup targeting `coca2k7.vercel.app`.
  - `src/lib/tsStrip.ts`, `src/lib/streamResolver.ts` — Fake-PNG MPEG-TS header stripper + VSMov (`streamvsmov`) embed-to-`.m3u8` + `.vtt` subtitle resolver.
  - `src/app/api/resolve-stream/route.ts`, `src/app/api/proxy/subtitle/route.ts`, `src/app/api/proxy/hls/route.ts`, `src/app/api/proxy/segment/route.ts` — Stream resolver & SSRF-guarded HLS/TS/VTT proxies.
  - `src/lib/youtube.ts`, `src/components/HeroBanner.tsx` — Netflix-style idle auto-playing random Hero trailer (`HERO_IDLE_MS = 6000`, `postMessage` mute/unmute, `Trailer khác`, `Dừng`, `Tự phát trailer: Bật/Tắt`, pauses when hover trailer spotlight is open).
  - `src/components/VideoPlayer.tsx` & `src/app/watch/[source]/[slug]/page.tsx` — Stable HLS player (pause-safe via refs), auto Phim4K HLS + VTT attachment, Intro/Outro skip, watched episode tracking, and Embed toolbar + 1-click HLS switch banner.
  - `src/components/PlaylistMenu.tsx` & `src/app/library/page.tsx` — Custom playlists popover + Library tabs.
- **Critical Technical Invariants**:
  - Public `/api/auth/register` MUST save `status: 'pending'` WITHOUT setting any session cookie (`201` `{ pendingApproval: true }`), reject `'A-Z'` uppercase letters (`400`), and NEVER grant `'admin'` or allow registering reserved `admin` / `ADMIN_USERNAME` / overridden Admin username (`409`).
  - `getSessionUserFromRequest` MUST check `getEffectiveAdminProfile()` for `ADMIN_OWNER_ID` and require DB `status === 'approved'` for regular users (no token-claim fallback, so revoked/pending/deleted users lose access immediately).
  - Playback routes (`/api/movie` non-preview, `/api/resolve-stream`, `/api/proxy/hls`, `/api/proxy/segment`, `/api/proxy/subtitle`) MUST enforce `canUserAccessPlayback(user)` (`401` when logged out or pending); `HeroBanner` and Home hover preview use `previewOnly: true` (`matches: []` when unauthenticated).
  - `.env.local` and `.data/` MUST remain in `.gitignore` and NEVER be committed to GitHub.
  - All source-returning API routes (`/api/catalog`, `/api/search`, `/api/movie`, `/api/sources/global`, `/api/sources/health`) MUST enforce server-side `getSessionUserFromRequest` RBAC so guests and regular users never receive real source names, source URLs, or `sourceStatuses`.
  - `WatchPage` `/api/movie` `useEffect` MUST depend on `[hydrated, primarySourceId, slug, isAdmin]` so login/logout immediately toggles real source names vs `Server 1/2/3`.
  - `AuthModal.tsx` MUST keep `<form onSubmit={(e) => e.preventDefault()} noValidate>` + `<button type="button">` and defer `.focus()` with `requestAnimationFrame` on `Enter` so trailing `keypress` / implicit form submission never skips `displayName` or triggers premature validation when advancing fields.
  - `StoreProvider.tsx` MUST flush pending user cloud data before calling `POST /api/auth/logout`, wipe personal `localStorage` keys (`history`, `favorites`, `watchedMap`, `playlists`, `skipConfig`, `sources`) on logout, and call `reloadToHome()` (full page load to `/`) after `login`, `register`, and `logout`.
  - `saveSiteSettings` in `src/lib/server/db.ts` MUST merge incoming partial patches with `await getSiteSettings()` before `sanitizeSiteSettings(...)` so editing `homeRowSort` never clears `playbackStrategy` or `segmentProxyUrl`.
  - `VideoPlayer.tsx` HLS setup `useEffect` MUST depend ONLY on `[resolvingStream, mode, activeM3u8, prefs.proxyHls, prefs.forceProxySegments, prefs.stripAds, externalWorkerSegmentBase, saveVercelNoProxy, allowVercelProxyForEp, hasEmbed]` (NEVER `segmentDelivery`, `initialTime`, or `resumePromptSec`), NEVER auto-seek on load, and MUST guard `handleTimeUpdate`/`handlePauseOrSeek`/cleanup/`pagehide` with `resumePromptRef.current !== null` so early `00:0x` playback never overwrites saved progress before the user answers the prompt. Also slice `ArrayBuffer` after `stripDisguisedTsHeader` (`cleanBytes.buffer.slice(cleanBytes.byteOffset, ...)`).
  - `/api/proxy/segment` MUST run `stripDisguisedTsHeader` so VSMov's 498-byte fake PNG headers are stripped to valid `video/mp2t` (`0x47`).
  - `HeroBanner.tsx` idle background trailer MUST start muted (`mute=1`, `enablejsapi=1`) so browser autoplay policies never block it, and toggle mute via YouTube `postMessage` without reloading the iframe.
  - `src/app/page.tsx` hover leave MUST only clear countdown timers/`hoverTarget` and NEVER close `spotlightMovie` (since hiding the catalog triggers `mouseleave` on the card). Also keep `heroMovies` and `topTrending` memoized so hovers never re-shuffle cards.
  - `ChristmasDecor.tsx` and Navbar Santa hat / fairy lights MUST stay `pointer-events-none`, wait for `hydrated`, use deterministic coordinates, and keep snowfall paused on `/watch/`.
  - `Navbar.tsx` full-canvas desktop search overlay MUST stay outside `<header className="... backdrop-blur-xl">` (sibling via Fragment + `overlayRef`) so `backdrop-filter` does not trap `position: fixed`, and `onClickOutside`/`Escape` MUST ignore events while `QuickViewModal` or `SourcesDrawer` is open.
  - `next.config.mjs` MUST keep `images: { unoptimized: true }`.
  - `watch/[source]/[slug]/page.tsx` header bar MUST keep `relative z-20`.
- **Immediate Next Steps**:
  - Watch progress bars and watched/last-episode badges across all Home/Browse/Search/Top 10 cards are live on `origin/main` (v2.25); Vercel auto-deploys from `main`.

---

## Chronological Change Log

### 2026-12-27 — v2.25 Watch Progress Bars & Watched Episode Badges on Movie Rows (Commit & Push)
- **Files Touched**:
  - `src/lib/watchUtils.ts`: Added `MovieWatchBadgeInfo` and `resolveMovieWatchBadge` (cross-source lookup across `history` and `watchedMap`, episode-number extraction, series total-episode parsing, `watching` progress `%` vs `watched` / `Đã xem Tập X/Y` / `Đã xem · Tập X`).
  - `src/components/MovieCard.tsx`: Rendered `[data-watch-status]`, `[data-watch-badge-label="true"]`, and `[data-watch-progress-bar="true"]` inside the poster container, passed `resumeEpisodeSlug` to `buildWatchHref`, and shifted Admin source pills to `bottom-8` when overlaid so card height remains unchanged.
  - `src/components/TopTrendingRail.tsx`: Added the same progress bar, watched/episode badge, `resumeEpisodeSlug` deep-link, and `bottom-8` Admin pill spacing.
  - `tests/v13-features.test.ts`: Added unit tests covering unwatched, single movie watching/finished, series mid-episode, series `X/Y`, and series unknown total (`74` tests total).
- **Why / Root Cause**: User requested showing progress bars for currently watching movies and watched/episode-reached badges directly across all movie rows.
- **Verification**: `npm test` (`74/74` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified `Hố Đen Tử Thần` (`Đang xem · 11%`), `Oppenheimer` (`Đang xem · 4%`) on Home and Search with uniform heights (`380px` Home / `383.52px` Search), zero pill overlap or clipping, and `0` console/page errors.

### 2026-12-17 — v2.24 On-Demand Daily Time-Series Traffic Statistics in Admin (Commit & Push)
- **Files Touched**:
  - `src/lib/types.ts`: Added `DailyTrafficPoint` and `TrafficHistorySummary` interfaces.
  - `src/lib/server/trafficMetrics.ts`: Added UTC+7 daily key tracking (`phimgop:metrics:vercel:daily:YYYY-MM-DD`), `getCurrentMetricsDay`, `getRecentMetricsDays`, `getDailyVercelTrafficHistory`, and `resetDailyVercelTraffic`.
  - `src/app/api/admin/metrics/history/route.ts`: Added Admin-only `GET /api/admin/metrics/history?days=` endpoint returning daily deltas, cumulative bytes, and period summary.
  - `src/components/AdminUsersDrawer.tsx`: Added collapsible `[data-traffic-history-card="true"]` ("Thống kê chi tiết dữ liệu tăng theo thời gian") loaded strictly on button click with `7`/`14`/`30`-day ranges, KPI tiles, color-coded bar chart, and daily breakdown table.
  - `tests/v22-auth-rbac.test.ts`: Added unit assertions verifying daily UTC+7 buckets, `deltaBytes`, `cumulativeBytes`, `peakDate`, and `todayDeltaBytes` (`73` tests total).
- **Why / Root Cause**: User asked for detailed time-series data growth statistics inside Admin that only load when clicked (avoiding background Redis command overhead).
- **Verification**: `npm test` (`73/73` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified 0 `/api/admin/metrics/history` requests before clicking, `14`-day chart/table rendered on click (`HTTP 200`), `7 ngày` switched cleanly (`HTTP 200`), and `Thu gọn` collapsed cleanly (`0` console/page errors).

### 2026-12-17 — v2.23 Upstash Redis Command Optimization (60s RAM Cache + Relaxed Admin Polling) (Commit & Push)
- **Files Touched**:
  - `src/lib/server/db.ts`: Added 60-second cloned in-memory server cache (`GLOBAL_CONFIG_CACHE_TTL_MS = 60_000`, `clearGlobalConfigCache`) on `getGlobalSources`, `saveGlobalSources`, `getSiteSettings`, and `saveSiteSettings` so repeated requests avoid redundant Redis `GET` calls while writes update cache immediately.
  - `src/components/StoreProvider.tsx`: Relaxed Admin background `/api/admin/metrics` polling interval from `30_000` (30s) to `300_000` (5 minutes).
  - `src/components/AdminUsersDrawer.tsx`: Relaxed open `Mạng & Vercel` drawer `autoWatchMetrics` interval from `15_000` (15s) to `60_000` (60s) and updated UI badge text to `Tự theo dõi: 60s`.
  - `tests/v22-auth-rbac.test.ts`: Added unit test verifying cloned cache isolation, write-through `saveSiteSettings` cache updates, and `clearGlobalConfigCache()` (`73` total tests).
- **Why / Root Cause**: Reduce Upstash Redis command usage from repeated page/API config lookups (`global:sources`, `global:settings`) and frequent Admin `/api/admin/metrics` polling.
- **Verification**: `npm test` (`73/73` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified Admin `Mạng & Vercel` displays `Tự theo dõi: 60s` and toggles cleanly, `Lưu Worker` returned HTTP 200 preserving `segmentProxyUrl`, and all 41/41 Home rows (`624` cards) loaded with `0` console/page errors.

### 2026-12-17 — v2.22 Offload HLS Manifests (`/hls`) & Subtitles (`/subtitle`) to Cloudflare Worker (Commit & Push)
- **Files Touched**:
  - `cloudflare-worker/src/index.js`: Added `/hls` (manifest fetch, `filterAdDiscontinuities`, recursive Worker `.m3u8`/`.ts` rewriting), `/subtitle` (upstream fetch + `srtToVtt` normalization with `text/vtt; charset=utf-8`), shared `validateTargetUrl` SSRF guard, and `routes` list on `/health`.
  - `src/lib/hlsTransport.ts`: Added `normalizeWorkerOriginBase`, `normalizeWorkerHlsBase`, `normalizeWorkerSubtitleBase`, refactored `normalizeWorkerSegmentBase`, and skipped `buildSegmentProxyUrl` wrapping in `SmartDirectHlsLoader` when `context.url` already targets the Worker origin.
  - `src/components/VideoPlayer.tsx`: Routed `.m3u8` (`hls.js` + iOS Safari native) and auto-loaded subtitles through `externalWorkerHlsBase` / `externalWorkerSubtitleBase` first with automatic one-shot fallback to `/api/proxy/hls` and `/api/proxy/subtitle`.
  - `src/lib/downloader.ts`: Updated `fetchManifestText` and variant URL unwrapping in `downloadHlsEpisode` to prefer Worker `/hls` and fall back seamlessly to `/api/proxy/hls`.
  - `tests/hls-security.test.ts`: Added unit tests covering `normalizeWorkerHlsBase`, `normalizeWorkerSubtitleBase`, `SmartDirectHlsLoader` Worker pass-through, and live Worker `fetch()` tests for `/health`, `/hls`, `/subtitle`, ad stripping, SRT->VTT, and SSRF protection (`72` total tests).
- **Why / Root Cause**: Even with `segmentBytes = 0 B`, `.m3u8` manifests and `.vtt` subtitles still routed through Vercel `/api/proxy/hls` and `/api/proxy/subtitle`, triggering `> 0 MB` proxy alerts in Admin (`409.3 KB / 5 req`).
- **Verification**: `npm test` (`72/72` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified `/watch/kkphim/oppenheimer?...` tried Worker `/subtitle` & `/hls` first and fell back cleanly to `/api/proxy/subtitle` & `/api/proxy/hls` (`200 OK`, duration `3:00:22`, `<track>` attached) and Admin `Mạng & Vercel` rendered cleanly (`0` console/page errors).

### 2026-12-17 — v2.21 Dedicated Curated Collection Browse & Clickable Player Fullscreen Exit (Commit & Push)
- **Files Touched**:
  - `src/lib/homeDiscovery.ts`: Updated all 10 `kind: 'search'` Home sections (`top-imdb`, `oscar-winners`, `festival-awards`, `marvel-studios`, `dc-studios`, `studio-ghibli`, `disney-pixar`, `dreamworks`, `a24-studio`, `tvb-series`) from single-keyword `/search?q=...` or generic browse links to `/browse/bo-suu-tap%3A<id>`, and exported `HomeSearchSectionDef`, `HOME_COLLECTION_SECTIONS`, and `findHomeCollectionSection`.
  - `src/lib/sources/aggregator.ts`: Added `fetchCuratedCollectionCatalog` aggregating `anchorKeywords` + `extraKeywords` across enabled sources, deduplicating via `dedupeMoviesByKey`, filtering via `curateCollectionMovies(..., () => 0.5)`, sorting by IMDb/year/name, and paginating 24 items per page (`180s` cache).
  - `src/app/api/catalog/route.ts`: Branched `bo-suu-tap:` category in both `GET` and `POST` to `fetchCuratedCollectionCatalog` while preserving `sanitizeMoviesForPublic` and admin-only `sourceStatuses` RBAC.
  - `src/app/browse/[category]/page.tsx`: Added curated collection badge/title resolution (`formatTitle`), `[data-collection-browse="true"]`, collection-scoped Year + Sort filters, `HOME_COLLECTION_SECTIONS` quick-switch chips, and collection-aware filter reset links.
  - `src/components/VideoPlayer.tsx`: Added `fullscreenchange`/`webkitfullscreenchange` tracking, non-blocking `handleToggleFullscreen` (racing `requestFullscreen()` against a 250ms timeout with viewport `pseudoFullscreen` fallback, `Escape` handler, and `pseudoFullscreenRef`), clickable `[data-exit-fullscreen-btn="true"]` ("Thu nhỏ") rendered inside `containerRef`, and fixed toolbar `[data-fullscreen-toggle-btn="true"]` (`Maximize`/`Minimize` driven by `isFullscreen` instead of `lightsOff`).
  - `tests/v18-home-rows.test.ts`: Added unit test verifying all 10 `HOME_COLLECTION_SECTIONS` `href` values route to `/browse/bo-suu-tap%3A<id>` and `findHomeCollectionSection` lookups.
- **Why / Root Cause**: Clicking `Xem thêm` on Home curated rows previously pointed to single-keyword search URLs like `/search?q=oppenheimer` because those rows lacked a dedicated collection browse route; in the player toolbar, the fullscreen icon read `lightsOff` instead of `fullscreenElement`, and entering fullscreen hid the lower toolbar without exposing a clickable `Thu nhỏ` exit button inside the fullscreen container (and blocked/hanging `requestFullscreen()` promises in webviews left fullscreen unresponsive).
- **Verification**: `npm test` (`70/70` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified `oscar-winners` `Xem thêm` navigated to `/browse/bo-suu-tap%3Aoscar-winners` (`24` cards) and `Marvel Studios` chip switched cleanly to `/browse/bo-suu-tap%3Amarvel-studios` (`24` cards); verified `/watch/kkphim/oppenheimer?...` `[data-fullscreen-toggle-btn="true"]` activated `[data-fullscreen-active="true"]` with visible `[data-exit-fullscreen-btn="true"]` ("Thu nhỏ") and clicking `[data-exit-fullscreen-btn="true"]` exited cleanly back to `[data-fullscreen-active="false"]` without `Esc` (0 console/page errors).

### 2026-12-17 — v2.20 In-Player HLS Pre-Buffer Selector & Complete Removal of `Thuyết minh` (Commit & Push)
- **Files Touched**:
  - Deleted `src/lib/subtitleSpeech.ts` and `src/app/api/proxy/tts/route.ts`.
  - `src/lib/watchUtils.ts`, `src/lib/types.ts`, `src/lib/sources/defaults.ts`: Added `BUFFER_SECONDS_OPTIONS` (`15, 30, 45, 60, 90, 120, 180`), `normalizeBufferSeconds`, `computeHlsBufferConfig`, and `PlayerPrefs.bufferSeconds` (default `45`), removing all `dubbing*` and `tts*` fields.
  - `src/components/VideoPlayer.tsx`: Added `[data-buffer-select="true"]` (`Đệm 15s–180s`) next to playback speed with imperative `hls.config` updates (no HLS reload), and removed all `Thuyết minh` state, `<audio>`, Web Speech handlers, and UI controls while preserving `Phụ đề`, `Kiểu chữ`, `Google Dịch`, and `Song ngữ`.
  - `src/lib/server/trafficMetrics.ts`, `src/components/AdminUsersDrawer.tsx`, `cloudflare-worker/src/index.js`: Removed `'tts'` category/row and `/tts` Worker branch (leaving 5 proxy route rows and `/segment` + `/health`).
  - `tests/{v13-features,v22-auth-rbac}.test.ts`: Replaced `subtitleSpeech` & `tts` assertions with `normalizeBufferSeconds` / `computeHlsBufferConfig` unit tests (`69` total tests).
- **Why / Root Cause**: User requested an in-player control to adjust pre-buffered seconds for smoother playback and asked to remove the subtitle dubbing feature.
- **Verification**: `npm test` (`69/69` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified zero `[data-dubbing-*]` nodes, 5 clean rows in Admin `Mạng & Vercel`, `[data-buffer-select]` default `45` -> `120` kept `<video>` `src` unchanged and persisted across reload, restored cleanly to `45`, and reset local metrics to `0 B`.

### 2026-12-17 — v2.19 Zero-Vercel Cloudflare Worker `/tts` Audio Routing (Commit & Push)
- **Files Touched**:
  - `cloudflare-worker/src/index.js`: Updated `/health` (`tts: true`) and added SSRF-locked `/tts` GET route querying only `translate.googleapis.com/translate_tts` (`q` 1..220 chars, `tl=vi|en`, no `Referer`, CORS headers + `audio/mpeg`).
  - `src/lib/subtitleSpeech.ts`: Added `normalizeWorkerTtsBase` and extended `buildGoogleTtsAudioUrl(chunk, targetLang, workerUrl?)` to target `<worker>/tts` when configured, otherwise `/api/proxy/tts`.
  - `src/components/VideoPlayer.tsx`: Tracked `workerTtsFailedRef` (reset when `segmentProxyUrl` changes) so `speakViaGoogleTtsAudio` tries Worker `/tts` first and transparently falls back to `/api/proxy/tts` if the deployed Worker doesn't have `/tts` yet.
  - `tests/v13-features.test.ts`: Added unit assertions for `normalizeWorkerTtsBase` and Worker vs proxy `buildGoogleTtsAudioUrl` (`69` total tests).
- **Why / Root Cause**: Routing Google TTS audio through the existing Cloudflare Worker eliminates even the remaining `/api/proxy/tts` Vercel traffic (~15–20 KB/cue on Windows Chrome).
- **Verification**: `npm test` (`69/69` pass), `npm run build` (exit 0), `GET http://127.0.0.1:8787/health` & `/tts` returned `200`, and live E2E on `http://localhost:3000`: verified `Nghe thử` + 5 live playback cues fired `127.0.0.1:8787/tts` HTTP `200` with `0` `/api/proxy/tts` calls and `Thuyết minh TTS: 0 B (0 req)` in Admin `Mạng & Vercel`, `0` console/page errors.

### 2026-12-17 — v2.18 Live `ak-1748` Vercel Monitor & Automatic `> 0 MB` Alert System (Commit & Push)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/server/trafficMetrics.ts`: Extended `TrafficCategory` & `VercelTrafficMetrics` with `ttsRequests`/`ttsBytes` and `translateRequests`/`translateBytes` summed into `totalProxyBytes`/`totalProxyRequests`; added `VercelDeploymentSummary` and `VercelAccountMonitorSnapshot`.
  - `src/app/api/proxy/{tts,translate}/route.ts`: Recorded exact response byte counts for `/api/proxy/tts` and `/api/proxy/translate` via `recordVercelTraffic`.
  - `src/app/api/admin/metrics/route.ts`: Added `fetchVercelTeamMonitor()` targeting `VERCEL_TEAM_SLUG` (`ak-1748`) and optional `VERCEL_API_TOKEN` (live last-5 deployments), plus `alertOverZero` and `segmentOverZero` flags.
  - `src/components/{StoreProvider,Navbar}.tsx`: Added Admin-only 30s polling (`vercelMetricsAlert`) and pulsing Navbar + dropdown `> 0 MB` warning pill gated by `hydrated && isAdmin`.
  - `src/components/AdminUsersDrawer.tsx`: Loaded metrics immediately on drawer open, rendered dismissible `[data-vercel-over-zero-alert]` banner with `Xem Mạng & Vercel` + `Reset về 0 B`, added pulsing tab dot, `Tự theo dõi: 15s`, optional browser `Notification`, `[data-vercel-team-card]` (`https://vercel.com/ak-1748`), and all 6 proxy route rows.
  - `tests/v22-auth-rbac.test.ts`: Extended `trafficMetrics` test to cover `'tts'` and `'translate'` aggregation (`69` total tests).
- **Why / Root Cause**: Admin wanted live tracking of `https://vercel.com/ak-1748` inside the Admin dashboard plus immediate warnings whenever Vercel bandwidth rises above `0 MB`.
- **Verification**: `npm test` (`69/69` pass), `npm run build` (exit 0), unauthenticated `GET /api/admin/metrics` returned HTTP `403`, and live E2E on `http://localhost:3000`: verified Navbar `4.2 MB` alert badge, Admin top banner (`4.15 MB / 29 req`), `ak-1748` card links & 6-route breakdown, 15s auto-watch toggle, and clean `Reset` returning all alerts and counters to `0 B`.

### 2026-12-17 — v2.17 Live Subtitle Dubbing (`Thuyết minh` via Dual-Engine Web Speech + `/api/proxy/tts`) (Commit & Push)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/sources/defaults.ts`: Added `dubbingEnabled`, `dubbingVoiceUri`, `dubbingRate` (`1.15`), `dubbingVolume` (`1`), and `dubbingDuckVolume` (`0.3`) to `PlayerPrefs`.
  - `src/lib/subtitleSpeech.ts`: Created `parseVttTimestampToSeconds`, `parseTimedVttCues`, `findActiveCueAtTime`, `cleanCueTextForSpeech`, `computeAdaptiveSpeechRate`, `pickBestSpeechVoice`, `hasMatchingLangVoice`, `splitTextForTtsAudio`, and `buildGoogleTtsAudioUrl`.
  - `src/app/api/proxy/tts/route.ts`: Created `canUserAccessPlayback`-gated `GET` route (`401` for guests) proxying `translate.googleapis.com/translate_tts` `audio/mpeg` without sending a browser `Referer` header (preventing Google `404` / Chromium `ERR_BLOCKED_BY_ORB`).
  - `src/components/VideoPlayer.tsx`: Added `[data-dubbing-btn="true"]` (`Thuyết minh`), `[data-dubbing-panel="true"]` (voice selector, speed `0.8x–2.0x`, reading volume, original-audio ducking slider, `Nghe thử`), `<audio ref={dubAudioRef}>` + Web Speech synthesis dual engine synchronized with `<video>` `timeupdate`/`pause`/`seeked`/`ended`.
  - `tests/v13-features.test.ts`: Added unit tests covering VTT timestamp/cue lookup, bilingual cleaning, adaptive rate, voice matching, and TTS chunk splitting (`69` total tests).
- **Why / Root Cause**: User requested subtitle-driven voiceover (`thuyết minh với phụ đề có sẵn`); Windows Chrome lacks built-in `vi-VN` SAPI voices and Google rejects direct browser `<audio>` requests carrying `Referer` (`404` / ORB), so a dual-engine setup using Web Speech API (when matching native voice exists) + auth-gated `/api/proxy/tts` delivers clear Vietnamese/English narration on all browsers.
- **Verification**: `npm test` (`69/69` pass), `npm run build` (exit 0), unauthenticated `GET /api/proxy/tts` returned HTTP `401`, and live E2E on `http://localhost:3000` (with Worker `8787`): verified `Nghe thử` & live advancing Phim4K playback (`4:21 -> 4:54`) triggered HTTP `200` `audio/mpeg` cues with live status updates, zero HLS reload, and clean OFF persistence.

### 2026-12-17 — v2.16b Resilient Translation Fallback & Instant Zero-Network `Song ngữ` Toggle (Commit & Push)
- **Files Touched**:
  - `src/lib/subtitleTranslate.ts`: Extracted `buildVttFromTranslatedLines`, `detectFallbackSourceLang`, and `parseMarkerTranslatedPayload`; added `translateBatchViaServerProxy` (`/api/proxy/translate`) and `translateBatchViaMyMemory` (`<= 400`-char chunks to `api.mymemory.translated.net`); updated `translateVttWithGoogle` to step automatically through `google-direct -> google-proxy -> mymemory` whenever an IP is rate-limited (`429`/CORS).
  - `src/app/api/proxy/translate/route.ts`: Created `canUserAccessPlayback`-gated `POST` endpoint (`401` for guests) proxying `translateBatchViaGoogle` via Vercel server IP as Tier 2 fallback.
  - `src/components/VideoPlayer.tsx`: Removed `prefs.bilingualSub` from the translation fetch `useEffect` dependency array, added `translatedLinesCacheRef` per `(subtitle, targetLang)`, computed `translatedVtt` and `translateSubStatus` via `useMemo` so toggling `Song ngữ` updates instantaneously with `0` network calls.
  - `tests/v13-features.test.ts`: Added unit test verifying `detectFallbackSourceLang`, `parseMarkerTranslatedPayload`, and `buildVttFromTranslatedLines` (`68` total tests).
- **Why / Root Cause**: Clicking `Song ngữ: Bật` triggered a full re-translation of thousands of cues (`prefs.bilingualSub` was in the fetch `useEffect` deps), hitting Google Translate IP rate-limiting (HTTP `429` without CORS headers -> `Failed to fetch`).
- **Verification**: `npm test` (`68/68` pass), `npm run build` (exit 0), unauthenticated `POST /api/proxy/translate` returned HTTP `401`, and live E2E on `http://localhost:3000` (Phim4K Oppenheimer while IP was Google-429'd): automatic fallback to MyMemory translated `280` cues with zero `"Failed to fetch"` error, toggling `Song ngữ` ON/OFF/ON fired `0` translation network requests while regenerating `<track>` `blob:` URLs cleanly.

### 2026-12-17 — v2.16 Full Subtitle Appearance Customization (Commit & Push)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/sources/defaults.ts`: Added `SubtitleFontKey`, `SubtitleEdgeStyle`, `SubtitleStylePrefs`, and `PlayerPrefs.subtitleStyle` initialized to `DEFAULT_SUBTITLE_STYLE`.
  - `src/lib/subtitleStyle.ts`: Created `SUBTITLE_FONT_OPTIONS` (6 fonts), `DEFAULT_SUBTITLE_STYLE`, `hexToRgba`, `buildSubtitleTextShadow` (`none`/`shadow`/`thin`/`thick`), `normalizeSubtitleStyle`, `buildSubtitleCueCssVars`, and `buildSubtitlePreviewCss`.
  - `src/app/globals.css`: Bound `video::cue` to all 8 `--cue-*` CSS custom properties (`font-size`, `font-family`, `color`, `background-color`, `text-shadow`, `font-weight`, `font-style`, `text-decoration`).
  - `src/components/VideoPlayer.tsx`: Replaced static 3-size selector with `[data-subtitle-style-toggle="true"]` (`Kiểu chữ`) panel featuring live preview, `Mặc định` reset, `12–44px` slider + presets, font `<select>`, `B`/`I`/`U` toggles, text color picker/swatches, background color + `0–100%` opacity slider, and border style + edge color controls, synced via `updatePrefs` without triggering HLS reload.
  - `tests/v13-features.test.ts`: Added unit tests covering `hexToRgba`, `buildSubtitleTextShadow`, `normalizeSubtitleStyle`, and `buildSubtitleCueCssVars` (`67` total tests).
- **Why / Root Cause**: User requested complete control over subtitle appearance (size, font, text color, background, border/outline, italic, bold, underline) beyond the previous 3 fixed sizes.
- **Verification**: `npm test` (`67/67` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (Phim4K Oppenheimer): applied `32px` + `serif` + `#facc15` + `#450a0a` (`60%`) + `thick` `#3b82f6` + `B`/`I`/`U`, verified live preview & `<video>` CSS variables without video stall, confirmed live cue rendered on playback, confirmed persistence across reload, and reset cleanly to defaults via `Mặc định`.

### 2026-12-17 — v2.15 Admin Refresh + Adjacent Approval Badge & Google Live Subtitle Translation (Commit & Push)
- **Files Touched**:
  - `src/components/AdminUsersDrawer.tsx`: Added `[data-admin-refresh-users="true"]` (`Làm mới`) button calling `loadUsers()` + `refreshPendingUsersCount()`, and positioned `[data-user-status-badge]` (`Đã duyệt` / `Chờ duyệt`) adjacent (`6px` gap) to `Tạm khóa` / `Xác nhận`.
  - `src/lib/types.ts`, `src/lib/sources/defaults.ts`: Added `autoTranslateSub` (default `true`), `translateSubTarget` (`'vi' | 'en'`, default `'vi'`), and `bilingualSub` (`false`) to `PlayerPreferences`.
  - `src/lib/subtitleTranslate.ts`: Created `parseVttCues`, `serializeVttCues`, `isLikelyVietnamese`, `translateBatchViaGoogle` (`POST application/x-www-form-urlencoded` directly to `translate.googleapis.com`), and `translateVttWithGoogle` (`<= 70` cues / `<= 4200` chars per batch, sequential `350ms` pacing, `[1500, 3500]ms` retry backoff, progressive `onPartialVtt`, graceful partial retention on late batch throttling).
  - `src/components/VideoPlayer.tsx`: Added HLS toolbar controls (`[data-google-translate-btn="true"]`, `select[aria-label="Ngôn ngữ Google Dịch phụ đề"]`, `[data-bilingual-sub-btn="true"]`, `[data-google-translate-status="true"]`), live progressive `translatedVtt` track updates, and `AbortController` cleanup.
  - `tests/v13-features.test.ts`: Added unit tests for VTT parsing, Vietnamese detection, and progressive partial retention (`66` total tests).
- **Why / Root Cause**: Admin needed quick manual refresh + unified status/action alignment in `Tài khoản`; users wanted automatic Google live subtitle translation when watching without routing translation traffic through Vercel (and initial `GET` concurrent chunking hit HTTP 429 on 2,000+ cue movies, resolved via larger sequential `POST` batches + progressive updates).
- **Verification**: `npm test` (`66/66` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified Admin `Làm mới` (`GET /api/admin/users` `200`) and `Đã duyệt` badge `6px` from `Tạm khóa` (with `ui_check_user` cleanup); verified Oppenheimer (`Phim4K`) auto-loaded Vietnamese sub (`Phụ đề gốc đã là Tiếng Việt`), translated `2,806` cues to English via direct `POST` (`HTTP 200`, `0` translation requests to Vercel), rendered bilingual cues (`Song ngữ: Bật`), and aborted/reverted cleanly to `vi` with zero translation errors.

### 2026-12-17 — v2.14 Account Login IP & Device History in Admin (Commit & Push)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/server/loginAudit.ts`: Added `LoginDeviceRecord`, `extractClientIp`, `parseDeviceName`, `extractLoginMetaFromRequest`, `recordUserLoginDevice` (deduplicated by `ip + deviceName`, max 10 newest), `getUserLoginHistory`, and `deleteUserLoginHistory`.
  - `src/app/api/auth/{login,me}/route.ts`: Recorded device + IP on every login (`login/route.ts`) and 15-minute throttled active session refreshes (`me/route.ts`).
  - `src/app/api/admin/users/route.ts`: Returned `loginHistory` on every `AdminUserListItem` and `adminProfile.loginHistory` in `GET`; cleaned up `deleteUserLoginHistory` in `DELETE`.
  - `src/components/AdminUsersDrawer.tsx`: Displayed IP, parsed device name, optional `(City, Country)`, timestamp, and login count on each user card (with expand/collapse for multiple devices) and inside the `Admin` tab (`[data-admin-login-history]`).
  - `tests/v22-auth-rbac.test.ts`: Added `loginAudit` unit test (`64` total tests).
- **Why / Root Cause**: Admin requested visibility into which IPs and devices have logged into each account (both regular users and Admin) directly inside the Admin drawer.
- **Verification**: `npm test` (`64/64` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: verified `device_e2e_test` logged `113.161.42.88 · iPhone iOS 18.1 · Safari (Ho Chi Minh, VN)`, verified Admin tab showed `127.0.0.1 · Windows 10/11 · Chrome` + `Node CLI`, deleted `device_e2e_test` cleanly, `0` console/page errors.

### 2026-12-17 — v2.13b Fix Vercel Usage Dashboard Team URL (Commit & Push)
- **Files Touched**:
  - `src/components/AdminUsersDrawer.tsx`: Updated Vercel Usage link from `https://vercel.com/~/usage` to `https://vercel.com/ak-1748/~/usage`.
- **Why / Root Cause**: `vercel.com/~/usage` returns HTTP `404` when a team scope (`ak-1748`) is required.
- **Verification**: `npm test` (`63/63` pass) and `npm run build` (exit 0).

### 2026-12-17 — v2.13 Admin `Mạng & Vercel` Internet Speed & Vercel Traffic Monitor (Commit & Push)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/server/{db,trafficMetrics}.ts`: Added `VercelTrafficMetrics`, `kvIncrementFields` (`HINCRBY` on Upstash Redis / queued file increment), `kvGetHashNumbers`, `getCurrentMetricsMonth`, `formatBytes`, `recordVercelTraffic`, `getMonthlyVercelTraffic`, and `resetMonthlyVercelTraffic`.
  - `src/app/api/proxy/{segment,hls,subtitle}/route.ts`, `src/app/api/resolve-stream/route.ts`: Recorded exact response byte sizes & request counts fire-and-forget into monthly proxy counters.
  - `src/app/api/admin/metrics/route.ts`: Added Admin-only `GET` (monthly traffic + storage mode) and `DELETE` (reset monthly counters), returning `403` for non-admin/guest callers.
  - `src/components/AdminUsersDrawer.tsx`: Added 4th tab `Mạng & Vercel` (`[data-admin-tab="network"]`) with live zero-Vercel Cloudflare download speed test (`2 MB` / `500 KB`), Vercel API ping, Cloudflare Worker `/health` latency, monthly `10 GB` Fast Origin Transfer progress bar & per-route breakdown, `Reset` / `Làm mới` / `Vercel Usage Dashboard` links, and current browser tab resource timing summary.
  - `tests/v22-auth-rbac.test.ts`: Added `trafficMetrics` unit test (`63` total tests).
- **Why / Root Cause**: User wanted Admin visibility into real Internet connection speed and exact Vercel proxy traffic/leaks directly inside the Admin drawer without leaving the app or burning Vercel bandwidth during diagnostics.
- **Verification**: `npm test` (`63/63` pass), `npm run build` (exit 0), `GET /api/admin/metrics` guest check returned HTTP `403`, and live E2E on `http://localhost:3000`: verified Phim4K Worker playback left `/api/proxy/segment` at `0 B (0 req)` (`An toàn · 0 B video qua Vercel`) while tracking `238.6 KB` HLS + `230.5 KB` subtitle + `377 B` resolve; speed test reported `20.71 Mbps`, Vercel ping `31 ms`, Worker `Online · 13 ms`; `Reset` returned `0 B` cleanly with `0` page errors.

### 2026-12-17 — v2.12 Save-Only & Ask-to-Resume Prompt Across HLS and Embed (Commit & Push)
- **Files Touched**:
  - `src/components/VideoPlayer.tsx`: Removed `hls.js` `startPosition` / `pendingInitialSeekRef` auto-seeking so every HLS & Embed player opens from `00:00`, added persistent `[data-resume-prompt]` overlay (`Đã xem tới MM:SS` with `Tiếp tục (MM:SS)`, `Xem từ đầu`, dismiss `×`, and Embed seek toast hint), and guarded `handleTimeUpdate` / `handlePauseOrSeek` / `pagehide` / HLS cleanup with `resumePromptRef.current !== null` to keep saved progress intact until answered.
- **Why / Root Cause**: User requested save-only progress tracking without automatic seeking, prompting whether to continue or restart from the beginning across all sources (HLS and Embed).
- **Verification**: `npm test` (`62/62` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: Phim4K started at `0:00–0:17` with `Tiếp tục (21:29)` & jumped to `21:29` on click; KKPhim started at `0:07` with `Tiếp tục (21:39)` & jumped to `21:39` on click; NguonC Embed showed `Tiếp tục (21:49)` & hint toast; returning to Phim4K -> `Xem từ đầu` reset cleanly (`00:30` after `+20s`), `0` page/app errors.

### 2026-12-17 — v2.11 Manual Embed Timestamp Sync Editor (Commit & Push)
- **Files Touched**:
  - `src/lib/watchUtils.ts`, `tests/v13-features.test.ts`: Added `parseClockToSeconds` supporting `mm:ss`, `h:mm:ss`, `25p`/`10m`/`90s` + validation unit test (`62` total tests).
  - `src/components/VideoPlayer.tsx`: Upgraded Embed toolbar badge into interactive `[data-embed-time-btn="true"]` (`Mốc đang xem: XX:XX ✎ Sửa`) opening inline `[data-embed-time-editor="true"]` with `mm:ss` / `h:mm:ss` input, `-1p` / `+1p` / `+5p` quick-nudge buttons, and validation feedback.
  - `src/app/watch/[source]/[slug]/page.tsx`: Updated `handleProgress` to preserve existing `duration` from matching history when updating timestamp manually from Embed mode (`duration === 0`).
- **Why / Root Cause**: Browsers block reading or controlling playback time inside cross-origin third-party `<iframe>` embeds (Same-Origin Policy), preventing automatic Embed -> HLS sync without a user-assisted bridge.
- **Verification**: `npm test` (`62/62` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: set `18:45` + `+1p` -> `19:45` on NguonC Embed, switched to `KKPhim` (`Đã tiếp tục từ 19:45`), switched to `Phim4K` (`Đã tiếp tục từ 20:04`), reloaded page (`Đã tiếp tục từ 20:21`), `0` page/app errors.

### 2026-12-17 — v2.10c Bidirectional Cross-Source Resume Sync Fix (Commit & Push)
- **Files Touched**:
  - `src/lib/watchUtils.ts`, `tests/v13-features.test.ts`: Hardened `normalizeEpisodeWatchKey` (`isSingleEpisode` always maps to `'full'`, strips `1080p`/`720p`/`4k` tokens before numeric regex).
  - `src/lib/storage.ts`, `src/app/watch/[source]/[slug]/page.tsx`: Passed `isSingleEpisodeMovie` consistently across `activeEpKey`, history lookup, and source/server switching; added `deleteEpisodeProgress` triggered on `"Xem từ đầu"`.
  - `src/components/VideoPlayer.tsx`: Replaced `Math.max(initialTimeRef, liveTimeRef)` with unified `liveTimeRef` synced via `lastInitialTimePropRef` so backward seeks & `"Xem từ đầu"` propagate cleanly across all sources and stream toggles; added `pendingInitialSeekRef` guard preventing startup `0s` ticks or early teardown from clobbering carried resume time.
- **Why / Root Cause**: `Math.max(...)` prevented backward seeks/restarts from overriding an earlier higher timestamp when switching streams or sources, single-episode sources with numeric/resolution slugs (`1`, `full-1080p`) could produce distinct `episodeSyncKey` values, and unguarded `timeupdate` startup ticks could zero out `liveTimeRef` on quick switches.
- **Verification**: `npm test` (`61/61` pass after final edit), `npm run build` (exit 0 after final edit), and live E2E on `http://localhost:3000`: backward seek (`36:46` -> `-120s` -> `35:08`/`35:11`) survived toggling `Lọc QC HLS` (`35:11` / `35:34`) and switching `KKPhim -> Phim4K` (`35:50`), rapid switch `Phim4K -> KKPhim -> NguonC -> Phim4K` stayed synced (`36:05` -> `36:08`), and `"Xem từ đầu"` + `+40s` (`0:50`) synced to `KKPhim` (`00:52`) with `0` page/app errors.

### 2026-12-17 — v2.10b Zero-Vercel Routing for iOS Safari & Episode Downloader (Commit & Push)
- **Files Touched**:
  - `src/app/api/proxy/hls/route.ts`: Read `getSiteSettings().segmentProxyUrl` when `proxySegments=1` and pass normalized Worker `/segment` URL as `segmentProxyBase` to `rewriteM3u8Manifest`.
  - `src/components/VideoPlayer.tsx`: Routed iOS/Safari native HLS (`canPlayType('application/vnd.apple.mpegurl')`) directly to Worker-backed `/api/proxy/hls?...&proxySegments=1` when an external Worker is configured, or to clean Embed when saving Vercel bandwidth without a Worker.
  - `src/lib/downloader.ts`, `src/components/{DownloadButton,BatchDownloadPanel}.tsx`: Added `segmentProxyUrl` forwarding from `useStore().siteSettings`, client-side disguised PNG TS header stripping on direct downloads, and Cloudflare Worker proxy fallback in `fetchBinaryWithProxyFallback` / `decryptSegmentIfNeeded`.
  - `tests/hls-security.test.ts`: Added unit test verifying `rewriteM3u8Manifest` routes keys and segments to external Worker URL with `0` `/api/proxy/segment` links (`61` total tests).
- **Why / Root Cause**: iOS/Safari native HLS (`proxySegments=1`) and the episode downloader still hardcoded `/api/proxy/segment` on Vercel, leaking ~0.79 GB of `Fast Origin Transfer` even when a Cloudflare Worker was saved.
- **Verification**: `npm test` (`61/61` pass), `npm run build` (exit 0), and live `/api/proxy/hls?...&proxySegments=1` check against `http://localhost:3000` confirmed all `1804` Phim4K segments rewrote to `http://127.0.0.1:8787/segment?url=...` with `0` `/api/proxy/segment` URLs.

### 2026-12-17 — v2.10 Cross-Source & Cross-Stream Resume Synchronization (Local Test)
- **Files Touched**:
  - `src/lib/watchUtils.ts`, `tests/v13-features.test.ts`: Upgraded `normalizeEpisodeWatchKey` (`tap-full` / `Full HD` -> `'full'`), added `areSameEpisode`, `resolveResumeSeconds`, and `findBestHistoryForMovie` (`canonicalKey` -> `slug`/`matchSlugs` -> normalized `originName`/`name` lookup) + unit tests (`60` total).
  - `src/lib/storage.ts`, `src/components/StoreProvider.tsx`: Added `phimgop_ep_progress_v1` per-episode timestamp persistence (`getEpisodeProgress`, `saveEpisodeProgress` capped at 150 entries, `clearEpisodeProgress` invoked on logout).
  - `src/components/VideoPlayer.tsx`: Added `episodeSyncKey`, `onLiveTimeChange`, unthrottled `liveTimeRef` tracking (updated on `timeupdate`, `pause`, `seeked`, `pagehide`, `visibilitychange`, and HLS cleanup), `hls.js` `startPosition` + `loadedmetadata` seek safety net, and Embed `data-embed-resume-time` pill (`Mốc đang xem: XX:XX`).
  - `src/app/watch/[source]/[slug]/page.tsx`: Wired `findBestHistoryForMovie` + `getEpisodeProgress` newest-timestamp merge across initial load, source/server switching, episode switching (`handleSelectEpisode`, `handlePrevEpisode`, `handleNextEpisode`), and different source route URLs.
- **Why / Root Cause**: Switching streams (e.g. `Lọc QC HLS` / `Ép Proxy` toggle) or rapidly switching sources (`Phim4K` ↔ `KKPhim` ↔ `NguonC`) could fall back to a throttled 4.5s `initialTime` or `00:00`, and reloading via a different source URL or episode lacked cross-slug / per-episode timestamp fallback.
- **Verification**: `npm test` (`60/60` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: `Phim4K` (`27:20`) -> `KKPhim` (`Đã tiếp tục từ 27:20`) -> seek `33:14` -> toggle `Lọc QC HLS` (`Đã tiếp tục từ 33:14`) -> `NguonC` Embed (`Mốc đang xem: 33:24`) -> `Phim4K` (`Đã tiếp tục từ 33:24`) -> reload `/watch/nguonc/oppenheimer` (`Đã tiếp tục từ 33:33`), `0` page/app errors.

### 2026-12-16 — v2.9 Zero-Vercel-Bandwidth Playback, Admin Controls & Cloudflare Worker (Local Test)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/server/db.ts`, `src/components/StoreProvider.tsx`: Added `PlaybackStrategy` (`'save-vercel'` default | `'best-quality'`) and `segmentProxyUrl` (`NEXT_PUBLIC_SEGMENT_PROXY_URL` fallback) to `SiteSettings`; added `sanitizeSegmentProxyUrl` and partial-merge persistence in `saveSiteSettings`.
  - `src/lib/qualityRank.ts`, `src/app/watch/[source]/[slug]/page.tsx`: Added `preferDirectHls` option to `scoreSourceDetailMatch` / `sortSourceMatchesByBestQuality` / `pickBestSourceMatch` so `save-vercel` without an external Worker defaults to direct-CORS HLS sources (`KKPhim`/`OPhim`) over CORS-blocked `Phim4K`.
  - `src/lib/hlsTransport.ts`, `src/components/VideoPlayer.tsx`: Added `normalizeWorkerSegmentBase`, `allowProxyFallback`, and `onDirectBlocked`; in `save-vercel` mode without a Worker, CORS-blocked `streamvsmov` defaults directly to sandboxed Embed (`0 MB Vercel · Embed sạch` + 1-click `Bật HLS (Proxy)` override) and direct-blocked HLS segments cleanly fall back to Embed; when Worker URL is set, segment traffic routes through Cloudflare Worker (`Worker · 0 MB Vercel`).
  - `src/components/AdminUsersDrawer.tsx`: Added `Chế độ phát & tiết kiệm băng thông Vercel` (`save-vercel` vs `best-quality`) and `Cloudflare Worker Proxy` URL input/save/clear UI in the Admin settings tab.
  - `cloudflare-worker/{src/index.js,wrangler.toml,README.md}`: Created standalone Cloudflare Worker implementing SSRF-safe `/segment?url=...` + `/health`, CORS headers, and disguised PNG/GIF/JPEG/BMP MPEG-TS stripping.
  - `tests/{hls-security,aggregator,v18-home-rows}.test.ts`: Added unit tests for `normalizeWorkerSegmentBase`, `allowProxyFallback: false`, `preferDirectHls`, and `sanitizeSiteSettings`.
- **Why / Root Cause**: Vercel Free's 10 GB/month `Fast Origin Transfer` quota was consumed by `/api/proxy/segment` (~1.5–3 GB per film) whenever CORS-blocked sources like Phim4K proxied video segments through Vercel.
- **Verification**: `npm test` (`59/59` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (`Oppenheimer`): KKPhim auto-selected as `Trực tiếp · 0 MB Vercel` (`47/48` & `30/31` direct CDN `.ts` HTTP `200`, `0` `/api/proxy/segment`), Phim4K defaulted to `0 MB Vercel · Embed sạch` (`0` `/api/resolve-stream`, `0` `/api/proxy/segment`), Admin settings persisted cleanly, `0` console/page errors.

### 2026-12-16 — v2.8 Smart Direct-First HLS Bandwidth Optimization (Local Test)
- **Files Touched**:
  - `src/lib/hls.ts`: Added `buildManifestProxyUrl` so `stripAds` and `proxySegments` propagate into nested variant `.m3u8` and `#EXT-X-MEDIA` URLs.
  - `src/lib/types.ts`, `src/lib/sources/defaults.ts`: Added `forceProxySegments?: boolean` (default `false`) to `PlayerPrefs`.
  - `src/lib/hlsTransport.ts`: Created `isExternalSegmentUrl`, `buildSegmentProxyUrl`, and `createSmartHlsLoaderClass` (`hls.js` loader wrapper keeping `/api/proxy/hls` manifest requests direct, downloading external `.ts`/key segments direct-first with client-side fake-PNG header stripping, and falling back once to `/api/proxy/segment` on error/timeout without reloading `hls.js`).
  - `src/components/VideoPlayer.tsx`: Wired `proxySegments=0` + `createSmartHlsLoaderClass` by default (plus native Safari `<video>` error fallback), tracked `segmentDelivery` (`direct` / `proxy-fallback` / `proxy-forced`) outside HLS `useEffect` deps, and updated toolbar button (`[data-hls-delivery]`) to `Trực tiếp (Tiết kiệm)` / `Proxy tự động` / `Ép Proxy`.
  - `tests/hls-security.test.ts`: Added 3 unit tests covering nested flag propagation, URL classification, client PNG-TS stripping, seamless error/timeout proxy fallback, and abort cancellation safety.
- **Why / Root Cause**: Proxying every `.ts` video segment through `/api/proxy/segment` consumed ~1.5–4 GB of Vercel bandwidth per 1080p film against the 100 GB Hobby limit, whereas most HLS CDNs (e.g. KKPhim) allow direct browser CORS downloads once `.m3u8` manifests are ad-filtered through `/api/proxy/hls`.
- **Verification**: `npm test` (`59/59` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000`: KKPhim (`s2.phim1280.tv`) streamed all `.ts` segments directly (`6` & `16` HTTP `200`, `0` `/api/proxy/segment`), Phim4K (`p25.streamvsmov.com`) auto-fell back cleanly to `Proxy tự động` after `1` CORS probe, and toggling `Ép Proxy` (`proxy-forced`) routed all segments through `/api/proxy/segment` with `0` unhandled watch-page errors.

### 2026-12-16 — v2.7c Uniform Netflix-Style Card Dimensions Across All Rows (Local Test)
- **Files Touched**:
  - `src/components/MovieCard.tsx`: Added `h-full w-full`, `data-movie-card="true"`, `shrink-0` poster container, and fixed `h-[96px] shrink-0 overflow-hidden` footer (`min-h-[1rem]` origin placeholder `'\u00A0'`) so 1-line and 2-line movie cards share the exact same height.
  - `src/components/NetflixMovieRow.tsx`: Switched rail & skeleton flex containers to `items-stretch` and matched skeleton footprint (`aspect-[2/3]` + `h-[96px]`).
  - `src/components/TopTrendingRail.tsx`: Replaced `flex-1` + fixed parent width (which shrank Rank #10 when `"10"` took 2 digits) with explicit `w-[122px] sm:w-[170px] shrink-0`, `min-w-[26px] sm:min-w-[42px] text-right` rank label, and fixed `h-[54px] shrink-0` footer.
- **Why / Root Cause**: 1-line vs 2-line titles caused inconsistent card heights across `MovieCard` rows, and 2-digit Rank `"10"` squeezed `flex-1` card #10 in `TopTrendingRail`.
- **Verification**: `npm test` (`56/56` pass), `npm run build` (exit 0), and live `boundingBox()` E2E on `http://localhost:3000` (`1280x800`, `0` console errors): all `62` measured `NetflixMovieRow` cards measured `190x380px` (`0px` diff) and all `10` `TopTrendingRail` cards (`#1`–`#10`) measured `170x308px` (`0px` diff).

### 2026-12-16 — v2.7b Real HLS Stream Resolution & Release Title Probing (Local Test)
- **Files Touched**:
  - `src/lib/streamResolver.ts`, `tests/v14-fixes.test.ts`: Added `<title>` / `og:title` extraction (`title` field on `ResolvedStreamResult`) inside `parseVsmovEmbedHtml` and configurable `timeoutMs` on `resolveEmbedToHls`.
  - `src/lib/qualityRank.ts`, `src/lib/types.ts`, `tests/aggregator.test.ts`: Added `bitrateKbps` on `SourceDetailMatch`, BluRay/IMAX/REMUX tiers (`4K BluRay`=105, `1080p BluRay`=85, `720p BluRay`=70) in `parseQualityRank`, cinemascope-aware `parseQualityFromResolution`, and filename parser `parseQualityFromReleaseTitle`; added unit tests.
  - `src/lib/sources/aggregator.ts`, `src/app/api/movie/route.ts`: Added cached parallel `probeMatchStreamQuality` / `probeM3u8Playlist` in `fetchUnifiedDetail` (`probeStreamQuality: !previewOnly`) to measure actual `#EXT-X-STREAM-INF` width/height/bitrate and VSMov release titles before ranking matches.
- **Why / Root Cause**: Upstream API `quality` tags can mislabel real stream fidelity (e.g. *Oppenheimer* KKPhim reported `"HD"` while serving a `1280x536` `720p` stream vs Phim4K serving `IMAX 1080p BluRay`).
- **Verification**: `npm test` (`56/56` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (`0` console errors; both `/watch/kkphim/oppenheimer?...` and `/watch/nguonc/ho-den-tu-than?...` auto-selected `Phim4K Tốt nhất 1080p BluRay · HLS` `<video>`, ahead of `KKPhim` `720p`/`1080p` and `NguonC` `HD`).

### 2026-12-16 — v2.7 Default Best-Quality Source & Highest HLS Resolution (Local Test)
- **Files Touched**:
  - `src/lib/qualityRank.ts`, `tests/aggregator.test.ts`: Created `parseQualityRank` (`4K > 2K > FHD/1080p > HD/720p > unknown > SD > CAM/HDTS > Trailer`), `scoreMovieSourceRef`, `scoreSourceDetailMatch`, `sortSourceMatchesByBestQuality`, `pickBestSourceMatch`, and `pickHighestHlsLevel`; added unit tests.
  - `src/lib/types.ts`, `src/lib/sources/aggregator.ts`: Added `quality` and `lang` to `SourceDetailMatch`; updated `mergeUnifiedMovies` and `fetchUnifiedDetail` to sort sources by best quality + HLS + priority and upgrade merged `quality`.
  - `src/app/watch/[source]/[slug]/page.tsx`, `src/components/VideoPlayer.tsx`: Defaulted initial Watch source via `pickBestSourceMatch` (even when opening a lower-quality source URL), showed quality & `Tốt nhất` badges on source buttons, and defaulted multi-variant HLS playback (`MANIFEST_PARSED`) to `pickHighestHlsLevel(hls.levels)`.
- **Why / Root Cause**: Catalog merging and Watch detail sorted solely by static `source.priority` and blindly picked `primarySourceId` from URL, while `hls.js` started on default ABR level rather than highest resolution.
- **Verification**: `npm test` (`55/55` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (`/watch/nguonc/ho-den-tu-than?...` auto-selected `KKPhim Tốt nhất FHD · HLS` `<video>`, `0` embed iframes, manual switch to `Phim4K` worked cleanly, `0` console errors).

### 2026-12-16 — v2.6 Netflix-Grade Format Purity, Release Filtering & Season Diversity Across Home Rows (Local Test)
- **Files Touched**:
  - `src/lib/sources/aggregator.ts`: Backfilled `type`, `episodeCurrent`, and `time` metadata during `mergeUnifiedMovies` deduplication when higher-priority sources lacked those fields.
  - `src/lib/homeDiscovery.ts`, `tests/v18-home-rows.test.ts`: Added `isSeriesMovie`, `isUnreleasedOrTrailer`, `isShortSpecial`, `getSeriesBaseKey`, and `limitSeriesSeasons`; added `OSCAR_YEAR_GUARDS` + strict single-film / TV-series / unreleased-trailer / short-special guards across all curated rows (`oscar-winners`, `festival-awards`, `studio-ghibli`, `disney-pixar`, `dreamworks`, `a24-studio`, `dc-studios`, `marvel-studios`, `tvb-series`, `top-imdb`), prioritized live-action DC ahead of DC animated, capped multi-season series domination, upgraded `normalizeDedupTitle` + `±1`-year title dedup, enforced `phim-bo` / `phim-le` format purity inside `allocateUniqueHomeRows`, and added comprehensive unit tests.
- **Why / Root Cause**: Upstream searches returned TV series inside `oscar-winners` (e.g., *The Rings of Power*), non-TVB theatrical single films inside `tvb-series` (*Sentence Me Guilty*), future unreleased stubs (2028), short specials, multi-season repeats (*Breaking Bad*), and slight title/year formatting variants across sources.
- **Verification**: `npm test` (`52/52` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (`0` console errors; `19` loaded rows / `290` cards had `0` duplicate `data-movie-key` or cross-row title duplicates; `oscar-winners` 16/16 features with `0` TV series; `tvb-series` & `phim-bo` 100% series; `festival-awards`, `studio-ghibli`, `disney-pixar`, `dreamworks`, `a24-studio`, `phim-le` `0` TV series & `0` future stubs).

### 2026-12-16 — v2.5 Famous Studios, Festival Awards, Hong Kong / TVB & All 20 Genres (Local Test)
- **Files Touched**:
  - `src/lib/homeDiscovery.ts`, `tests/v18-home-rows.test.ts`: Expanded `HOME_SECTIONS` from 17 to 39 unique sections (keeping the 5 eager rows unchanged while adding lazy `festival-awards`, `dc-studios`, `disney-pixar`, `dreamworks`, `a24-studio`, `hong-kong`, `tvb-series`, `tv-shows`, and all 20 genres from `MOVIE_GENRES`); added `matchesCuratedRegexes` + homonym- and year-guarded filters (`isDcStudioMovie`, `isDisneyPixarMovie`, `isDreamWorksMovie`, `isA24Movie`, `isFestivalAwardMovie`, `isTvbSeriesMovie`); updated `curateCollectionMovies` and `allocateUniqueHomeRows` 5-pass priority (eager curated -> `topTrending` -> `moi-cap-nhat` -> lazy curated -> countries/types/genres); added unit & regression tests.
  - `src/components/NetflixMovieRow.tsx`, `src/app/page.tsx`, `src/app/browse/[category]/page.tsx`: Added badge/pill style maps (`BADGE_TONE_CLASSES`, `HOME_PILL_STYLES`) for all 10 `HomeBadgeTone` variants, explicit `page = 1` empty-page catalog fallback in `loadSection`, and rendered all 20 `MOVIE_GENRES` quick chips on `/browse/[category]`.
- **Why / Root Cause**: User requested additional famous studios (DC Studios, Disney/Pixar, DreamWorks, A24), non-Oscar award films, Hong Kong, TVB dramas, and full genre coverage; tightened 5 search curators after first live E2E flagged 9 homonym/theatrical false positives.
- **Verification**: `npm test` (`51/51` pass), `npm run build` (exit 0), first live E2E verified all `39` quick-jump pills, `40` non-empty Home rows (`625` cards), `/browse/phim-bo` `20` genre chips; second live E2E after homonym tightening verified `16` cards each on `festival-awards`, `dc-studios`, `disney-pixar`, `a24-studio`, `tvb-series` with `0` leaked false positives, `0` cross-row duplicates across `15` loaded rows (`228` cards), and `0` console errors.

### 2026-12-16 — v2.4b Cross-Row Home Deduplication & Brand Logo Full Reload (Local Test)
- **Files Touched**:
  - `src/lib/homeDiscovery.ts`, `tests/v18-home-rows.test.ts`: Added `HOME_ROW_VISIBLE_LIMIT`, `getMovieDedupKeys`, and `allocateUniqueHomeRows` (Pass 1 curated collections -> Pass 2 `topTrending` -> Pass 3 catalog rows, deduping by `canonicalKey`, `imdbId`, `sourceId:slug`, normalized `originName+year`, and `name+year`); refined `top-imdb`/`oscar-winners` keywords; excluded 4 edge Oscar matches (*The Godfather Part III*, *The Faculty*, *Demetrius*, *Parasite In Love*); added unit tests.
  - `src/app/page.tsx`, `src/components/NetflixMovieRow.tsx`, `src/components/TopTrendingRail.tsx`: Wired `allocateUniqueHomeRows(sectionsData, siteSettings.homeRowSort)`, multi-page catalog pool enrichment (`minCatalogPool = 30`/`22`) via `dedupeMoviesByKey`, and `data-home-row` / `data-movie-key` test hooks.
  - `src/components/Navbar.tsx`: Replaced Next.js soft `<Link href="/">` on the `PhimGộp` brand logo with `<a href="/" data-brand-logo="true" onClick={handleLogoClick}>` calling `window.location.reload()` when already at `/` (without search/hash) or `window.location.assign('/')` from subpages.
- **Why / Root Cause**: Single-load Home rows could repeat identical movies across curated/trending/catalog sections, and Next.js `<Link href="/">` performs a client transition (no-op when already on `/`) instead of reloading the page.
- **Verification**: `npm test` (`50/50` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (`0` console errors; 18 loaded rows / 257 cards had `0` duplicate `data-movie-key` or title+year pairs; clicking `[data-brand-logo="true"]` triggered full `GET http://localhost:3000/` document reload from both scrolled `/` and `/library`).

### 2026-12-16 — v2.4 Admin Home Row Sort, Top IMDb Row & Oscar Winners Row (Local Test)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/server/db.ts`, `src/app/api/settings/route.ts`: Added `HomeRowSortMode` (`'random' | 'imdb' | 'year' | 'name'`), `SiteSettings`, `DEFAULT_SITE_SETTINGS`, `sanitizeSiteSettings`, `getSiteSettings`, `saveSiteSettings`, and public `GET` / admin-only `PUT /api/settings`.
  - `src/lib/homeDiscovery.ts`, `tests/v18-home-rows.test.ts`: Added `top-imdb` and `oscar-winners` to `HOME_SECTIONS` (17 rows total), `getMovieEffectiveScore`, `sortHomeRowMovies`, `isOscarWinnerMovie` (including exclusion patterns for documentaries/knockoffs and `2000`/`1997` year guards for `Gladiator`/`Titanic`), and unit tests.
  - `src/components/{StoreProvider,AdminUsersDrawer,Navbar,NetflixMovieRow}.tsx`, `src/app/page.tsx`: Wired global `siteSettings` + `updateSiteSettings`, Admin `Cài đặt trang chủ` tab with 4 sort mode options, gold `TOP IMDb`/`OSCAR` row badges and quick-jump pills, and dynamic row sorting badge (`[data-home-sort-badge]`).
- **Why / Root Cause**: User requested Admin-selectable global row sorting (`imdb`, `year`, `name`, plus `random` default) alongside dedicated `Top điểm cao nhất IMDb` and `Phim đoạt giải Oscar` Home rows; tightened Oscar heuristics after initial live E2E flagged 5 non-Oscar documentaries/homonyms.
- **Verification**: `npm test` (`49/49` pass), `npm run build` (exit 0), and live E2E on `http://localhost:3000` (`0` console errors across sort mode switches, `top-imdb` 16 cards >= 8.0 IMDb, and `oscar-winners` 16 cards with 0 flagged documentaries/1992/2021 homonyms).

### 2026-12-16 — v2.3b AuthModal Enter Field-Stepping & Direct Password Submit (Local Test)
- **Files Touched**:
  - `src/components/AuthModal.tsx`: Added auto-focus on `usernameInputRef`, mobile `enterKeyHint` (`next` / `next` / `done` or `go`), explicit Vietnamese `submitForm()` validation (`noValidate` + `onSubmit={(e) => e.preventDefault()}` + `<button type="button">` to prevent Chromium implicit `<form>` submission), and `onKeyDown` handlers deferring `.focus()` via `requestAnimationFrame` on `username` and `displayName` while calling `submitForm()` directly on `password` Enter.
- **Why / Root Cause**: Moving `.focus()` synchronously inside `keydown` or keeping implicit `<form>` submit allowed the trailing `keypress`/validation of the same `Enter` keystroke to fire on the next field, skipping optional `displayName` and showing premature validation errors.
- **Verification**:
  - `npm test`: `47/47` passed; `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - Register (`enter_ok_3` / `Enter Ok 3` / `matkhau123`): `username -> Enter` focused `nickname` (`0` errors, `0` requests); `displayName -> Enter` focused `new-password` (`0` errors, `0` requests); `password -> Enter` submitted `POST /api/auth/register` HTTP `201` with `[data-pending-approval-notice="true"]` and preserved display name in `AdminUsersDrawer`.
    - Login (`admin` / `@dm1n`): `username -> Enter` focused `current-password` (`0` errors, `0` requests); `password -> Enter` submitted HTTP `200` and redirected cleanly to `/` (`0` console errors); cleaned `.data/phimgop-db.json` afterwards.

### 2026-12-16 — v2.3 Admin Account Management, Approval Workflow & Login-Required Playback (Local Test)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/server/db.ts`, `src/lib/server/auth.ts`: Added `UserAccountStatus` (`'pending' | 'approved'`), `AdminUserListItem`, `kvDelete`, `ADMIN_OVERRIDE_KEY`, `getEffectiveAdminProfile`, `verifyAdminLoginAsync`, `isReservedAdminUsernameAsync`, `getEffectiveUserStatus`, `canUserAccessPlayback`, and revoked token-claim fallback in `getSessionUserFromRequest`.
  - `src/app/api/auth/{register,login}/route.ts`, `src/app/api/admin/{users,profile}/route.ts`: Public registration creates `status: 'pending'` without setting cookie (`201`); login rejects unapproved users with `403`; added Admin-only CRUD API (`/api/admin/users` `GET/POST/PATCH/DELETE` approving, creating approved users, editing username/displayName/password keeping user `id` data intact) and `/api/admin/profile` `PATCH` updating Admin username/displayName/password with fresh cookie re-issuance.
  - `src/app/api/{movie,resolve-stream,proxy/hls,proxy/segment,proxy/subtitle}/route.ts`, `src/components/{HeroBanner,QuickViewModal}.tsx`, `src/app/{page,watch/[source]/[slug]/page}.tsx`: Enforced `canUserAccessPlayback` (`401`) across all playback APIs (allowing `previewOnly: true` metadata/YouTube trailer only with `matches: []`), added `[data-watch-auth-gate]` lock screen on `/watch/...`, and switched QuickView guest CTA to `Đăng nhập để xem`.
  - `src/components/{AdminUsersDrawer,StoreProvider,AuthModal,Navbar}.tsx`, `src/app/layout.tsx`, `tests/v22-auth-rbac.test.ts`: Built slide-over `AdminUsersDrawer` (`Tài khoản người dùng` + `Tài khoản Admin`), added pending badge + `Quản lý tài khoản` menu item in Admin Navbar, added `[data-pending-approval-notice]` in `AuthModal`, and added approval/playback unit tests (`47` total tests).
- **Why / Root Cause**: User requested Admin editing of Admin username/displayName/password, Admin creation of regular users, mandatory Admin approval for public signups before logging in or watching movies, and strict blocking of movie playback for unauthenticated visitors. Left uncommitted locally for testing on `http://localhost:3000`.
- **Verification**:
  - `npm test`: `47/47` passed; `npm run build`: exited `0`.
  - Live Browser & API verification on `http://localhost:3000`:
    - Guest: QuickView shows `Đăng nhập để xem`, `/watch/...` renders `[data-watch-auth-gate="true"]` (`0` `<video>`/`<iframe>`), `POST /api/movie` (`401`), `POST /api/resolve-stream` (`401`), `GET /api/proxy/hls` (`401`).
    - Pending registration (`nguoidung1`): `POST /api/auth/register` HTTP `201` + `[data-pending-approval-notice]`, login attempt returns HTTP `403`.
    - Admin (`admin/@dm1n`): approved `nguoidung1` -> edited to `@nguoidung_moi` / `Ten Da Sua` / `matkhaumoi1` -> created `duoccap1` (`Đã duyệt`) -> edited Admin display name to `Chu Rap` (Navbar updated immediately) -> old `nguoidung1` login rejected `401` -> both `nguoidung_moi` and `duoccap1` logged in and played movies (`<video>` count `1`, `0` real source names leaked, `0` console errors); cleaned `.data/phimgop-db.json` afterwards.

### 2026-12-16 — v2.2d Reject Uppercase Usernames on Registration
- **Files Touched**:
  - `src/lib/server/auth.ts`, `src/app/api/auth/register/route.ts`: Added `validateRegistrationUsername` checking `/[A-Z]/` before `isValidUsername` so `/api/auth/register` strictly returns HTTP `400` (`Tên đăng nhập không được chứa chữ in hoa...`) instead of silently lowercasing uppercase input; kept `normalizeUsername` in `login/route.ts`.
  - `src/components/AuthModal.tsx`: Added client-side uppercase validation when `mode === 'register'` plus `autoCapitalize="none"`, `autoCorrect="off"`, and `spellCheck={false}` on the username input.
  - `tests/v22-auth-rbac.test.ts`: Added unit tests verifying `validateRegistrationUsername` rejects uppercase usernames and invalid characters while accepting trimmed lowercase usernames (`46` total tests).
- **Why / Root Cause**: `/api/auth/register` previously called `normalizeUsername()` (which ran `.toLowerCase()`) before `isValidUsername()`, silently converting uppercase usernames to lowercase instead of rejecting them as promised by the UI hint (`chữ thường, số, . _ -`).
- **Verification**:
  - `npm test`: `46/46` passed; `npm run build`: exited `0`; live `POST https://coca2k27.vercel.app/api/auth/register` verified after push/deploy.

### 2026-12-16 — v2.2c Redirect & Full Reload Straight to Home (`/`) on Auth Changes (Local Test)
- **Files Touched**:
  - `src/components/StoreProvider.tsx`: Added `reloadToHome()` (`window.location.reload()` when already on clean `/`, `window.location.assign('/')` from any other route or query) and called it at the end of `login`, `register`, and `logout`.
- **Why / Root Cause**: User requested that logging in or logging out reloads and lands directly on the home page (`/`). Left uncommitted locally for testing.
- **Verification**:
  - `npm test`: `45/45` passed; `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - Registered `khach_home_2` from `/library` -> full document load to `http://localhost:3000/`; logged out from `/library` -> full document load to `/`.
    - Logged in `admin` / `@dm1n` from `/browse/phim-bo` -> full document load to `/` (`Admin ADMIN` + `Nguồn 3/4`); logged out from `/search?q=conan` -> full document load to `/` (`0` console errors); cleaned `.data/phimgop-db.json`.

### 2026-12-16 — v2.2b Full Page Reload & Clean State Reset on Login/Logout (Local Test)
- **Files Touched**:
  - `src/components/StoreProvider.tsx`: Added `latestDataRef` + immediate pre-logout `PUT /api/user/data` flush (and immediate guest-merge `PUT` on login if local items exist), cleared personal React state and `localStorage` (`history`, `favorites`, `watchedMap`, `playlists`, `skipConfig`, `sources`) on logout, and triggered `window.location.reload()` on every `login`, `register`, and `logout`.
- **Why / Root Cause**: User requested automatic full-page reload on regular/admin login & logout; flushing before logout prevents losing actions made within the 600ms auto-sync debounce, and clearing local personal state on logout guarantees accounts never leak history/favorites into guest or another account. Left uncommitted locally for testing.
- **Verification**:
  - `npm test`: `45/45` passed; `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - Verified real full-page HTML `200` reloads after register (`khach_reload`), instant-favorite + logout, re-login (`khach_reload` -> restored `Yêu thích (1)` cleanly), Admin login (`admin/@dm1n` -> `Admin ADMIN` + `Nguồn 3/4`), and final logout (`0` favorites, `0` console errors); cleaned `.data/phimgop-db.json` afterwards.

### 2026-12-16 — v2.2 Accounts, History Sync & Sole Env-Configured Admin RBAC (Local Test)
- **Files Touched**:
  - `.gitignore`, `.env.local` (local-only, gitignored), `README.md`: Ignored `.data/` & `.env.local`; stored sole owner Admin credentials (`ADMIN_USERNAME=admin`, `ADMIN_PASSWORD="@dm1n"`, `ADMIN_DISPLAY_NAME=Admin`, random `AUTH_SECRET`) locally and documented Vercel Upstash Redis + env setup.
  - `src/lib/types.ts`, `src/lib/server/db.ts`, `src/lib/server/auth.ts`, `src/lib/server/publicSanitize.ts`: Implemented dual storage (Upstash/Vercel KV REST + atomic `.data/phimgop-db.json` + `/tmp` fallback), `scryptSync` + `HttpOnly` HMAC-SHA256 sessions, locked `determineNewUserRole`/`toPublicUser` strictly to `'user'`, added `verifyAdminLogin`/`isReservedAdminUsername` (`ADMIN_OWNER_ID = 'usr_admin_owner'`), and added `Server 1/2/3` public sanitization.
  - `src/app/api/auth/{register,login,logout,me}/route.ts`, `src/app/api/user/data/route.ts`, `src/app/api/sources/{global,health}/route.ts`, `src/app/api/{catalog,search,movie}/route.ts`: Implemented auth & cloud sync endpoints, enforced `403` on Admin source APIs for non-admins, blocked registering `admin` (`409`), and stripped source metadata server-side for guests/users.
  - `src/components/{StoreProvider,AuthModal,Navbar,SourcesDrawer,MovieCard,TopTrendingRail,HeroBanner,HoverTrailerOverlay,QuickViewModal}.tsx`, `src/app/{layout,page,search/page,browse/[category]/page,library/page,watch/[source]/[slug]/page}.tsx`: Added login/register modal (`minLength=1` on login), debounced cloud sync, Admin-only source UI, compact single-line Admin Navbar (`<= 1248px` at `1280x800` & `<= 1000px` at `1024x768`), and live `/watch` refetch on `isAdmin` change.
  - `tests/v22-auth-rbac.test.ts`: Added tests for password hashing, HMAC sessions, locked `'user'` registration, reserved `admin` username rejection, env-only Admin login (plain & hashed), and public source sanitization (`45` total tests).
- **Why / Root Cause**: User requested login/registration to sync watch history across devices while hiding and restricting movie source visibility/editing exclusively to the owner's sole Admin account (never via public registration). Left uncommitted locally for testing.
- **Verification**:
  - `npm test`: `45/45` passed; `npm run build`: exited `0`; `git status --short` confirmed `.env.local` & `.data/` untracked/ignored.
  - Live Browser E2E on `http://localhost:3000`:
    - Public registration (`khach1`) received regular `user` role (`0` `ADMIN` badge, `0` `Nguồn` button, `/api/sources/global` -> `403`, `0` source names on Home); registering `admin` rejected HTTP `409`.
    - Owner login `admin` / `@dm1n` succeeded (`ADMIN` + `Nguồn 3/4` visible, Navbar `right=1248 <= 1272` at `1280x800` & `1000 <= 1016` at `1024x768`, `SourcesDrawer` lists all 4 sources).
    - Live `/watch/...` logout->login toggled `KKPhim`/`Phim4K`/`NguonC` <-> `Server 1`/`Server 2`/`Server 3` automatically without page reload (`0` console errors); test `.data/phimgop-db.json` cleaned afterwards.

### 2026-12-15 — v2.1c Single Clear `X` & Single Unified Desktop Search Input
- **Files Touched**:
  - `src/app/globals.css`: Added CSS rule hiding native browser `input[type="search"]::-webkit-search-cancel-button` (and decoration/results buttons) so only our single custom `<X />` button renders.
  - `src/app/search/page.tsx`, `src/components/Navbar.tsx`: Made the `/search` page form mobile-only (`sm:hidden`) while keeping the single fixed Navbar search box synced with `/search?q=...` (debounced live URL updates, single `X` clear, and `phimgop:search-sync` event when clicking suggestion chips on `/search`), skipping redundant Navbar API fetches on `/search`.
- **Why / Root Cause**: Chrome/Edge rendered a built-in search cancel `×` next to our custom Lucide `<X />`, and pressing Enter navigated to `/search` which displayed a second search `<form>` below the Navbar's input.
- **Verification**:
  - `npm test`: `41/41` passed; `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000` (`1280x800`): Visual & DOM checks confirmed only `1` clear `×` icon inside the input; pressing Enter to `/search?q=avengers` showed only `1` visible search `<input>` (`mainVisibleInputCount: 0`); typing `"conan"` live-updated `/search` (`41` cards); clicking chip synced Navbar input; clicking single `X` cleared cleanly (`0` console errors).

### 2026-12-15 — v2.1b Fixed-Width Desktop Search Bar (Zero Layout Shift)
- **Files Touched**:
  - `src/components/Navbar.tsx`: Replaced the desktop expanding toggle (`w-10` -> `w-80`) with a fixed-width search box (`w-44 md:w-56 lg:w-44 xl:w-56 2xl:w-64 shrink-0`, `[data-netflix-search-box]`), `whitespace-nowrap` compact nav links, and responsive `Noel`/`Nguồn` labels so clicking or typing causes 0px width/position shift and never clips past `1024px` or `1280px`.
- **Why / Root Cause**: Expanding the search input on focus shifted surrounding navbar items (`Trang chủ`..`Thư viện` and `Noel`/`Nguồn phim`), and wider widths overflowed the right edge at `1024px` and `1280px`.
- **Verification**:
  - `npm test`: `41/41` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - `1280x800`: `deltaWidth: 0` across `Trang chủ`, `Thư viện`, `[data-netflix-search-box]`, `Noel`, `Nguồn 3/4`; rightmost button ends at `1248px <= 1272px` (`0` clip); live `"avengers"` overlay opens with `24` cards and `Escape` closes cleanly (`0` console errors).
    - `1024x768`: Single-line header (`height <= 40px`), `deltaX: 0` / `deltaWidth: 0` on click/focus, `Nguồn 3/4` ends at `1000px <= 1016px` (`0` console errors).

### 2026-12-15 — v2.1 Netflix Desktop Expanding Search & Live Poster Grid (Local Test)
- **Files Touched**:
  - `src/lib/searchSuggestions.ts`, `tests/v21-netflix-search.test.ts`: Added `POPULAR_SEARCH_CHIPS` and `buildRelatedSearchChips` (strips subtitles/season tags, deduplicates case-insensitively, skips exact query, falls back to popular chips).
  - `src/components/Navbar.tsx`: Replaced permanent desktop search input with Netflix-style top-right magnifying glass toggle (`[data-netflix-search-trigger]`) expanding into an obsidian glass input + popular chips popover (`<2` chars) and full-canvas live poster grid overlay (`[data-netflix-search-overlay]`, up to `24` cards, `"Khám phá các nội dung liên quan đến:"` chips, source filter tabs, skeleton grid, and QuickView-safe `onClickOutside`/`Escape` + sibling placement outside `backdrop-blur-xl` header); kept `< sm` mobile search untouched.
  - `src/app/search/page.tsx`: Upgraded `/search` with debounced live search, Netflix related chips bar (`[data-search-page-chips]`), 12-card poster skeleton grid, and matching multi-column wall.
- **Why / Root Cause**: User requested Netflix-style desktop search bar + poster wall results; initial build caught a CSS `backdrop-blur-xl` containing-block bug trapping `position: fixed` inside `<header>` and a `mousedown` outside-click bug dismissing the overlay when closing `QuickViewModal` — both fixed cleanly. Uncommitted locally for user testing.
- **Verification**:
  - `npm test`: `41/41` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - Desktop (`1280x800`): Trigger collapsed at rest -> clicked to expand -> typing `"avengers"` opened full-canvas `1280x736` poster overlay (`24` cards, `12` IMDb badges, `8` related chips, source pills `KKPhim (15)` / `Phim4K (11)` / `NguonC (10)`); QuickView opened on top and closing QuickView kept the search overlay visible behind it; clicking `"Ultimate Avengers 2"` chip updated to `24` cards; `Escape` closed cleanly (`0` console errors). `/search?q=ghibli` verified cleanly.
    - Mobile (`390x844`): `0` horizontal overflow, 5-tab bottom nav visible, expandable `16px` mobile search (`"conan"`) returned `6` dropdown items cleanly (`0` console errors).

### 2026-12-15 — v2.0 IMDb/TMDB Ratings & Mobile Web Browser Optimization (Local Test)
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/ratings.ts`, `src/lib/sources/adapters/ophimAdapter.ts`, `src/lib/sources/adapters/vsmovAdapter.ts`, `src/lib/sources/adapters/nguoncAdapter.ts`, `src/lib/sources/aggregator.ts`, `tests/v20-ratings.test.ts`: Extracted `imdbId`, `imdbScore`, `imdbVotes`, and `tmdbScore` across KKPhim, Phim4K (VSMov), and NguonC catalog/search/detail endpoints and merged missing scores/IDs across duplicate sources.
  - `src/components/ImdbBadge.tsx`, `src/components/MovieCard.tsx`, `src/components/TopTrendingRail.tsx`, `src/components/HeroBanner.tsx`, `src/components/HoverTrailerOverlay.tsx`, `src/components/QuickViewModal.tsx`, `src/app/watch/[source]/[slug]/page.tsx`: Added iconic `#F5C518` `IMDb` rating badge (with compact vote count + clickable `imdb.com` link on Hero/Overlay/QuickView/Watch and `TMDB` fallback star badge).
  - `src/app/layout.tsx`, `src/app/globals.css`, `src/components/MobileBottomNav.tsx`, `src/components/Navbar.tsx`, `src/components/NetflixMovieRow.tsx`, `src/app/page.tsx`: Optimized mobile browsers (`viewportFit: 'cover'`, `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation`, fixed 5-tab `MobileBottomNav`, decluttered mobile Navbar with expandable `16px` search bar preventing iOS Safari zoom, mobile bottom-sheet `QuickViewModal`, `138px` 2.5-card peek mobile Netflix cards, mobile-visible QuickView icons, and `(hover: hover) and (pointer: fine)` guard so touch taps never trigger desktop 5s hover trailer takeover).
- **Why / Root Cause**: Upstream APIs already included `imdb` & `tmdb` fields that weren't parsed yet, and mobile browsers needed thumb-first bottom navigation, `16px` search inputs to block iOS auto-zoom, compact card peek sizing, and touch-safe hover handling. Uncommitted locally for user testing.
- **Verification**:
  - `npm test`: `40/40` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - Desktop (`1280x800`): `26` `[data-imdb-badge="true"]` badges on initial Home (`IMDb 8.4`, `IMDb 8.2`, `★ 7.5`, etc.); QuickView & Watch for *Avengers: Endgame* displayed `IMDb 8.4 (1.4M)` linking to `https://www.imdb.com/title/tt4154796/` with `0` console errors.
    - Mobile (`390x844`): `0` horizontal page overflow (`width: 382px <= 390px`), visible 5-tab `[data-mobile-bottom-nav="true"]`, expandable `16px` mobile search (`"naruto"` returned 6 quick results), QuickView bottom sheet (`max-h-[90dvh] rounded-t-2xl`), `0` console errors.

### 2026-12-15 — v1.9 Curated Marvel Studios (Avengers Guaranteed) & Studio Ghibli Row (Local Test)
- **Files Touched**:
  - `src/lib/homeDiscovery.ts`, `tests/v18-home-rows.test.ts`: Expanded `HOME_SECTIONS` to 15 rows by adding `studio-ghibli` (`Thế giới Studio Ghibli`, blue `GHIBLI` badge, `eager: true`, 8 anchor + 4 random Ghibli keywords); added `normalizeCollectionText`, `isAvengersMovie`, `isMarvelStudioMovie`, `isStudioGhibliMovie`, `buildSearchKeywordsForSection`, and `curateCollectionMovies` so Avengers movies are guaranteed at the front of `marvel-studios` and false-positive matches (`Maisel`, `Thorns`, `Doctor Stranger`, `Toxic Avenger`, `Avengers of Justice`, `My Little Pony`, `Waikiki`, `Shinchan`, Toei `Mononoke the Movie`, `Japanese Movie`) are stripped.
  - `src/components/NetflixMovieRow.tsx`, `src/app/page.tsx`: Added `badgeTone` styling (`marvel` crimson vs `ghibli` sky-blue), chunked search fetching (6 keywords per batch) with `curateCollectionMovies` ordering preserved, and updated TopTrending inputs to include `studio-ghibli`.
- **Why / Root Cause**: Plain keyword search on `'marvel'` returned unrelated substring hits (`The Marvelous Mrs. Maisel`, `War Of Thorns`, `Toxic Avenger`) without guaranteeing `'avengers'`, and Studio Ghibli classics needed a dedicated curated row free of false-positive titles (`My Little Pony`, `Welcome to Waikiki`, Toei `Mononoke`). Uncommitted locally for user testing.
- **Verification**:
  - `npm test`: `37/37` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - `marvel-studios`: `16` cards led at `#1`–`#5` by Avengers films (*Ultimate Avengers 2*, *Avengers: Endgame Encore*, *Secret Wars*, *Kang Dynasty*, *Age of Ultron*, *Doctor Doom vs. Avengers*, *The Avengers*, *The Marvels*, *SHIELD*, *Daredevil*, *Luke Cage*, *Ironheart*), zero `Toxic Avenger` / `Avengers of Justice` / `Maisel` / `Thorns` / `Doctor Stranger`.
    - `studio-ghibli`: `13` 100% authentic Ghibli animated films (*Only Yesterday*, *Howl's Moving Castle*, *From Up On Poppy Hill*, *Castle In The Sky*, *Kiki's Delivery Service*, *Pom Poko*, *Princess Mononoke*, *Grave Of The Fireflies*, *My Neighbor Totoro*, *When Marnie Was There*, *Ponyo*, *Spirited Away*), zero non-Ghibli or live-action leaks, `0` console errors.

### 2026-12-15 — v1.8 Netflix-Style 14-Row Home Hub (Local Test)
- **Files Touched**:
  - `src/lib/homeDiscovery.ts`, `tests/v18-home-rows.test.ts`: Defined `HOME_SECTIONS` (14 themed Netflix rows including `marvel-studios`, `han-quoc`, `hanh-dong`, `kinh-di`, `viet-nam`, `phim-bo`, `phim-le`, `vien-tuong`, `au-my`, `co-trang`, `tinh-cam`, `hai-huoc`, `hoat-hinh`), `dedupeMoviesByKey`, and `pickSearchKeywordsForRow`.
  - `src/components/NetflixMovieRow.tsx`: Created horizontal scrollable carousel row (`16` cards max, desktop `<`/`>` scroll arrows, crimson `MARVEL` badge support, skeleton loading, `IntersectionObserver` lazy trigger with `450px` rootMargin, and 5s hover trailer callback forwarding).
  - `src/app/page.tsx`: Added horizontal quick-jump category pills bar (`[data-home-quick-pills]`), eager loading for top 4 rows + lazy IntersectionObserver/pill-click loading for remaining 10 rows with `generationRef` stale-fetch guard and random per-row shuffling.
- **Why / Root Cause**: Transformed Home from 4 static grids into a rich 14-row Netflix browsing hub with instant quick-jump navigation and Marvel Studios spotlight while avoiding initial API request storms. Uncommitted locally for user testing.
- **Verification**:
  - `npm test`: `35/35` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`: All 14 quick-jump pills rendered; 4 eager rows loaded `16` cards each (`marvel-studios` showed crimson `MARVEL` badge + *Người Sắt*, *Jessica Jones*, *SHIELD*, *Biệt Đội Marvel*); clicking `Kinh dị` / `Việt Nam` pills and scrolling to `Anime` dynamically populated `12/14` rows (`16` cards each); 5.7s hover on *Người Sắt* in `marvel-studios` hid all other rows and opened `[data-hover-trailer-stage="true"]`, `Escape` restored cleanly with `0` console errors.

### 2026-12-15 — v1.7 Random Home Discovery & Netflix 5s Hover Cinema Trailer (Local Test)
- **Files Touched**:
  - `src/lib/homeDiscovery.ts`, `tests/v17-home-discovery.test.ts`: Added `HOVER_TRAILER_DELAY_MS` (`5000`), `HOVER_PREFETCH_DELAY_MS` (`1200`), non-mutating `shuffleMovies`, and clamped `pickRandomCatalogPage`.
  - `src/app/globals.css`, `src/components/HoverTrailerOverlay.tsx`, `src/components/MovieCard.tsx`, `src/components/TopTrendingRail.tsx`, `src/components/HeroBanner.tsx`: Added 5s gold hover countdown bar (`"Giữ 5s xem trailer..."`), full-viewport Netflix trailer spotlight (`HoverTrailerOverlay` with `postMessage` `Bật tiếng`/`Tắt tiếng`, `Quay lại (Esc)`, genre/watch/favorite/QuickView buttons, and clean Ken Burns fallback backdrop + YouTube search link when no trailer URL exists), and Hero idle trailer `paused` prop.
  - `src/app/page.tsx`: Randomized Home catalog page (`1..4` with page-`1` fallback if `<6` items) + shuffled section cards on load and on `"Đổi phim ngẫu nhiên"` click; wired 1.2s hover detail prefetch and 5s full-screen takeover (`data-home-catalog-hidden="true"` hiding all other movies smoothly).
- **Why / Root Cause**: Let Home surface fresh random discoveries each visit/shuffle and reproduce Netflix's focused hover preview where holding a poster for 5 seconds dims/hides the rest of the catalog to play that movie's trailer full-screen. Left uncommitted locally per user's `"thử nghiệm local trước"` request.
- **Verification**:
  - `npm test`: `32/32` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`:
    - Randomize: Initial 6 `"Mới cập nhật đa nguồn"` cards replaced completely after clicking `"Đổi phim ngẫu nhiên"` (`0` console errors).
    - Hover `<5s`: Holding 1.5s showed `"Giữ 5s xem trailer..."`; moving mouse away before 5s cleared countdown without opening trailer stage.
    - Hover `>5s` (YouTube trailer — `"Ấn Ký Ác Quỷ"`): After 5.7s, `[data-home-catalog-hidden="true"]` hid all other movies and opened `[data-hover-trailer-stage="true"]` playing `youtube-nocookie.com/embed/fB4EfJcItPE...`; `Bật tiếng` -> `Tắt tiếng` kept iframe `src` unchanged; `Escape` closed cleanly back to `[data-home-catalog-hidden="false"]`.
    - Hover `>5s` (no-trailer fallback — `"Tín Hiệu (Phần 2)"`): Showed Ken Burns backdrop + `"Phim chưa có trailer YouTube"` + YouTube search link, closed cleanly via `"Quay lại (Esc)"` with `0` console errors.

### 2026-12-15 — v1.6 Christmas Cinema Theme & `coca2k7.vercel.app` Deploy Setup
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/sources/defaults.ts`, `src/lib/christmas.ts`: Added `PlayerPrefs.christmasTheme` (default `true`), deterministic `generateSnowflakes(28)` (no hydration mismatch), `shouldShowSnowfall`, and `CHRISTMAS_BULB_COLORS`.
  - `src/app/globals.css`, `src/components/ChristmasDecor.tsx`, `src/components/Navbar.tsx`, `src/components/HeroBanner.tsx`, `src/app/layout.tsx`: Added non-blocking (`pointer-events-none`) snowfall + subtle warm holiday ambient glow, SVG Santa hat on brand logo, twinkling fairy-lights strand under header (dimmed on `/watch/`), Hero festive badge, `Noel` ON/OFF toggle persisted in `localStorage`, and `prefers-reduced-motion` support.
  - `package.json`, `vercel.json`, `README.md`, `src/app/layout.tsx`: Set package name `coca2k7`, `metadataBase` + OpenGraph URL `https://coca2k7.vercel.app`, Singapore region (`sin1`) + 30s API timeout config, deploy guide, and initialized local Git repo on branch `main`.
  - `tests/v16-christmas.test.ts`: Added unit tests for `christmasTheme` backup round-trip, deterministic snowflake generator, and `/watch/` route exclusion (`30` total tests).
- **Why / Root Cause**: Added seasonal Christmas atmosphere harmonized with PhimGộp's dark-cinema palette without obstructing video playback, and prepared project metadata + Git/Vercel configuration for `https://coca2k7.vercel.app` (which currently returns `404 DEPLOYMENT_NOT_FOUND`).
- **Verification**:
  - `npm test`: `30/30` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`: Verified Home (`hat: 1`, `lights: 1`, `badge: 1`, `snow: 1` with `28` `.christmas-snowflake` items, `aria-pressed="true"`, 0 console errors), `Noel` toggle OFF/reload persistence (`0` decorations persisted in `localStorage`) + toggle ON restore, and `/watch/kkphim/minerva-academy` hiding snowfall (`snow: 0`, dimmed `opacity-50` fairy lights, 0 console errors).

### 2026-12-15 — v1.5 Netflix-Style Idle Auto-Playing Random Hero Trailer
- **Files Touched**:
  - `src/lib/youtube.ts`, `src/lib/types.ts`, `src/lib/sources/defaults.ts`: Added `extractYouTubeVideoId`, `buildYouTubeHeroPreviewUrl` (`autoplay=1&mute=1&controls=0&enablejsapi=1&loop=1`), `pickRandomTrailerCandidate`, and `PlayerPrefs.autoPlayHeroTrailer` (default `true`).
  - `src/components/HeroBanner.tsx`: Added staggered background prefetch of top 8 featured movies, 6-second inactivity detector (`mousemove`/`keydown`/`wheel`/`touchstart`/`pointerdown`), full-bleed background YouTube preview iframe layer under cinema scrims, 45-second random trailer cycling, scroll/tab-hide/overlay auto-stop, and pill controls (`Đang phát trailer tự động`, `Bật tiếng`/`Tắt tiếng` via YouTube `postMessage`, `Trailer khác`, `Dừng`, `Tự phát trailer: Bật/Tắt`).
  - `tests/v15-hero-trailer.test.ts`: Added unit tests for `buildYouTubeHeroPreviewUrl` and `pickRandomTrailerCandidate` (27 total tests).
- **Why / Root Cause**: Added a Netflix-like idle home experience where standing idle on the Home hero automatically cycles full-bleed random movie trailers muted with instant unmute/skip controls.
- **Verification**:
  - `npm test`: `27/27` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000/`: Idle trigger automatically mounted `youtube-nocookie.com/embed/...autoplay=1&mute=1&controls=0...` (`Đi Tìm Wanda`) with 0 console errors; `Bật tiếng` -> `Tắt tiếng` kept iframe `src` unchanged (no reload); `Trailer khác` switched cleanly to `Thám Tử Lừng Danh Conan: Nàng Dâu Halloween`; `Dừng` unmounted iframe cleanly back to static backdrop.

### 2026-12-15 — v1.4 Fix HLS Pause Bug, Direct Phim4K HLS + VTT Subtitles & Embed UX
- **Files Touched**:
  - `src/lib/tsStrip.ts`, `src/lib/streamResolver.ts`, `src/app/api/resolve-stream/route.ts`, `src/app/api/proxy/subtitle/route.ts`, `src/app/api/proxy/hls/route.ts`, `src/app/api/proxy/segment/route.ts`: Implemented VSMov `streamvsmov` `.m3u8` + `.vtt` extraction and automatic 498-byte disguised PNG header stripping (`0x47` MPEG-TS sync detection) with `Referer` forwarding.
  - `src/lib/sources/defaults.ts`, `src/lib/storage.ts`: Enabled `phim4k.supportsHls = true` and auto-upgraded existing `localStorage` configs.
  - `src/components/VideoPlayer.tsx`, `src/app/watch/[source]/[slug]/page.tsx`: Replaced `setCarryTimestamp` inside `handleProgress` with `liveTimeRef` and removed `initialTime`/volume/rate from the HLS `useEffect` deps (fixing pause flicker/auto-replay); added `resolvingStream` guard + auto-attach for Phim4K `.m3u8` + `.vtt` subtitles; replaced missing/single quality dropdown with clean badge; added `Tập trước`, `Tập tiếp`, `Đã xem`, `Tắt đèn`, `Toàn màn hình` + 1-click HLS switch banner in Embed mode.
  - `tests/v14-fixes.test.ts`: Added unit tests for `stripDisguisedTsHeader` and `parseVsmovEmbedHtml` (25 total tests).
- **Why / Root Cause**: Pausing HLS re-triggered `hls.js` setup because `onProgress` updated `carryTimestamp` (`initialTime` prop); VSMov embed can be cleanly resolved server-side to `.m3u8` + `.vtt` once fake PNG prefixes are stripped from `.png`-disguised MPEG-TS segments; Embed toolbar previously hid shared container controls.
- **Verification**:
  - `npm test`: `25/25` passed.
  - `npm run build`: exited `0`.
  - Live API & Browser E2E on `http://localhost:3000`:
    - Fix 1 (`naruto` KKPhim HLS): Played to `02:34`, paused and waited 5.2s -> stayed paused at `2:34 / 22:55` with identical `blob:` URL, 0 console errors.
    - Fix 2 & 3 (`tu-da-quy` Phim4K): Auto-resolved to HLS (`blob:` src) on Ep 1 & Ep 2 without toggling `Proxy phát`, attached `Phim4K · vie` `<track>`, stripped 498-byte PNG segment headers (`startsWith0x47: true`), showed full HLS toolbar & static `816p` badge, 0 console errors.
    - Fix 4 (`tu-da-quy` NguonC Embed): Showed `Đang chặn popup iframe`, `Tập trước`, `Tập tiếp`, `Đánh dấu xem`, `Tắt đèn`, `Toàn màn hình`, plus 1-click HLS switch button.

### 2026-12-15 — v1.3 Watched Episodes, Custom Playlists & Intro/Outro Skip
- **Files Touched**:
  - `src/lib/watchUtils.ts`, `src/lib/types.ts`, `src/lib/sources/defaults.ts`, `src/lib/storage.ts`, `src/components/StoreProvider.tsx`: Added `normalizeEpisodeWatchKey`, `shouldTriggerOutroSkip`, `WatchedEpisodesMap`, `UserPlaylist` (3 starter lists), `ShowSkipConfigMap`, and backward-compatible v1.3 JSON backup export/import.
  - `src/components/VideoPlayer.tsx`: Added `Bỏ qua Intro (+Xs)` button & `S` shortcut with Undo toast, `Intro / Outro` configuration bar (per-show Intro/Outro seconds, quick presets, auto-skip Intro toggle), 85% auto-watched trigger, and Outro auto-next countdown.
  - `src/components/PlaylistMenu.tsx`, `src/components/QuickViewModal.tsx`, `src/app/watch/[source]/[slug]/page.tsx`, `src/app/library/page.tsx`: Added reusable `PlaylistMenu` popover (mounted on Watch header with `relative z-20` and QuickView), watched episode badges/counters (`Tất cả`/`Chưa xem`, mark episode & mark up to episode), and Library `Danh sách phát` tab (create, rename, delete, remove item).
  - `tests/v13-features.test.ts`: Added 3 unit tests for `normalizeEpisodeWatchKey`, `shouldTriggerOutroSkip`, and v1.0/v1.3 backup round-tripping (23 total tests).
- **Why / Root Cause**: Added advanced personal viewing management (episode tracking, multi-list organization, Intro/Outro skipping) stored locally in `localStorage` and synced across JSON backups; added `relative z-20` on Watch header so `PlaylistMenu` stacks above sibling player container.
- **Verification**:
  - `npm test`: `23/23` passed.
  - `npm run build`: exited `0`.
  - Live Browser E2E on `http://localhost:3000`: Verified KKPhim HLS `naruto` Intro skip (`+85s` -> preset `90s` -> jumped to `01:30` with toast); verified `tu-da-quy` watched episodes (`Đánh dấu tới tập này` -> `Đã xem 3/38 tập`, `"Chưa xem"` filtered to 35 eps), `PlaylistMenu` (`Đang cày` + created `"Cổ trang 2025"`, normal non-forced clicks above `z-20` header), and `/library` `Danh sách phát` tab displaying both lists with 0 console errors.

### 2026-12-15 — v1.2 RoPhim-Style Cinema UI & Installable PWA
- **Files Touched**:
  - `src/lib/youtube.ts`, `src/lib/trending.ts`, `src/components/StoreProvider.tsx`: Added safe YouTube embed URL extractor, Top 10 trending ranking/dedup selector, global QuickView modal state, and `beforeinstallprompt` PWA install state.
  - `src/components/TrailerModal.tsx`, `src/components/HeroBanner.tsx`, `src/components/TopTrendingRail.tsx`, `src/components/QuickViewModal.tsx`, `src/components/MovieCard.tsx`, `src/app/page.tsx`: Upgraded Hero to full-bleed cinema stage with lazy `/api/movie` synopsis, clickable genre pills, `Xem trailer` modal, `Chi tiết nhanh` button, 6-poster selector; added Top 10 Trending horizontal rail (`1`–`10`) and global QuickView modal triggered from Hero/Cards/Top10.
  - `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`, `public/sw.js`, `src/app/manifest.ts`, `src/components/PwaRegister.tsx`, `src/app/layout.tsx`, `src/components/Navbar.tsx`: Added full PWA manifest, icons, safe static-only Service Worker, and `Cài app` navbar button.
  - `tests/v12-features.test.ts`: Added unit tests for `extractYouTubeEmbedUrl` and `selectTopTrending` (20 total tests).
- **Why / Root Cause**: Delivered v1.2 cinema/RoPhim visual polish and standalone installable PWA experience without breaking existing streaming/proxy flows.
- **Verification**:
  - `npm test`: `20/20` passed.
  - `npm run build`: exited `0` (including `/manifest.webmanifest`).
  - Live PWA & Browser E2E on `http://localhost:3000`: `/manifest.webmanifest` (`200`), `/sw.js` (`200`), PNG icons (`200`, valid PNG signature); Home page (`KKPhim 1279ms`, `Phim4K 1295ms`, `NguonC 144ms`, 0 console errors), upgraded Hero with synopsis/genre pills/trailer/QuickView/6-poster switcher, Top 10 rail (`1`–`10` + horizontal scroll), QuickView modal (`Phía đông vườn Địa đàng` showing `KKPhim` + `Phim4K` + cast + synopsis) open & close verified cleanly.

### 2026-12-15 — v1.1 Phim4K Source, Multi-Axis Filters, Subtitles & Batch Downloader
- **Files Touched**:
  - `src/lib/types.ts`, `src/lib/sources/defaults.ts`, `src/lib/sources/validate.ts`, `src/lib/storage.ts`, `src/components/StoreProvider.tsx`, `src/components/SourcesDrawer.tsx`: Added `vsmov-v1` adapter type, `CatalogFilters`, and built-in **Phim4K** (`https://vsmov.com/api`, priority 2).
  - `src/lib/sources/adapters/vsmovAdapter.ts`: Implemented VSMov/Phim4K catalog, search, detail, and health check adapter with `poster_url: {}` fallback and `server_name` whitespace normalization.
  - `src/lib/taxonomy.ts`, `src/lib/sources/adapters/ophimAdapter.ts`, `src/lib/sources/adapters/nguoncAdapter.ts`, `src/lib/sources/aggregator.ts`, `src/app/api/catalog/route.ts`, `src/app/browse/[category]/page.tsx`: Added multi-axis filtering (Định dạng, Thể loại, Quốc gia, Năm, Sắp xếp) across API + URL-synced Browse filter bar, plus `typeof raw !== 'string'` guard in `normalizeOphimImageUrl`.
  - `src/lib/subtitles.ts`, `src/app/globals.css`, `src/components/VideoPlayer.tsx`: Added external `.srt`/`.vtt` loader, on/off toggle, `±0.5s` sync shifter, and cue font-size selector (`Nhỏ`/`Vừa`/`Lớn`).
  - `src/components/BatchDownloadPanel.tsx`, `src/app/watch/[source]/[slug]/page.tsx`: Added collapsible sequential batch multi-episode HLS -> `.mp4` downloader with range selection, skip, stop, and retry failed.
  - `tests/subtitles.test.ts`, `tests/vsmov-filters.test.ts`, `tests/adapters.test.ts`: Added 6 new unit tests (total 18).
- **Why / Root Cause**: Upgraded v1.0 with a 3rd live Vietnamese movie source (Phim4K), full taxonomy filtering, external subtitle support, and multi-episode batch download; fixed live-discovered VSMov `poster_url: {}` runtime `trim()` crash.
- **Verification**:
  - `npm test`: `18/18` passed.
  - `npm run build`: exited `0`.
  - Live API on `http://localhost:3000`: `/api/sources/health` (`kkphim` 626ms, `phim4k` 1270ms, `nguonc` 130ms all `ok: true`), `/api/catalog` (`56` merged home items across all 3), filtered catalog (`25` items for `phim-bo` + `trung-quoc` + `co-trang` + `2025`), `/api/movie` (`tu-da-quy` matched 3 sources: `kkphim`, `phim4k`, `nguonc`).
  - Live Browser E2E on `http://localhost:3000`: Home (`3/4` sources, all 3 green: `KKPhim 594ms`, `Phim4K 854ms`, `NguonC 46ms`), Browse (`/browse/phim-bo?genre=co-trang&country=trung-quoc` -> 52 cards, all 3 green), Watch (`Tử Dạ Quy`: Phim4K `v9.streamvsmov.com` HTTP 200 embed, KKPhim HLS `blob:` playback, `"Phụ đề"` bar, and `"Tải hàng loạt nhiều tập"` range `1–3` -> `"Bắt đầu tải (3 tập)"`).

### 2026-12-15 — v1.0 Initial Multi-Source Web App (`PhimGộp`)
- **Files Touched**:
  - `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `postcss.config.mjs`, `src/types/mux.d.ts`, `.gitignore`: Scaffolded Next.js 15 + React 19 + Tailwind + TypeScript project.
  - `src/lib/types.ts`, `src/lib/cache.ts`, `src/lib/security.ts`, `src/lib/http.ts`: Core types, bounded TTL cache, SSRF URL validator, and HTTP fetch with retry.
  - `src/lib/sources/defaults.ts`, `src/lib/sources/validate.ts`, `src/lib/sources/adapters/ophimAdapter.ts`, `src/lib/sources/adapters/nguoncAdapter.ts`, `src/lib/sources/aggregator.ts`: Multi-source adapter architecture, deduplication, and cross-source episode matching.
  - `src/lib/hls.ts`, `src/lib/downloader.ts`, `src/lib/storage.ts`: HLS manifest/ad-discontinuity parser, client `.m3u8` -> `.mp4` downloader (`mux.js`), and `localStorage` + JSON backup/restore helpers.
  - `src/app/api/catalog/route.ts`, `src/app/api/search/route.ts`, `src/app/api/movie/route.ts`, `src/app/api/sources/health/route.ts`, `src/app/api/proxy/hls/route.ts`, `src/app/api/proxy/segment/route.ts`: API endpoints and CORS/HLS proxies.
  - `src/app/layout.tsx`, `src/app/globals.css`, `src/components/StoreProvider.tsx`, `src/components/Navbar.tsx`, `src/components/SourcesDrawer.tsx`, `src/components/HeroBanner.tsx`, `src/components/MovieCard.tsx`, `src/components/VideoPlayer.tsx`, `src/components/DownloadButton.tsx`, `src/app/page.tsx`, `src/app/watch/[source]/[slug]/page.tsx`, `src/app/search/page.tsx`, `src/app/browse/[category]/page.tsx`, `src/app/library/page.tsx`: Warm-obsidian cinema UI and all pages.
  - `tests/adapters.test.ts`, `tests/aggregator.test.ts`, `tests/hls-security.test.ts`, `tests/storage.test.ts`: Unit test suite.
- **Why / Root Cause**: Built a personal ad-free multi-source movie streaming web app with pluggable adapters, unified search/dedup, in-player source switching with timestamp carryover, HLS episode download, and browser-local storage/JSON backup.
- **Verification**:
  - `npm test`: `12/12` passed.
  - `npm run build`: exited `0` (TypeScript + Next.js production build clean).
  - Live API checks on `http://localhost:3000`: `/api/catalog` (`34` merged items), `/api/search?keyword=naruto&merge=1` (multi-source KKPhim+NguonC matches), `/api/movie` (KKPhim HLS + NguonC Embed), `/api/sources/health` (`kkphim` 134ms, `nguonc` 62ms, `ophim` 404), `/api/proxy/hls` + `/api/proxy/segment` (682,816 bytes with `0x47` TS sync byte), SSRF check (`400` blocked).
  - Live Browser E2E on `http://localhost:3000`: Home (54 posters, 0 console errors), Search (`naruto`, 20 merged results), Watch (`Naruto`, KKPhim HLS `blob:` playback + 50 segment requests `200`, NguonC iframe `embed11.streamc.xyz` `200` with 0 `X-Frame-Options` errors after setting `referrerPolicy="origin"`), Sources Drawer live health check, and Library (`Lịch sử xem (1)` persisted).
