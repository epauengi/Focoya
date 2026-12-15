import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FALLBACK_MEDIA_PRESETS,
  MAX_MEDIA_QUEUE_ITEMS,
  ROOM_MEDIA_STORAGE_KEY,
  clientParseMediaUrl,
  enqueueMediaItem,
  getAdjacentMediaId,
  isAllowedEmbedUrl,
  parseMediaItem,
  readStoredMediaState,
  removeMediaItem,
  writeStoredMediaState,
} from './roomMedia.ts';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
  };
}

test('fallback presets all pass strict parseMediaItem validation', () => {
  assert.equal(FALLBACK_MEDIA_PRESETS.length, 6);
  for (const preset of FALLBACK_MEDIA_PRESETS) {
    const parsed = parseMediaItem(preset);
    assert.deepEqual(parsed, preset);
  }
});

test('isAllowedEmbedUrl enforces strict HTTPS provider allowlist', () => {
  assert.equal(isAllowedEmbedUrl('https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0', 'YOUTUBE'), true);
  assert.equal(isAllowedEmbedUrl('https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn', 'SPOTIFY'), true);
  assert.equal(isAllowedEmbedUrl('https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb', 'SOUNDCLOUD'), true);

  assert.equal(isAllowedEmbedUrl('http://www.youtube-nocookie.com/embed/jfKfPfyJRdk', 'YOUTUBE'), false);
  assert.equal(isAllowedEmbedUrl('https://evil.example/embed/jfKfPfyJRdk', 'YOUTUBE'), false);
  assert.equal(isAllowedEmbedUrl('https://www.youtube-nocookie.com/watch?v=jfKfPfyJRdk', 'YOUTUBE'), false);
  assert.equal(isAllowedEmbedUrl('javascript:alert(1)', 'SPOTIFY'), false);
  assert.equal(isAllowedEmbedUrl('https://open.spotify.com/embed/track/123', 'YOUTUBE'), false);
});

test('parseMediaItem strips unsafe thumbnail urls and rejects tampered embed urls', () => {
  const valid = FALLBACK_MEDIA_PRESETS[0];
  const strippedThumb = parseMediaItem({ ...valid, thumbnailUrl: 'http://insecure.example/a.jpg' });
  assert.equal(strippedThumb?.thumbnailUrl, null);

  const tamperedEmbed = parseMediaItem({ ...valid, embedUrl: 'https://evil.example/embed/123' });
  assert.equal(tamperedEmbed, null);
});

test('clientParseMediaUrl validates supported URLs and rejects shortened/invalid URLs', () => {
  assert.deepEqual(
    clientParseMediaUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk'),
    { ok: true, url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk', provider: 'YOUTUBE' },
  );
  assert.deepEqual(
    clientParseMediaUrl('https://youtu.be/lTRiuFIWV54'),
    { ok: true, url: 'https://youtu.be/lTRiuFIWV54', provider: 'YOUTUBE' },
  );
  assert.deepEqual(
    clientParseMediaUrl('https://open.spotify.com/intl-vi/track/4uLU6hMCjMI75M1A2tKUQC'),
    { ok: true, url: 'https://open.spotify.com/intl-vi/track/4uLU6hMCjMI75M1A2tKUQC', provider: 'SPOTIFY' },
  );
  assert.deepEqual(
    clientParseMediaUrl('https://soundcloud.com/lofi_girl/sets/study-mix'),
    { ok: true, url: 'https://soundcloud.com/lofi_girl/sets/study-mix', provider: 'SOUNDCLOUD' },
  );

  for (const bad of [
    '',
    'https://spotify.link/abc',
    'https://bit.ly/3xyz',
    'https://evil.com/watch?v=jfKfPfyJRdk',
    'https://open.spotify.com/artist/1234567890123456789012',
    'https://soundcloud.com/discover',
  ]) {
    assert.equal(clientParseMediaUrl(bad).ok, false, `Expected invalid for ${bad}`);
  }
});

test('localStorage read/write deduplicates, caps queue, and tolerates corruption', () => {
  const corrupt = memoryStorage({ [ROOM_MEDIA_STORAGE_KEY]: '{not-json' });
  assert.deepEqual(readStoredMediaState(corrupt), { queue: [], activeId: null });

  const storage = memoryStorage();
  const extraItems = Array.from({ length: MAX_MEDIA_QUEUE_ITEMS + 5 }, (_, i) => ({
    ...FALLBACK_MEDIA_PRESETS[0],
    id: `youtube:video:item${String(i).padStart(7, '0')}`,
    externalId: `item${String(i).padStart(7, '0')}`,
  }));

  const ok = writeStoredMediaState(
    { queue: [extraItems[0], ...extraItems], activeId: 'missing-id' },
    storage,
  );
  assert.equal(ok, true);

  const loaded = readStoredMediaState(storage);
  assert.equal(loaded.queue.length, MAX_MEDIA_QUEUE_ITEMS);
  assert.equal(loaded.activeId, null);
});

test('queue helpers deduplicate, cap at 30, remove cleanly, and cycle adjacent tracks', () => {
  let queue = [];
  for (let i = 0; i < MAX_MEDIA_QUEUE_ITEMS + 2; i++) {
    queue = enqueueMediaItem(queue, {
      ...FALLBACK_MEDIA_PRESETS[0],
      id: `youtube:video:track${String(i).padStart(6, '0')}`,
      externalId: `track${String(i).padStart(6, '0')}`,
    });
  }
  assert.equal(queue.length, MAX_MEDIA_QUEUE_ITEMS);
  assert.equal(queue[0].id, 'youtube:video:track000002');

  const small = [FALLBACK_MEDIA_PRESETS[0], FALLBACK_MEDIA_PRESETS[1], FALLBACK_MEDIA_PRESETS[4]];
  assert.equal(getAdjacentMediaId(small, small[2].id, 'next'), small[0].id);
  assert.equal(getAdjacentMediaId(small, small[0].id, 'prev'), small[2].id);

  const afterRemove = removeMediaItem(small, small[1].id, small[1].id);
  assert.equal(afterRemove.queue.length, 2);
  assert.equal(afterRemove.activeId, small[2].id);
});
