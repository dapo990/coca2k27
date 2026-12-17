export interface VttCue {
  timing: string;
  text: string;
}

export type TranslateProvider = 'google-direct' | 'google-proxy' | 'mymemory';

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

export function buildVttFromTranslatedLines(
  cues: readonly VttCue[],
  translatedTexts: readonly string[],
  bilingual: boolean
): string {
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
}

export function detectFallbackSourceLang(
  sample: string,
  targetLang: 'vi' | 'en'
): string {
  if (isLikelyVietnamese(sample)) return 'vi';
  if (/[\u3040-\u30ff]/.test(sample)) return 'ja';
  if (/[\uac00-\ud7af]/.test(sample)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(sample)) return 'zh-CN';
  return targetLang === 'en' ? 'vi' : 'en';
}

export function parseMarkerTranslatedPayload(
  translatedJoined: string,
  originals: readonly string[]
): string[] {
  if (!translatedJoined.trim()) {
    return [...originals];
  }

  const results = [...originals];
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

  return parseMarkerTranslatedPayload(translatedJoined, texts);
}

export async function translateBatchViaServerProxy(
  texts: readonly string[],
  targetLang: 'vi' | 'en',
  signal?: AbortSignal
): Promise<string[]> {
  if (texts.length === 0) return [];

  const res = await fetch('/api/proxy/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts, targetLang }),
    signal,
  });
  if (!res.ok) {
    throw new Error(`Proxy dịch trả về HTTP ${res.status}`);
  }
  const data = (await res.json()) as { translations?: unknown };
  const list = data?.translations;
  if (!Array.isArray(list)) {
    throw new Error('Phản hồi proxy dịch không hợp lệ');
  }
  return texts.map((orig, idx) => {
    const val = list[idx];
    return typeof val === 'string' && val.trim() ? val : orig;
  });
}

export async function translateBatchViaMyMemory(
  texts: readonly string[],
  targetLang: 'vi' | 'en',
  sourceLang: string,
  signal?: AbortSignal
): Promise<string[]> {
  if (texts.length === 0) return [];

  const pair =
    sourceLang === targetLang ? (targetLang === 'en' ? 'vi|en' : 'en|vi') : `${sourceLang}|${targetLang}`;
  const results = [...texts];

  // MyMemory caps query at 500 chars: split into <= 400-char sub-chunks
  const chunks: { startIdx: number; items: string[] }[] = [];
  let curItems: string[] = [];
  let curStart = 0;
  let curChars = 0;

  for (let i = 0; i < texts.length; i += 1) {
    const item = texts[i];
    const cost = item.length + 10;
    if (curItems.length > 0 && curChars + cost > 400) {
      chunks.push({ startIdx: curStart, items: curItems });
      curStart = i;
      curItems = [];
      curChars = 0;
    }
    curItems.push(item);
    curChars += cost;
  }
  if (curItems.length > 0) {
    chunks.push({ startIdx: curStart, items: curItems });
  }

  for (let cIdx = 0; cIdx < chunks.length; cIdx += 1) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (cIdx > 0) {
      await sleepWithSignal(180, signal);
    }

    const chunk = chunks[cIdx];
    const payload = chunk.items.map((t, k) => `@@${k}@@\n${t}`).join('\n');
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      payload
    )}&langpair=${encodeURIComponent(pair)}`;

    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`MyMemory trả về HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      responseStatus?: number | string;
      quotaFinished?: boolean;
      responseData?: { translatedText?: string };
    };
    const respStatus = Number(json?.responseStatus ?? 200);
    if (json?.quotaFinished === true || respStatus >= 400) {
      throw new Error(`MyMemory tạm hết hạn mức (HTTP ${respStatus})`);
    }
    const translatedJoined = json?.responseData?.translatedText || '';
    if (!translatedJoined.trim()) {
      throw new Error('MyMemory không trả về nội dung dịch');
    }
    const parsed = parseMarkerTranslatedPayload(translatedJoined, chunk.items);
    parsed.forEach((line, k) => {
      results[chunk.startIdx + k] = line;
    });
  }

  return results;
}

