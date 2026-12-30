import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';

const shot = async (p: Page, name: string) => { await p.waitForTimeout(450); await p.screenshot({ path: `shots/${test.info().project.name}-${name}.png` }); };
/** The parts of an iPhone 15 that the test browser leaves out: the status bar and the home bar. */
const asPhone = (p: Page) => p.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('--safe-t', '59px'); document.documentElement.style.setProperty('--safe-b', '34px'); }));
/** Today alternates Bass with Progressions, so the checks run at noon on set days, whatever day it is outside. The clock still ticks. */
const BASS_DAY = new Date(2026, 11, 29, 12), OTHER_DAY = new Date(2026, 11, 30, 12);
let today = BASS_DAY;
async function onDay(p: Page, noon: Date) {
  today = noon;
  await p.addInitScript((shift) => { const Real = Date; globalThis.Date = class extends Real { constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(Real.now() + shift); } static now() { return Real.now() + shift; } } as DateConstructor; }, noon.getTime() - Date.now());
}
test.beforeEach(async ({ page }, info) => { await asPhone(page); await onDay(page, info.title.startsWith('the other day') ? OTHER_DAY : BASS_DAY); });
const tab = (p: Page, name: string) => p.locator('.tab', { hasText: name }).click();
const day = (back: number) => { const d = new Date(today); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Bring in a backup made by FretLab 1.1, the way a person would: Settings, Import, Replace. */
async function with11(p: Page, why = 'right 4 times in 9') {
  const b = JSON.parse(readFileSync('e2e/backup-1.1.json', 'utf8'));
  b.data.days = [[1, 14.2], [2, 25], [3, 6], [6, 31], [8, 9], [9, 12], [13, 4], [20, 22]].map(([n, m]) => [day(n), { date: day(n), minutes: m, sessions: 1 }]);
  b.data.kv.find((e: [string]) => e[0] === 'levels')[1]['ear:think'] = { current: 1, unlocked: 4 };
  await p.goto('./'); await p.locator('#first-skip').click();
  await p.locator('#open-settings').click();
  await p.locator('input[type=file]').setInputFiles({ name: 'fretlab-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
  await expect(p.getByText('8 practice days, 1 saved progression')).toBeVisible();
  await p.getByRole('button', { name: 'Replace' }).click();
  await expect(p.locator('#today-why')).toContainText(why);
}
/** What a person would see go wrong: sideways scroll, tiny buttons, cut-off or overlapping text, text too faint to read. */
async function sane(p: Page, where: string, fits = false) {
  const bad = await p.evaluate((fits) => {
    const out: string[] = [];
    const say = (e: Element) => `<${e.tagName.toLowerCase()} class="${e.getAttribute('class') ?? ''}"> "${(e.textContent ?? '').trim().slice(0, 40)}"`;
    if (document.documentElement.scrollWidth > innerWidth) out.push(`sideways scroll by ${document.documentElement.scrollWidth - innerWidth}`);
    const root = document.querySelector('.sheet') ?? document.querySelector('.shell')!;
    const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('.neckwrap, .bloom'); };
    for (const b of root.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (seen(b) && (r.height < 28 || r.width < 28)) out.push(`tiny ${Math.round(r.width)}x${Math.round(r.height)} ${say(b)}`); }
    // colours, through a canvas so oklch and color-mix come out as plain numbers
    const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
    const rgba = (c: string) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (t: number[], u: number[]) => [0, 1, 2].map((i) => t[i] * t[3] + u[i] * (1 - t[3])).concat(1);
    const under = (e: Element) => { const stack: number[][] = []; for (let x: Element | null = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 0.99) break; } return stack.reverse().reduce((a, c) => over(c, a), [255, 255, 255, 1]); };
    const lum = (c: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const texts: { e: Element; r: DOMRect }[] = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode, e = n.parentElement!;
      if (!n.textContent!.trim() || !seen(e) || e.closest('svg, select, option')) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
      const range = document.createRange(); range.selectNodeContents(n); let r = range.getBoundingClientRect();
      const box = e.closest('.screen, .sheet')?.getBoundingClientRect(); if (box && (r.bottom < box.top + 1 || r.top > box.bottom - 1)) continue;   // scrolled out of sight
      if (box) { const t = Math.max(r.top, box.top), b = Math.min(r.bottom, box.bottom); r = new DOMRect(r.x, t, r.width, b - t); }
      if (r.left < -1 || r.right > innerWidth + 1) { if (!e.closest('.timeline, .transport')) out.push(`runs off the side ${say(e)}`); }
      if (!e.closest('.sup, .acc, .numeral')) texts.push({ e, r });
      if (e.closest(':disabled, .dim')) continue;
      const bg = under(e), fg = over(rgba(cs.color), bg), a = lum(fg), b = lum(bg), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(cs.fontSize), big = size >= 24 || (size >= 18.6 && Number(cs.fontWeight) >= 700);
      if (k < (big ? 3 : 4.5)) out.push(`faint ${k.toFixed(2)} ${say(e)}`);
    }
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j]; if (a.e.closest('.tabbar, .sessbar') || b.e.closest('.tabbar, .sessbar')) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 3 && h > 5 && !a.e.contains(b.e) && !b.e.contains(a.e)) out.push(`overlap ${say(a.e)} with ${say(b.e)}`);
    }
    // the day's colour belongs to the page and to pressed controls, never to a strip inside a sheet
    const day = String(rgba(getComputedStyle(document.documentElement).getPropertyValue('--field')));
    for (const e of root.matches('.sheet') ? root.querySelectorAll('*:not(button, button *)') : []) if (seen(e) && String(rgba(getComputedStyle(e).backgroundColor)) === day) out.push(`painted ${say(e)}`);
    if (fits) { const s = document.querySelector('.fstage')!; if (s.scrollHeight > s.clientHeight + 1) out.push(`needs ${s.scrollHeight - s.clientHeight}px of scrolling`); }
    return [...new Set(out)];
  }, fits);
  expect.soft(bad, where).toEqual([]);
}
/** The day's colour starts at the very top of the glass, and the words on it start below the status bar. */
const filled = async (p: Page) => { const f = await p.locator('.topfield').evaluate((e) => { const r = e.getBoundingClientRect(), t = e.querySelector('h1, .back')!.getBoundingClientRect(); return { top: r.top, left: r.left, wide: r.width === innerWidth, text: t.top }; }); expect(f).toMatchObject({ top: 0, left: 0, wide: true }); expect(f.text).toBeGreaterThanOrEqual(59); };
const inView = async (p: Page, sel: string) => { const b = (await p.locator(sel).first().boundingBox())!, t = (await p.locator('.tabbar').boundingBox())!; expect(b.y, sel).toBeGreaterThanOrEqual(0); expect(b.y + b.height, `${sel} clears the tab bar`).toBeLessThanOrEqual(t.y); };

