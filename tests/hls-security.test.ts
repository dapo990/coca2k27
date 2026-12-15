import test from 'node:test';
import assert from 'node:assert/strict';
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
