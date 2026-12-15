// Unit tests for pure functions in app.js. app.js is a plain script (no modules), so its top-level
// functions are globals of the page: each test loads Gluemi once and calls them with page.evaluate.
import { test, expect } from '@playwright/test';

// One page for the whole file: loading Gluemi is the slow part, and these tests only read from it.
test.describe.configure({ mode: 'serial' });
let page;
test.beforeAll(async ({ browser }) => {
  // browser.newPage() doesn't apply the project's settings by itself, so pass the ones that matter (address, screen, touch)
  const { baseURL, viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = test.info().project.use;
  page = await browser.newPage({ baseURL, viewport, deviceScaleFactor, isMobile, hasTouch, userAgent });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof mkItem === 'function' && typeof pack === 'function' && typeof HEARTCLIP === 'string');
});
test.afterAll(async () => { await page.close(); });

// "polygon(1px 2px, 3% 4%)" -> [[1,2,'px'], ...]
const POLY = `s => { const m = /^polygon\\((.*)\\)$/.exec(s); if (!m) return null;
  return m[1].split(',').map(p => p.trim().split(/\\s+/).map(v => { const n = parseFloat(v); return { n, u: v.replace(/^[-\\d.]+/, '') }; })); }`;

test.describe('share link', () => {
  test('pack → unpack gives back the same project, as URL-safe text', async () => {
    const r = await page.evaluate(async () => {
      const o = { f: 'card', p: { n: 3, cur: 'front', surf: { front: { bg: ['cotton', 'white'], items: [
        { id: 1, t: 'text', st: 'hand', txt: 'åäö ✨ “quotes” & <tags>', c: '#C4122F', x: 1, y: 2, r: 0, s: 1, z: 0 },
        { id: 2, t: 'sticker', k: 'emo_1f950', x: 10, y: 20, r: -8, s: 1.3, z: 1, tx: ['E&N', null] }] } } } };
      const s = await pack(o);
      return { s, back: await unpack(s), o };
    });
    expect(r.s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(r.back).toEqual(r.o);
  });

  test('a damaged link is rejected instead of half-loading', async () => {
    const r = await page.evaluate(async () => { try { await unpack('not-a-real-link'); return 'ok'; } catch { return 'rejected'; } });
    expect(r).toBe('rejected');
  });
});

test.describe('clip-path generators', () => {
  test('torn() is stable for a seed and stays inside the box', async () => {
    const r = await page.evaluate(`(() => { const poly = ${POLY}; const a = torn(42), b = torn(42), c = torn(43); return { same: a === b, differs: a !== c, pts: poly(a) }; })()`);
    expect(r.same).toBe(true);
    expect(r.differs).toBe(true);
    expect(r.pts.length).toBeGreaterThan(20);
    for (const [x, y] of r.pts) {
      expect(x.u).toBe('%');
      for (const v of [x.n, y.n]) { expect(v).toBeGreaterThanOrEqual(-1); expect(v).toBeLessThanOrEqual(101); }
    }
  });

  test('wavy() follows the size it is given', async () => {
    const pts = await page.evaluate(`(${POLY})(wavy(300, 200))`);
    expect(pts).not.toBeNull();
    for (const [x, y] of pts) {
      expect(Number.isFinite(x.n) && Number.isFinite(y.n)).toBe(true);
      expect(x.n).toBeLessThanOrEqual(300 + 20);
      expect(y.n).toBeLessThanOrEqual(200 + 20);
    }
  });

  test('cornerClip() makes a triangle-ish tear inside its box', async () => {
    const pts = await page.evaluate(`(${POLY})(cornerClip(7, 240, 240, 7, 8, 2))`);
    expect(pts[0].map(p => p.n)).toEqual([0, 0]); // the corner itself
    for (const [x, y] of pts) {
      expect(x.n).toBeGreaterThanOrEqual(0); expect(x.n).toBeLessThanOrEqual(240);
      expect(y.n).toBeGreaterThanOrEqual(0); expect(y.n).toBeLessThanOrEqual(240);
    }
  });

  test('burst(), blobPts(), cutClip() and the heart locket stay in 0–100%', async () => {
    const r = await page.evaluate(`(() => { const poly = ${POLY};
      const pairs = s => s.split(' ').map(q => q.split(',').map(Number));
      return { burst: pairs(burst(11, 50, 36)), blob: pairs(blobPts(5)), cut: poly(cutClip(9)), heart: poly(HEARTCLIP), dip: HEARTDIP }; })()`);
    expect(r.burst).toHaveLength(22);
    expect(r.blob).toHaveLength(40);
    for (const [x, y] of r.burst) {
      expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100);
      expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(100);
    }
    // a blob may bulge a little past its box (radius 44 + wobble 10), which the clip simply cuts off
    for (const [x, y] of r.blob) {
      expect(x).toBeGreaterThanOrEqual(-5); expect(x).toBeLessThanOrEqual(105);
      expect(y).toBeGreaterThanOrEqual(-5); expect(y).toBeLessThanOrEqual(105);
    }
    for (const [x, y] of [...r.cut, ...r.heart]) {
      expect(x.n).toBeGreaterThanOrEqual(0); expect(x.n).toBeLessThanOrEqual(100);
      expect(y.n).toBeGreaterThanOrEqual(0); expect(y.n).toBeLessThanOrEqual(100);
    }
    expect(r.dip).toBeGreaterThan(0.1);
    expect(r.dip).toBeLessThan(0.4);
  });
});

