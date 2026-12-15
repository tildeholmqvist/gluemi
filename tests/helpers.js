// Shared helpers for the Gluemi tests.
import { expect } from '@playwright/test';

/** Collects console errors and uncaught exceptions on a page. Call before page.goto. */
export function watchErrors(page) {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => {
    // aborted image loads are normal when the panel re-renders; real failures are not
    const f = r.failure()?.errorText || '';
    if (!/ERR_ABORTED/.test(f)) errors.push(`requestfailed: ${r.url()} ${f}`);
  });
  return errors;
}

/** Opens Gluemi, scrolls to the studio (it is only built when it comes near) and waits for its first template. */
export async function openStudio(page) {
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.locator('#studio').scrollIntoViewIfNeeded();
  await expect(page.locator('#items .it').first()).toBeAttached();
}

/** True on the phone-sized project (the tool panel is a bottom sheet there). */
export const isMobile = testInfo => testInfo.project.name === 'mobile';

/** Opens a tool tab (tpl, pics, stk, txt, bg) and makes sure its pane is visible. */
export async function openTab(page, t) {
  const tab = page.locator(`[role=tab][data-t=${t}]`);
  // on phones a selected tab can still have its sheet closed, and clicking the selected tab again closes it
  const closedSheet = await page.evaluate(() => matchMedia('(max-width:700px)').matches && !document.querySelector('aside').classList.contains('open'));
  if (await tab.getAttribute('aria-selected') !== 'true' || closedSheet) await tab.click();
  await expect(page.locator(`#p-${t}`)).toBeVisible();
}
