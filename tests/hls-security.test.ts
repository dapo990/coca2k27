import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  HlsConfig,
  Loader,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderContextType,
  LoaderStats,
} from 'hls.js';
import {
  buildSegmentProxyUrl,
  createSmartHlsLoaderClass,
  isExternalSegmentUrl,
  normalizeWorkerHlsBase,
  normalizeWorkerSegmentBase,
  normalizeWorkerSubtitleBase,
} from '../src/lib/hlsTransport';
import {
  parseVariantPlaylist,
  resolveHlsUrl,
  rewriteM3u8Manifest,
} from '../src/lib/hls';
import { assertSafeExternalUrl } from '../src/lib/security';

test('assertSafeExternalUrl blocks localhost, private IPs, and non-http protocols', () => {
  assert.throws(() => assertSafeExternalUrl('http://localhost:3000/test'));
  assert.throws(() => assertSafeExternalUrl('http://127.0.0.1:8080/a.m3u8'));
  assert.throws(() => assertSafeExternalUrl('http://192.168.1.1/index.m3u8'));
  assert.throws(() => assertSafeExternalUrl('http://10.0.0.5/index.m3u8'));
  assert.throws(() => assertSafeExternalUrl('http://169.254.169.254/latest'));
  assert.throws(() => assertSafeExternalUrl('file:///etc/passwd'));

  const ok = assertSafeExternalUrl('https://a.kvp1202.com/20261215/QBvJnlLH/index.m3u8');
  assert.equal(ok.hostname, 'a.kvp1202.com');
});

test('resolveHlsUrl resolves relative paths against final manifest URL', () => {
  assert.equal(
    resolveHlsUrl('https://a.kvp1202.com/20261215/QBvJnlLH/index.m3u8', '3500kb/hls/index.m3u8'),
    'https://a.kvp1202.com/20261215/QBvJnlLH/3500kb/hls/index.m3u8'
  );
});

test('rewriteM3u8Manifest rewrites master variants and strips minority ad discontinuity block', () => {
  const master = [
    '#EXTM3U',
    '#EXT-X-STREAM-INF:BANDWIDTH=3500000,RESOLUTION=1920x1080',
    '3500kb/hls/index.m3u8',
  ].join('\n');

  const rewrittenMaster = rewriteM3u8Manifest(
    master,
    'https://cdn.example.com/movie/index.m3u8',
    {
      proxyBase: '/api/proxy/hls',
      segmentProxyBase: '/api/proxy/segment',
      proxySegments: true,
      stripAds: true,
    }
  );
  assert.match(
    rewrittenMaster,
    /\/api\/proxy\/hls\?url=https%3A%2F%2Fcdn\.example\.com%2Fmovie%2F3500kb%2Fhls%2Findex\.m3u8/
  );

  const variantWithAd = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-TARGETDURATION:8',
    '#EXTINF:5.0,',
    'seg1.ts',
    '#EXTINF:5.0,',
    'seg2.ts',
    '#EXTINF:5.0,',
    'seg3.ts',
    '#EXTINF:5.0,',
    'seg4.ts',
    '#EXT-X-DISCONTINUITY',
    '#EXTINF:3.0,',
    'https://ad.tracker.example/promo/ad1.ts',
    '#EXTINF:3.0,',
    'https://ad.tracker.example/promo/ad2.ts',
    '#EXT-X-DISCONTINUITY',
    '#EXTINF:5.0,',
    'seg5.ts',
    '#EXT-X-ENDLIST',
  ].join('\n');

  const cleanVariant = rewriteM3u8Manifest(
    variantWithAd,
    'https://cdn.example.com/movie/3500kb/hls/index.m3u8',
    {
      proxyBase: '/api/proxy/hls',
      segmentProxyBase: '/api/proxy/segment',
      proxySegments: false,
      stripAds: true,
    }
  );
  assert.equal(cleanVariant.includes('ad1.ts'), false);
  assert.equal(cleanVariant.includes('seg5.ts'), true);
});

