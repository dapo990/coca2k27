# CHANGE NOTES — PhimGộp

## Quick-Resume Snapshot
- **Status**: v2.1c built (`npm test` 41/41 pass, `npm run build` exit 0), live end-to-end verified on `1280x800` + `1024x768` + Mobile (`390x844`), and pushed to `https://github.com/dapo990/coca2k27` (`main`, auto-deploying to `https://coca2k27.vercel.app/`); local PC server stopped.
- **Tech Stack**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, `hls.js`, `mux.js`, `lucide-react`, PWA (`manifest.ts` + `sw.js`).
- **Verified Commands**:
  - `npm test` -> `41/41` passing (`tsx --test tests/*.test.ts`)
  - `npm run build` -> Next.js production build & typecheck passing (exit 0)
  - `npm run dev` / `npm run start` -> Local & deploy-ready (Vercel-compatible `coca2k7` / `coca2k27`)
- **Key Entry Points**:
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
  - `VideoPlayer.tsx` HLS setup `useEffect` MUST depend ONLY on `[resolvingStream, mode, activeM3u8, prefs.proxyHls, prefs.stripAds]` so pausing/seeking/progress updates never reload `hls.js`.
  - `/api/proxy/segment` MUST run `stripDisguisedTsHeader` so VSMov's 498-byte fake PNG headers are stripped to valid `video/mp2t` (`0x47`).
  - `HeroBanner.tsx` idle background trailer MUST start muted (`mute=1`, `enablejsapi=1`) so browser autoplay policies never block it, and toggle mute via YouTube `postMessage` without reloading the iframe.
  - `src/app/page.tsx` hover leave MUST only clear countdown timers/`hoverTarget` and NEVER close `spotlightMovie` (since hiding the catalog triggers `mouseleave` on the card). Also keep `heroMovies` and `topTrending` memoized so hovers never re-shuffle cards.
  - `ChristmasDecor.tsx` and Navbar Santa hat / fairy lights MUST stay `pointer-events-none`, wait for `hydrated`, use deterministic coordinates, and keep snowfall paused on `/watch/`.
  - `Navbar.tsx` full-canvas desktop search overlay MUST stay outside `<header className="... backdrop-blur-xl">` (sibling via Fragment + `overlayRef`) so `backdrop-filter` does not trap `position: fixed`, and `onClickOutside`/`Escape` MUST ignore events while `QuickViewModal` or `SourcesDrawer` is open.
  - `next.config.mjs` MUST keep `images: { unoptimized: true }`.
  - `watch/[source]/[slug]/page.tsx` header bar MUST keep `relative z-20`.
- **Immediate Next Steps**:
  - Vercel automatically builds & serves the latest commit on `https://coca2k27.vercel.app/`. Run `npm run dev` / `npm run start` whenever further local changes are needed.

---

## Chronological Change Log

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
