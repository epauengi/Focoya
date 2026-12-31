// Run against a disposable, local Focoya database only. No account data is persisted by this script.
import assert from 'node:assert/strict';
import console from 'node:console';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
import process from 'node:process';
import { URL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { checkLanding, checkOffline, checkPersonalRoom, checkRecovery } from './personal-room.mjs';
/* global document, window, innerWidth, performance, requestAnimationFrame */

const demo = process.argv.includes('--demo');
const personal = process.argv.includes('--personal');
const engine = process.env.ROOM_BROWSER || 'chromium';
const soak = Number(process.env.ROOM_SOAK_SECONDS || 0);
const output = 'coverage/room-demo/' + engine;
const site = new URL(process.env.ROOM_SITE || 'http://localhost:5174');
const api = new URL(process.env.VITE_API_BASE_URL || 'http://localhost:8080/api');
for (const url of [site, api]) {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.protocol === 'http:', 'Chỉ dùng máy chủ local.');
}
const browserType = { chromium, firefox, webkit, chrome: chromium, msedge: chromium }[engine];
assert.ok(browserType, 'ROOM_BROWSER phải là chromium, chrome, msedge, firefox hoặc webkit.');
assert.ok(Number.isInteger(soak) && soak >= 0 && (!soak || browserType === chromium), 'Đo heap bằng Chromium.');
await mkdir(output, { recursive: true });
const browser = await browserType.launch({
  headless: !demo,
  channel: ['chrome', 'msedge'].includes(engine) ? engine : undefined,
});
const errors = [];
const run = randomUUID().slice(0, 10);

async function openAccount(displayName, key, viewport, sharedContext) {
  const email = 'room-' + key + '-' + run + '@example.test';
  const password = 'Focoya1-' + randomUUID();
  const result = await globalThis.fetch(api.href.replace(/\/$/, '') + '/auth/register', {
    method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName, email, password }),
  });
  assert.equal(result.ok, true, 'Đăng ký local thất bại, HTTP ' + result.status);
  await result.body?.cancel();
  const context = sharedContext ?? await browser.newContext({
    viewport, hasTouch: personal || viewport.width < 800,
    isMobile: browserType !== firefox && viewport.width < 600,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  // Keep the two demo credentials on the intended local server.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if ([site.origin, api.origin].includes(url.origin)) return route.continue();
    return route.abort();
  });
  if (personal && key === 'a') await checkLanding(page, site);
  await page.goto(site.origin + '/login');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('.rooms-gallery').waitFor();
  return page;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
async function capture(page, name) {
  await page.locator('.rooms-toast').waitFor({ state: 'detached' });
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({ path: output + '/' + name + '.jpg', quality: 86, fullPage: true });
}

async function enterCafe(page) {
  await page.locator('.rooms-gallery a').filter({ hasText: 'Cozy Café' }).first().click();
  await page.locator('.rooms-scene img').evaluate(image => image.decode());
  await page.locator('.rooms-preview .rooms-button').filter({ hasText: 'Vào phòng' }).click();
  await page.locator('.focus-presence__signal[data-connected=true]').waitFor();
  await page.locator('.focus-scene img').evaluate(image => image.decode());
}

async function checkExplore(page) {
  await page.locator('.rooms-card img').last().scrollIntoViewIfNeeded();
  const images = page.locator('.rooms-card img');
  await images.evaluateAll(items => Promise.all(items.map(item => item.decode())));
  assert.ok(await images.evaluateAll(items => items.length && items.every(item =>
    item.loading === 'lazy' && item.src.includes('/room-assets/thumbs/'))));
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, 'explore');
  if (personal) await checkRecovery(page, api, capture);
  await button(page, 'Thiên nhiên').click();
  await page.waitForURL(url => url.searchParams.get('theme') === 'Nature');
  await page.getByRole('button', { name: 'Thiên nhiên', pressed: true }).waitFor();
  await page.locator('.rooms-featured').waitFor({ state: 'detached' });
  await page.locator('.rooms-gallery[aria-busy=false] .rooms-card').filter({ hasText: 'Sakura Garden' }).waitFor();
  const themes = await page.locator('.rooms-card-theme').allTextContents();
  assert.ok(themes.length && themes.every(t => t === 'Thiên nhiên'));
  await page.getByRole('searchbox').fill('missing-' + run);
  if (personal) {
    await page.locator('#rooms-empty-title').waitFor();
    await capture(page, 'empty');
  }
  await button(page, 'Xem tất cả phòng').click();
  await page.locator('.rooms-featured').waitFor();
  await page.getByRole('searchbox').fill('Cozy');
  await page.waitForURL(url => url.searchParams.get('q') === 'Cozy');
  await page.locator('.rooms-gallery[aria-busy=false] .rooms-card').filter({ hasText: 'Cozy Café' }).waitFor();
  assert.equal(await page.locator('.rooms-card').count(), 1);
}