test('parseVariantPlaylist extracts sorted variants and AES-128 key info', () => {
  const variant = [
    '#EXTM3U',
    '#EXT-X-KEY:METHOD=AES-128,URI="enc.key",IV=0x00000000000000000000000000000001',
    '#EXTINF:4.5,',
    '001.ts',
  ].join('\n');

  const parsed = parseVariantPlaylist(variant, 'https://cdn.example.com/hls/index.m3u8');
  assert.equal(parsed.isMaster, false);
  assert.equal(parsed.segments.length, 1);
  assert.equal(parsed.segments[0].url, 'https://cdn.example.com/hls/001.ts');
  assert.equal(parsed.segments[0].key?.method, 'AES-128');
  assert.equal(parsed.segments[0].key?.uri, 'https://cdn.example.com/hls/enc.key');
});

test('rewriteM3u8Manifest propagates stripAds and proxySegments flags to nested playlists', () => {
  const master = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac",NAME="Default",URI="audio/index.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=3500000,RESOLUTION=1920x1080',
    '1080p/index.m3u8',
  ].join('\n');

  const rewrittenDirectSegments = rewriteM3u8Manifest(
    master,
    'https://cdn.example.com/movie/index.m3u8',
    {
      proxyBase: '/api/proxy/hls',
      segmentProxyBase: '/api/proxy/segment',
      proxySegments: false,
      stripAds: true,
    }
  );

  assert.equal(rewrittenDirectSegments.includes('stripAds=1&proxySegments=0'), true);
  assert.match(rewrittenDirectSegments, /URI="\/api\/proxy\/hls\?url=https%3A%2F%2Fcdn\.example\.com%2Fmovie%2Faudio%2Findex\.m3u8&stripAds=1&proxySegments=0"/);
});

test('isExternalSegmentUrl and buildSegmentProxyUrl classify local proxy vs external CDN URLs', () => {
  assert.equal(isExternalSegmentUrl('/api/proxy/hls?url=foo', 'https://app.example.com'), false);
  assert.equal(isExternalSegmentUrl('https://app.example.com/api/proxy/hls?url=foo', 'https://app.example.com'), false);
  assert.equal(isExternalSegmentUrl('blob:https://app.example.com/123', 'https://app.example.com'), false);
  assert.equal(isExternalSegmentUrl('https://cdn.phim.example/seg1.ts', 'https://app.example.com'), true);
  assert.equal(
    buildSegmentProxyUrl('https://cdn.phim.example/seg1.ts?a=1'),
    '/api/proxy/segment?url=https%3A%2F%2Fcdn.phim.example%2Fseg1.ts%3Fa%3D1'
  );
});

function createMockStats(): LoaderStats {
  return {
    aborted: false,
    loaded: 0,
    retry: 0,
    total: 0,
    chunkCount: 0,
    bwEstimate: 0,
    loading: { start: 0, first: 0, end: 0 },
    parsing: { start: 0, end: 0 },
    buffering: { start: 0, first: 0, end: 0 },
  };
}

function makeFakePngTsBuffer(): ArrayBuffer {
  const bytes = new Uint8Array(498 + 188 * 3);
  bytes[0] = 0x89;
  bytes[1] = 0x50;
  bytes[2] = 0x4e;
  bytes[3] = 0x47;
  bytes[498] = 0x47;
  bytes[498 + 188] = 0x47;
  bytes[498 + 376] = 0x47;
  return bytes.buffer;
}

