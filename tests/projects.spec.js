// My projects and .gluemi files: several projects per format, Save project file / Back up everything / Open project file…
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openStudio, watchErrors } from './helpers.js';

/** Puts a small generated JPEG into the first photo frame of the open page and returns its data URL. */
const addPhoto = page => page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 60; c.height = 40;
  const g = c.getContext('2d'); g.fillStyle = '#B0102A'; g.fillRect(0, 0, 60, 40); g.fillStyle = '#F6D9DF'; g.fillRect(10, 10, 20, 20);
  const src = c.toDataURL('image/jpeg', .9), it = surf().items.find(i => i.t === 'photo');
  commit(); it.src = src; render(); return src;
});
/** A project as plain data, without the id and name that only this browser gives it. */
const bare = (page, sel) => page.evaluate(sel => { const p = eval(sel); const { id, name, ...q } = p; return JSON.parse(JSON.stringify(q)); }, sel);
// on phones My projects sits in the ⋯ menu
const openProjects = async page => { if (await page.locator('#more').isVisible()) await page.locator('#more').click(); await page.locator('#projects').click(); await expect(page.locator('#proj [role=dialog]')).toBeVisible(); };

test('Save project file → Open project file gives back an identical page, photo included, as a new project', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await page.evaluate(() => setFmt('card'));
  const photo = await addPhoto(page);
  await page.evaluate(() => { const t = surf().items.find(i => i.t === 'text'); if (t) { commit(); t.txt = 'åäö “quoted” & <b>'; render(); } });
  const before = await bare(page, 'P()');
  const ownId = await page.evaluate(() => P().id);

  await openProjects(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#fsave').click()]);
  expect(download.suggestedFilename()).toMatch(/^card-1\.gluemi$/);
  const file = await download.path();
  const json = JSON.parse(readFileSync(file, 'utf8'));
  expect(json).toMatchObject({ app: 'gluemi', version: 1, projects: [{ fmt: 'card', name: 'Card 1' }] });
  expect(JSON.stringify(json)).toContain(photo); // the photo travels inside the file
  await expect(page.locator('#pmsg')).toContainText('Saved “Card 1”');

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#fopenb').click()]);
  await chooser.setFiles(file);
  await expect(page.locator('#proj [role=dialog]')).toBeHidden();
  const after = await page.evaluate(() => ({ fmt: DB.fmt, id: P().id, name: P().name, count: projs('card').length }));
  expect(after).toMatchObject({ fmt: 'card', name: 'Card 1 (2)', count: 2 });
  expect(after.id).not.toBe(ownId);
  expect(await bare(page, 'P()')).toEqual(before);
  await expect(page.locator(`#items img[src="${photo}"]`).first()).toBeVisible();
  // the original is still there, unchanged
  expect(await bare(page, `projs('card').find(p => p.id === ${JSON.stringify(ownId)})`)).toEqual(before);
  // and both survive a reload
  await page.reload();
  expect(await page.evaluate(() => projs('card').map(p => p.name).sort())).toEqual(['Card 1', 'Card 1 (2)']);
  expect(errors).toEqual([]);
});

test('a broken, foreign or newer file gives a friendly message and changes nothing', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await openProjects(page);
  const stored = () => page.evaluate(() => localStorage.getItem(KEY));
  const before = await stored();
  const cases = [
    ['broken.gluemi', '{"app":"gluemi","version":1,"projects":[{"fmt":"card","p":{"surf":', /damaged/],
    ['notes.txt', 'Shopping: milk, eggs', /isn’t a Gluemi file/],
    ['bad-photo.gluemi', JSON.stringify({ app: 'gluemi', version: 1, projects: [{ fmt: 'story', name: 'x', p: { surf: { story: { bg: ['white'], items: [{ id: 1, t: 'photo', src: 'javascript:alert(1)', x: 0, y: 0, w: 10, h: 10 }] } } } }] }), /damaged/],
    ['future.gluemi', JSON.stringify({ app: 'gluemi', version: 99, projects: [] }), /newer version of Gluemi/],
    ['empty.gluemi', JSON.stringify({ app: 'gluemi', version: 1, projects: [] }), /no pages/],
  ];
  for (const [name, text, msg] of cases) {
    await page.locator('#fopen').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
    await expect(page.locator('#pmsg'), name).toHaveText(msg);
    await expect(page.locator('#toast'), name).toHaveText(msg); // errors are always a toast too
  }
  await expect(page.locator('#proj [role=dialog]')).toBeVisible();
  expect(await stored()).toBe(before);
  expect(errors).toEqual([]);
});

