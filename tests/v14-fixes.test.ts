import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVsmovEmbedHtml } from '../src/lib/streamResolver';
import { stripDisguisedTsHeader } from '../src/lib/tsStrip';

test('stripDisguisedTsHeader passes clean TS through and strips fake PNG prefix', () => {
  const cleanTs = new Uint8Array(600);
  cleanTs[0] = 0x47;
  cleanTs[188] = 0x47;
  cleanTs[376] = 0x47;
  const rClean = stripDisguisedTsHeader(cleanTs);
  assert.equal(rClean.strippedBytes, 0);
  assert.equal(rClean.data.byteLength, 600);

  // PNG header (498 bytes) followed by MPEG-TS sync bytes at stride 188
  const disguised = new Uint8Array(1200);
  disguised[0] = 0x89;
  disguised[1] = 0x50;
  disguised[2] = 0x4e;
  disguised[3] = 0x47;
  disguised[498] = 0x47;
  disguised[498 + 188] = 0x47;
  disguised[498 + 376] = 0x47;
  const rDisguised = stripDisguisedTsHeader(disguised);
  assert.equal(rDisguised.strippedBytes, 498);
  assert.equal(rDisguised.data[0], 0x47);
  assert.equal(rDisguised.data.byteLength, 1200 - 498);

  // Pure PNG without TS payload stays untouched
  const purePng = new Uint8Array(600);
  purePng[0] = 0x89;
  purePng[1] = 0x50;
  purePng[2] = 0x4e;
  purePng[3] = 0x47;
  const rPure = stripDisguisedTsHeader(purePng);
  assert.equal(rPure.strippedBytes, 0);
});

test('parseVsmovEmbedHtml extracts unsigned/signed m3u8 and subtitles', () => {
  const htmlUnsigned = `
    <script>
      const playerOptions = {
        subtitles: [{"name":"vie 123","type":"local","url":"/video/8e7c8328-16ee-49c9-b918-e721281cb6cf/subtitle/vie.vtt","code":"vie"}],
        audios: [],
        enableSignedUrl: false,
        signedMasterUrl: ""
      };
      var videoHash = "8e7c8328-16ee-49c9-b918-e721281cb6cf";
      playerSource = baseUrl + '/stream/' + videoHash + '/master.m3u8';
    </script>
  `;
  const res1 = parseVsmovEmbedHtml(
    htmlUnsigned,
    'https://v9.streamvsmov.com/video/8e7c8328-16ee-49c9-b918-e721281cb6cf'
  );
  assert.equal(
    res1.m3u8Url,
    'https://v9.streamvsmov.com/stream/8e7c8328-16ee-49c9-b918-e721281cb6cf/master.m3u8'
  );
  assert.equal(res1.subtitles.length, 1);
  assert.equal(
    res1.subtitles[0].url,
    'https://v9.streamvsmov.com/video/8e7c8328-16ee-49c9-b918-e721281cb6cf/subtitle/vie.vtt'
  );

  const htmlSigned = `
    <title>(Thuyet Minh - Sub Viet) Oppenheimer 2023 ViE IMAX 1080p.BluRay.DTS.x264-WiKi.mkv [Vietsub]</title>
    <script>
      const playerOptions = {
        subtitles: [],
        audios: [],
        enableSignedUrl: true,
        signedMasterUrl: "/stream/abc/master.m3u8?token=xyz"
      };
    </script>
  `;
  const res2 = parseVsmovEmbedHtml(
    htmlSigned,
    'https://v9.streamvsmov.com/video/abc-1234567890123456'
  );
  assert.equal(res2.m3u8Url, 'https://v9.streamvsmov.com/stream/abc/master.m3u8?token=xyz');
  assert.equal(
    res2.title,
    '(Thuyet Minh - Sub Viet) Oppenheimer 2023 ViE IMAX 1080p.BluRay.DTS.x264-WiKi.mkv [Vietsub]'
  );
});
