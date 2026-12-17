import { parseVttCues } from './subtitleTranslate';

export const GOOGLE_TTS_VOICE_URI = '__google_tts__';

export interface TimedSubtitleCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

export function parseVttTimestampToSeconds(ts: string): number | null {
  const clean = String(ts || '')
    .trim()
    .replace(',', '.');
  if (!clean) return null;
  const parts = clean.split(':');
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0) {
      return null;
    }
    return mins * 60 + secs;
  }
  if (parts.length === 3) {
    const hours = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(mins) ||
      !Number.isFinite(secs) ||
      hours < 0 ||
      mins < 0 ||
      secs < 0
    ) {
      return null;
    }
    return hours * 3600 + mins * 60 + secs;
  }
  return null;
}

export function parseTimedVttCues(vttText: string): TimedSubtitleCue[] {
  const rawCues = parseVttCues(vttText);
  const timed: TimedSubtitleCue[] = [];

  for (let i = 0; i < rawCues.length; i += 1) {
    const cue = rawCues[i];
    const arrowIdx = cue.timing.indexOf('-->');
    if (arrowIdx < 0) continue;

    const startRaw = cue.timing.slice(0, arrowIdx).trim();
    const endRaw = cue.timing
      .slice(arrowIdx + 3)
      .trim()
      .split(/\s+/)[0];

    const startSec = parseVttTimestampToSeconds(startRaw);
    const endSec = parseVttTimestampToSeconds(endRaw);
    if (
      startSec === null ||
      endSec === null ||
      endSec <= startSec ||
      !cue.text.trim()
    ) {
      continue;
    }

    timed.push({
      index: timed.length,
      startSec,
      endSec,
      text: cue.text.trim(),
    });
  }

  timed.sort((a, b) => a.startSec - b.startSec);
  return timed.map((item, idx) => ({ ...item, index: idx }));
}

export function findActiveCueAtTime(
  cues: readonly TimedSubtitleCue[],
  currentTimeSec: number
): TimedSubtitleCue | null {
  if (!Number.isFinite(currentTimeSec) || currentTimeSec < 0 || cues.length === 0) {
    return null;
  }

  let lo = 0;
  let hi = cues.length - 1;
  let candidateIdx = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startSec <= currentTimeSec) {
      candidateIdx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (candidateIdx < 0) return null;

  // Scan backward slightly in case overlapping cues exist around candidateIdx
  for (let i = candidateIdx; i >= Math.max(0, candidateIdx - 3); i -= 1) {
    const c = cues[i];
    if (c.startSec <= currentTimeSec && currentTimeSec < c.endSec) {
      return c;
    }
  }

  return null;
}

export function cleanCueTextForSpeech(
  text: string,
  bilingualActive: boolean
): string {
  const raw = String(text || '');
  if (!raw.trim()) return '';

  const targetSegment = bilingualActive
    ? raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean) || ''
    : raw;

  return targetSegment
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{[^}]+\}/g, ' ')
    .replace(/[♪♫]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeAdaptiveSpeechRate(
  baseRate: number,
  text: string,
  cueDurationSec: number,
  videoPlaybackRate = 1
): number {
  const clampedBase = Number.isFinite(baseRate)
    ? Math.min(2.0, Math.max(0.8, baseRate))
    : 1.15;
  const clampedVideoRate = Number.isFinite(videoPlaybackRate)
    ? Math.min(2.0, Math.max(0.5, videoPlaybackRate))
    : 1;
  const scaledBase = clampedBase * clampedVideoRate;

  const charCount = cleanCueTextForSpeech(text, false).length;
  if (charCount <= 0 || !Number.isFinite(cueDurationSec) || cueDurationSec <= 0.1) {
    return Number(Math.min(2.2, Math.max(0.6, scaledBase)).toFixed(2));
  }

  const estDurationAt1x = charCount / 14;
  const estDurationAtBase = estDurationAt1x / scaledBase;

  if (estDurationAtBase > cueDurationSec * 0.95) {
    const neededRate = estDurationAt1x / (cueDurationSec * 0.9);
    const boosted = Math.min(scaledBase * 1.35, Math.max(scaledBase, neededRate));
    return Number(Math.min(2.2, Math.max(0.6, boosted)).toFixed(2));
  }

  return Number(Math.min(2.2, Math.max(0.6, scaledBase)).toFixed(2));
}

export function pickBestSpeechVoice<
  T extends { voiceURI: string; name: string; lang: string },
>(
  voices: readonly T[],
  preferredUri: string,
  targetLang: 'vi' | 'en'
): T | null {
  if (voices.length === 0) return null;

  if (preferredUri) {
    const exact = voices.find((v) => v.voiceURI === preferredUri);
    if (exact) return exact;
  }

  if (targetLang === 'vi') {
    const viVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('vi')
    );
    if (viVoices.length > 0) {
      const preferredNames = ['hoaimy', 'namminh', 'google', 'linh', 'an'];
      for (const kw of preferredNames) {
        const hit = viVoices.find((v) => v.name.toLowerCase().includes(kw));
        if (hit) return hit;
      }
      return viVoices[0];
    }
  } else {
    const enVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('en')
    );
    if (enVoices.length > 0) {
      const usOrGb = enVoices.find((v) => {
        const l = v.lang.toLowerCase();
        return l === 'en-us' || l === 'en_us' || l === 'en-gb' || l === 'en_gb';
      });
      return usOrGb || enVoices[0];
    }
  }

  return voices[0];
}

export function hasMatchingLangVoice(
  voices: readonly { lang: string }[],
  targetLang: 'vi' | 'en'
): boolean {
  return voices.some((v) =>
    String(v.lang || '')
      .toLowerCase()
      .startsWith(targetLang)
  );
}

export function splitTextForTtsAudio(text: string, maxChars = 180): string[] {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  const limit = Math.max(40, maxChars);
  if (clean.length <= limit) return [clean];

  const chunks: string[] = [];
  let remaining = clean;

  while (remaining.length > limit) {
    const slice = remaining.slice(0, limit);
    let cutIdx = -1;
    for (const sep of ['. ', '! ', '? ', '… ', '; ', ', ']) {
      const idx = slice.lastIndexOf(sep);
      if (idx >= Math.floor(limit * 0.45)) {
        cutIdx = idx + sep.trimEnd().length;
        break;
      }
    }
    if (cutIdx < 0) {
      const spaceIdx = slice.lastIndexOf(' ');
      cutIdx = spaceIdx >= Math.floor(limit * 0.4) ? spaceIdx : limit;
    }
    const piece = remaining.slice(0, cutIdx).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(cutIdx).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }
  return chunks;
}

export function normalizeWorkerTtsBase(rawWorkerUrl?: string): string | null {
  const trimmed = String(rawWorkerUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const cleanPath = parsed.pathname
      .replace(/\/+$/, '')
      .replace(/\/(?:segment|tts)$/i, '');
    return `${parsed.origin}${cleanPath}/tts`;
  } catch {
    return null;
  }
}

export function buildGoogleTtsAudioUrl(
  chunk: string,
  targetLang: 'vi' | 'en',
  workerUrl?: string
): string {
  const workerBase = normalizeWorkerTtsBase(workerUrl);
  const query = `q=${encodeURIComponent(chunk)}&tl=${targetLang}`;
  if (workerBase) {
    return `${workerBase}?${query}`;
  }
  return `/api/proxy/tts?${query}`;
}
