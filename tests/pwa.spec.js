// Installable app and offline use: the manifest, the service worker (sw.js), the update pill and the install button.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { watchErrors, openStudio, openTab } from './helpers.js';

test.use({ serviceWorkers: 'allow' });

const root = new URL('..', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');

/** Opens Gluemi and waits until the service worker has installed, cached the app and taken control of the page. */
async function install(page) {
  await page.goto('./', { waitUntil: 'load' });
  await page.mouse.wheel(0, 200);   // the first scroll runs soon(), which registers the worker
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test('the manifest is valid and every page links it', async ({ page, request }) => {
  const res = await request.get('manifest.webmanifest');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('manifest+json');
  const m = await res.json();
  expect(m).toMatchObject({ name: 'Gluemi', short_name: 'Gluemi', display: 'standalone', start_url: './', scope: './' });
  expect(m.description.length).toBeGreaterThan(20);
  for (const k of ['theme_color', 'background_color']) expect(m[k]).toMatch(/^#[0-9a-f]{6}$/i);
  // installable in Chrome: a 192 and a 512 icon, plus a maskable one, all real PNGs of the stated size
  await page.goto('./');
  for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
    const ic = m.icons.find(i => i.sizes === size && i.purpose === purpose);
    expect(ic, `${size} ${purpose}`).toBeTruthy();
    const [w, h] = await page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, ic.src);
    expect(`${w}x${h}`).toBe(size);
  }
  // every icon loads (an SVG icon failed in Chrome's manifest check, so there is none)
  for (const ic of m.icons) {
    expect(ic.type).toBe('image/png');
    expect((await request.get(ic.src)).status(), ic.src).toBe(200);
  }
  // screenshots for the richer install dialog: one wide (desktop), one without form_factor (phone), each the stated size
  expect(m.screenshots.map(s => s.form_factor || 'narrow').sort()).toEqual(['narrow', 'wide']);
  for (const sc of m.screenshots) {
    expect(sc.label.length, sc.src).toBeGreaterThan(10);
    const [w, h] = await page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, sc.src);
    expect(`${w}x${h}`, sc.src).toBe(sc.sizes);
    expect(sc.form_factor === 'wide' ? w > h : h > w, sc.src).toBe(true);
  }
  for (const p of ['./', 'privacy.html', 'no-such-page']) {
    await page.goto(p);
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect((await request.get(new URL(href, page.url()).href)).status(), p).toBe(200);
  }
  // iOS home screen
  await page.goto('./');
  for (const n of ['apple-mobile-web-app-capable', 'apple-mobile-web-app-status-bar-style', 'apple-mobile-web-app-title']) await expect(page.locator(`meta[name=${n}]`)).toHaveCount(1);
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveCount(1);
});

test('sw.js precaches files that exist, including every self-hosted font', async ({ request }) => {
  // run sw.js with a stand-in for the worker's globals, just to read its FILES list
  const files = new Function('self', 'location', sw + '\nreturn FILES;')({ addEventListener() {} }, { origin: 'http://x' });
  const fonts = readdirSync(new URL('assets/fonts/', root)).filter(f => f.endsWith('.woff2'));
  for (const f of fonts) expect(files, `assets/fonts/${f} is missing from FILES in sw.js`).toContain(`assets/fonts/${f}`);
  for (const f of files) expect((await request.get(f)).status(), f).toBe(200);
  expect(sw).toMatch(/const CACHE_VERSION = '[^']+';/);
});

test('the service worker registers after load, caches the app and serves it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./', { waitUntil: 'load' });
  // not during the first view
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length))).toBe(0);
  await install(page);
  const v = sw.match(/const CACHE_VERSION = '([^']+)'/)[1];
  const cached = await page.evaluate(async v => { const c = await caches.open('gluemi-shell-' + v); return (await c.keys()).map(r => new URL(r.url).pathname); }, v);
  for (const f of ['/index.html', '/app.js', '/style.css', '/404.html', '/assets/icon-512.png', '/assets/fonts/instrumentsans-normal-latin.woff2']) expect(cached).toContain(f);
  expect(errors).toEqual([]);
});

test('after the first visit Gluemi opens offline, studio and all', async ({ page, context }) => {
  const errors = watchErrors(page);
  await install(page);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('.hero')).toBeVisible();
  expect(await page.evaluate(() => document.fonts.check('16px "Instrument Sans"'))).toBe(true);
  await page.locator('#studio').scrollIntoViewIfNeeded();
  await expect(page.locator('#items .it').first()).toBeAttached();
  // a share link (?query or #hash) and an unknown page also open offline
  await page.goto('./?utm_source=test#top', { waitUntil: 'load' });
  await expect(page.locator('.hero')).toBeVisible();
  await page.goto('./no-such-page', { waitUntil: 'load' });
  await expect(page.locator('h1')).toContainText('lost in the scrapbook');
  await context.setOffline(false);
  // offline, the only failures allowed are the Google Fonts that load after the first view
  expect(errors.filter(e => !/fonts\.(googleapis|gstatic)\.com|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR/.test(e))).toEqual([]);
});

