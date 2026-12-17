export interface VttCue {
  timing: string;
  text: string;
}

const VIETNAMESE_DIACRITICS_RE =
  /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

const VIETNAMESE_DISTINCT_RE =
  /[ăâđêôơưằắẳẵặầấẩẫậềếểễệồốổỗộờớởỡợừứửữự]/i;

export function parseVttCues(vttText: string): VttCue[] {
  const lines = vttText.replace(/\uFEFF/g, '').replace(/\r\n/g, '\n').split('\n');
  const cues: VttCue[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed === 'WEBVTT' || trimmed.startsWith('NOTE')) {
      i += 1;
      continue;
    }

    if (trimmed.includes('-->')) {
      const timing = trimmed;
      const bodyLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== '') {
        bodyLines.push(lines[i]);
        i += 1;
      }
      cues.push({ timing, text: bodyLines.join('\n').trim() });
      continue;
    }

    // Optional cue identifier line preceding timing line
    if (i + 1 < lines.length && lines[i + 1].includes('-->')) {
      const timing = lines[i + 1].trim();
      const bodyLines: string[] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() !== '') {
        bodyLines.push(lines[i]);
        i += 1;
      }
      cues.push({ timing, text: bodyLines.join('\n').trim() });
      continue;
    }

    i += 1;
  }

  return cues;
}

export function serializeVttCues(cues: readonly VttCue[]): string {
  const parts = ['WEBVTT', ''];
  for (const cue of cues) {
    parts.push(cue.timing);
    parts.push(cue.text);
    parts.push('');
  }
  return parts.join('\n');
}

export function isLikelyVietnamese(sample: string): boolean {
  const clean = String(sample || '').replace(/<[^>]+>/g, ' ').trim();
  if (clean.length < 12) return false;
  const chars = [...clean].filter((c) => /\p{L}/u.test(c));
  if (chars.length < 8) return false;
  const viCount = chars.filter((c) => VIETNAMESE_DIACRITICS_RE.test(c)).length;
  const distinctVi = chars.some((c) => VIETNAMESE_DISTINCT_RE.test(c));
  // Distinct Vietnamese characters (ă, â, đ, ê, ô, ơ, ư) + >6% accented letters strongly identify Vietnamese
  if (distinctVi && viCount / chars.length >= 0.05) return true;
  return viCount / chars.length >= 0.14;
}

function stripCueTags(text: string): string {
  return text.replace(/<[^>]+>/g, '').trim();
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted || (err instanceof Error && err.name === 'AbortError'));
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function translateBatchViaGoogle(
  texts: readonly string[],
  targetLang: 'vi' | 'en',
  signal?: AbortSignal
): Promise<string[]> {
  if (texts.length === 0) return [];

  const payload = texts.map((t, idx) => `@@${idx}@@\n${t}`).join('\n');
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: `q=${encodeURIComponent(payload)}`,
    signal,
  });
  if (!res.ok) {
    throw new Error(`Google Dịch trả về HTTP ${res.status}`);
  }

  const json = (await res.json()) as unknown[];
  const segments = Array.isArray(json?.[0]) ? (json[0] as unknown[][]) : [];
  const translatedJoined = segments
    .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
    .join('');

  if (!translatedJoined.trim()) {
    return [...texts];
  }

  const results = [...texts];
  const markerRe = /@@\s*(\d+)\s*@@/g;
  const matches: { idx: number; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(translatedJoined)) !== null) {
    matches.push({
      idx: Number(m[1]),
      start: m.index,
      end: markerRe.lastIndex,
    });
  }

  if (matches.length === 0) {
    return results;
  }

  for (let i = 0; i < matches.length; i += 1) {
    const cur = matches[i];
    if (!Number.isInteger(cur.idx) || cur.idx < 0 || cur.idx >= results.length) {
      continue;
    }
    const nextStart =
      i + 1 < matches.length ? matches[i + 1].start : translatedJoined.length;
    const chunk = translatedJoined.slice(cur.end, nextStart).trim();
    if (chunk) {
      results[cur.idx] = chunk;
    }
  }

  return results;
}

