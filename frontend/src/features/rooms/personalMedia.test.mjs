import assert from 'node:assert/strict';
import { Blob, File } from 'node:buffer';
import test from 'node:test';
import { checkSceneHeader, isCloudScene, SCENE_LIMIT, uploadScene, validateSounds } from './personalMedia.ts';

test('checks scene size, real header and declared media type before decoding', async () => {
  for (const [type, signature] of [
    ['image/jpeg', [255, 216, 255]], ['image/png', [137,80,78,71,13,10,26,10]],
    ['video/webm', [26,69,223,163]], ['image/webp', [82,73,70,70,0,0,0,0,87,69,66,80]],
  ]) await checkSceneHeader(new Blob([new Uint8Array(signature)], { type }));
  for (const type of ['image/png', 'image/svg+xml', 'video/webm', 'video/mp4']) {
    await assert.rejects(checkSceneHeader(new Blob(['bad'], { type })), /hợp lệ/);
  }
  for (const size of [0, SCENE_LIMIT, SCENE_LIMIT + 1]) {
    await assert.rejects(checkSceneHeader({ size }), /15 MB/);
  }
});

test('rejects empty, oversized or incompatible sound packs before replacement', () => {
  const sound = { type: 'audio/wav', size: 6_000_000 };
  validateSounds(Array(5).fill(sound));
  validateSounds([{ ...sound, type: 'audio/x-m4a' }]);
  assert.throws(() => validateSounds(Array(6).fill(sound)), /1 đến 5/);
  assert.throws(() => validateSounds([{ ...sound, size: 30_000_001 }]), /30 MB/);
  for (const invalid of [{ ...sound, size: 0 }, { ...sound, type: 'image/jpeg' }]) {
    assert.throws(() => validateSounds([invalid]), /MP3/);
  }
});

test('only accepts links for the configured Cloudinary account and resource type', () => {
  const url = 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg';
  assert.equal(isCloudScene(url, 'demo', 'image'), true);
  assert.equal(isCloudScene(url, 'demo', 'video'), false);
  assert.equal(isCloudScene(url, 'other', 'image'), false);
  for (const value of [null, '', url.replace('https:', 'http:'), url.replace('.com', '.com.example')]) {
    assert.equal(isCloudScene(value, 'demo', 'image'), false);
  }
});

test('unsigned backup sends only the file and preset, with no session credential', async t => {
  const file = new File([new Uint8Array([255,216,255])], 'private-name.jpg', { type: 'image/jpeg' });
  const result = 'https://res.cloudinary.com/demo/image/upload/v1/id.jpg';
  const send = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.cloudinary.com/v1_1/demo/image/upload');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.body.get('upload_preset'), 'room');
    assert.equal(init.body.get('file').name, 'scene.jpeg');
    assert.deepEqual([...init.body.keys()], ['file', 'upload_preset']);
    return { ok: true, json: async () => ({ secure_url: result }) };
  });
  await assert.rejects(uploadScene(file, '', 'room'), /cấu hình/);
  assert.equal(await uploadScene(file, 'demo', 'room'), result);
  assert.equal(send.mock.callCount(), 1);
});

test('WebM backup rejects non-video responses and propagates upload errors', async t => {
  const file = new File([new Uint8Array([26,69,223,163])], 'a.webm', { type: 'video/webm' });
  const mock = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.cloudinary.com/v1_1/demo/video/upload');
    assert.equal(init.body.get('file').type, 'video/webm');
    return { ok: true, json: async () => ({ secure_url: 'https://res.cloudinary.com/demo/image/upload/id.jpg' }) };
  });
  await assert.rejects(uploadScene(file, 'demo', 'room'), /không hợp lệ/);
  mock.mock.mockImplementation(async () => ({ ok: false }));
  await assert.rejects(uploadScene(file, 'demo', 'room'), /không nhận tệp/);
});
