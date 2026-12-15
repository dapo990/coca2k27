import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMsToVttTimestamp,
  parseVttTimestampToMs,
  shiftVttTimestamps,
  srtToVtt,
} from '../src/lib/subtitles';

test('srtToVtt converts BOM, Vietnamese text, timing commas, and strips ASS tags', () => {
  const srt = [
    '\uFEFF1',
    '00:00:01,500 --> 00:00:04,250',
    '{\\an8}Xin chào các bạn!',
    '',
    '2',
    '00:01:05,000 --> 00:01:08,500',
    'Tập phim rất hay.',
  ].join('\r\n');

  const vtt = srtToVtt(srt);
  assert.equal(vtt.startsWith('WEBVTT\n\n'), true);
  assert.equal(vtt.includes('00:00:01.500 --> 00:00:04.250'), true);
  assert.equal(vtt.includes('Xin chào các bạn!'), true);
  assert.equal(vtt.includes('{\\an8}'), false);
  assert.equal(vtt.includes('\n1\n'), false);
});

test('srtToVtt passes through existing WEBVTT content', () => {
  const existing = 'WEBVTT\n\n00:00:02.000 --> 00:00:05.000\nHello\n';
  assert.equal(srtToVtt(existing), existing);
});

test('shiftVttTimestamps shifts positively and clamps negative timestamps at 00:00:00.000', () => {
  const vtt = [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:03.000',
    'Câu đầu tiên',
    '',
    '00:00:10.500 --> 00:00:12.000',
    'Câu thứ hai',
  ].join('\n');

  const plus = shiftVttTimestamps(vtt, 1.5);
  assert.equal(plus.includes('00:00:02.500 --> 00:00:04.500'), true);
  assert.equal(plus.includes('00:00:12.000 --> 00:00:13.500'), true);

  const minus = shiftVttTimestamps(vtt, -5);
  assert.equal(minus.includes('00:00:00.000 --> 00:00:00.100'), true);
  assert.equal(minus.includes('00:00:05.500 --> 00:00:07.000'), true);
  assert.equal(formatMsToVttTimestamp(parseVttTimestampToMs('01:02:03.045')), '01:02:03.045');
});