test('SmartHlsLoader loads external segments direct-first, strips PNG headers, and falls back seamlessly', () => {
  const loadedUrls: string[] = [];
  const behavior: Record<string, 'success' | 'png-ts' | 'error' | 'timeout'> = {};
  let pendingCallbacks: LoaderCallbacks<LoaderContext> | null = null;
  let pendingContext: LoaderContext | null = null;

  class MockBaseLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null;
    stats: LoaderStats = createMockStats();
    abort(): void {}
    destroy(): void {}
    load(
      context: LoaderContext,
      _config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>
    ): void {
      this.context = context;
      loadedUrls.push(context.url);
      pendingContext = context;
      pendingCallbacks = callbacks;
      const mode = behavior[context.url] || 'success';
      if (mode === 'error') {
        callbacks.onError({ code: 0, text: 'CORS error' }, context, null, this.stats);
        return;
      }
      if (mode === 'timeout') {
        callbacks.onTimeout(this.stats, context, null);
        return;
      }
      const data = mode === 'png-ts' ? makeFakePngTsBuffer() : new Uint8Array([0x47, 0x00]).buffer;
      callbacks.onSuccess({ url: context.url, data }, this.stats, context, null);
    }
  }

  const dummyConfig = {} as HlsConfig;
  const dummyLoaderConfig = {} as LoaderConfiguration;
  const baseCtx = {
    url: '',
    responseType: 'arraybuffer',
    type: 'media-fragment' as LoaderContextType,
  };

  // 1) Manifest proxy pass-through + direct external segment + fake PNG stripping
  const state1 = { useProxyFallback: false };
  let fallbackCount1 = 0;
  let strippedObserved = 0;
  const SmartLoader1 = createSmartHlsLoaderClass(MockBaseLoader, {
    state: state1,
    currentOrigin: 'https://coca2k27.vercel.app',
    onFallbackToProxy: () => {
      fallbackCount1++;
    },
    onDirectSuccess: (stripped) => {
      strippedObserved = stripped;
    },
  });

  const loader1 = new SmartLoader1(dummyConfig);
  let successBytes: Uint8Array | null = null;
  loader1.load(
    { ...baseCtx, url: '/api/proxy/hls?url=abc', responseType: 'text' },
    dummyLoaderConfig,
    {
      onSuccess: () => {},
      onError: () => assert.fail('Manifest should not error'),
      onTimeout: () => assert.fail('Manifest should not timeout'),
    }
  );
  assert.equal(loadedUrls[0], '/api/proxy/hls?url=abc');

  behavior['https://cdn.vsmov.com/seg1.ts'] = 'png-ts';
  loader1.load({ ...baseCtx, url: 'https://cdn.vsmov.com/seg1.ts' }, dummyLoaderConfig, {
    onSuccess: (resp) => {
      successBytes = new Uint8Array(resp.data as ArrayBuffer);
    },
    onError: () => assert.fail('Direct segment should succeed'),
    onTimeout: () => assert.fail('Direct segment should not timeout'),
  });
  assert.equal(loadedUrls[1], 'https://cdn.vsmov.com/seg1.ts');
  assert.equal(strippedObserved, 498);
  assert.equal(successBytes?.[0], 0x47);
  assert.equal(successBytes?.byteLength, 188 * 3);
  assert.equal(fallbackCount1, 0);

  // 2) Direct error -> immediate seamless retry via /api/proxy/segment + sticky fallback state
  loadedUrls.length = 0;
  const state2 = { useProxyFallback: false };
  let fallbackCount2 = 0;
  const SmartLoader2 = createSmartHlsLoaderClass(MockBaseLoader, {
    state: state2,
    currentOrigin: 'https://coca2k27.vercel.app',
    onFallbackToProxy: () => {
      fallbackCount2++;
    },
  });
  const loader2 = new SmartLoader2(dummyConfig);
  behavior['https://blocked.cdn/seg1.ts'] = 'error';
  let retriedUrl = '';
  loader2.load({ ...baseCtx, url: 'https://blocked.cdn/seg1.ts' }, dummyLoaderConfig, {
    onSuccess: (resp) => {
      retriedUrl = resp.url;
    },
    onError: () => assert.fail('Fallback should recover'),
    onTimeout: () => assert.fail('Fallback should not timeout'),
  });
  assert.deepEqual(loadedUrls, [
    'https://blocked.cdn/seg1.ts',
    '/api/proxy/segment?url=https%3A%2F%2Fblocked.cdn%2Fseg1.ts',
  ]);
  assert.equal(retriedUrl, '/api/proxy/segment?url=https%3A%2F%2Fblocked.cdn%2Fseg1.ts');
  assert.equal(fallbackCount2, 1);
  assert.equal(state2.useProxyFallback, true);

  // Subsequent segment goes straight to /api/proxy/segment without wasting another direct attempt
  loadedUrls.length = 0;
  loader2.load({ ...baseCtx, url: 'https://blocked.cdn/seg2.ts' }, dummyLoaderConfig, {
    onSuccess: (resp) => {
      retriedUrl = resp.url;
    },
    onError: () => {},
    onTimeout: () => {},
  });
  assert.deepEqual(loadedUrls, ['/api/proxy/segment?url=https%3A%2F%2Fblocked.cdn%2Fseg2.ts']);
  assert.equal(fallbackCount2, 1);

  // 3) Direct timeout -> proxy retry
  loadedUrls.length = 0;
  const SmartLoader3 = createSmartHlsLoaderClass(MockBaseLoader, {
    state: { useProxyFallback: false },
    currentOrigin: 'https://coca2k27.vercel.app',
  });
  const loader3 = new SmartLoader3(dummyConfig);
  behavior['https://slow.cdn/seg1.ts'] = 'timeout';
  let timeoutRecovered = false;
  loader3.load({ ...baseCtx, url: 'https://slow.cdn/seg1.ts' }, dummyLoaderConfig, {
    onSuccess: () => {
      timeoutRecovered = true;
    },
    onError: () => assert.fail('Should recover on timeout'),
    onTimeout: () => assert.fail('Should recover via proxy'),
  });
  assert.equal(timeoutRecovered, true);
  assert.equal(loadedUrls.length, 2);

  // 4) abort() before delayed error prevents ghost proxy fallback
  loadedUrls.length = 0;
  let delayedErrorForwarded = false;
  class DelayedErrorLoader extends MockBaseLoader {
    override load(
      context: LoaderContext,
      _config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>
    ): void {
      this.context = context;
      loadedUrls.push(context.url);
      pendingContext = context;
      pendingCallbacks = callbacks;
    }
  }
  const SmartLoader4 = createSmartHlsLoaderClass(DelayedErrorLoader, {
    state: { useProxyFallback: false },
    currentOrigin: 'https://coca2k27.vercel.app',
  });
  const loader4 = new SmartLoader4(dummyConfig);
  loader4.load({ ...baseCtx, url: 'https://aborted.cdn/seg1.ts' }, dummyLoaderConfig, {
    onSuccess: () => {},
    onError: () => {
      delayedErrorForwarded = true;
    },
    onTimeout: () => {},
  });
  loader4.abort();
  pendingCallbacks?.onError(
    { code: 0, text: 'aborted' },
    pendingContext!,
    null,
    createMockStats()
  );
  assert.deepEqual(loadedUrls, ['https://aborted.cdn/seg1.ts']);
  assert.equal(delayedErrorForwarded, true);

  // 5) Worker normalization + allowProxyFallback:false notifies onDirectBlocked without hitting Vercel proxy
  assert.equal(normalizeWorkerSegmentBase(''), null);
  assert.equal(normalizeWorkerSegmentBase('ftp://bad.host'), null);
  assert.equal(
    normalizeWorkerSegmentBase('https://phimgop-proxy.demo.workers.dev/'),
    'https://phimgop-proxy.demo.workers.dev/segment'
  );
  assert.equal(
    normalizeWorkerSegmentBase('https://phimgop-proxy.demo.workers.dev/segment/'),
    'https://phimgop-proxy.demo.workers.dev/segment'
  );

  loadedUrls.length = 0;
  let directBlockedCount = 0;
  let workerErrorForwarded = false;
  const SmartLoaderZeroVercel = createSmartHlsLoaderClass(MockBaseLoader, {
    state: { useProxyFallback: false },
    currentOrigin: 'https://coca2k27.vercel.app',
    allowProxyFallback: false,
    onDirectBlocked: () => {
      directBlockedCount++;
    },
  });
  const loaderZero = new SmartLoaderZeroVercel(dummyConfig);
  behavior['https://blocked.cdn/no-proxy.ts'] = 'error';
  loaderZero.load({ ...baseCtx, url: 'https://blocked.cdn/no-proxy.ts' }, dummyLoaderConfig, {
    onSuccess: () => assert.fail('Should not succeed when direct blocked & proxy disallowed'),
    onError: () => {
      workerErrorForwarded = true;
    },
    onTimeout: () => {},
  });
  assert.deepEqual(loadedUrls, ['https://blocked.cdn/no-proxy.ts']);
  assert.equal(directBlockedCount, 1);
  assert.equal(workerErrorForwarded, true);

  // 6) External Cloudflare Worker segmentProxyBase routes fallback segments away from Vercel
  loadedUrls.length = 0;
  const SmartLoaderWorker = createSmartHlsLoaderClass(MockBaseLoader, {
    state: { useProxyFallback: false },
    currentOrigin: 'https://coca2k27.vercel.app',
    segmentProxyBase: 'https://phimgop-proxy.demo.workers.dev/segment',
  });
  const loaderWorker = new SmartLoaderWorker(dummyConfig);
  behavior['https://blocked.cdn/worker.ts'] = 'error';
  let workerResolvedUrl = '';
  loaderWorker.load({ ...baseCtx, url: 'https://blocked.cdn/worker.ts' }, dummyLoaderConfig, {
    onSuccess: (resp) => {
      workerResolvedUrl = resp.url;
    },
    onError: () => assert.fail('Worker proxy should recover'),
    onTimeout: () => {},
  });
  assert.equal(
    workerResolvedUrl,
    'https://phimgop-proxy.demo.workers.dev/segment?url=https%3A%2F%2Fblocked.cdn%2Fworker.ts'
  );
});