test('Open project file only adds: every existing project stays exactly as it was', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  // some work in two formats, two books
  await page.evaluate(() => { setFmt('book'); newProj('book'); applyTpl(1); });
  await addPhoto(page);
  await page.evaluate(() => { setFmt('postcard'); const it = surf().items[0]; commit(); it.x += 40; it.r = 7; render(); });
  const snapshot = () => page.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(FMT).map(f => [f, projs(f)]))));
  const before = JSON.parse(await snapshot());
  const counts = Object.fromEntries(Object.entries(before).map(([f, l]) => [f, l.length]));
  // a backup of everything, made by Back up everything
  await openProjects(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#fall').click()]);
  expect(download.suggestedFilename()).toMatch(/^gluemi-\d{4}-\d{2}-\d{2}\.gluemi$/);
  await page.locator('#fopen').setInputFiles(await download.path());
  await expect(page.locator('#proj [role=dialog]')).toBeHidden();

  const after = JSON.parse(await snapshot());
  for (const [f, list] of Object.entries(before)) {
    expect(after[f].length, f).toBe(counts[f] * 2);
    for (const p of list) expect(after[f].find(q => q.id === p.id), `${f} ${p.name}`).toEqual(p);
  }
  // the copies have their own ids and names, and the same pages
  const copies = after.book.filter(p => !before.book.some(q => q.id === p.id));
  expect(copies.map(p => p.name).sort()).toEqual(['Book 1 (2)', 'Book 2 (2)']);
  expect(copies.find(p => p.name === 'Book 2 (2)').surf).toEqual(before.book.find(p => p.name === 'Book 2').surf);
  expect(errors).toEqual([]);
});

test('projects: a new one keeps the old, opening switches, delete asks twice and never removes the last', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => setFmt('story'));
  const first = await page.evaluate(() => P().id);
  await openProjects(page);
  await expect(page.locator('#plist .pj')).toHaveCount(1);
  await expect(page.locator('#plist .pjx')).toHaveCount(0); // the only project can't be deleted
  await page.locator('#pnew').click();
  expect(await page.evaluate(() => [P().name, projs('story').length])).toEqual(['Story 2', 2]);
  await openProjects(page);
  await expect(page.locator('#plist .pjo').first()).toHaveAttribute('aria-current', 'true');
  await page.locator(`#plist [data-pj="${first}"]`).click();
  expect(await page.evaluate(() => P().id)).toBe(first);
  await openProjects(page);
  const del = page.locator(`#plist [data-pjdel="${first}"]`);
  await del.click();
  await expect(del).toHaveText('Delete? Tap again');
  expect(await page.evaluate(() => projs('story').length)).toBe(2);
  await del.click();
  await expect(page.locator('#pmsg')).toHaveText('Deleted “Story 1”.');
  expect(await page.evaluate(() => [P().name, projs('story').length])).toEqual(['Story 2', 1]);
});

test('a share link opens as a new project instead of replacing the open one', async ({ page }) => {
  await openStudio(page);
  const own = await bare(page, "DB.data.card");
  const link = await page.evaluate(async () => { const { id, name, ...p } = DB.data.card; return '#share=' + await pack({ f: 'card', p }); });
  await page.goto('about:blank'); // a hash change alone would not load the page again
  await page.goto('./' + link);
  await expect(page.locator('#items .it').first()).toBeAttached();
  await expect.poll(() => page.evaluate(() => P().name)).toBe('Shared card');
  expect(await page.evaluate(() => [DB.fmt, projs('card').length, location.hash])).toEqual(['card', 2, '']);
  expect(await bare(page, "projs('card')[1]")).toEqual(own);
});

test('on iPhone, Save project file goes through the share sheet (Save to Files) and Open project file accepts any file', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'one run is enough: the iPhone is simulated by user agent');
  // pretend to be Safari on iPhone, with a share sheet that records what it was given
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
    window.__shared = [];
    navigator.canShare = d => !!(d && d.files && d.files.length);
    navigator.share = async d => { for (const f of d.files) window.__shared.push({ name: f.name, type: f.type, text: await f.text() }); };
  });
  let downloads = 0; page.on('download', () => downloads++);
  await openStudio(page);
  await openProjects(page);
  await page.locator('#fsave').click();
  await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
  const shared = (await page.evaluate(() => window.__shared))[0];
  expect(shared.name).toBe('book-1.gluemi');
  expect(JSON.parse(shared.text)).toMatchObject({ app: 'gluemi', version: 1 });
  expect(downloads).toBe(0);
  // cancelling the share sheet is not an error
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('cancelled', 'AbortError'); }; });
  await page.locator('#fsave').click();
  await expect(page.locator('#pmsg')).toHaveText('Nothing was saved.');
  // iOS greys out .gluemi files if accept is set, so it is dropped there
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#fopenb').click();
  await chooser;
  expect(await page.locator('#fopen').getAttribute('accept')).toBeNull();
});

