// Smoke tests: the things that must always work, in a real browser, on desktop and on a phone.
import { test, expect } from '@playwright/test';
import { stat } from 'node:fs/promises';
import { watchErrors, openStudio, openTab } from './helpers.js';

const FORMATS = ['book', 'card', 'postcard', 'story'];

test('the page loads without console errors', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveTitle(/Gluemi/);
  await expect(page.locator('#fload')).toBeHidden(); // typefaces loaded
  expect(errors).toEqual([]);
});

test('every format opens with its first template', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  for (const f of FORMATS) {
    await page.locator(`#fseg [data-fm=${f}]`).click();
    await expect(page.locator('#fname')).toHaveText(f);
    await expect(page.locator('#items .it').first()).toBeAttached();
    // formats with more than one surface (card inside, postcard back): open each one
    for (const sf of await page.locator('#surfs [data-sf]').all()) {
      await sf.click();
      await expect(sf).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#items .it').first()).toBeAttached();
    }
  }
  expect(errors).toEqual([]);
});

test('a sticker can be added to the page', async ({ page }) => {
  await openStudio(page);
  const before = await page.locator('#items .it').count();
  await openTab(page, 'stk');
  await page.locator('#stks [data-stk2]').first().click();
  await expect(page.locator('#items .it')).toHaveCount(before + 1);
  // it is saved, so it survives a reload
  await page.reload();
  await expect(page.locator('#items .it')).toHaveCount(before + 1);
});

test('the sticker search has an empty state with a way back', async ({ page }) => {
  await openStudio(page);
  await openTab(page, 'stk');
  await page.locator('#q').fill('zzzxqy');
  await expect(page.locator('#stks .empty')).toContainText('No stickers match');
  await page.locator('#stks [data-clearq]').click();
  await expect(page.locator('#q')).toHaveValue('');
  await expect(page.locator('#stks [data-stk2]').first()).toBeVisible();
});

test('emoji load only when their tab opens, and can be added', async ({ page }) => {
  const twemoji = [];
  page.on('request', r => { if (r.url().includes('twemoji')) twemoji.push(r.url()); });
  await openStudio(page);
  await openTab(page, 'stk');
  expect(twemoji).toEqual([]);
  await page.locator('#cats [data-cat=emoji]').click();
  await expect(page.locator('#stks [data-emo]')).toHaveCount(259);
  const before = await page.locator('#items .it').count();
  await page.locator('#stks [data-emo="🥐"]').click();
  await expect(page.locator('#items .it')).toHaveCount(before + 1);
  expect(await page.evaluate(() => !!STK.emo_1f950)).toBe(true);
});

test('export gives a PNG and a PDF file', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await openStudio(page);
  await page.locator('#export').click();
  await expect(page.locator('#exp [role=dialog]')).toBeVisible();
  await expect(page.locator('#expimg')).toHaveAttribute('src', /^data:image\/png;base64,/, { timeout: 45_000 });

  const [png] = await Promise.all([page.waitForEvent('download'), page.locator('#dlpng').click()]);
  expect(png.suggestedFilename()).toMatch(/^gluemi-book-.+\.png$/);
  expect((await stat(await png.path())).size).toBeGreaterThan(20_000);

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.locator('#dlpdf').click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  expect((await stat(await pdf.path())).size).toBeGreaterThan(20_000);
  await expect(page.locator('#expmsg')).toContainText('PDF ready');
  expect(errors).toEqual([]);
});

test('a broken export library gives a friendly message, not silence', async ({ page }) => {
  await page.route('**/html-to-image*', r => r.abort());
  await openStudio(page);
  await page.locator('#export').click();
  await expect(page.locator('#expmsg')).toContainText('couldn’t load');
  await expect(page.locator('#dlpng')).toBeDisabled();
});

test('a file that is not an image says so', async ({ page }) => {
  await openStudio(page);
  await page.locator('#file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.locator('#toast')).toContainText('isn’t an image');
});

test('a full browser storage is reported once', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await page.locator('#fseg [data-fm=card]').click();
  await page.locator('#fseg [data-fm=story]').click();
  await expect(page.locator('#toast')).toContainText('storage is full');
});

test('a broken share link explains itself', async ({ page }) => {
  await page.goto('./#share=this-is-not-a-real-link');
  await expect(page.locator('#toast')).toContainText('share link looks incomplete');
});

test('meta tags, icons, sitemap and robots are in place', async ({ page, request }) => {
  await page.goto('./');
  const meta = n => page.locator(`meta[property="${n}"], meta[name="${n}"]`).first().getAttribute('content');
  expect(await meta('description')).toBeTruthy();
  expect(await meta('og:image')).toBe('https://tildeholmqvist.github.io/gluemi/assets/og-image.png');
  expect(await meta('twitter:card')).toBe('summary_large_image');
  expect(await meta('theme-color')).toBeTruthy();
  const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(ld['@type']).toBe('WebApplication');
  for (const f of ['assets/favicon.svg', 'assets/favicon-32.png', 'assets/apple-touch-icon.png', 'assets/og-image.png', 'sitemap.xml', 'robots.txt', 'privacy.html']) {
    expect((await request.get(f)).status(), f).toBe(200);
  }
});

test('the privacy page and the 404 page work', async ({ page }) => {
  await page.goto('./privacy.html');
  await expect(page.locator('h1')).toContainText('Privacy');
  await expect(page.locator('main')).toContainText('Twemoji');
  const res = await page.goto('./no-such-page');
  expect(res.status()).toBe(404);
  await expect(page.locator('h1')).toContainText('lost in the scrapbook');
  await page.locator('#home').click();
  await expect(page.locator('#studio')).toBeAttached();
});
