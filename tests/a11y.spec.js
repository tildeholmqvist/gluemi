// Accessibility checks: axe-core (WCAG 2 A/AA) on the page chrome, plus keyboard and motion behaviour.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openStudio, openTab, isMobile } from './helpers.js';

// The page itself (#items) and the template minis (front page .fm .mini, Templates panel #tpls .mini) are artwork: stickers, photos and type in many colours.
// Contrast rules don't apply to artwork, so axe checks everything around it.
const axe = page => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('#items').exclude('.fm .mini').exclude('#tpls .mini').exclude('#plist .mini').exclude('.hero .word');
const summary = r => r.violations.map(v => `${v.id}: ${v.nodes.slice(0, 4).map(n => n.target.join(' ')).join(' | ')}`);

test('front page and studio pass axe', async ({ page }) => {
  await openStudio(page);
  // The hero text fades in, and animations pause while the hero is off screen (.offscreen). Measured mid-fade the
  // text looks too faint, so let the fade finish in view first.
  await page.locator('#hero').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => ['.tag', '.sub', '.ctas'].every(s => getComputedStyle(document.querySelector(s)).opacity === '1')), { timeout: 10000 }).toBe(true);
  expect(summary(await axe(page).exclude('.fmts').analyze())).toEqual([]);
  // The preview buttons are named after their template ("Girls' night, book template 1 of 7…"); the text axe finds
  // inside them is the miniature page itself (artwork), so label-content-name-mismatch doesn't apply there.
  await page.locator('#make').scrollIntoViewIfNeeded();
  expect(summary(await axe(page).include('.fmts').disableRules(['label-content-name-mismatch']).analyze())).toEqual([]);
});

for (const t of ['tpl', 'pics', 'stk', 'txt', 'bg']) {
  test(`tool panel "${t}" passes axe (names, contrast, roles)`, async ({ page }) => {
    await openStudio(page);
    await openTab(page, t);
    // label-content-name-mismatch: text stickers' names start with their words ("STAY WEIRD, sticker with editable text"),
    // but axe reads the SVG thumbnail's <text> nodes run together ("STAYWEIRD", shadow copies twice) and can't match them.
    // The experimental rule gives a false positive there, so it is off for the sticker grid only.
    const r = await axe(page).include('aside').disableRules(t === 'stk' ? ['label-content-name-mismatch'] : []).analyze();
    expect(summary(r)).toEqual([]);
  });
}

test('the emoji panel passes axe', async ({ page }) => {
  await openStudio(page);
  await openTab(page, 'stk');
  await page.locator('#cats [data-cat=emoji]').click();
  await expect(page.locator('#stks [data-emo]').first()).toBeVisible();
  expect(summary(await axe(page).include('aside').analyze())).toEqual([]);
});

test('text stickers are named by their own words (label in name)', async ({ page }) => {
  await openStudio(page);
  await openTab(page, 'stk');
  await expect(page.locator('#stks [data-stk2=stay_weird]')).toHaveAttribute('aria-label', 'STAY WEIRD, sticker with editable text');
  const unnamed = await page.locator('#stks button, #cats button, #edges button').evaluateAll(bs => bs.filter(b => !(b.getAttribute('aria-label') || b.textContent).trim()).length);
  expect(unnamed).toBe(0);
});

test('the export dialog: focus moves in, Tab stays in, Esc closes and gives focus back', async ({ page }) => {
  await openStudio(page);
  const open = page.locator('#export');
  await open.focus();
  await page.keyboard.press('Enter');
  const dlg = page.locator('#exp [role=dialog]');
  await expect(dlg).toBeVisible();
  await expect(page.locator('#mx')).toBeFocused();
  expect(summary(await axe(page).include('#exp').analyze())).toEqual([]);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('#exp').contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(open).toBeFocused();
});

test('the My projects dialog: named buttons, no axe issues, Esc gives focus back', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => newProj(DB.fmt)); // two projects, so each also gets a Delete button
  // on phones My projects is in the ⋯ menu, and focus comes back to the ⋯ button
  const more = page.locator('#more'), phone = await more.isVisible();
  if (phone) await more.click();
  const open = page.locator('#projects');
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#proj [role=dialog]')).toBeVisible();
  await expect(page.locator('#prmx')).toBeFocused();
  await expect(page.locator('#plist .pjx')).toHaveCount(2);
  expect(summary(await axe(page).include('#proj').analyze())).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#proj [role=dialog]')).toBeHidden();
  await expect(phone ? more : open).toBeFocused();
});

test('tool tabs work with the arrow keys', async ({ page }, testInfo) => {
  await openStudio(page);
  const first = page.locator('[role=tab][data-t=tpl]');
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[role=tab][data-t=pics]')).toBeFocused();
  await expect(page.locator('[role=tab][data-t=pics]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#p-pics')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.locator('[role=tab][data-t=bg]')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(page.locator('[role=tab][data-t=tpl]')).toHaveAttribute('aria-selected', 'true');
  if (isMobile(testInfo)) {
    // on phones the panel is a bottom sheet: Esc closes it
    await expect(page.locator('aside')).toHaveClass(/open/);
    await page.keyboard.press('Escape');
    await expect(page.locator('aside')).not.toHaveClass(/open/);
  }
});

test('focus is visible on buttons in the dark studio', async ({ page }) => {
  await openStudio(page);
  await page.locator('#export').focus();
  await page.keyboard.press('Shift+Tab'); // keyboard focus, so :focus-visible applies
  const outline = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return `${s.outlineStyle} ${s.outlineWidth}`; });
  expect(outline).toMatch(/^solid [1-9]/);
});

test('the skip link jumps to the studio', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('Tab');
  const skip = page.locator('a.skip');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#studio$/);
});

test('reduced motion turns off the hero animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const names = await page.locator('.hero .L2, .hero .sub, .hero .tag').evaluateAll(els => els.map(e => getComputedStyle(e).animationName));
  expect(names.length).toBeGreaterThan(3);
  expect(new Set(names)).toEqual(new Set(['none']));
  // and the letters do not follow the pointer
  await page.mouse.move(200, 200);
  await page.mouse.move(900, 500);
  expect(await page.locator('.pw').first().evaluate(e => e.style.transform)).toBe('');
});

test('privacy and 404 pages pass axe', async ({ page }) => {
  await page.goto('./privacy.html');
  expect(summary(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze())).toEqual([]);
  await page.goto('./no-such-page');
  expect(summary(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze())).toEqual([]);
});
