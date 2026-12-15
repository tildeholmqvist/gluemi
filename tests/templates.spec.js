// The Templates panel in the studio, and the layout of the templates themselves.
import { test, expect } from '@playwright/test';
import { watchErrors, openStudio, openTab } from './helpers.js';

test('the Templates panel shows a real mini of each template, drawn as it scrolls near', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await page.locator('#fseg [data-fm=story]').click();
  await openTab(page, 'tpl');
  const n = await page.evaluate(() => TPL.story.length);
  const tiles = page.locator('#tpls [data-tp]');
  await expect(tiles).toHaveCount(n);
  // each tile is named by the template's name only (the mini is hidden from assistive tech)
  await expect(tiles.first()).toHaveAccessibleName(await page.evaluate(() => TPL.story[0].n));
  await expect(page.locator('#tpls .tv').first()).toHaveAttribute('aria-hidden', 'true');
  // the first tile is drawn and scaled to fit its tile
  await expect(page.locator('#tpls .tv').first().locator('.mini')).toHaveCount(1);
  const fit = await page.evaluate(() => { const v = document.querySelector('#tpls .tv'), m = v.firstElementChild; return Math.abs(m.getBoundingClientRect().width - v.clientWidth) });
  expect(fit).toBeLessThan(2);
  // scrolling down through the tiles draws the rest (one at a time, like a person scrolls: a jump straight to the end skips the middle)
  for (let i = 0; i < n; i++) await tiles.nth(i).scrollIntoViewIfNeeded();
  await expect(page.locator('#tpls .tv[data-lazy]')).toHaveCount(0);
  await expect(page.locator('#tpls .tv .mini')).toHaveCount(n);
  // the template the page started from is marked, and only that one
  await expect(page.locator('#tpls [aria-current=true]')).toHaveCount(1);
  await expect(page.locator('#tpls [data-tp="0"]')).toHaveAttribute('aria-current', 'true');
  // a tile applies its template, and the mark moves to it (on phones the sheet closes, so open it again)
  await page.locator('#tpls [data-tp="2"]').click();
  expect(await page.evaluate(() => surf().items.some(i => i.t === 'text' && i.txt === 'HAPPY\nBIRTHDAY'))).toBe(true);
  await openTab(page, 'tpl');
  await expect(page.locator('#tpls [data-tp="2"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#tpls [aria-current=true]')).toHaveCount(1);
  // switching format rebuilds the panel for that format; a book shows one wide spread per row
  await page.locator('#fseg [data-fm=book]').click();
  await openTab(page, 'tpl');
  await expect(tiles).toHaveCount(await page.evaluate(() => TPL.book.length));
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector('#tpls')).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(1);
  expect(errors).toEqual([]);
});

// A headline half on and half off a piece of paper is hard to read. Every text in every template
// must sit either fully on a paper below it or fully off it. Geometry is the same on every viewport.
test('no template text straddles a paper edge', async ({ page, isMobile }) => {
  test.skip(isMobile, 'layout is the same on every viewport');
  await openStudio(page);
  const bad = await page.evaluate(async () => {
    const out = [];
    const inPaper = (pp, X, Y) => { const a = -pp.r * Math.PI / 180, dx = X - pp.x, dy = Y - pp.y, lx = (dx * Math.cos(a) - dy * Math.sin(a)) / pp.s, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / pp.s; return Math.abs(lx) <= pp.w / 2 && Math.abs(ly) <= pp.h / 2 };
    await document.fonts.ready;
    for (const [f, list] of Object.entries(TPL)) for (let i = 0; i < list.length; i++) for (const s of FMT[f].s) {
      DB.fmt = f; DB.data[f] = build(f, i); P().cur = s.k; sel = null; render();
      const sr = document.getElementById('stage').getBoundingClientRect(), sc = sr.width / sdef().w, items = surf().items;
      for (const it of items) {
        if (it.t !== 'text') continue;
        const box = document.querySelector(`#items [data-id="${it.id}"]`).firstElementChild.getBoundingClientRect();
        // sample the text's box, a little inset (most styles have empty padding)
        const X0 = (box.left - sr.left) / sc, Y0 = (box.top - sr.top) / sc, W = box.width / sc, H = box.height / sc, ins = .12, pts = [];
        for (let a = 0; a < 7; a++) for (let c = 0; c < 4; c++) pts.push([X0 + W * (ins + (1 - 2 * ins) * a / 6), Y0 + H * (ins + (1 - 2 * ins) * c / 3)]);
        for (const pp of items) {
          if (pp.t !== 'paper' || pp.z > it.z) continue;
          const frac = pts.filter(([X, Y]) => inPaper(pp, X, Y)).length / pts.length;
          if (frac > .08 && frac < .92) out.push(`${f} "${list[i].n}" ${s.k}: "${it.txt}" is ${Math.round(frac * 100)}% on ${pp.k}`);
        }
      }
    }
    return out;
  });
  expect(bad).toEqual([]);
});

// "Year in review" (story): a cut-out year, 12 month polaroids labelled JAN–DEC, and three prompt cards to fill in.
const yearInReview = page => page.evaluate(() => {
  const ti = TPL.story.findIndex(t => t.n === 'Year in review');
  openTpl('story', ti);
  const items = surf().items, photos = items.filter(i => i.t === 'photo'), texts = items.filter(i => i.t === 'text');
  const months = texts.filter(i => /^[A-Z]{3}$/.test(i.txt));
  // each month label sits on the bottom strip of the polaroid above it (same column, a little below its centre)
  const onItsPhoto = months.every((m, k) => { const p = photos[k]; return Math.abs(m.x - p.x) < 20 && m.y - p.y > 60 && m.y - p.y < 120; });
  return { ti, year: texts.find(i => i.st === 'rx').txt, months: months.map(m => m.txt), onItsPhoto, photos: photos.length,
    cards: items.filter(i => i.t === 'sticker' && /^memo_/.test(i.k)).map(i => i.tx), book: TPL.book.find(t => t.n === 'Year in review').sf.spread.i.find(a => a[1] === 'bub')[2] };
});

test('Year in review: 12 month photos labelled JAN–DEC, a cut-out year and three cards to fill in', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  const y = await yearInReview(page);
  expect(y.ti).toBeGreaterThanOrEqual(0);
  expect(y.photos).toBe(12);
  expect(y.months).toEqual(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']);
  expect(y.onItsPhoto).toBe(true);
  expect(y.cards).toEqual([['best trip', ''], ['new favourite', ''], ['word of the year', '']]);
  expect(y.year).toMatch(/^\d{4}$/);
  // its slide in the front page's story carousel carries its name
  await expect(page.locator(`.fm[data-fmt=story] .slide[data-ti="${y.ti}"]`)).toHaveAttribute('aria-label', /^Year in review, /);
  expect(errors).toEqual([]);
});

for (const [date, year, why] of [['2027-01-15T12:00:00', '2026', 'January recaps the year that just ended'], ['2027-02-28T12:00:00', '2026', 'so does February'], ['2027-06-15T12:00:00', '2027', 'from March on it is this year']]) {
  test(`Year in review shows ${year} on ${date.slice(0, 10)}: ${why}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'the date logic is the same on every viewport');
    await page.clock.setFixedTime(new Date(date));
    await openStudio(page);
    const y = await yearInReview(page);
    expect(y.year).toBe(year);
    expect(y.book).toBe(year); // the book's Year in review follows the same rule
  });
}
