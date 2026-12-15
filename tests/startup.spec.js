// Start-up speed: the first view needs only the hero. The studio, the die-cut cache and most typefaces wait until they are needed.
import { test, expect } from '@playwright/test';
import { watchErrors } from './helpers.js';

test('at start the studio is not built and nothing is rasterized; it builds when you scroll to it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => ({ awake, items: document.querySelectorAll('#items .it').length, dc: DC.size }))).toEqual({ awake: false, items: 0, dc: 0 });
  await page.locator('#studio').scrollIntoViewIfNeeded();
  await expect(page.locator('#items .it').first()).toBeAttached();
  expect(await page.evaluate(() => awake)).toBe(true);
  expect(errors).toEqual([]);
});

test('picking a format on the front page wakes the studio straight away', async ({ page }) => {
  await page.goto('./', { waitUntil: 'load' });
  await page.locator('.fm[data-fmt=card] .fm-open').click();
  await expect(page.locator('#fname')).toHaveText('card');
  await expect(page.locator('#items .it').first()).toBeAttached();
});

test('the hero uses only self-hosted typefaces; Google Fonts waits until after the first view', async ({ page }) => {
  const google = [];
  page.on('request', r => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) google.push(r.url()) });
  await page.goto('./', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  expect(google).toEqual([]);
  // every self-hosted face the page declares exists
  const urls = await page.evaluate(() => [...document.querySelectorAll('head style')].flatMap(s => [...s.textContent.matchAll(/url\((assets\/fonts\/[^)]+)\)/g)].map(m => m[1])));
  expect(urls.length).toBeGreaterThan(10);
  for (const u of new Set(urls)) expect((await page.request.get(u)).status(), u).toBe(200);
  expect(await page.evaluate(() => document.fonts.check('16px "Instrument Sans"') && document.fonts.check('italic 24px "Bodoni Moda"', 'gluemi'))).toBe(true);
  // the first scroll lets the rest come
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => !!document.querySelector(`link[href="${GF_DECO}"]`))).toBe(true);
});

test('template minis never queue a die-cut rasterization', async ({ page }) => {
  await page.goto('./', { waitUntil: 'load' });
  const r = await page.evaluate(() => { const before = DC.size; for (let i = 0; i < TPL.story.length; i++) miniHTML('story', i); return { before, after: DC.size, queued: dcQ.length } });
  expect(r).toEqual({ before: 0, after: 0, queued: 0 });
});