test('rewriteM3u8Manifest routes segments and keys to external Cloudflare Worker when configured', () => {
  const variant = [
    '#EXTM3U',
    '#EXT-X-KEY:METHOD=AES-128,URI="enc.key"',
    '#EXTINF:4.0,',
    'part1.ts',
    '#EXTINF:4.0,',
    'part2.ts',
  ].join('\n');

  const rewritten = rewriteM3u8Manifest(variant, 'https://cdn.example.com/hls/index.m3u8', {
    proxyBase: '/api/proxy/hls',
    segmentProxyBase: 'https://dawn-frost.workers.dev/segment',
    proxySegments: true,
    stripAds: true,
  });

  assert.equal(rewritten.includes('/api/proxy/segment'), false);
  assert.equal(
    rewritten.includes(
      'URI="https://dawn-frost.workers.dev/segment?url=https%3A%2F%2Fcdn.example.com%2Fhls%2Fenc.key"'
    ),
    true
  );
  assert.equal(
    rewritten.includes(
      'https://dawn-frost.workers.dev/segment?url=https%3A%2F%2Fcdn.example.com%2Fhls%2Fpart1.ts'
    ),
    true
  );
});

test('normalizeWorkerHlsBase & normalizeWorkerSubtitleBase derive endpoints and SmartHlsLoader skips double-wrapping Worker URLs', () => {
  assert.equal(normalizeWorkerHlsBase(''), null);
  assert.equal(normalizeWorkerHlsBase('ftp://bad.host'), null);
  assert.equal(
    normalizeWorkerHlsBase('https://dawn-frost.workers.dev/segment/'),
    'https://dawn-frost.workers.dev/hls'
  );
  assert.equal(
    normalizeWorkerSubtitleBase('https://dawn-frost.workers.dev/hls'),
    'https://dawn-frost.workers.dev/subtitle'
  );
  assert.equal(
    normalizeWorkerSegmentBase('https://dawn-frost.workers.dev/subtitle/'),
    'https://dawn-frost.workers.dev/segment'
  );

  const loadedUrls: string[] = [];
  class RecordingLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null;
    stats: LoaderStats = createMockStats();
    abort(): void {}
    destroy(): void {}
    load(
      context: LoaderContext,
      _config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>
    ): void {
      this.context = context;
      loadedUrls.push(context.url);
      callbacks.onSuccess({ url: context.url, data: new Uint8Array([0x47]).buffer }, this.stats, context, null);
    }
  }

  const SmartLoader = createSmartHlsLoaderClass(RecordingLoader, {
    state: { useProxyFallback: true },
    currentOrigin: 'https://coca2k27.vercel.app',
    segmentProxyBase: 'https://dawn-frost.workers.dev/segment',
  });
  const loader = new SmartLoader({} as HlsConfig);
  const ctx = {
    url: 'https://dawn-frost.workers.dev/hls?url=https%3A%2F%2Fcdn.example.com%2F1080p.m3u8',
    responseType: 'text',
    type: 'manifest' as LoaderContextType,
  };
  loader.load(ctx, {} as LoaderConfiguration, {
    onSuccess: () => {},
    onError: () => assert.fail('Worker manifest URL should pass through'),
    onTimeout: () => assert.fail('Worker manifest URL should not timeout'),
  });
  loader.load(
    { ...ctx, url: 'https://dawn-frost.workers.dev/segment?url=https%3A%2F%2Fcdn.example.com%2F1.ts', type: 'media-fragment' as LoaderContextType },
    {} as LoaderConfiguration,
    {
      onSuccess: () => {},
      onError: () => assert.fail('Worker segment URL should pass through'),
      onTimeout: () => assert.fail('Worker segment URL should not timeout'),
    }
  );
  assert.deepEqual(loadedUrls, [
    'https://dawn-frost.workers.dev/hls?url=https%3A%2F%2Fcdn.example.com%2F1080p.m3u8',
    'https://dawn-frost.workers.dev/segment?url=https%3A%2F%2Fcdn.example.com%2F1.ts',
  ]);
});