test.describe('mkItem', () => {
  test('expands each template shorthand into a full item', async () => {
    const r = await page.evaluate(() => ({
      s: mkItem(['s', 'wax_seal', 10, 20, 5, .5, ['E&N']], 1, 0),
      s2: mkItem(['s', 'heart_d', 10, 20], 2, 1),
      t: mkItem(['t', 'hand', 'hi', '#C4122F', 1, 2, -3, .8], 3, 2),
      p: mkItem(['p', 'polaroid', 190, 220, 520, 705, 8], 4, 3),
      x: mkItem(['x', 'hearts', 230, 230, 585, 115, 90, 'corner'], 5, 4),
      x2: mkItem(['x', 'kraft', 330, 370, 310, 560], 6, 5),
    }));
    expect(r.s).toEqual({ id: 1, t: 'sticker', k: 'wax_seal', x: 10, y: 20, r: 5, s: .5, z: 0, tx: ['E&N'] });
    expect(r.s2).toEqual({ id: 2, t: 'sticker', k: 'heart_d', x: 10, y: 20, r: 0, s: 1, z: 1 });
    expect(r.t).toEqual({ id: 3, t: 'text', st: 'hand', txt: 'hi', c: '#C4122F', x: 1, y: 2, r: -3, s: .8, seed: 1, z: 2 });
    expect(r.p).toEqual({ id: 4, t: 'photo', src: null, f: 'polaroid', w: 190, h: 220, x: 520, y: 705, r: 8, s: 1, fx: 'none', z: 3 });
    expect(r.x).toEqual({ id: 5, t: 'paper', k: 'hearts', w: 230, h: 230, x: 585, y: 115, r: 90, s: 1, sh: 'corner', z: 4 });
    expect(r.x2.sh).toBe('torn');
  });

  test('every template only uses stickers, frames, papers and styles that exist', async () => {
    const missing = await page.evaluate(() => {
      const bad = [];
      for (const [fmt, list] of Object.entries(TPL)) for (const t of list) for (const [sk, sf] of Object.entries(t.sf)) for (const a of sf.i) {
        const it = mkItem(a, 0, 0), where = `${fmt}/${t.n}/${sk}`;
        if (it.t === 'sticker' && !STK[it.k]) bad.push(`${where}: sticker ${it.k}`);
        if (it.t === 'photo' && !FRAMES[it.f]) bad.push(`${where}: frame ${it.f}`);
        if (it.t === 'paper' && !BG[it.k]) bad.push(`${where}: paper ${it.k}`);
        if (it.t === 'text' && !TSTY[it.st]) bad.push(`${where}: text style ${it.st}`);
      }
      return bad;
    });
    expect(missing).toEqual([]);
  });
});

test.describe('small helpers', () => {
  test('esc() makes text safe for HTML', async () => {
    expect(await page.evaluate(() => esc(`<img src=x onerror="a">&'`))).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  });

  test('emoCode() names Twemoji files the way the CDN does', async () => {
    const r = await page.evaluate(() => [emoCode('😀'), emoCode('❤️'), emoCode('✈️'), emoCode('🩷')]);
    expect(r).toEqual(['1f600', '2764', '2708', '1fa77']);
  });

  test('sticker SVG ids never clash between stickers', async () => {
    const clashes = await page.evaluate(() => {
      const seen = {};
      for (const [k, s] of Object.entries(STK)) for (const id of new Set([...s.svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]))) (seen[id] ||= []).push(k);
      return Object.entries(seen).filter(([, ks]) => ks.length > 1);
    });
    expect(clashes).toEqual([]);
  });
});

test.describe('text colours', () => {
  test('glNear maps an old plain colour to the nearest glitter', async () => {
    const r = await page.evaluate(() => [glNear('#d8b45a'), glNear('#e98aa9'), glNear('#9aa0a8'), glNear('#0f0d0e'), glNear('#2f5fd0'), glNear('holo'), glNear('not a colour')]);
    expect(r).toEqual(['gold', 'pink', 'silver', 'black', 'blue', 'holo', 'pink']);
  });
  test('fitCol keeps a colour that fits the new style, and swaps one that does not', async () => {
    const r = await page.evaluate(() => ({
      toGlit: fitCol('glit', '#C4122F'), keepGlit: fitCol('glit', 'rose'),
      toNeon: fitCol('neon', 'gold'), keepFoil: fitCol('foil', '#123456'),
      chrPlain: fitCol('chr', '#C4122F'), chrOwn: fitCol('chr', '#c9a24a'),
      toPlain: fitCol('caps', 'gold'), plainKeep: fitCol('caps', '#123456'), postit: fitCol('pst', ''),
    }));
    expect(r).toEqual({ toGlit: 'red', keepGlit: 'rose', toNeon: '#ff2e88', keepFoil: '#123456', chrPlain: '#9ea3ab', chrOwn: '#c9a24a',
      toPlain: '#dcae45', plainKeep: '#123456', postit: '' });
  });
  test('hexRGB reads 3- and 6-digit colours and rejects the rest', async () => {
    const r = await page.evaluate(() => [hexRGB('#fff'), hexRGB('#C4122F'), hexRGB('gold'), hexRGB('')]);
    expect(r).toEqual([[255, 255, 255], [196, 18, 47], null, null]);
  });
  test('every glitter colour has a seamless tile, and glitter text is an SVG (exports cleanly)', async () => {
    const r = await page.evaluate(() => {
      const tiles = Object.keys(GLIT).map(k => glitTex(k).startsWith('data:image/png') && glitTex(k, 1).startsWith('data:image/png'));
      const h = glitHTML({ id: 1, txt: 'two\n<lines>', c: 'holo' });
      return { tiles, tspans: (h.match(/<tspan/g) || []).length / 5, escaped: h.includes('&lt;lines&gt;') && !h.includes('<lines>'), svg: /<svg[^>]*aria-hidden="true"/.test(h) };
    });
    expect(r).toEqual({ tiles: Object.keys(r.tiles).map(() => true), tspans: 2, escaped: true, svg: true });
  });
});