export async function translateVttWithGoogle(
  vttText: string,
  options?: {
    targetLang?: 'vi' | 'en';
    bilingual?: boolean;
    force?: boolean;
    enableFallback?: boolean;
    signal?: AbortSignal;
    batchDelayMs?: number;
    maxRetries?: number;
    onProgress?: (done: number, total: number) => void;
    onPartialVtt?: (
      vtt: string,
      done: number,
      total: number,
      translatedTexts?: string[],
      provider?: TranslateProvider
    ) => void;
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
  provider: TranslateProvider;
  cues: VttCue[];
  translatedTexts: string[];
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
      provider: 'google-direct',
      cues: [],
      translatedTexts: [],
    };
  }

  const rawLines = cues.map((c) => stripCueTags(c.text));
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
      provider: 'google-direct',
      cues,
      translatedTexts: rawLines,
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

  const translatedTexts = [...rawLines];
  const batchDelayMs = options?.batchDelayMs ?? (options?.translator ? 0 : 400);
  const maxRetries = Math.max(0, options?.maxRetries ?? 2);
  const retryBackoffsMs = [1500, 3500];
  const useCustomTranslator = Boolean(options?.translator);
  const enableFallback = options?.enableFallback ?? !useCustomTranslator;
  const sourceLang = detectFallbackSourceLang(sampleText, targetLang);

  const buildRebuiltVtt = (): string =>
    buildVttFromTranslatedLines(cues, translatedTexts, bilingual);

  let doneCount = 0;
  let failedBatches = 0;
  let activeProvider: TranslateProvider = 'google-direct';
  const providerOrder: TranslateProvider[] = ['google-direct', 'google-proxy', 'mymemory'];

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

    if (useCustomTranslator || !enableFallback) {
      const translateFn = options?.translator || translateBatchViaGoogle;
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
    } else {
      const startProviderIdx = Math.max(0, providerOrder.indexOf(activeProvider));
      for (let pIdx = startProviderIdx; pIdx < providerOrder.length; pIdx += 1) {
        const candidate = providerOrder[pIdx];
        try {
          if (candidate === 'google-direct') {
            outputs = await translateBatchViaGoogle(inputs, targetLang, options?.signal);
          } else if (candidate === 'google-proxy') {
            outputs = await translateBatchViaServerProxy(inputs, targetLang, options?.signal);
          } else {
            // Retry MyMemory once after a brief pause on transient error
            try {
              outputs = await translateBatchViaMyMemory(
                inputs,
                targetLang,
                sourceLang,
                options?.signal
              );
            } catch (memErr) {
              if (isAbortError(memErr, options?.signal)) {
                throw memErr;
              }
              await sleepWithSignal(800, options?.signal);
              outputs = await translateBatchViaMyMemory(
                inputs,
                targetLang,
                sourceLang,
                options?.signal
              );
            }
          }
          activeProvider = candidate;
          break;
        } catch (err) {
          if (isAbortError(err, options?.signal)) {
            throw err;
          }
          lastError = err;
        }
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
          provider: activeProvider,
          cues,
          translatedTexts,
        };
      }
      throw lastError instanceof Error && !lastError.message.toLowerCase().includes('failed to fetch')
        ? lastError
        : new Error('Tạm không kết nối được máy chủ dịch. Vui lòng thử lại sau.');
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
      nonEmptyIndices.length,
      [...translatedTexts],
      activeProvider
    );
  }

  return {
    vtt: buildRebuiltVtt(),
    translatedCount: doneCount,
    skippedAlreadyTarget: false,
    partial: failedBatches > 0,
    failedBatches,
    provider: activeProvider,
    cues,
    translatedTexts,
  };
}
