export function parseVttTimestampToMs(ts: string): number {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length < 2 || parts.length > 3) return 0;

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (parts.length === 3) {
    hours = Number(parts[0]) || 0;
    minutes = Number(parts[1]) || 0;
    seconds = Number(parts[2]) || 0;
  } else {
    minutes = Number(parts[0]) || 0;
    seconds = Number(parts[1]) || 0;
  }

  return Math.max(0, Math.round((hours * 3600 + minutes * 60 + seconds) * 1000));
}

export function formatMsToVttTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const hours = Math.floor(clamped / 3_600_000);
  const minutes = Math.floor((clamped % 3_600_000) / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  const millis = clamped % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

const TIMING_LINE_RE =
  /^(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}(.*)$/;

export function srtToVtt(rawText: string): string {
  const withoutBom = rawText.replace(/^\uFEFF/, '');
  const normalized = withoutBom.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  if (!normalized) {
    return 'WEBVTT\n\n';
  }

  if (/^WEBVTT\b/i.test(normalized)) {
    return normalized + '\n';
  }

  const lines = normalized.split('\n');
  const out: string[] = ['WEBVTT', ''];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip pure SRT cue index lines immediately preceding a timing line
    if (/^\d+$/.test(trimmed) && i + 1 < lines.length && TIMING_LINE_RE.test(lines[i + 1].trim())) {
      continue;
    }

    if (TIMING_LINE_RE.test(trimmed)) {
      const converted = trimmed.replace(
        /^((?:\d{1,2}:)?\d{1,2}:\d{2})[.,](\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2})[.,](\d{1,3})(.*)$/,
        (_, sMain: string, sMs: string, eMain: string, eMs: string, rest: string) => {
          const start = formatMsToVttTimestamp(parseVttTimestampToMs(`${sMain}.${sMs.padEnd(3, '0')}`));
          const end = formatMsToVttTimestamp(parseVttTimestampToMs(`${eMain}.${eMs.padEnd(3, '0')}`));
          return `${start} --> ${end}${rest}`;
        }
      );
      out.push(converted);
      continue;
    }

    // Strip ASS inline override tags {\...} while preserving text
    out.push(line.replace(/\{\\[^}]*\}/g, ''));
  }

  return out.join('\n') + '\n';
}

export function shiftVttTimestamps(vttText: string, offsetSeconds: number): string {
  if (!offsetSeconds) return vttText;
  const deltaMs = Math.round(offsetSeconds * 1000);
  const lines = vttText.replace(/\r\n/g, '\n').split('\n');

  const shifted = lines.map((line) => {
    const trimmed = line.trim();
    if (!TIMING_LINE_RE.test(trimmed)) return line;

    return trimmed.replace(
      /^((?:\d{1,2}:)?\d{1,2}:\d{2})[.,](\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2})[.,](\d{1,3})(.*)$/,
      (_, sMain: string, sMs: string, eMain: string, eMs: string, rest: string) => {
        const startMs = parseVttTimestampToMs(`${sMain}.${sMs.padEnd(3, '0')}`) + deltaMs;
        const endMs = parseVttTimestampToMs(`${eMain}.${eMs.padEnd(3, '0')}`) + deltaMs;
        const safeStart = Math.max(0, startMs);
        const safeEnd = Math.max(safeStart + 100, endMs);
        return `${formatMsToVttTimestamp(safeStart)} --> ${formatMsToVttTimestamp(safeEnd)}${rest}`;
      }
    );
  });

  return shifted.join('\n');
}
