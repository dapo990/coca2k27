import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLAYER_PREFS, DEFAULT_SOURCES } from '../src/lib/sources/defaults';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../src/lib/storage';
import {
  areSameEpisode,
  findBestHistoryForMovie,
  normalizeEpisodeWatchKey,
  parseClockToSeconds,
  resolveResumeSeconds,
  shouldTriggerOutroSkip,
} from '../src/lib/watchUtils';
import {
  buildVttFromTranslatedLines,
  detectFallbackSourceLang,
  isLikelyVietnamese,
  parseMarkerTranslatedPayload,
  parseVttCues,
  serializeVttCues,
  translateVttWithGoogle,
} from '../src/lib/subtitleTranslate';
import {
  DEFAULT_SUBTITLE_STYLE,
  buildSubtitleCueCssVars,
  buildSubtitleTextShadow,
  hexToRgba,
  normalizeSubtitleStyle,
} from '../src/lib/subtitleStyle';
import {
  GOOGLE_TTS_VOICE_URI,
  buildGoogleTtsAudioUrl,
  cleanCueTextForSpeech,
  computeAdaptiveSpeechRate,
  findActiveCueAtTime,
  hasMatchingLangVoice,
  normalizeWorkerTtsBase,
  parseTimedVttCues,
  parseVttTimestampToSeconds,
  pickBestSpeechVoice,
  splitTextForTtsAudio,
} from '../src/lib/subtitleSpeech';
import type { WatchHistoryEntry } from '../src/lib/types';

test('normalizeEpisodeWatchKey unifies numeric episode labels across sources', () => {
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-01', name: 'Tập 01' }), 'num:1');
  assert.equal(normalizeEpisodeWatchKey({ slug: '1', name: '1' }), 'num:1');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-15', name: '15' }), 'num:15');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'Full', name: 'Full' }), 'full');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'tap-full', name: 'Full HD Vietsub' }), 'full');
  assert.equal(normalizeEpisodeWatchKey({ slug: 'full-1080p', name: 'Full 1080p' }), 'full');
  assert.equal(normalizeEpisodeWatchKey({ slug: '1', name: 'Full' }, true), 'full');
});

test('parseClockToSeconds parses mm:ss, h:mm:ss, minute/second shorthands and rejects invalid strings', () => {
  assert.equal(parseClockToSeconds('18:45'), 1125);
  assert.equal(parseClockToSeconds('1:05:20'), 3920);
  assert.equal(parseClockToSeconds('25p'), 1500);
  assert.equal(parseClockToSeconds('10m'), 600);
  assert.equal(parseClockToSeconds('90s'), 90);
  assert.equal(parseClockToSeconds('00:00'), 0);
  assert.equal(parseClockToSeconds('12:75'), null);
  assert.equal(parseClockToSeconds('abc'), null);
  assert.equal(parseClockToSeconds(''), null);
});

test('subtitleTranslate parses VTT, detects Vietnamese, skips redundant VI->VI, and translates non-VI cues', async () => {
  const sampleVtt = [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:04.000',
    'Hello world!',
    '',
    '00:00:05.000 --> 00:00:08.000',
    'How are you doing?',
  ].join('\n');

  const cues = parseVttCues(sampleVtt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].timing, '00:00:01.000 --> 00:00:04.000');
  assert.equal(cues[1].text, 'How are you doing?');
  assert.equal(serializeVttCues(cues).includes('WEBVTT'), true);

  assert.equal(
    isLikelyVietnamese('Xin chào thế giới, đây là phụ đề tiếng Việt chuẩn xác.'),
    true
  );
  assert.equal(isLikelyVietnamese('Hello world, how are you doing today?'), false);

  const viVtt = [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:04.000',
    'Xin chào mọi người, hôm nay chúng ta cùng xem phim nhé.',
  ].join('\n');
  const skipped = await translateVttWithGoogle(viVtt, { targetLang: 'vi' });
  assert.equal(skipped.skippedAlreadyTarget, true);
  assert.equal(skipped.translatedCount, 0);

  const translated = await translateVttWithGoogle(sampleVtt, {
    targetLang: 'vi',
    bilingual: true,
    translator: async (texts) =>
      texts.map((t) =>
        t === 'Hello world!' ? 'Xin chào thế giới!' : 'Bạn có khỏe không?'
      ),
  });
  assert.equal(translated.skippedAlreadyTarget, false);
  assert.equal(translated.translatedCount, 2);
  assert.equal(translated.vtt.includes('Xin chào thế giới!\nHello world!'), true);
});

