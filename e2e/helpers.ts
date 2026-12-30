import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';

export const shot = async (p: Page, name: string) => { await p.waitForTimeout(450); await p.screenshot({ path: `shots/${test.info().project.name}-${name}.png` }); };
/** The parts of an iPhone 15 that the test browser leaves out: the status bar and the home bar. */
export const asPhone = (p: Page) => p.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('--safe-t', '59px'); document.documentElement.style.setProperty('--safe-b', '34px'); }));
/** Today alternates Bass with Progressions, so the checks run at noon on set days, whatever day it is outside. The clock still ticks. */
export const BASS_DAY = new Date(2026, 11, 29, 12), OTHER_DAY = new Date(2026, 11, 30, 12);
export let today = BASS_DAY;
export async function onDay(p: Page, noon: Date) {
  today = noon;
  await p.addInitScript((shift) => { const Real = Date; globalThis.Date = class extends Real { constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(Real.now() + shift); } static now() { return Real.now() + shift; } } as DateConstructor; }, noon.getTime() - Date.now());
}
export const tab = (p: Page, name: string) => p.locator('.tab', { hasText: name }).click();
export const day = (back: number) => { const d = new Date(today); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Bring in a backup made by FretLab 1.1, the way a person would: Settings, Import, Replace. */
export async function with11(p: Page, why = 'right 4 times in 9') {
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
export async function sane(p: Page, where: string, fits = false) {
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
export const filled = async (p: Page) => { const f = await p.locator('.topfield').evaluate((e) => { const r = e.getBoundingClientRect(), t = e.querySelector('h1, .back')!.getBoundingClientRect(); return { top: r.top, left: r.left, wide: r.width === innerWidth, text: t.top }; }); expect(f).toMatchObject({ top: 0, left: 0, wide: true }); expect(f.text).toBeGreaterThanOrEqual(59); };
export const inView = async (p: Page, sel: string) => { const b = (await p.locator(sel).first().boundingBox())!, t = (await p.locator('.tabbar').boundingBox())!; expect(b.y, sel).toBeGreaterThanOrEqual(0); expect(b.y + b.height, `${sel} clears the tab bar`).toBeLessThanOrEqual(t.y); };