test('first launch, then Today with nothing played', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('#first-begin')).toBeVisible(); await shot(page, '01-welcome'); await sane(page, 'welcome');
  await page.locator('.sheetx').click(); await expect(page.locator('.pickname')).toHaveText('Degrees'); await shot(page, '02-today-new'); await sane(page, 'today');
});

test('a 1.1 backup comes in whole, and Today, Progress and Ear read from it', async ({ page }) => {
  await with11(page);
  await expect(page.locator('.pickname')).toHaveText('Bass'); await shot(page, '03-today'); await sane(page, 'today'); await inView(page, '#start-session');
  await expect(page.locator('.fieldtitle')).toHaveText(/^\w+day in [A-G][♯♭]?$/); await filled(page);
  await page.locator('main').evaluate((m) => m.scrollTo(0, 9999)); await shot(page, '03b-today-below'); await sane(page, 'today below'); await inView(page, '#open-progress');
  await page.locator('#open-progress').click(); await expect(page.locator('#mastery')).toContainText('Weakest bass note: the 4'); await expect(page.locator('#known button')).toHaveCount(7); await shot(page, '04-progress'); await sane(page, 'progress'); await filled(page);
  await page.locator('main').evaluate((m) => m.scrollTo(0, 9999)); await shot(page, '05-progress-days'); await sane(page, 'progress below'); expect(await page.locator('#cal i.p').count()).toBe(8);
  await page.locator('#progress-back').click();
  await tab(page, 'Ear'); await shot(page, '06-ear'); await sane(page, 'ear'); await filled(page); await inView(page, '#ear-bass'); await page.locator('.hear').nth(2).click();
  await page.locator('#ear-bass').click(); await expect(page.locator('#f-level')).toContainText('Level 3'); await shot(page, '07-bass-intro'); await sane(page, 'bass intro'); await filled(page); await inView(page, '#f-start'); if (await page.locator('#f-check').count()) await inView(page, '#f-check'); await page.locator('.tone-disc').last().click();
  for (const id of ['progressions', 'degrees', 'qualities', 'sing']) { await page.locator('.back').click(); await page.locator(`#ear-${id}`).click(); await page.waitForTimeout(300); if (await page.locator('.sheetx').count()) { await page.locator('.sheetx').click(); await expect(page.locator('.sheet')).toHaveCount(0); } await shot(page, `07-${id}`); await sane(page, id); }
  await page.locator('.back').click(); await tab(page, 'Lab'); await shot(page, '08-lab'); await sane(page, 'lab');
  await tab(page, 'Neck'); await shot(page, '09-neck'); await sane(page, 'neck');
});

test('the other day, Today opens with something new', async ({ page }) => {
  await with11(page, 'You have not tried this one');
  await expect(page.locator('.pickname')).toHaveText('In your head'); await expect(page.locator('main')).toContainText('Progressions'); await shot(page, '03-today-other'); await sane(page, 'today, other day'); await filled(page); await inView(page, '#start-session');
});