test('a new version shows a "Refresh" pill, which activates the waiting worker', async ({ page }) => {
  await page.goto('./', { waitUntil: 'load' });
  await page.evaluate(() => { window.sent = []; offerUpdate({ postMessage: m => window.sent.push(m) }); });
  const pill = page.locator('#pwa');
  await expect(pill).toBeVisible();
  await expect(pill).toContainText('New version available');
  await pill.getByRole('button', { name: 'Refresh' }).click();
  expect(await page.evaluate(() => [window.sent, swReload])).toEqual([['skip-waiting'], true]);
  await expect(pill).toBeHidden();
});

test('the install button appears when the browser offers it, and opens the prompt', async ({ page }) => {
  await page.goto('./', { waitUntil: 'load' });
  const btn = page.locator('#install');
  await expect(btn).toBeHidden();
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.prompted = true; return Promise.resolve(); };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(e);
  });
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAccessibleName('Install app');
  await btn.click();
  expect(await page.evaluate(() => window.prompted)).toBe(true);
  await expect(btn).toBeHidden();
});

test('on iPhone the install tip shows once, when the studio opens', async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  const ctx = await browser.newContext({ baseURL, serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const page = await ctx.newPage();
  await page.goto('./', { waitUntil: 'load' });
  await expect(page.locator('#install')).toBeVisible();   // on iOS the footer button shows the tip
  await page.locator('#studio').scrollIntoViewIfNeeded();
  await expect(page.locator('#items .it').first()).toBeAttached();
  await expect(page.locator('#pwa')).toContainText('Add to Home Screen', { timeout: 10_000 });
  await page.locator('#pwa .px').click();
  await expect(page.locator('#pwa')).toBeHidden();
  // only once
  await page.reload({ waitUntil: 'load' });
  await page.locator('#studio').scrollIntoViewIfNeeded();
  await expect(page.locator('#items .it').first()).toBeAttached();
  await page.waitForTimeout(5000);
  await expect(page.locator('#pwa')).toBeHidden();
  // but the footer button brings it back
  await page.locator('#install').click();
  await expect(page.locator('#pwa')).toContainText('Add to Home Screen');
  await ctx.close();
});

test('offline, the emoji panel and an emoji not used before say what to do', async ({ page, context }) => {
  await openStudio(page);
  await openTab(page, 'stk');
  await context.setOffline(true);
  await page.evaluate(() => dispatchEvent(new Event('offline')));
  await page.locator('#cats [data-cat=emoji]').click();
  await expect(page.locator('#stks')).toContainText('You’re offline. Emoji you’ve used before still work');
  await page.locator('#stks [data-emo="🥐"]').click();
  await expect(page.locator('#toast')).toContainText('You’re offline, and this emoji hasn’t been used on this device yet');
  await context.setOffline(false);
});

test('offline, the service worker answers every request without console errors', async ({ page, context }) => {
  // Headless Chromium does not pass the worker's own "Uncaught (in promise)" and "FetchEvent … network error" lines to Playwright,
  // but a request the worker fails shows up on the page as "Failed to load resource". Offline, there must be none of either.
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(`page: ${m.text()} ${m.location().url || ''}`); });
  page.on('pageerror', e => errors.push(`page: ${e.message}`));
  const watch = w => w.on('console', m => { if (m.type() === 'error') errors.push(`sw.js: ${m.text()}`); });
  context.on('serviceworker', watch);
  await install(page);
  context.serviceWorkers().forEach(watch);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  // the studio wakes and asks for the Google Fonts, which were never cached
  await page.locator('#studio').scrollIntoViewIfNeeded();
  await expect(page.locator('#items .it').first()).toBeAttached();
  await page.evaluate(() => gfAll());
  // the Google Fonts stylesheet comes back empty, so the page keeps its fallback typefaces instead of failing
  expect(await page.evaluate(GF => fetch(GF, { mode: 'cors' }).then(r => [r.status, r.headers.get('content-type')]), await page.evaluate(() => GF_DECO))).toEqual([200, 'text/css; charset=utf-8']);
  await page.goto('privacy.html', { waitUntil: 'load' });
  await page.goto('./no-such-page', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});