test('areSameEpisode, resolveResumeSeconds, and findBestHistoryForMovie match cross-source progress', () => {
  assert.equal(
    areSameEpisode({ slug: 'tap-03', name: 'Tập 03' }, { slug: '3', name: '3' }),
    true
  );
  assert.equal(
    areSameEpisode({ slug: 'full', name: 'Full' }, { slug: 'tap-dac-biet', name: 'HD' }, true),
    true
  );
  assert.equal(
    areSameEpisode({ slug: 'tap-1', name: '1' }, { slug: 'tap-2', name: '2' }, false),
    false
  );

  assert.equal(resolveResumeSeconds(2, 1000), 0);
  assert.equal(resolveResumeSeconds(120, 1000), 120);
  assert.equal(resolveResumeSeconds(970, 1000), 0);
  assert.equal(resolveResumeSeconds(65), 65);

  const hist: WatchHistoryEntry[] = [
    {
      canonicalKey: 'oppenheimer::2023',
      sourceId: 'phim4k',
      slug: 'oppenheimer-vsm',
      name: 'Oppenheimer',
      originName: 'Oppenheimer',
      posterUrl: 'p',
      thumbUrl: 't',
      episodeSlug: 'full',
      episodeName: 'Full',
      serverName: 'Phim4K · Vietsub',
      currentTime: 342,
      duration: 10800,
      updatedAt: 2000,
      year: 2023,
    },
    {
      canonicalKey: 'old-movie::2020',
      sourceId: 'kkphim',
      slug: 'cu-phim',
      name: 'Phim Cũ',
      originName: 'Old Movie',
      posterUrl: 'p',
      thumbUrl: 't',
      episodeSlug: 'tap-1',
      episodeName: '1',
      serverName: 'KKPhim',
      currentTime: 90,
      duration: 3600,
      updatedAt: 1000,
    },
  ];

  // Cross-source lookup via originName/matchSlugs even if primary slug in URL differs
  const bySlug = findBestHistoryForMovie(hist, {
    canonicalKey: 'other::2023',
    slug: 'oppenheimer-kk',
    matchSlugs: ['oppenheimer-kk', 'oppenheimer-vsm'],
  });
  assert.equal(bySlug?.currentTime, 342);

  const byOrigin = findBestHistoryForMovie(hist, {
    canonicalKey: 'different-key::2023',
    slug: 'oppenheimer-nguonc',
    name: 'Oppenheimer (2023)',
    originName: 'Oppenheimer',
  });
  assert.equal(byOrigin?.currentTime, 342);
});

test('shouldTriggerOutroSkip validates duration and outro threshold safely', () => {
  assert.equal(shouldTriggerOutroSkip(100, 1400, 0), false);
  assert.equal(shouldTriggerOutroSkip(100, 110, 90), false);
  assert.equal(shouldTriggerOutroSkip(1300, 1400, 90), false);
  assert.equal(shouldTriggerOutroSkip(1310, 1400, 90), true);
  assert.equal(shouldTriggerOutroSkip(1380, 1400, 90), true);
});