test('In your head, start to answer, at every level', async ({ page }) => {
  await with11(page);
  await tab(page, 'Ear'); await page.locator('#ear-think').click(); await shot(page, '10-think-intro'); await sane(page, 'think'); await filled(page); await inView(page, '#f-start');
  await page.locator('#f-start').click();
  const stage = (s: string) => page.locator(`.think[data-stage=${s}]`);
  await stage('think').waitFor({ timeout: 40_000 }); await shot(page, '11-think'); await sane(page, 'thinking', true);
  await stage('answer').waitFor({ timeout: 20_000 }); await shot(page, '12-think-answer'); await sane(page, 'answering', true); await inView(page, '[data-id=lower]');
  await page.locator('[data-id=lower]').click(); await expect(page.locator('.minineck')).toBeVisible(); await shot(page, '13-think-done'); await sane(page, 'think done', true); await inView(page, '#f-next');
  for (const [lv, name] of [[3, 'chord'], [4, 'line']] as const) {
    await page.locator('#f-level').click(); await page.locator('.levelrow').nth(lv - 1).click();
    await page.locator('#f-start').click(); await stage('think').waitFor({ timeout: 40_000 }); await shot(page, `14-think-${name}`);
    await stage('answer').waitFor({ timeout: 20_000 }); await page.locator('.thinkkey').first().click(); await shot(page, `15-think-${name}-done`); await sane(page, name);
  }
});

test('a round, a sheet with a close button, and a set that is waiting after a reload', async ({ page }) => {
  await with11(page);
  await page.locator('#start-session').click(); await page.locator('#f-start').click();
  await page.locator('.eslots').waitFor({ timeout: 40_000 }); await shot(page, '16-bass-round'); await sane(page, 'round', true); await inView(page, '#f-submit');
  while (await page.locator('#f-submit').isDisabled()) await page.locator('.padkey').first().click();
  await page.locator('#f-submit').click(); await shot(page, '17-bass-answer');
  await page.locator('#f-level').click(); await shot(page, '18-levels'); await sane(page, 'levels'); await page.locator('.sheetx').click(); await expect(page.locator('.sheet')).toHaveCount(0);
  await page.waitForTimeout(600); await page.reload();
  await expect(page.locator('#carry-on')).toBeVisible(); await shot(page, '19-today-waiting'); await sane(page, 'waiting');
  await page.locator('#carry-on').click(); await expect(page.locator('#sessbar')).toBeVisible();
  await page.locator('#sess-end').click(); await expect(page.locator('#sess-done')).toContainText('Set done'); await shot(page, '20-set-done'); await sane(page, 'set done');
});

test('Settings and every sheet in Lab stay plain', async ({ page }) => {
  await with11(page);
  await page.locator('#open-settings').click(); await sane(page, 'settings'); await page.locator('.sheetx').click();
  await tab(page, 'Lab');
  if (!(await page.locator('[data-slot]').count())) { const tile = page.locator('.dia .dtile').first(); await tile.click(); await tile.click(); }
  await expect(page.locator('[data-slot]').first()).toBeVisible();
  if (!(await page.locator('#edit-chord').isVisible())) await page.locator('[data-slot]').first().click();
  for (const [id, name] of [['edit-chord', 'edit chord'], ['lab-key', 'key'], ['open-palette', 'borrow'], ['bpm', 'tempo'], ['lab-menu', 'menu']]) {
    await page.locator(`#${id}`).click(); await expect(page.locator('.sheet')).toBeVisible(); await shot(page, `25-lab-${id}`); await sane(page, `lab ${name}`);
    await page.locator('.sheetx').click(); await expect(page.locator('.sheet')).toHaveCount(0);
  }
});

test('settings close from the button, and the tour finds every stop', async ({ page }) => {
  await with11(page);
  await page.locator('#open-settings').click(); await shot(page, '21-settings'); await sane(page, 'settings');
  await page.locator('#take-tour').click();
  for (let i = 0; i < 9; i++) { await expect(page.locator('.tour-spot')).toBeVisible(); await expect(page.locator('.tour-card')).toContainText(`${i + 1} of 9`); if (i === 2) await shot(page, '22-tour'); await page.locator('#tour-next').click(); await page.waitForTimeout(250); }
  await expect(page.locator('.tour-card')).toHaveCount(0);
});

test('the close button keeps its own strip while a sheet scrolls', async ({ page }) => {
  await with11(page); await page.locator('#open-settings').click(); await page.waitForTimeout(500);
  for (const y of [0, 200, 640]) {
    await page.locator('.sheet').evaluate((s, top) => { s.scrollTop = top; }, y);
    const bar = await page.locator('.sheetbar').evaluate((b) => { const r = b.getBoundingClientRect(), at = (x: number) => document.elementFromPoint(x, r.top + r.height / 2)!; return { left: at(30) === b, close: !!at(r.right - 30).closest('.sheetx'), solid: !/[,/] ?0?\.\d+\)$/.test(getComputedStyle(b).backgroundColor.replace(/oklch\([^/]*\)$/, '')) }; });
    expect(bar, `scrolled ${y}`).toEqual({ left: true, close: true, solid: true });
  }
});
