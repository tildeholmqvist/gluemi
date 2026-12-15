// The name Gluemi (formerly Scraply): the hero letters, their self-hosted typefaces, and data saved under the old name.
import { test, expect } from '@playwright/test';
import { watchErrors } from './helpers.js';

test('the hero spells GLUEMI; the L is always a capital, the other letters come out in either case', async ({ page }) => {
  await page.goto('./', { waitUntil: 'load' });
  await expect(page.locator('.hero h1')).toHaveAttribute('aria-label', 'Gluemi');
  expect((await page.locator('.hero .L2').allTextContents()).join('').toUpperCase()).toBe('GLUEMI');
  // with a fixed sequence of random numbers per visit: the L is uppercase every time (a lowercase l reads as an I),
  // every other letter is lowercase on some visit, so the mix still varies
  const lower = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    await page.addInitScript(s => { let t = s; Math.random = () => ((t = (t * 48271) % 2147483647) / 2147483647); }, seed * 104729 + 12345);
    await page.reload({ waitUntil: 'domcontentloaded' });
    const cases = await page.locator('.hero .L2').evaluateAll(els => els.map(e => [e.textContent.toUpperCase(), getComputedStyle(e).textTransform]));
    for (const [c, tt] of cases) {
      expect(['uppercase', 'lowercase']).toContain(tt);
      if (c === 'L') expect(tt, `seed ${seed}`).toBe('uppercase');
      if (tt === 'lowercase') lower.add(c);
    }
  }
  expect([...lower].sort().join('')).toBe('EGIMU');
  // without JavaScript the markup's own letter is a capital too
  expect(await page.locator('.hero .L2').nth(1).textContent()).toBe('L');
  // clicking a letter re-cuts it but keeps its case
  const L = page.locator('.hero .L2').nth(1);
  for (let i = 0; i < 5; i++) await L.click();
  expect(await L.evaluate(e => getComputedStyle(e).textTransform)).toBe('uppercase');
});

test('the self-hosted hero typefaces have every glyph of GLUEMI and gluemi', async ({ page }) => {
  await page.goto('./', { waitUntil: 'load' });
  const missing = await page.evaluate(async () => {
    const faces = [...document.querySelectorAll('head style')].flatMap(s => [...s.textContent.matchAll(/@font-face\{([^}]*hero-[^}]*)\}/g)].map(m => m[1]));
    const out = [], ctx = document.createElement('canvas').getContext('2d');
    for (const f of faces) {
      const fam = f.match(/font-family:'([^']+)'/)[1], st = f.match(/font-style:(\w+)/)[1], w = f.match(/font-weight:(\d+)/)[1];
      const font = `${st} ${w} 100px "${fam}"`;
      await document.fonts.load(font, 'GLUEMIgluemi');
      // a glyph that comes from the face is the same width whatever the fallback is; a missing one falls through to the fallback
      for (const ch of 'GLUEMIgluemi') {
        ctx.font = font + ', monospace'; const a = ctx.measureText(ch).width;
        ctx.font = font + ', serif'; const b = ctx.measureText(ch).width;
        if (Math.abs(a - b) > .01) out.push(`${fam} ${st} ${w}: ${ch}`);
      }
    }
    return { faces: faces.length, out };
  });
  expect(missing.faces).toBe(12);
  expect(missing.out).toEqual([]);
});

test('data saved under the old Scraply keys moves to gluemi-* once, without overwriting newer data', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;   // only before the first load, like a returning visitor
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('scraply-emoji', JSON.stringify({ '1f950': { s: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#f4900c"/></svg>', n: 'croissant' } }));
    localStorage.setItem('scraply-ios-tip', '1');
    localStorage.setItem('scraply-colours', JSON.stringify(['#123456']));
    localStorage.setItem('gluemi-colours', JSON.stringify(['#abcdef']));   // already saved under the new name: it wins
  });
  await page.goto('./', { waitUntil: 'load' });
  const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => /^(scraply|gluemi)-/.test(k)).map(k => [k, localStorage.getItem(k)])));
  expect(Object.keys(ls).filter(k => k.startsWith('scraply-'))).toEqual([]);
  expect(JSON.parse(ls['gluemi-emoji'])['1f950'].n).toBe('croissant');
  expect(ls['gluemi-ios-tip']).toBe('1');
  expect(ls['gluemi-colours']).toBe(JSON.stringify(['#abcdef']));
  // and the app reads them: the emoji is a sticker, the colours are the recent ones
  expect(await page.evaluate(() => [!!STK.emo_1f950, RECENT])).toEqual([true, ['#abcdef']]);
  // a second load has nothing left to move
  expect(await page.evaluate(() => migrateKeys(localStorage))).toBe(0);
  expect(errors).toEqual([]);
});

test('migrateKeys copies what is missing, keeps the old key when storage refuses, and counts what moved', async ({ page }) => {
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  expect(await page.evaluate(() => {
    // a stand-in for localStorage, full after one more write
    const m = new Map([['scraply-a', '1'], ['scraply-b', '2'], ['gluemi-b', 'new'], ['other', 'x']]);
    let room = 1;
    const ls = { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.has(k) ? m.get(k) : null,
      setItem(k, v) { if (room-- <= 0) throw new DOMException('full', 'QuotaExceededError'); m.set(k, String(v)); }, removeItem: k => m.delete(k) };
    const first = migrateKeys(ls);
    const after1 = Object.fromEntries(m);
    m.set('scraply-c', '3');
    const second = migrateKeys(ls);   // storage is full now: scraply-c stays where it is
    return { first, after1, second, after2: Object.fromEntries(m) };
  })).toEqual({
    first: 1, after1: { 'gluemi-b': 'new', other: 'x', 'gluemi-a': '1' },
    second: 0, after2: { 'gluemi-b': 'new', other: 'x', 'gluemi-a': '1', 'scraply-c': '3' },
  });
});
