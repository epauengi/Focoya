import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';
import ts from 'typescript';

function transpileModule(relPath, replacements = []) {
  const source = fs.readFileSync(new URL(relPath, import.meta.url), 'utf8');
  let js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
  }).outputText;
  for (const [pattern, replacement] of replacements) {
    js = js.replace(pattern, replacement);
  }
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
}

const ambientAudioUrl = transpileModule('./ambientAudio.ts');
const roomSceneUrl = transpileModule('./roomScene.ts', [
  [/(from\s+["'])\.\/ambientAudio(["'])/g, `$1${ambientAudioUrl}$2`],
]);
const roomPrefsUrl = transpileModule('./roomPreferences.ts', [
  [/(from\s+["'])\.\/ambientAudio(["'])/g, `$1${ambientAudioUrl}$2`],
]);

const { AMBIENT_VOLUME_KEY, DEFAULT_AMBIENT_VOLUME } = await import(ambientAudioUrl);
const { resolveRoomScene } = await import(roomSceneUrl);
const {
  BUNDLED_WALLPAPERS,
  DEFAULT_ROOM_PREFERENCES,
  DEFAULT_WALLPAPER,
  ROOM_WALLPAPER_KEY,
  isValidWallpaper,
  readAmbientVolumePreference,
  readRoomPreferences,
  readWallpaperPreference,
  resetRoomPreferences,
  validateWallpaper,
  writeAmbientVolumePreference,
  writeWallpaperPreference,
} = await import(roomPrefsUrl);

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

test('bundled wallpapers align with known roomScene assets and reject unsafe values', () => {
  assert.equal(DEFAULT_WALLPAPER, '');
  assert.equal(BUNDLED_WALLPAPERS[0].id, 'room');
  assert.equal(BUNDLED_WALLPAPERS[0].src, '');

  const room = { image: '/room-assets/rainy.jpg', theme: 'Café', usesFallbackImage: false };
  for (const option of BUNDLED_WALLPAPERS) {
    assert.equal(isValidWallpaper(option.src), true);
    assert.equal(validateWallpaper(option.src), option.src);
    const scene = resolveRoomScene(room, option.src);
    if (option.src === '') {
      assert.equal(scene.image, '/room-assets/rainy.jpg');
    } else {
      assert.equal(scene.image, option.src);
    }
  }

  for (const unsafe of [
    null,
    undefined,
    42,
    '/room-assets/missing.png',
    'https://evil.test/bg.png',
    '//evil.test/bg.png',
    'javascript:alert(1)',
    '../bg.png',
  ]) {
    assert.equal(isValidWallpaper(unsafe), false);
    assert.equal(validateWallpaper(unsafe), DEFAULT_WALLPAPER);
  }
});

test('roomPreferences reads/writes safely on missing, malformed, zero-volume, and failing storage', () => {
  assert.deepEqual(readRoomPreferences(null), DEFAULT_ROOM_PREFERENCES);
  assert.equal(writeWallpaperPreference('/room-assets/rainy.jpg', null), false);
  assert.equal(writeAmbientVolumePreference(50, null), false);

  const store = memoryStorage({
    [ROOM_WALLPAPER_KEY]: 'https://untrusted.test/bg.jpg',
    [AMBIENT_VOLUME_KEY]: '0',
  });
  assert.deepEqual(readRoomPreferences(store), {
    wallpaper: '',
    ambientVolume: 0,
  });

  store.setItem(AMBIENT_VOLUME_KEY, 'not-a-number');
  assert.equal(readAmbientVolumePreference(store), DEFAULT_AMBIENT_VOLUME);

  assert.equal(writeAmbientVolumePreference(0, store), true);
  assert.equal(store.getItem(AMBIENT_VOLUME_KEY), '0');
  assert.equal(readAmbientVolumePreference(store), 0);

  assert.equal(writeAmbientVolumePreference(-10, store), true);
  assert.equal(readAmbientVolumePreference(store), DEFAULT_AMBIENT_VOLUME);

  assert.equal(writeWallpaperPreference('/room-assets/midnight.png', store), true);
  assert.equal(readWallpaperPreference(store), '/room-assets/midnight.png');

  assert.equal(writeWallpaperPreference('javascript:alert(1)', store), true);
  assert.equal(store.getItem(ROOM_WALLPAPER_KEY), '');

  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  assert.deepEqual(readRoomPreferences(throwingStorage), DEFAULT_ROOM_PREFERENCES);
  assert.equal(writeWallpaperPreference('/room-assets/sunset.jpg', throwingStorage), false);
  assert.equal(writeAmbientVolumePreference(80, throwingStorage), false);

  const readOnlyStorage = {
    getItem(key) {
      return store.getItem(key);
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  assert.equal(writeWallpaperPreference('/room-assets/sunset.jpg', readOnlyStorage), false);
  assert.equal(writeAmbientVolumePreference(65, readOnlyStorage), false);
  assert.equal(readWallpaperPreference(readOnlyStorage), '');
});

test('getDefaultStorage probe handles throwing window.localStorage getter safely', () => {
  const prevWindow = globalThis.window;
  try {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      get() {
        return {
          get localStorage() {
            throw new Error('Access denied');
          },
        };
      },
    });
    assert.deepEqual(readRoomPreferences(), DEFAULT_ROOM_PREFERENCES);
    assert.equal(writeWallpaperPreference('/room-assets/rainy.jpg'), false);
    assert.equal(writeAmbientVolumePreference(42), false);
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: prevWindow,
      });
    }
  }
});

test('resetRoomPreferences resets to Theo phong and 35% without touching unrelated keys', () => {
  const store = memoryStorage({
    [ROOM_WALLPAPER_KEY]: '/room-assets/sunset.jpg',
    [AMBIENT_VOLUME_KEY]: '0',
    'focoya:pomodoro:preferences:v1': '{"durations":{"focus":45,"short":10,"long":20},"notifications":false,"autoStart":true}',
    'focoya:auth:token': 'keep-untouched',
  });

  const result = resetRoomPreferences(store);
  assert.equal(result.ok, true);
  assert.deepEqual(result.preferences, {
    wallpaper: '',
    ambientVolume: 35,
  });
  assert.equal(store.getItem(ROOM_WALLPAPER_KEY), '');
  assert.equal(store.getItem(AMBIENT_VOLUME_KEY), '35');
  assert.equal(
    store.getItem('focoya:pomodoro:preferences:v1'),
    '{"durations":{"focus":45,"short":10,"long":20},"notifications":false,"autoStart":true}',
  );
  assert.equal(store.getItem('focoya:auth:token'), 'keep-untouched');

  const failing = resetRoomPreferences({
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  });
  assert.equal(failing.ok, false);
  assert.deepEqual(failing.preferences, DEFAULT_ROOM_PREFERENCES);
});
