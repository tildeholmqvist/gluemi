// The tonal building blocks (grid and polka papers, photobooth strips, keycaps, crayon doodles, notes, binder clip)
// and the four tonal templates built from them.
import { test, expect } from '@playwright/test';
import { watchErrors, openStudio, openTab } from './helpers.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVQI12P4z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==', 'base64');
const TONAL = { book: 'Pink & cocoa', card: 'Cobalt notes', postcard: 'Sage & cream', story: 'Lately' };

test('each format has its tonal template, with a photo frame and the new blocks', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  const res = await page.evaluate(TONAL => Object.entries(TONAL).map(([f, n]) => {
    const t = TPL[f].find(t => t.n === n);
    if (!t) return { f, missing: true };
    const all = Object.values(t.sf).flatMap(s => s.i), bgs = Object.values(t.sf).flatMap(s => s.bg);
    const known = all.every(a => a[0] === 's' ? !!STK[a[1]] : a[0] === 'p' ? !!FRAMES[a[1]] : a[0] === 't' ? !!TSTY[a[1]] : a[0] === 'x' ? !!BG[a[1]] : false) && bgs.every(b => !!BG[b]);
    return {
      f, known,
      photos: all.filter(a => a[0] === 'p').length,
      booth: all.some(a => a[0] === 'p' && /^booth/.test(a[1])),
      keycaps: all.some(a => a[0] === 't' && a[1] === 'key'),
      crayon: all.some(a => a[0] === 's' && /^cray_/.test(a[1])),
    };
  }), TONAL);
  for (const r of res) {
    expect(r.missing, r.f).toBeUndefined();
    expect(r.known, r.f).toBe(true);
    expect(r.photos, r.f).toBeGreaterThan(0);
    expect(r.booth, r.f).toBe(true);
    expect(r.keycaps, r.f).toBe(true);
    expect(r.crayon, r.f).toBe(true);
  }
  // each one opens from the carousel's openTpl and renders without errors
  for (const [f, n] of Object.entries(TONAL)) {
    await page.evaluate(([f, n]) => openTpl(f, TPL[f].findIndex(t => t.n === n)), [f, n]);
    await expect(page.locator('#items .it').first()).toBeAttached();
  }
  expect(errors).toEqual([]);
});

test('the new papers, frames, text style and stickers are in the panels', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await openTab(page, 'bg');
  for (const k of ['grid_blue', 'polka_choc', 'polka_cobalt', 'paper_pink', 'paper_sage', 'paper_cream', 'paper_choc'])
    await expect(page.locator(`#bgsets [data-bg="${k}"]`).first()).toBeAttached();
  await openTab(page, 'pics');
  for (const k of ['booth3', 'booth4', 'cobalt']) await expect(page.locator(`#frames [data-f="${k}"]`)).toBeAttached();
  await openTab(page, 'txt');
  await expect(page.locator('#tstyles [data-s="key"]')).toHaveText('Keycaps');
  const stk = await page.evaluate(() => ['binder_clip', ...['silver', 'red', 'cocoa', 'cobalt', 'sage'].map(c => `binder_clip_${c}`), 'note_lined', 'note_hand', ...['star', 'burst', 'heart', 'swirl'].flatMap(s => ['blue', 'pink', 'sage', 'red'].map(c => `cray_${s}_${c}`))]
    .filter(k => !STK[k] || !(STK[k].cat in CATS)));
  expect(stk).toEqual([]);
  // the handwritten note is an editable text sticker
  expect(await page.evaluate(() => STK.note_hand.txt)).toHaveLength(3);
  expect(errors).toEqual([]);
});

test('keycaps put each letter on its own key, spaces as gaps', async ({ page }) => {
  await openStudio(page);
  const r = await page.evaluate(() => {
    add({ t: 'text', st: 'key', txt: 'HI YOU', c: '#1d3fd8', x: 300, y: 300 });
    const el = document.querySelector(`#items [data-id="${sel}"] .kc`);
    return { keys: el.querySelectorAll('b:not(.sp)').length, gaps: el.querySelectorAll('b.sp').length, letters: [...el.querySelectorAll('b:not(.sp) i')].map(i => i.textContent).join('') };
  });
  expect(r).toEqual({ keys: 5, gaps: 1, letters: 'HIYOU' });
});

