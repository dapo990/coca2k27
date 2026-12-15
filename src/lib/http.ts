const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
};

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || status === 429;
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = String((err as Error).message || '');
  const cause = (err as { cause?: { code?: string } }).cause;
  const code = cause?.code || '';
  return (
    code === 'UND_ERR_SOCKET' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    msg.includes('fetch failed') ||
    msg.includes('socket')
  );
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 8000, headers, ...rest } = init;
  const mergedHeaders = {
    ...DEFAULT_HEADERS,
    ...(headers as Record<string, string> | undefined),
  };

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        ...rest,
        headers: mergedHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (attempt === 0 && isRetryableStatus(response.status)) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isRetryableError(err)) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Request failed');
}

export async function fetchJsonWithRetry<T>(
  url: string,
  timeoutMs = 8000
): Promise<T> {
  const response = await fetchWithRetry(url, {
    timeoutMs,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} từ ${new URL(url).hostname}`);
  }
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Phản hồi không phải JSON từ ${new URL(url).hostname}`);
  }
}
