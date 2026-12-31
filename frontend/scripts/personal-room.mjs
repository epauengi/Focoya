import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';
/* global document, MediaRecorder, navigator, caches */

// Self-contained fixtures: silence and a plain colour, with no network media.
function silentWave() {
  const wav = Buffer.alloc(8044, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  return { name: 'silence.wav', mimeType: 'audio/wav', buffer: wav };
}

async function webm(page) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const brush = canvas.getContext('2d');
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const data = new Promise(resolve => { recorder.ondataavailable = event => resolve(event.data); });
    recorder.start();
    for (let i = 0; i < 8; i++) {
      brush.fillStyle = 'rgb(36,68,' + (83 + i) + ')';
      brush.fillRect(0, 0, 300, 150);
      await new Promise(resolve => globalThis.setTimeout(resolve, 120));
    }
    recorder.stop();
    const blob = await data;
    stream.getTracks().forEach(track => track.stop());
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return { name: 'sample.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) };
}

export async function checkLanding(page, site) {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(site.origin);
  const tabs = page.locator('[role=tab][id^=landing-scene-]');
  await tabs.first().focus();
  for (const [key, i] of [['End', -1], ['ArrowRight', 0], ['ArrowLeft', -1], ['Home', 0]]) {
    await page.keyboard.press(key);
    await tabs.nth(i).and(page.locator(':focus[aria-selected=true]')).waitFor();
  }
  const stage = page.locator('#landing-scene');
  const finger = [{ identifier: 0, clientX: 300, clientY: 200 }];
  await stage.dispatchEvent('touchstart', { touches: finger, changedTouches: finger, targetTouches: finger });
  await stage.dispatchEvent('touchend', { changedTouches: [{ identifier: 0, clientX: 180, clientY: 205 }] });
  await tabs.nth(1).and(page.locator('[aria-selected=true]')).waitFor();
  await page.setViewportSize({ width: 1366, height: 768 });
}

export async function checkRecovery(page, api, capture) {
  const url = api.href.replace(/\/$/, '') + '/rooms?q=retry-room';
  const gate = Promise.withResolvers();
  await page.route(url, async route => {
    await gate.promise;
    await route.fulfill({ status: 503, json: { message: 'Máy chủ tạm thời không khả dụng.' } });
  });
  try {
    await page.getByRole('searchbox').fill('retry-room');
    await page.locator('.rooms-grid[aria-busy=true]').waitFor();
    await capture(page, 'loading');
  } finally {
    gate.resolve();
  }
  const retry = page.locator('.rooms-empty[role=alert]').getByRole('button', { name: 'Thử lại' });
  await retry.waitFor();
  await capture(page, 'error');
  await page.unroute(url);
  await retry.click();
  await page.getByRole('button', { name: 'Xem tất cả phòng' }).click();
  await page.locator('.rooms-featured').waitFor();
}

export async function checkPersonalRoom(page, capture, checkIsolation) {
  const button = name => page.getByRole('button', { name, exact: true });
  const input = page.getByLabel('Tệp hình nền');
  const panel = page.locator('.personal-scene');
  const settings = () => button('Cài đặt phòng').click();
  const close = async () => {
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
  };
  let sent = 0;
  await page.route('https://api.cloudinary.com/**', async route => {
    sent++;
    const [, , cloud] = new globalThis.URL(route.request().url()).pathname.split('/');
    await route.fulfill({ json: { secure_url: 'https://res.cloudinary.com/' + cloud + '/image/upload/test.jpg' } });
  });
  await settings();
  await input.setInputFiles({ name: 'fake.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad') });
  await panel.getByRole('alert').waitFor();
  await input.setInputFiles(fileURLToPath(new globalThis.URL('../public/room-assets/sunset.jpg', import.meta.url)));
  await panel.getByText(/Đang dùng.*sunset.jpg/).waitFor();
  assert.equal(sent, 0);
  if (await panel.locator('summary').count()) {
    await panel.locator('summary').click();
    await button('Tải bản sao lên Cloudinary').click();
    await panel.getByText('Mở bản sao Cloudinary').waitFor();
    assert.equal(sent, 1);
  }
  await close();
  await page.locator('.focus-scene img[src^="blob:"]').waitFor();
  await page.locator('.focus-audio__toggle').click();
  await page.getByLabel('Tệp âm thanh cá nhân').setInputFiles(silentWave());
  await page.locator('.focus-audio__panel option', { hasText: 'silence.wav' }).waitFor({ state: 'attached' });
  await button('Phát').click();
  await page.locator('.focus-audio__toggle[data-playing=true]').waitFor();
  await button('Tạm dừng').click();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.locator('.focus-scene img[src^="blob:"]').waitFor();
  await page.locator('.focus-presence__signal[data-connected=true]').waitFor();
  await page.locator('.focus-audio__toggle').click();
  await button('Xóa bộ âm thanh').waitFor();
  assert.equal(await page.locator('.focus-audio__toggle').getAttribute('data-playing'), 'false');
  await page.locator('.focus-audio__panel select').selectOption('file-0');
  await page.waitForFunction(() => {
    const panel = document.querySelector('.focus-audio__panel');
    return panel && globalThis.getComputedStyle(panel).opacity === '1';
  });
  await capture(page, 'personal-audio');
  await checkIsolation();
  await button('Xóa bộ âm thanh').waitFor();
  await button('Xóa bộ âm thanh').click();
  await page.keyboard.press('Escape');
  await settings();
  const clip = await webm(page);
  assert.ok(clip.buffer.length > 100, 'Trình duyệt không tạo được video WebM thử nghiệm.');
  await input.setInputFiles(clip);
  await panel.locator('[role=alert]').or(panel.getByText(/Đang dùng.*sample.webm/)).waitFor();
  assert.equal(await panel.getByRole('alert').count(), 0, await panel.innerText());
  await panel.getByText(/Đang dùng.*sample.webm/).waitFor();
  await close();
  await page.waitForFunction(() => {
    const video = document.querySelector('.focus-scene video');
    return video && video.loop && video.muted && !video.paused;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('.focus-scene video')?.paused);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await settings();
  await button('Xóa hình nền trên máy').click();
  await panel.getByText('Chọn từ máy').waitFor();
  await close();
  await page.locator('.focus-scene img[src$="rainy.jpg"]').waitFor();
}

export async function checkOffline(page) {
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const context = page.context();
  try {
    await context.setOffline(true);
    await page.locator('.rooms-toast').filter({ hasText: 'Bạn đang ngoại tuyến' }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Bạn đang ngoại tuyến' }).waitFor();
    const entries = await page.evaluate(async () => {
      const cache = await caches.open('focoya-offline-v1');
      return (await cache.keys()).map(r => new globalThis.URL(r.url).pathname);
    });
    assert.deepEqual(entries, ['/offline.html']);
  } finally {
    await context.setOffline(false);
  }
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await page.locator('.focus-presence__signal[data-connected=true]').waitFor();
}