test('a photobooth strip fills one cell at a time and keeps a photo when it changes frame', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await page.evaluate(() => add({ t: 'photo', src: null, f: 'booth3', fx: 'none', w: 170, h: 420, x: 400, y: 400 }));
  await expect(page.locator('#items .f-booth3 [data-cell]')).toHaveCount(3);
  // a chosen cell gets the photo
  await page.evaluate(() => { boothCell = 2 });
  await page.locator('#swapf').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await expect.poll(() => page.evaluate(() => cellsOf(get(sel)).map(Boolean))).toEqual([false, false, true]);
  // with no cell chosen, the first empty one
  await page.locator('#swapf').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG });
  await expect.poll(() => page.evaluate(() => cellsOf(get(sel)).map(Boolean))).toEqual([true, false, true]);
  await expect(page.locator('#items .f-booth3 [data-cell] img')).toHaveCount(2);
  // switching to another frame keeps the first photo; back to a booth it becomes the first cell
  await openTab(page, 'pics');
  await page.evaluate(() => document.querySelector('#frames [data-f=polaroid]').click());
  expect(await page.evaluate(() => { const it = get(sel); return [it.f, !!it.src, 'cells' in it] })).toEqual(['polaroid', true, false]);
  await page.evaluate(() => document.querySelector('#frames [data-f=booth4]').click());
  expect(await page.evaluate(() => { const it = get(sel); return [it.f, it.cells.map(Boolean), it.src] })).toEqual(['booth4', [true, false, false, false], null]);
  // a full strip hands every dropped file back, for the next frame
  const left = await page.evaluate(() => { const img = 'data:image/png;base64,iVBORw0KGgo='; return fillCells({ t: 'photo', f: 'booth3', cells: [img, img, img] }, [new File([''], 'x'), new File([''], 'y')]).length });
  expect(left).toBe(2);
  expect(errors).toEqual([]);
});

test('cells from outside are checked: images only, at most four', async ({ page }) => {
  await openStudio(page);
  const r = await page.evaluate(() => {
    const ok = c => { try { cleanItem({ t: 'photo', f: 'booth3', x: 1, y: 1, w: 170, h: 420, r: 0, s: 1, z: 0, id: 1, cells: c }); return true } catch { return false } };
    const img = 'data:image/png;base64,iVBORw0KGgo=';
    return [ok([img, null, null]), ok([null, null, null]), ok(['javascript:alert(1)']), ok([img, img, img, img, img]), ok('nope')];
  });
  expect(r).toEqual([true, true, false, false, false]);
});

test('tonal templates use their own colours: matching binder clips, a cobalt border, a written note', async ({ page }) => {
  await openStudio(page);
  const r = await page.evaluate(() => {
    const items = (f, n) => Object.values(TPL[f].find(t => t.n === n).sf).flatMap(s => s.i);
    const clips = (f, n) => items(f, n).filter(a => a[0] === 's' && /^binder_clip/.test(a[1])).map(a => a[1]);
    const book = items('book', 'Pink & cocoa'), card = items('card', 'Cobalt notes');
    // the handwritten text that sits on the big lined note
    const note = book.find(a => a[1] === 'note_lined'), onNote = book.find(a => a[0] === 't' && a[1] === 'hand' && Math.abs(a[4] - note[2]) < 60 && Math.abs(a[5] - note[3]) < 80);
    return {
      book: clips('book', 'Pink & cocoa'), story: clips('story', 'Lately'),
      cobaltFrames: card.filter(a => a[0] === 'p' && a[1] === 'cobalt').length,
      zigzag: card.some(a => a[0] === 'x' && a[1] === 'cobalt'),
      note: onNote ? onNote[3] : null,
    };
  });
  expect(r).toEqual({ book: ['binder_clip_cocoa'], story: ['binder_clip_red'], cobaltFrames: 2, zigzag: false, note: '#4a2a20' });
});