test('the dialog names things plainly: My projects, Your projects + the format, file actions apart from Export', async ({ page }) => {
  await openStudio(page);
  await expect(page.locator('#projects')).toHaveText('My projects');
  for (const [f, plural] of [['book', 'Books'], ['card', 'Cards'], ['postcard', 'Postcards'], ['story', 'Stories']]) {
    await page.evaluate(f => setFmt(f), f);
    await openProjects(page);
    await expect(page.locator('#projh')).toHaveText('Your projects');
    await expect(page.locator('#prf')).toHaveText(plural);
    await expect(page.getByRole('dialog')).toHaveAccessibleName(`Your projects ${plural}`);
    await page.keyboard.press('Escape');
  }
  await openProjects(page);
  await expect(page.locator('#proj .mrow button')).toHaveText(['+ New story', 'Save project file', 'Back up everything', 'Open project file…']);
  await expect(page.locator('#proj')).toContainText('Project files (.gluemi) open here in Gluemi, not by double-clicking.');
  await page.locator('#pnew').click();
  await expect(page.locator('#sellab')).toHaveText('Started “Story 2” ✓ Your other stories are under My projects.');
  expect(await page.evaluate(() => Object.keys(FMT).map(fmtPl))).toEqual(['books', 'cards', 'postcards', 'stories']);
});

test('rename: tap the name, Enter saves, and the file and its copy keep the name', async ({ page }) => {
  const errors = watchErrors(page);
  await openStudio(page);
  await page.evaluate(() => setFmt('card'));
  await openProjects(page);
  await page.locator('#plist .pjn').first().click();
  const field = page.locator('#plist .pjin');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Card 1');
  await field.fill('  Summer   in Rome ');
  await field.press('Enter');
  const name = page.locator('#plist .pjn').first();
  await expect(name).toHaveText('Summer in Rome');
  await expect(name).toBeFocused();
  await expect(page.locator('#pmsg')).toHaveText('Renamed “Card 1” to “Summer in Rome”.');
  await expect(page.locator('#plist .pjo').first()).toHaveAccessibleName('“Summer in Rome” is open');
  expect(await page.evaluate(() => P().name)).toBe('Summer in Rome');

  // the file is named after it and carries the name; opening it gives a copy with the name (2)
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#fsave').click()]);
  expect(download.suggestedFilename()).toBe('summer-in-rome.gluemi');
  expect(JSON.parse(readFileSync(await download.path(), 'utf8')).projects[0].name).toBe('Summer in Rome');
  await page.locator('#fopen').setInputFiles(await download.path());
  expect(await page.evaluate(() => projs('card').map(p => p.name))).toEqual(['Summer in Rome (2)', 'Summer in Rome']);
  // and a reload keeps it
  await page.reload();
  expect(await page.evaluate(() => projs('card').map(p => p.name).sort())).toEqual(['Summer in Rome', 'Summer in Rome (2)']);
  expect(errors).toEqual([]);
});

test('rename: an empty name falls back to the default, Esc keeps the old one, leaving the field saves', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => { setFmt('story'); newProj('story'); renProj('story', P().id, 'Weekend'); });
  await openProjects(page);
  const first = page.locator('#plist .pj').first();
  // Esc cancels the rename and leaves the dialog open
  await first.locator('.pjn').click();
  await first.locator('.pjin').fill('Something else');
  await first.locator('.pjin').press('Escape');
  await expect(first.locator('.pjn')).toHaveText('Weekend');
  await expect(page.locator('#proj [role=dialog]')).toBeVisible();
  // empty + leaving the field (blur) → the default name, which skips the names already taken
  await first.locator('.pjn').click();
  await first.locator('.pjin').fill('   ');
  await page.locator('#projh').click();
  await expect(first.locator('.pjn')).toHaveText('Story 2');
  // a name another project has gets (2)
  await first.locator('.pjn').click();
  await first.locator('.pjin').fill('Story 1');
  await first.locator('.pjin').press('Enter');
  await expect(first.locator('.pjn')).toHaveText('Story 1 (2)');
  // a project can get its own name back unchanged, and names are capped
  expect(await page.evaluate(() => [renProj('story', P().id, 'Story 1 (2)'), renProj('story', P().id, 'x'.repeat(80)).length])).toEqual(['Story 1 (2)', 60]);
});
