import { assertSafeExternalUrl } from '@/lib/security';
import { DEFAULT_SOURCES } from '@/lib/sources/defaults';
import type { SourceConfig } from '@/lib/types';

export function sanitizeSourcesInput(rawSources: unknown): SourceConfig[] {
  if (!Array.isArray(rawSources) || rawSources.length === 0) {
    return DEFAULT_SOURCES;
  }

  const valid: SourceConfig[] = [];
  for (const item of rawSources) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<SourceConfig>;
    if (!s.id || !s.name || !s.baseUrl) continue;
    if (
      s.adapter !== 'ophim-v1' &&
      s.adapter !== 'nguonc-v1' &&
      s.adapter !== 'vsmov-v1'
    ) {
      continue;
    }

    try {
      const safeBase = assertSafeExternalUrl(s.baseUrl);
      let safeCdn: string | undefined;
      if (s.imageCdn) {
        safeCdn = assertSafeExternalUrl(s.imageCdn).toString().replace(/\/+$/, '');
      }
      valid.push({
        id: String(s.id),
        name: String(s.name),
        baseUrl: safeBase.toString().replace(/\/+$/, ''),
        imageCdn: safeCdn,
        adapter: s.adapter,
        enabled: Boolean(s.enabled),
        builtIn: Boolean(s.builtIn),
        priority: typeof s.priority === 'number' ? s.priority : 99,
        supportsHls: Boolean(s.supportsHls),
      });
    } catch {
      // Skip unsafe or malformed source URLs
    }
  }

  return valid.length > 0 ? valid : DEFAULT_SOURCES;
}
