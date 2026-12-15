import type { UnifiedMovie } from './types';

export const POPULAR_SEARCH_CHIPS = [
  'Avengers',
  'Studio Ghibli',
  'Spider-Man',
  'Conan',
  'Naruto',
  'Iron Man',
  'Kinh dị',
  'Hàn Quốc',
] as const;

function cleanChipBaseTitle(raw: string): string {
  const withoutPart = raw
    .replace(/\((?:Phần|Season|Mùa|Tập)[^)]*\)/gi, '')
    .trim();
  const colonIdx = withoutPart.indexOf(':');
  const candidate =
    colonIdx >= 3 ? withoutPart.slice(0, colonIdx).trim() : withoutPart;
  return candidate.length >= 3 ? candidate : raw.trim();
}

export function buildRelatedSearchChips(
  query: string,
  items: readonly Pick<UnifiedMovie, 'name' | 'originName'>[],
  maxCount = 8
): string[] {
  const limit = Math.max(0, Math.floor(maxCount));
  if (limit === 0) return [];

  if (!items || items.length === 0) {
    return POPULAR_SEARCH_CHIPS.slice(0, limit);
  }

  const normalizedQuery = query.trim().toLowerCase();
  const seen = new Set<string>();
  const chips: string[] = [];

  for (const item of items) {
    const label = cleanChipBaseTitle(item.name || item.originName || '');
    if (!label) continue;
    const key = label.toLowerCase();
    if (key === normalizedQuery || seen.has(key)) continue;
    seen.add(key);
    chips.push(label);
    if (chips.length >= limit) break;
  }

  if (chips.length === 0) {
    return POPULAR_SEARCH_CHIPS.slice(0, limit);
  }

  return chips;
}
