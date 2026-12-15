# CHANGE NOTES — PhimGộp

## Quick-Resume Snapshot
- **Status**: v1.6 built, unit-tested, and live end-to-end verified on `http://localhost:3000` (server running on port 3000); Git initialized on `main` and Vercel config ready for `https://coca2k7.vercel.app`.
- **Tech Stack**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, `hls.js`, `mux.js`, `lucide-react`, PWA (`manifest.ts` + `sw.js`).
- **Verified Commands**:
  - `npm test` -> `30/30` passing (`tsx --test tests/*.test.ts`)
  - `npm run build` -> Next.js production build & typecheck passing (exit 0)
  - `npm run dev` / `npm run start` -> Local & deploy-ready (Vercel-compatible `coca2k7`)
- **Key Entry Points**:
  - `src/lib/sources/defaults.ts` — 4 built-in sources (`kkphim`, `phim4k`, `nguonc` enabled with `phim4k.supportsHls = true`; `ophim` disabled), 3 starter playlists, `autoPlayHeroTrailer: true`, `christmasTheme: true`.
  - `src/lib/christmas.ts`, `src/components/ChristmasDecor.tsx` — Deterministic 28-flake snowfall overlay (auto-hidden on `/watch/` and `prefers-reduced-motion`), Santa hat & fairy lights + `Noel` toggle in `Navbar.tsx`, festive Hero badge.
  - `vercel.json`, `README.md`, `package.json` (`coca2k7`), `src/app/layout.tsx` (`metadataBase: https://coca2k7.vercel.app`) — Git/Vercel deployment setup targeting `coca2k7.vercel.app`.
  - `src/lib/tsStrip.ts`, `src/lib/streamResolver.ts` — Fake-PNG MPEG-TS header stripper + VSMov (`streamvsmov`) embed-to-`.m3u8` + `.vtt` subtitle resolver.
  - `src/app/api/resolve-stream/route.ts`, `src/app/api/proxy/subtitle/route.ts`, `src/app/api/proxy/hls/route.ts`, `src/app/api/proxy/segment/route.ts` — Stream resolver & SSRF-guarded HLS/TS/VTT proxies.
  - `src/lib/youtube.ts`, `src/components/HeroBanner.tsx` — Netflix-style idle auto-playing random Hero trailer (`HERO_IDLE_MS = 6000`, `postMessage` mute/unmute, `Trailer khác`, `Dừng`, `Tự phát trailer: Bật/Tắt`).
  - `src/components/VideoPlayer.tsx` & `src/app/watch/[source]/[slug]/page.tsx` — Stable HLS player (pause-safe via refs), auto Phim4K HLS + VTT attachment, Intro/Outro skip, watched episode tracking, and Embed toolbar + 1-click HLS switch banner.
  - `src/components/PlaylistMenu.tsx` & `src/app/library/page.tsx` — Custom playlists popover + Library tabs.
- **Critical Technical Invariants**:
  - `VideoPlayer.tsx` HLS setup `useEffect` MUST depend ONLY on `[resolvingStream, mode, activeM3u8, prefs.proxyHls, prefs.stripAds]` so pausing/seeking/progress updates never reload `hls.js`.
  - `/api/proxy/segment` MUST run `stripDisguisedTsHeader` so VSMov's 498-byte fake PNG headers are stripped to valid `video/mp2t` (`0x47`).
  - `HeroBanner.tsx` idle background trailer MUST start muted (`mute=1`, `enablejsapi=1`) so browser autoplay policies never block it, and toggle mute via YouTube `postMessage` without reloading the iframe.
  - `ChristmasDecor.tsx` and Navbar Santa hat / fairy lights MUST stay `pointer-events-none`, wait for `hydrated`, use deterministic coordinates, and keep snowfall paused on `/watch/`.
  - `next.config.mjs` MUST keep `images: { unoptimized: true }`.
  - `watch/[source]/[slug]/page.tsx` header bar MUST keep `relative z-20`.
- **Immediate Next Steps**:
  - Local server is live at `http://localhost:3000`. Push to GitHub + import in Vercel (`coca2k7`) or run `npx vercel login`, `npx vercel link --yes -p coca2k7`, `npx vercel --prod` to publish at `https://coca2k7.vercel.app`.

---

## Chronological Change Log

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