test('parseAndValidateBackupJson supports v1.0 payloads and v1.3 playlists/watched/skipConfig', () => {
  const legacyV10 = JSON.stringify({
    version: 1,
    exportedAt: '2026-12-15T00:00:00.000Z',
    sources: DEFAULT_SOURCES,
    history: [],
    favorites: [],
    prefs: { stripAds: true, proxyHls: true },
  });
  const parsedLegacy = parseAndValidateBackupJson(legacyV10);
  assert.equal(parsedLegacy.prefs.skipIntroSeconds, 85);
  assert.deepEqual(parsedLegacy.watchedEpisodes, {});
  assert.deepEqual(parsedLegacy.playlists, []);

  const v13Payload = buildBackupPayload({
    sources: DEFAULT_SOURCES,
    history: [],
    favorites: [],
    prefs: DEFAULT_PLAYER_PREFS,
    watchedEpisodes: { 'moonlit reunion::2025': ['num:1', 'num:2'] },
    playlists: [
      {
        id: 'dang-cay',
        name: 'Đang cày',
        createdAt: 1,
        items: [
          {
            canonicalKey: 'moonlit reunion::2025',
            sourceId: 'kkphim',
            slug: 'tu-da-quy',
            name: 'Tử Dạ Quy',
            originName: 'Moonlit Reunion',
            posterUrl: 'p',
            thumbUrl: 't',
            addedAt: 100,
          },
        ],
      },
    ],
    skipConfig: { 'moonlit reunion::2025': { introSec: 90, outroSec: 120 } },
  });

  const restored = parseAndValidateBackupJson(JSON.stringify(v13Payload));
  assert.deepEqual(restored.watchedEpisodes?.['moonlit reunion::2025'], ['num:1', 'num:2']);
  assert.equal(restored.playlists?.[0]?.items.length, 1);
  assert.equal(restored.skipConfig?.['moonlit reunion::2025']?.introSec, 90);
});

test('translateVttWithGoogle emits progressive partial VTT and retains partial results on later batch failure', async () => {
  // Build 75 cues so batch #1 has 70 cues and batch #2 has 5 cues
  const cueBlocks: string[] = ['WEBVTT', ''];
  for (let i = 0; i < 75; i += 1) {
    const startSec = String(i % 60).padStart(2, '0');
    const startMin = String(Math.floor(i / 60)).padStart(2, '0');
    const endSec = String((i + 1) % 60).padStart(2, '0');
    const endMin = String(Math.floor((i + 1) / 60)).padStart(2, '0');
    cueBlocks.push(`00:${startMin}:${startSec}.000 --> 00:${endMin}:${endSec}.000`);
    cueBlocks.push(`Line number ${i}`);
    cueBlocks.push('');
  }
  const bigVtt = cueBlocks.join('\n');

  const partialSnapshots: { vtt: string; done: number; total: number }[] = [];
  let batchCalls = 0;
  const result = await translateVttWithGoogle(bigVtt, {
    targetLang: 'vi',
    maxRetries: 1,
    batchDelayMs: 0,
    onPartialVtt: (vtt, done, total) => {
      partialSnapshots.push({ vtt, done, total });
    },
    translator: async (texts) => {
      batchCalls += 1;
      if (batchCalls === 1) {
        return texts.map((t) => `Dịch: ${t}`);
      }
      throw new Error('Google Dịch trả về HTTP 429');
    },
  });

  assert.equal(batchCalls, 3); // batch 1 (1 call) + batch 2 (1 call + 1 retry)
  assert.equal(partialSnapshots.length, 1);
  assert.equal(partialSnapshots[0].done, 70);
  assert.equal(partialSnapshots[0].total, 75);
  assert.equal(partialSnapshots[0].vtt.includes('Dịch: Line number 0'), true);

  assert.equal(result.partial, true);
  assert.equal(result.failedBatches, 1);
  assert.equal(result.translatedCount, 70);
  assert.equal(result.vtt.includes('Dịch: Line number 69'), true);
  assert.equal(result.vtt.includes('Line number 70'), true);
});

