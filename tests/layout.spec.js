// The page ends at the footer: nothing inside the studio (a long panel list, hidden inputs) may add empty space below it.
import { test, expect } from '@playwright/test';
import { openStudio, openTab, watchErrors } from './helpers.js';

// px below the footer's bottom edge that still count as "ends at the footer" (sub-pixel rounding)
const SLACK = 2;
const gapBelowFooter = page => page.evaluate(() => {
  const f = document.querySelector('footer').getBoundingClientRect().bottom + scrollY;
  return Math.round(document.documentElement.scrollHeight - f);
});

test('the page ends at the footer once loaded, with the studio awake, in every tool tab', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  // sticker fonts loaded and below-the-fold work (soon) done
  await page.waitForFunction(() => fontsOK && soonOn, null, { timeout: 30_000 });
  const gaps = {};
  for (const t of ['tpl', 'pics', 'stk', 'txt', 'bg']) {
    await openTab(page, t);
    // the sticker list is thousands of px long; anything in it that escapes the scrolling .panes stretches the page
    await page.locator('.panes').evaluate(p => { p.scrollTop = p.scrollHeight });
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    gaps[t] = await gapBelowFooter(page);
  }
  for (const [t, g] of Object.entries(gaps)) expect(g, `space below the footer with the ${t} tab open`).toBeLessThanOrEqual(SLACK);
  expect(errors).toEqual([]);
});

test('nothing positioned inside the tool panel escapes its scrolling area', async ({ page }) => {
  await openStudio(page);
  await openTab(page, 'stk');
  // an absolutely positioned element whose containing block sits outside .panes is not clipped by it and adds to the page height
  const escaped = await page.evaluate(() => {
    const panes = document.querySelector('.panes'), out = [];
    for (const el of panes.querySelectorAll('*')) {
      if (getComputedStyle(el).position !== 'absolute') continue;
      const cb = el.offsetParent;
      if (cb && !panes.contains(cb)) out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} → ${cb.tagName.toLowerCase()}`);
    }
    return out;
  });
  expect(escaped).toEqual([]);
});
