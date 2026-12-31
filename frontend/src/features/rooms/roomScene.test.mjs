import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { resolveRoomScene, roomThumbnail } from './roomScene.ts';

const scenes = [
  ['rainy.jpg', 'Study', 'rain'],
  ['midnight.png', 'Gaming', 'library'],
  ['autumn.png', 'Nature', 'forest'],
  ['sunset.jpg', 'Chill', 'ocean'],
];

const allArtworks = [
  ['rainy.jpg', 'rain', 'rain'],
  ['study-corner.jpg', 'study', 'library'],
  ['sakura-garden.jpg', 'sakura', 'forest'],
  ['space-station.jpg', 'space', 'library'],
  ['midnight.png', 'library', 'library'],
  ['autumn.png', 'forest', 'forest'],
  ['sunset.jpg', 'ocean', 'ocean'],
];

test('gallery uses bundled WebP previews and leaves the static fallback and unknown paths alone', () => {
  for (const [file] of allArtworks) {
    const path = roomThumbnail('/room-assets/' + file);
    const preview = readFileSync(new URL('../../../public' + path, import.meta.url));
    assert.equal(preview.toString('ascii', 8, 12), 'WEBP');
    assert.ok(preview.length < 50 * 1024, path);
  }
  for (const path of ['/room-assets/bg.png', '/room-assets/custom.jpg']) {
    assert.equal(roomThumbnail(path), path);
  }
});

test('resolve seven presets by artwork, even when API theme differs', () => {
  for (const [file, effect, preset] of allArtworks) {
    const image = `/room-assets/${file}`;
    assert.deepEqual(resolveRoomScene({ image, theme: 'Custom' }, ''), { image, fallback: image, effect, preset });
  }
  assert.equal(resolveRoomScene({ image: '/room-assets/midnight.png', theme: 'Study' }, '').preset, 'library');
  assert.equal(resolveRoomScene({ image: '/room-assets/sakura-garden.jpg', theme: 'Nature' }, '').effect, 'sakura');
  assert.equal(resolveRoomScene({ image: '/room-assets/space-station.jpg', theme: 'Gaming' }, '').effect, 'space');
  assert.equal(resolveRoomScene({ image: '/room-assets/study-corner.jpg', theme: 'Study' }, '').effect, 'study');
});

test('missing or unsafe artwork falls back to theme, unknown to static default', () => {
  for (const [file, theme, preset] of scenes) {
    const result = resolveRoomScene({ image: '/room-assets/rainy.jpg', usesFallbackImage: true, theme }, '');
    assert.equal(result.image, `/room-assets/${file}`);
    assert.equal(result.preset, preset);
  }
  const staticScene = { image: '/room-assets/bg.png', fallback: '/room-assets/bg.png', effect: undefined, preset: 'rain' };
  assert.deepEqual(resolveRoomScene({ image: 'https://example.test/unknown.png', theme: 'Custom' }, ''), staticScene);
  const missing = resolveRoomScene({ image: '/room-assets/missing.png', theme: 'Nature' }, '');
  assert.equal(missing.fallback, '/room-assets/autumn.png');
});

test('wallpaper changes the scene and its automatic sound; untrusted overrides are ignored', () => {
  const room = { image: '/room-assets/rainy.jpg', theme: 'Study' };
  assert.equal(resolveRoomScene(room, '/room-assets/sunset.jpg').preset, 'ocean');
  assert.equal(resolveRoomScene(room, '//example.test/sunset.jpg').preset, 'rain');
  assert.equal(resolveRoomScene(room, '/room-assets/bg.png').effect, undefined);
});