test('subtitleStyle normalizes clamping, colors, borders, and generates video::cue CSS variables', () => {
  assert.equal(hexToRgba('#450A0A', 60), 'rgba(69, 10, 10, 0.6)');
  assert.equal(hexToRgba('#fff', 0), 'transparent');
  assert.equal(buildSubtitleTextShadow('none', '#000000'), 'none');
  assert.equal(buildSubtitleTextShadow('shadow', '#123456'), '0 2px 4px #123456');
  assert.equal(buildSubtitleTextShadow('thin', '#000').split(',').length, 8);
  assert.equal(buildSubtitleTextShadow('thick', '#000').split(',').length, 13);

  const normalized = normalizeSubtitleStyle({
    fontSizePx: 99,
    fontFamily: 'serif',
    color: '#FACC15',
    backgroundColor: 'invalid-color',
    backgroundOpacity: -20,
    edgeStyle: 'thick',
    edgeColor: '#ABC',
    bold: true,
    italic: true,
    underline: true,
  });

  assert.equal(normalized.fontSizePx, 44);
  assert.equal(normalized.fontFamily, 'serif');
  assert.equal(normalized.color, '#facc15');
  assert.equal(normalized.backgroundColor, DEFAULT_SUBTITLE_STYLE.backgroundColor);
  assert.equal(normalized.backgroundOpacity, 0);
  assert.equal(normalized.edgeStyle, 'thick');
  assert.equal(normalized.edgeColor, '#aabbcc');
  assert.equal(normalized.bold, true);
  assert.equal(normalized.italic, true);
  assert.equal(normalized.underline, true);

  const vars = buildSubtitleCueCssVars(
    normalizeSubtitleStyle({
      fontSizePx: 28,
      fontFamily: 'mono',
      color: '#facc15',
      backgroundColor: '#450a0a',
      backgroundOpacity: 60,
      edgeStyle: 'thin',
      edgeColor: '#000000',
      bold: true,
      italic: true,
      underline: true,
    })
  );
  assert.equal(vars['--cue-font-size'], '28px');
  assert.equal(vars['--cue-font-family'].includes('Courier New'), true);
  assert.equal(vars['--cue-color'], '#facc15');
  assert.equal(vars['--cue-bg'], 'rgba(69, 10, 10, 0.6)');
  assert.equal(vars['--cue-text-shadow'].includes('-1px -1px 0 #000000'), true);
  assert.equal(vars['--cue-font-weight'], '700');
  assert.equal(vars['--cue-font-style'], 'italic');
  assert.equal(vars['--cue-text-decoration'], 'underline');
});

test('subtitleTranslate fallback language detection, marker parsing, and instant bilingual formatter work cleanly', () => {
  assert.equal(
    detectFallbackSourceLang('Xin chào mọi người, hôm nay xem phim gì?', 'en'),
    'vi'
  );
  assert.equal(detectFallbackSourceLang('こんにちは、元気ですか？', 'vi'), 'ja');
  assert.equal(detectFallbackSourceLang('안녕하세요 반갑습니다', 'vi'), 'ko');
  assert.equal(detectFallbackSourceLang('你好，很高兴认识你', 'vi'), 'zh-CN');
  assert.equal(detectFallbackSourceLang('Hello everyone!', 'vi'), 'en');

  const parsed = parseMarkerTranslatedPayload(
    '@@0@@\nHello world\n@@1@@\nHow are you?',
    ['Xin chào', 'Bạn khỏe không?']
  );
  assert.deepEqual(parsed, ['Hello world', 'How are you?']);

  const cues = parseVttCues(
    ['WEBVTT', '', '00:00:01.000 --> 00:00:03.000', 'Xin chào'].join('\n')
  );
  const singleVtt = buildVttFromTranslatedLines(cues, ['Hello'], false);
  const bilingualVtt = buildVttFromTranslatedLines(cues, ['Hello'], true);
  assert.equal(singleVtt.includes('Hello\nXin chào'), false);
  assert.equal(bilingualVtt.includes('Hello\nXin chào'), true);
});

