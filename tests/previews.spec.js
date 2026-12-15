// The template previews in "What are you making?": one carousel per format.
import { test, expect } from '@playwright/test';
import { isMobile } from './helpers.js';

const card = (page, f) => page.locator(`.fm[data-fmt=${f}]`);
const cap = (page, f) => card(page, f).locator('.cap');

test.beforeEach(async ({ page }) => {
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.locator('#make').scrollIntoViewIfNeeded();
  await expect(cap(page, 'book')).toHaveText(/ · 1\/\d+$/);
});

test('each preview names its template, and only nearby ones are rendered', async ({ page }) => {
  for (const f of ['book', 'card', 'postcard', 'story']) {
    const n = await page.evaluate(f => TPL[f].length, f);
    const first = await page.evaluate(f => TPL[f][0].n, f);
    await expect(cap(page, f)).toHaveText(`${first} · 1/${n}`);
    // at start only the current template is drawn
    await expect(card(page, f).locator('.mini')).toHaveCount(1);
  }
  // reaching for a carousel (focus here; hover or touch work the same) draws the neighbours too (the last one, for ‹)
  await card(page, 'book').locator('.slide').first().focus();
  await expect(card(page, 'book').locator('.mini')).toHaveCount(3);
});

test('clicking a preview opens the studio with exactly that template', async ({ page }, testInfo) => {
  const c = card(page, 'card');
  if (isMobile(testInfo)) await c.locator('[data-dot="3"]').tap();
  else await c.locator('[data-dot="3"]').click();
  await expect(cap(page, 'card')).toHaveText(/ · 4\/\d+$/);
  const slide = c.locator('.slide[data-ti="3"]');
  await expect(slide.locator('.mini')).toHaveCount(1);
  await slide.click();
  await expect(page.locator('#fname')).toHaveText('card');
  const same = await page.evaluate(() => {
    const want = build('card', 3).surf.front.items.map(i => i.k || i.txt || i.f);
    return JSON.stringify(surf().items.map(i => i.k || i.txt || i.f)) === JSON.stringify(want) && P().cur === 'front';
  });
  expect(same).toBe(true);
  // and Undo brings back what was there
  await page.locator('#undo').click();
  expect(await page.evaluate(() => JSON.stringify(surf().items.map(i => i.k || i.txt)) === JSON.stringify(build('card', 0).surf.front.items.map(i => i.k || i.txt)))).toBe(true);
});

test('the text under a preview opens the format as before', async ({ page }) => {
  await card(page, 'story').locator('.fm-open').click();
  await expect(page.locator('#fname')).toHaveText('story');
  expect(await page.evaluate(() => JSON.stringify(surf().items.map(i => i.k || i.txt)) === JSON.stringify(build('story', 0).surf.story.items.map(i => i.k || i.txt)))).toBe(true);
});

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse and keyboard');

  test('hovering plays through the templates, and pauses over the arrows', async ({ page }) => {
    const vis = card(page, 'book').locator('.vis');
    await vis.hover({ position: { x: 150, y: 140 } });
    await expect(cap(page, 'book')).not.toHaveText(/ · 1\//, { timeout: 4000 }); // it moves on from the first
    const next = vis.locator('.nav.next');
    await expect(next).toHaveCSS('opacity', '1');
    await next.hover();
    const paused = await cap(page, 'book').textContent();
    await page.waitForTimeout(2500);
    await expect(cap(page, 'book')).toHaveText(paused);
    await next.click();
    await expect(cap(page, 'book')).not.toHaveText(paused);
  });

  test('arrows, dots and arrow keys navigate', async ({ page }) => {
    const c = card(page, 'postcard');
    await c.locator('.vis').hover();
    await c.locator('.nav.prev').click(); // wraps round to the last
    await expect(cap(page, 'postcard')).toHaveText(/ · (\d+)\/\1$/); // the last
    await c.locator('[data-dot="1"]').click();
    await expect(cap(page, 'postcard')).toHaveText(/ · 2\/\d+$/);
    await page.mouse.move(2, 2);
    await c.locator('.slide[data-ti="1"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(cap(page, 'postcard')).toHaveText(/ · 3\/\d+$/);
    await expect(c.locator('.slide[data-ti="2"]')).toBeFocused();
    await page.keyboard.press('End');
    await expect(cap(page, 'postcard')).toHaveText(/ · (\d+)\/\1$/); // the last
    await page.keyboard.press('Enter');
    await expect(page.locator('#fname')).toHaveText('postcard');
  });

  test('the carousel is one Tab stop per format', async ({ page }) => {
    await page.locator('.fm[data-fmt=book] .slide[data-ti="0"]').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.fm[data-fmt=book] .fm-open')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.fm[data-fmt=card] .slide[data-ti="0"]')).toBeFocused();
  });

  test('reduced motion: no auto-play', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await card(page, 'book').locator('.vis').hover({ position: { x: 150, y: 140 } });
    await page.waitForTimeout(3500);
    await expect(cap(page, 'book')).toHaveText(/ · 1\/\d+$/);
  });
});

test.describe('touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone only');

  test('no auto-play, no arrows, 44px dots that follow a swipe', async ({ page }) => {
    const c = card(page, 'card');
    await c.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    await expect(cap(page, 'card')).toHaveText(/ · 1\/\d+$/);
    await expect(c.locator('.nav.next')).toBeHidden();
    // however many templates there are, at most 7 dots show, the current one among them
    const shown = c.locator('.dots button:visible');
    expect(await shown.count()).toBeLessThanOrEqual(7);
    await expect(c.locator('.dots [aria-current=true]')).toBeVisible();
    for (const b of await shown.all()) {
      const box = await b.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    // A swipe is the browser's own scroll-snap; what Gluemi does is follow the track's scroll. So scroll the track one
    // slide, the way a swipe ends. (CDP's synthetic touch gesture doesn't move the scroller in headless Chromium on Linux.)
    await c.locator('.track').evaluate(t => t.scrollBy({ left: t.clientWidth, behavior: 'instant' }));
    await expect(cap(page, 'card')).toHaveText(/ · 2\/\d+$/);
    await expect(c.locator('[data-dot="1"]')).toHaveAttribute('aria-current', 'true');
    await c.locator('[data-dot="5"]').tap();
    await expect(cap(page, 'card')).toHaveText(/ · 6\/\d+$/);
    // rendered: the current one and its neighbours; ones two steps away may stay, anything further is dropped
    expect(await c.locator('.mini').count()).toBeLessThanOrEqual(5);
    await expect(c.locator('.slide[data-ti="5"] .mini')).toHaveCount(1);
    await expect(c.locator('.slide[data-ti="1"] .mini')).toHaveCount(0);
  });
});