async function inBounds(locator) {
  await locator.waitFor();
  await locator.evaluate(async element => {
    await Promise.allSettled(element.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished));
  });
  const rect = await locator.boundingBox();
  const { width, height } = locator.page().viewportSize();
  assert.ok(rect && rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1,
    String(locator) + ' outside ' + width + 'x' + height + ': ' + JSON.stringify(rect));
}

async function checkTools(page) {
  await page.bringToFront();
  const toggle = page.locator('.focus-audio__toggle');
  await toggle.click();
  const panel = page.locator('.focus-audio__panel');
  await inBounds(panel);
  const available = await page.evaluate(() => typeof globalThis.AudioContext === 'function');
  await panel.getByRole('button', { name: available ? 'Phát' : /Phát|Thử lại/ }).click();
  if (available) {
    await page.locator('.focus-audio__toggle[data-playing=true]').waitFor();
    await button(page, 'Tắt tiếng').click();
    await button(page, 'Bật tiếng').click();
    await panel.getByRole('button', { name: 'Tạm dừng' }).click();
  } else {
    // WebKit for Windows does not expose Web Audio. Check the error and retry UI.
    await panel.getByText('Không thể phát âm thanh. Hãy thử lại.').waitFor();
    await panel.getByRole('button', { name: 'Thử lại' }).waitFor();
    console.log('Web Audio unavailable, verified fallback only.');
  }
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'detached' });
  assert.ok(await toggle.evaluate(el => document.activeElement === el));
  await button(page, 'Đổi nhanh không gian').click();
  await inBounds(page.locator('.focus-scene-picker__panel'));
  for (const [label, scene] of [
    ['Góc học chiều', 'study'], ['Vườn anh đào', 'sakura'], ['Trạm vũ trụ', 'space'],
    ['Hoàng hôn biển', 'ocean'], ['Rừng thu', 'forest'], ['Thư viện đêm', 'library'],
    ['Quán mưa', 'rain'], ['Mặc định', 'default'], ['Theo phòng', 'rain'],
  ]) {
    await button(page, label).click();
    const image = page.locator('.focus-room[data-scene=' + scene + '] .focus-scene img');
    await image.evaluate(element => element.decode());
    if (personal) {
      const contrast = await image.evaluate(node => {
        const lum = hex => hex.trim().slice(1).match(/../g)
          .map(pair => parseInt(pair, 16) / 255)
          .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
          .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
        const style = window.getComputedStyle(node);
        return Math.min(...['--room-accent', '--room-accent-hover'].map(prop =>
          (lum(style.getPropertyValue(prop)) + 0.05) / (lum('#0b101b') + 0.05)));
      });
      assert.ok(contrast >= 4.5, scene + ' contrast ' + contrast);
    }
    if (scene !== 'default') assert.ok(!(await image.getAttribute('src')).endsWith('bg.png'));
  }
  await page.keyboard.press('Escape');
  await inBounds(page.locator('.rooms-toast'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.focus-scene__effect').waitFor({ state: 'detached' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.focus-scene__effect').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function measure(page) {
  const cdp = await page.context().newCDPSession(page);
  async function sample() {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
    return { heapMiB: +(usedSize / 1048576).toFixed(2), nodes, jsEventListeners };
  }
  await page.bringToFront();
  const before = await sample();
  const fps = await page.evaluate(seconds => new Promise(resolve => {
    const start = performance.now();
    let frames = 0;
    function frame(now) {
      frames++;
      if (now - start < seconds * 1000) requestAnimationFrame(frame);
      else resolve(+(frames * 1000 / (now - start)).toFixed(1));
    }
    requestAnimationFrame(frame);
  }), soak);
  console.log({ seconds: soak, fps, before, after: await sample() });
  await cdp.detach();
}

try {
  console.log(engine, browser.version());
  const a = await openAccount('Minh Anh', 'a', { width: 1366, height: 768 });
  if (!demo) await checkExplore(a);
  await enterCafe(a);
  if (personal) {
    await checkPersonalRoom(a, capture, async () => {
      // Same IndexedDB, different sessionStorage. The other user sees only room defaults.
      const guest = await openAccount('Khánh Linh', 'c', a.viewportSize(), a.context());
      try {
        await enterCafe(guest);
        await guest.locator('.focus-audio__toggle').click();
        await button(guest, 'Thêm âm thanh từ máy').waitFor();
        await guest.keyboard.press('Escape');
        await button(guest, 'Cài đặt phòng').click();
        await button(guest, 'Chọn từ máy').waitFor();
        assert.equal(await guest.locator('.focus-scene img[src^="blob:"]').count(), 0);
        assert.equal(await guest.getByText(/sunset.jpg|silence.wav/).count(), 0);
      } finally {
        await guest.close();
        await a.bringToFront();
      }
    });
    await checkOffline(a);
  }
  const b = await openAccount('Gia Huy', 'b', { width: 375, height: 812 });
  await enterCafe(b);
  await a.getByTitle('Gia Huy', { exact: true }).first().waitFor();
  await b.getByTitle('Minh Anh', { exact: true }).first().waitFor();
  if (demo) {
    console.log('Hai tài khoản đã vào Cozy Café. Đóng cửa sổ trình duyệt để kết thúc.');
    await Promise.all([a, b].map(page => page.isClosed() ? undefined : once(page, 'close')));
  } else {
    await checkTools(a);
    await checkTools(b);
    await capture(b, 'mobile');
    for (const [width, height] of [[320, 640], [768, 1024], [844, 390]]) {
      await a.setViewportSize({ width, height });
      await checkTools(a);
      await capture(a, 'room-' + width);
    }
    await a.setViewportSize({ width: 1366, height: 768 });
    await button(a, 'Pomodoro').click();
    await button(a, 'Bắt đầu hẹn giờ').click();
    await b.locator('.focus-seat__status[data-status=STUDYING]').waitFor();
    await capture(a, 'pomodoro');
    await button(a, 'Tạm dừng hẹn giờ').click();
    await b.locator('.focus-seat__status[data-status=STUDYING]').waitFor({ state: 'detached' });
    await button(a, 'Tiếp tục hẹn giờ').click();
    await b.locator('.focus-seat__status[data-status=STUDYING]').waitFor();
    await button(a, 'Kết thúc phiên học').click();
    await button(a, 'Bắt đầu hẹn giờ').waitFor();
    await b.locator('.focus-chat__toggle').click();
    await a.locator('.focus-chat__toggle').click();
    // The server retains recent messages between visits to a public room.
    const message = 'Cùng học nhé! #' + run;
    await a.locator('.focus-chat__input').fill(message);
    await button(a, 'Gửi tin nhắn').click();
    await b.locator('.focus-chat__content').filter({ hasText: message }).waitFor();
    await capture(b, 'chat');
    await b.close();
    await a.getByTitle('Gia Huy', { exact: true }).first().waitFor({ state: 'detached' });
    await a.keyboard.press('Escape');
    await button(a, 'Đồng hồ').click();
    if (soak) await measure(a);
    assert.deepEqual(errors, []);
    console.log('PASS', output);
  }
} catch (error) {
  for (const context of browser.contexts()) {
    for (const page of context.pages()) {
      console.error('Page:', new URL(page.url()).pathname);
    }
  }
  throw error;
} finally {
  await browser.close();
}