test('subtitleSpeech parses VTT cues, locates active cue at time, cleans bilingual text, adapts rate, and picks best voice', () => {
  assert.equal(parseVttTimestampToSeconds('00:01:05.500'), 65.5);
  assert.equal(parseVttTimestampToSeconds('02:30.250'), 150.25);
  assert.equal(parseVttTimestampToSeconds('invalid'), null);

  const sampleVtt = [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:04.000 align:start position:0%',
    '<i>Xin chào mọi người!</i> ♪',
    '',
    '00:00:06.000 --> 00:00:08.000',
    'English translated line\nDòng gốc tiếng Việt',
  ].join('\n');

  const timed = parseTimedVttCues(sampleVtt);
  assert.equal(timed.length, 2);
  assert.equal(timed[0].startSec, 1);
  assert.equal(timed[0].endSec, 4);

  assert.equal(findActiveCueAtTime(timed, 0.5), null);
  assert.equal(findActiveCueAtTime(timed, 2.5)?.index, 0);
  assert.equal(findActiveCueAtTime(timed, 5.0), null);
  assert.equal(findActiveCueAtTime(timed, 7.0)?.index, 1);

  assert.equal(cleanCueTextForSpeech(timed[0].text, false), 'Xin chào mọi người!');
  assert.equal(cleanCueTextForSpeech(timed[1].text, true), 'English translated line');

  assert.equal(computeAdaptiveSpeechRate(1.15, 'Ngắn', 5, 1), 1.15);
  const boosted = computeAdaptiveSpeechRate(
    1.15,
    'Đây là một câu thoại rất dài cần đọc nhanh hơn để kịp thời gian phụ đề trên màn hình.',
    2.0,
    1
  );
  assert.equal(boosted > 1.15 && boosted <= 2.2, true);

  const voices = [
    { voiceURI: 'en-gb', name: 'Google UK English', lang: 'en-GB' },
    { voiceURI: 'vi-an', name: 'Microsoft An', lang: 'vi-VN' },
    { voiceURI: 'vi-hoaimy', name: 'Microsoft HoaiMy Online', lang: 'vi-VN' },
  ];
  assert.equal(pickBestSpeechVoice(voices, '', 'vi')?.voiceURI, 'vi-hoaimy');
  assert.equal(pickBestSpeechVoice(voices, 'vi-an', 'vi')?.voiceURI, 'vi-an');
  assert.equal(pickBestSpeechVoice(voices, '', 'en')?.voiceURI, 'en-gb');

  assert.equal(GOOGLE_TTS_VOICE_URI, '__google_tts__');
  assert.equal(hasMatchingLangVoice(voices, 'vi'), true);
  assert.equal(hasMatchingLangVoice([{ lang: 'en-GB' }], 'vi'), false);

  const chunks = splitTextForTtsAudio(
    'Câu đầu tiên rất rõ ràng để thử nghiệm thuyết minh. Câu thứ hai tiếp tục nội dung khá dài nhằm kiểm tra việc tách đoạn thông minh theo dấu chấm câu và khoảng trắng hợp lệ.',
    80
  );
  assert.equal(chunks.length >= 2, true);
  assert.equal(chunks.every((c) => c.length <= 80), true);
  assert.equal(
    buildGoogleTtsAudioUrl('Xin chào', 'vi'),
    '/api/proxy/tts?q=Xin%20ch%C3%A0o&tl=vi'
  );
  assert.equal(
    normalizeWorkerTtsBase('https://dawn-frost-a1e2.usa531441.workers.dev/'),
    'https://dawn-frost-a1e2.usa531441.workers.dev/tts'
  );
  assert.equal(
    normalizeWorkerTtsBase('http://127.0.0.1:8787/segment'),
    'http://127.0.0.1:8787/tts'
  );
  assert.equal(normalizeWorkerTtsBase('ftp://bad-host'), null);
  assert.equal(
    buildGoogleTtsAudioUrl(
      'Xin chào',
      'vi',
      'https://dawn-frost-a1e2.usa531441.workers.dev'
    ),
    'https://dawn-frost-a1e2.usa531441.workers.dev/tts?q=Xin%20ch%C3%A0o&tl=vi'
  );
});
