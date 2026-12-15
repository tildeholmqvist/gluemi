// The studio toolbar on a small phone (375 px): formats on one full-width row, then Undo · ⋯ menu · Export; nothing scrolls sideways.
import { test, expect } from '@playwright/test';
import { openStudio, watchErrors } from './helpers.js';

test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name === 'desktop', 'a phone layout: one run is enough'));

/** Elements of the studio (outside the page artwork and the closed bottom sheet) that stick out of the screen or scroll sideways. */
const sideways = page => page.evaluate(() => {
  const W = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > W) out.push(`page scrolls: ${document.documentElement.scrollWidth} > ${W}`);
  for (const el of document.querySelectorAll('#studio *')) {
    if (el.closest('#stage, aside') || !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect(), name = el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '');
    if (r.left < -0.5 || r.right > W + 0.5) out.push(`${name} ${Math.round(r.left)}–${Math.round(r.right)}`);
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) out.push(`${name} scrolls sideways`);
  }
  const s = document.querySelector('#stage').getBoundingClientRect();
  if (s.left < 0 || s.right > W + 0.5) out.push(`#stage ${Math.round(s.left)}–${Math.round(s.right)}`);
  return out;
});
const visible = page => page.locator('.shead button:visible').evaluateAll(bs => bs.map(b => (b.getAttribute('aria-label') || b.textContent).trim()));

test('at 375 px nothing scrolls sideways, in any format, and the page sits right below the tabs', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await page.locator('#studio').evaluate(s => s.scrollIntoView());
  for (const f of ['book', 'card', 'postcard', 'story']) {
    await page.evaluate(f => setFmt(f), f);
    expect(await sideways(page), f).toEqual([]);
    // row 1: the four formats across the full width; row 2: Undo, ⋯ and Export
    const geo = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(), surfs = r('#surfs');
      return { seg: r('#fseg'), tools: r('.tools'), above: surfs.height ? surfs.bottom : r('.tools').bottom, stage: r('#stage').top, W: document.documentElement.clientWidth };
    });
    expect(geo.seg.width, f).toBeGreaterThan(geo.W - 30);
    expect(geo.tools.top, f).toBeGreaterThanOrEqual(geo.seg.bottom);
    expect(geo.stage - geo.above, `${f}: space between the tabs and the page`).toBeLessThan(16);
  }
  // My projects, Share link and Clear page wait in the ⋯ menu
  expect(await visible(page)).toEqual(['Book', 'Card', 'Postcard', 'Story', 'Undo', 'More actions', 'Export ↓']);
  expect(errors).toEqual([]);
});

test('the ⋯ menu: My projects, Share link, then Clear page, which asks first', async ({ page }) => {
  await openStudio(page);
  const more = page.locator('#more'), menu = page.locator('#moremenu');
  await expect(menu).toBeHidden();
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.locator('button')).toHaveText(['My projects', 'Share link', 'Clear page']);
  await expect(page.locator('#projects')).toBeFocused();
  expect(await sideways(page)).toEqual([]);
  // Esc closes it and gives focus back; a tap outside closes it too
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await more.tap();
  await page.locator('#wrap').tap({ position: { x: 5, y: 300 } });
  await expect(menu).toBeHidden();
  await expect(more).toHaveAttribute('aria-expanded', 'false');

  // Clear page: the first tap only asks, the second clears; Undo brings it back
  const count = () => page.evaluate(() => surf().items.length);
  const n = await count();
  expect(n).toBeGreaterThan(0);
  await more.tap();
  await page.locator('#clear').tap();
  await expect(page.locator('#clear')).toHaveText('Sure? Tap again');
  await expect(menu).toBeVisible();
  expect(await count()).toBe(n);
  await page.locator('#clear').tap();
  await expect(menu).toBeHidden();
  expect(await count()).toBe(0);
  await page.locator('#undo').tap();
  expect(await count()).toBe(n);

  // My projects from the menu: the dialog opens, and closing it gives focus back to ⋯
  await more.tap();
  await page.locator('#projects').tap();
  await expect(page.locator('#proj [role=dialog]')).toBeVisible();
  await expect(menu).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
});