export async function translateVttWithGoogle(
  vttText: string,
  options?: {
    targetLang?: 'vi' | 'en';
    bilingual?: boolean;
    force?: boolean;
    signal?: AbortSignal;
    batchDelayMs?: number;
    maxRetries?: number;
    onProgress?: (done: number, total: number) => void;
    onPartialVtt?: (vtt: string, done: number, total: number) => void;
    translator?: (
      texts: readonly string[],
      targetLang: 'vi' | 'en',
      signal?: AbortSignal
    ) => Promise<string[]>;
  }
): Promise<{
  vtt: string;
  translatedCount: number;
  skippedAlreadyTarget: boolean;
  partial: boolean;
  failedBatches: number;
}> {
  const targetLang = options?.targetLang || 'vi';
  const bilingual = Boolean(options?.bilingual);
  const cues = parseVttCues(vttText);

  if (cues.length === 0) {
    return {
      vtt: vttText,
      translatedCount: 0,
      skippedAlreadyTarget: false,
      partial: false,
      failedBatches: 0,
    };
  }

  const sampleText = cues
    .slice(0, 20)
    .map((c) => stripCueTags(c.text))
    .filter(Boolean)
    .join(' ');

  if (!options?.force && targetLang === 'vi' && isLikelyVietnamese(sampleText)) {
    return {
      vtt: vttText,
      translatedCount: 0,
      skippedAlreadyTarget: true,
      partial: false,
      failedBatches: 0,
    };
  }

  // Group non-empty cues into <= 4200-char / <= 70-cue POST batches to minimize rate-limit hits
  const nonEmptyIndices: number[] = [];
  for (let i = 0; i < cues.length; i += 1) {
    if (stripCueTags(cues[i].text)) {
      nonEmptyIndices.push(i);
    }
  }

  const batches: number[][] = [];
  let currentBatch: number[] = [];
  let currentChars = 0;

  for (const cueIdx of nonEmptyIndices) {
    const cleanText = stripCueTags(cues[cueIdx].text);
    const estCost = cleanText.length + 12;
    if (
      currentBatch.length > 0 &&
      (currentBatch.length >= 70 || currentChars + estCost > 4200)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentChars = 0;
    }
    currentBatch.push(cueIdx);
    currentChars += estCost;
  }
  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  const translateFn = options?.translator || translateBatchViaGoogle;
  const translatedTexts = cues.map((c) => stripCueTags(c.text));
  const batchDelayMs = options?.batchDelayMs ?? (options?.translator ? 0 : 350);
  const maxRetries = Math.max(0, options?.maxRetries ?? 2);
  const retryBackoffsMs = [1500, 3500];

  const buildRebuiltVtt = (): string => {
    const rebuiltCues: VttCue[] = cues.map((cue, idx) => {
      const orig = stripCueTags(cue.text);
      const trans = translatedTexts[idx] || orig;
      if (!orig) return cue;
      return {
        timing: cue.timing,
        text: bilingual && trans !== orig ? `${trans}\n${orig}` : trans,
      };
    });
    return serializeVttCues(rebuiltCues);
  };

  let doneCount = 0;
  let failedBatches = 0;

  for (let bIdx = 0; bIdx < batches.length; bIdx += 1) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (bIdx > 0 && batchDelayMs > 0) {
      await sleepWithSignal(batchDelayMs, options?.signal);
    }

    const batch = batches[bIdx];
    const inputs = batch.map((idx) => stripCueTags(cues[idx].text));
    let outputs: string[] | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (attempt > 0) {
        const waitMs =
          batchDelayMs > 0 ? retryBackoffsMs[attempt - 1] ?? 3500 : 0;
        if (waitMs > 0) {
          await sleepWithSignal(waitMs, options?.signal);
        }
      }
      try {
        outputs = await translateFn(inputs, targetLang, options?.signal);
        break;
      } catch (err) {
        if (isAbortError(err, options?.signal)) {
          throw err;
        }
        lastError = err;
      }
    }

    if (!outputs) {
      failedBatches += 1;
      if (doneCount > 0) {
        return {
          vtt: buildRebuiltVtt(),
          translatedCount: doneCount,
          skippedAlreadyTarget: false,
          partial: true,
          failedBatches,
        };
      }
      throw lastError instanceof Error
        ? lastError
        : new Error('Không dịch được phụ đề');
    }

    batch.forEach((cueIdx, k) => {
      if (outputs && outputs[k]) {
        translatedTexts[cueIdx] = outputs[k];
      }
    });
    doneCount += batch.length;
    options?.onProgress?.(doneCount, nonEmptyIndices.length);
    options?.onPartialVtt?.(
      buildRebuiltVtt(),
      doneCount,
      nonEmptyIndices.length
    );
  }

  return {
    vtt: buildRebuiltVtt(),
    translatedCount: doneCount,
    skippedAlreadyTarget: false,
    partial: failedBatches > 0,
    failedBatches,
  };
}
