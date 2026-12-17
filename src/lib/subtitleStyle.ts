import type {
  SubtitleEdgeStyle,
  SubtitleFontKey,
  SubtitleStylePrefs,
} from './types';

export const SUBTITLE_FONT_OPTIONS: readonly {
  key: SubtitleFontKey;
  label: string;
  css: string;
}[] = [
  {
    key: 'sans',
    label: 'Mặc định (Sans)',
    css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
  {
    key: 'arial',
    label: 'Arial',
    css: 'Arial, Helvetica, sans-serif',
  },
  {
    key: 'tahoma',
    label: 'Tahoma',
    css: 'Tahoma, Geneva, sans-serif',
  },
  {
    key: 'serif',
    label: 'Serif (Times)',
    css: 'Georgia, "Times New Roman", serif',
  },
  {
    key: 'mono',
    label: 'Monospace',
    css: '"Courier New", Consolas, monospace',
  },
  {
    key: 'verdana',
    label: 'Verdana',
    css: 'Verdana, Geneva, sans-serif',
  },
];

export const DEFAULT_SUBTITLE_STYLE: SubtitleStylePrefs = {
  fontSizePx: 18,
  fontFamily: 'sans',
  color: '#f8fafc',
  backgroundColor: '#0d0e12',
  backgroundOpacity: 80,
  edgeStyle: 'shadow',
  edgeColor: '#000000',
  bold: false,
  italic: false,
  underline: false,
};

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  const shortMatch = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return fallback;
}

export function hexToRgba(hex: string, opacityPercent: number): string {
  const safeOpacity = Number.isFinite(opacityPercent)
    ? Math.min(100, Math.max(0, opacityPercent))
    : 80;
  if (safeOpacity <= 0) {
    return 'transparent';
  }
  const safeHex = sanitizeHexColor(hex, '#0d0e12');
  const r = parseInt(safeHex.slice(1, 3), 16);
  const g = parseInt(safeHex.slice(3, 5), 16);
  const b = parseInt(safeHex.slice(5, 7), 16);
  const alpha = Number((safeOpacity / 100).toFixed(2));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildSubtitleTextShadow(
  edgeStyle: SubtitleEdgeStyle,
  edgeColor: string
): string {
  const c = sanitizeHexColor(edgeColor, '#000000');
  if (edgeStyle === 'none') {
    return 'none';
  }
  if (edgeStyle === 'thin') {
    return [
      `-1px -1px 0 ${c}`,
      `0 -1px 0 ${c}`,
      `1px -1px 0 ${c}`,
      `-1px 0 0 ${c}`,
      `1px 0 0 ${c}`,
      `-1px 1px 0 ${c}`,
      `0 1px 0 ${c}`,
      `1px 1px 0 ${c}`,
    ].join(', ');
  }
  if (edgeStyle === 'thick') {
    return [
      `-2px -2px 0 ${c}`,
      `0 -2px 0 ${c}`,
      `2px -2px 0 ${c}`,
      `-2px 0 0 ${c}`,
      `2px 0 0 ${c}`,
      `-2px 2px 0 ${c}`,
      `0 2px 0 ${c}`,
      `2px 2px 0 ${c}`,
      `0 -1px 0 ${c}`,
      `-1px 0 0 ${c}`,
      `1px 0 0 ${c}`,
      `0 1px 0 ${c}`,
      `0 2px 5px ${c}`,
    ].join(', ');
  }
  return `0 2px 4px ${c}`;
}

export function normalizeSubtitleStyle(
  partial?: Partial<SubtitleStylePrefs>
): SubtitleStylePrefs {
  const fontKeys = new Set<SubtitleFontKey>(SUBTITLE_FONT_OPTIONS.map((f) => f.key));
  const edgeKeys = new Set<SubtitleEdgeStyle>(['none', 'shadow', 'thin', 'thick']);

  const rawSize = Number(partial?.fontSizePx);
  const fontSizePx = Number.isFinite(rawSize)
    ? Math.min(44, Math.max(12, Math.round(rawSize)))
    : DEFAULT_SUBTITLE_STYLE.fontSizePx;

  const fontFamily =
    partial?.fontFamily && fontKeys.has(partial.fontFamily)
      ? partial.fontFamily
      : DEFAULT_SUBTITLE_STYLE.fontFamily;

  const rawOpacity = Number(partial?.backgroundOpacity);
  const backgroundOpacity = Number.isFinite(rawOpacity)
    ? Math.min(100, Math.max(0, Math.round(rawOpacity)))
    : DEFAULT_SUBTITLE_STYLE.backgroundOpacity;

  const edgeStyle =
    partial?.edgeStyle && edgeKeys.has(partial.edgeStyle)
      ? partial.edgeStyle
      : DEFAULT_SUBTITLE_STYLE.edgeStyle;

  return {
    fontSizePx,
    fontFamily,
    color: sanitizeHexColor(partial?.color, DEFAULT_SUBTITLE_STYLE.color),
    backgroundColor: sanitizeHexColor(
      partial?.backgroundColor,
      DEFAULT_SUBTITLE_STYLE.backgroundColor
    ),
    backgroundOpacity,
    edgeStyle,
    edgeColor: sanitizeHexColor(partial?.edgeColor, DEFAULT_SUBTITLE_STYLE.edgeColor),
    bold: typeof partial?.bold === 'boolean' ? partial.bold : DEFAULT_SUBTITLE_STYLE.bold,
    italic:
      typeof partial?.italic === 'boolean' ? partial.italic : DEFAULT_SUBTITLE_STYLE.italic,
    underline:
      typeof partial?.underline === 'boolean'
        ? partial.underline
        : DEFAULT_SUBTITLE_STYLE.underline,
  };
}

export function getSubtitleFontCss(fontFamily: SubtitleFontKey): string {
  return (
    SUBTITLE_FONT_OPTIONS.find((item) => item.key === fontFamily)?.css ||
    SUBTITLE_FONT_OPTIONS[0].css
  );
}

export function buildSubtitleCueCssVars(
  style: SubtitleStylePrefs
): Record<string, string> {
  const s = normalizeSubtitleStyle(style);
  return {
    '--cue-font-size': `${s.fontSizePx}px`,
    '--cue-font-family': getSubtitleFontCss(s.fontFamily),
    '--cue-color': s.color,
    '--cue-bg': hexToRgba(s.backgroundColor, s.backgroundOpacity),
    '--cue-text-shadow': buildSubtitleTextShadow(s.edgeStyle, s.edgeColor),
    '--cue-font-weight': s.bold ? '700' : '400',
    '--cue-font-style': s.italic ? 'italic' : 'normal',
    '--cue-text-decoration': s.underline ? 'underline' : 'none',
  };
}

export function buildSubtitlePreviewCss(style: SubtitleStylePrefs): {
  fontSize: string;
  fontFamily: string;
  color: string;
  backgroundColor: string;
  textShadow: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  textDecoration: 'none' | 'underline';
} {
  const s = normalizeSubtitleStyle(style);
  return {
    fontSize: `${s.fontSizePx}px`,
    fontFamily: getSubtitleFontCss(s.fontFamily),
    color: s.color,
    backgroundColor: hexToRgba(s.backgroundColor, s.backgroundOpacity),
    textShadow: buildSubtitleTextShadow(s.edgeStyle, s.edgeColor),
    fontWeight: s.bold ? 700 : 400,
    fontStyle: s.italic ? 'italic' : 'normal',
    textDecoration: s.underline ? 'underline' : 'none',
  };
}