test('cloudflare-worker /health, /hls, and /subtitle handle manifests, ad stripping, SRT->VTT, and SSRF blocks', async () => {
  const workerMod = await import('../cloudflare-worker/src/index.js');
  const worker = workerMod.default as { fetch: (req: Request, env?: Record<string, string>) => Promise<Response> };

  const healthRes = await worker.fetch(new Request('https://worker.test/health'));
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { ok: boolean; routes: string[] };
  assert.equal(healthJson.ok, true);
  assert.deepEqual(healthJson.routes, ['/health', '/segment', '/hls', '/subtitle']);

  const missingHls = await worker.fetch(new Request('https://worker.test/hls'));
  assert.equal(missingHls.status, 400);
  const blockedSub = await worker.fetch(
    new Request('https://worker.test/subtitle?url=http%3A%2F%2F127.0.0.1%2Fsub.srt')
  );
  assert.equal(blockedSub.status, 403);

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (targetUrl.includes('master.m3u8')) {
        return new Response(
          '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=2000000\n720p/index.m3u8\n',
          { status: 200 }
        );
      }
      if (targetUrl.includes('variant.m3u8')) {
        return new Response(
          [
            '#EXTM3U',
            '#EXTINF:5.0,',
            's1.ts',
            '#EXTINF:5.0,',
            's2.ts',
            '#EXTINF:5.0,',
            's3.ts',
            '#EXTINF:5.0,',
            's4.ts',
            '#EXT-X-DISCONTINUITY',
            '#EXTINF:3.0,',
            'https://ad.example/promo.ts',
            '#EXT-X-DISCONTINUITY',
            '#EXTINF:5.0,',
            's5.ts',
            '#EXT-X-ENDLIST',
          ].join('\n'),
          { status: 200 }
        );
      }
      if (targetUrl.includes('vi.srt')) {
        return new Response('1\n00:00:01,000 --> 00:00:03,500\n{\\an8}Xin chao\n', { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    const masterRes = await worker.fetch(
      new Request(
        'https://worker.test/hls?url=https%3A%2F%2Fcdn.example.com%2Fmaster.m3u8&stripAds=1&proxySegments=0'
      )
    );
    assert.equal(masterRes.status, 200);
    const masterText = await masterRes.text();
    assert.match(
      masterText,
      /https:\/\/worker\.test\/hls\?url=https%3A%2F%2Fcdn\.example\.com%2F720p%2Findex\.m3u8&stripAds=1&proxySegments=0/
    );

    const variantRes = await worker.fetch(
      new Request(
        'https://worker.test/hls?url=https%3A%2F%2Fcdn.example.com%2Fmovie%2Fhls%2Fvariant.m3u8&stripAds=1&proxySegments=1'
      )
    );
    assert.equal(variantRes.status, 200);
    const variantText = await variantRes.text();
    assert.equal(variantText.includes('promo.ts'), false);
    assert.equal(
      variantText.includes(
        'https://worker.test/segment?url=https%3A%2F%2Fcdn.example.com%2Fmovie%2Fhls%2Fs5.ts'
      ),
      true
    );

    const subRes = await worker.fetch(
      new Request('https://worker.test/subtitle?url=https%3A%2F%2Fcdn.example.com%2Fvi.srt')
    );
    assert.equal(subRes.status, 200);
    assert.equal(subRes.headers.get('content-type'), 'text/vtt; charset=utf-8');
    const subText = await subRes.text();
    assert.equal(subText.startsWith('WEBVTT'), true);
    assert.equal(subText.includes('00:00:01.000 --> 00:00:03.500'), true);
    assert.equal(subText.includes('{\\an8}'), false);
    assert.equal(subText.includes('Xin chao'), true);
  } finally {
    globalThis.fetch = origFetch;
  }
});
