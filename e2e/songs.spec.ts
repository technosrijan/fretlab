import { type Page, expect, test } from '@playwright/test';
import { POP, SR, band } from '../src/songs/testBand';
import { asPhone, filled, inView, onDay, sane, shot, tab } from './helpers';

/** A made-up band as a WAV file, opened through the same file picker a person uses. */
function wav(x: Float32Array) {
  const b = Buffer.alloc(44 + x.length * 2), s = (o: number, t: string) => b.write(t, o, 'ascii');
  s(0, 'RIFF'); b.writeUInt32LE(36 + x.length * 2, 4); s(8, 'WAVEfmt '); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); s(36, 'data'); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i] * 0.8)) * 32767), 44 + i * 2);
  return b;
}
const made = band(16, 120, POP);   // C, Am, F, G7 at 120: bars of two seconds, the first at 0.3 s
const cell = (p: Page, n: number) => p.locator(`[data-bar="${n}"]`).first();
const stored = (p: Page) => p.evaluate(() => new Promise<{ name: string; song: { key: string | null; bars: Record<number, { chord?: string; mark?: string }[]>; grid: { marks: { at: number; len: number; bar: number }[] } | null } }>((res, rej) => {
  void indexedDB.databases().then((all) => { const o = indexedDB.open(all.find((d) => d.name !== 'fretlab-songs')!.name!); o.onerror = rej; o.onsuccess = () => { const q = o.result.transaction('progressions').objectStore('progressions').getAll(); q.onsuccess = () => { o.result.close(); res(q.result.find((r: { song?: unknown }) => r.song)); }; }; });
}));
test.beforeEach(async ({ page }) => { await asPhone(page); await onDay(page, new Date(2026, 11, 29, 12)); await page.goto('./'); await page.locator('#first-skip').click(); await tab(page, 'Lab'); await sane(page, 'lab with songs'); await page.locator('#lab-songs').click(); });

test('a song: open, mark, find home, bass, chord, compare, and still there after a reload', async ({ page }) => {
  await shot(page, '30-songs-empty'); await sane(page, 'songs, none yet'); await filled(page);
  await page.locator('#song-file').setInputFiles({ name: '01 - Made up band.wav', mimeType: 'audio/wav', buffer: wav(made.x) });
  await expect(page.locator('#bars-how')).toBeVisible({ timeout: 20_000 }); await shot(page, '31-mark'); await sane(page, 'mark the bars'); await inView(page, '#bars-use');
  await page.locator('#bars-play').click(); await expect(page.locator('#bars-tap')).toBeEnabled();
  // at the end of the recording, Play starts over
  await page.locator('.sg-wave').click({ position: { x: 350, y: 20 } }); await expect(page.locator('#bars-play')).toContainText('Play', { timeout: 10_000 }); await page.locator('#bars-play').click(); await expect(page.locator('.sg-mark .row .hint').first()).toHaveText(/0:0\d/); await page.locator('#bars-play').click(); await page.locator('.sg-wave').click({ position: { x: 350, y: 20 } }); await page.locator('#bars-play').click();
  // a finger on beat 1, five bars running, a little early and late like a real one
  const t0 = Date.now(), late = [40, -30, 20, -50, 30];
  for (let i = 0; i < 5; i++) { const at = t0 + 300 + 2000 * (i + 1) + late[i]; await page.waitForTimeout(Math.max(0, at - Date.now())); await page.locator('#bars-tap').dispatchEvent('pointerdown'); }
  await shot(page, '32-tapped'); await page.locator('#bars-use').click();
  await expect(page.locator('#bars-check')).toContainText(/About 1(19|20|21) beats/); await shot(page, '33-check'); await sane(page, 'check the bars'); await inView(page, '#bars-again');
  await page.locator('#bars-done').click(); await expect(page.locator('#song-first')).toBeVisible(); await shot(page, '34-song-new'); await sane(page, 'song, no home yet'); await inView(page, '#song-play');
  await page.waitForTimeout(500); const g = (await stored(page)).song.grid!.marks[0]; expect(g.len).toBeCloseTo(2, 1);
  const beat = (((g.at - made.lead) % 0.5) + 0.75) % 0.5 - 0.25; expect(Math.abs(beat), `bar line ${beat} s from a beat`).toBeLessThan(0.05);

  await page.locator('#first-home').click(); await sane(page, 'find home'); await page.locator('#home-play').click(); const where = () => page.locator('.sheet [data-pc="0"]').boundingBox(); const before = await where(); await page.locator('.sheet [data-pc="0"]').click(); expect(await where()).toEqual(before); await page.locator('#home-major').click(); await shot(page, '35-home'); await sane(page, 'home chosen');
  await page.locator('#home-set').click(); await expect(page.locator('.sheet')).toHaveCount(0); await filled(page); await shot(page, '36-bass'); await sane(page, 'bass step'); await inView(page, '#lift-bass');
  await page.locator('#song-work [data-pc="0"]').click(); await page.locator('#to-chord').click(); await shot(page, '37-chords'); await sane(page, 'chord step');
  await page.locator('[data-chord="C"]').click(); await expect(page.locator('#clues')).toContainText('Loud in this bar'); await inView(page, '#clues'); await sane(page, 'clues, not scrolled'); await shot(page, '38-clues'); await sane(page, 'clues'); await inView(page, '#thats-it');
  await page.locator('#thats-it').click(); await expect(cell(page, 1)).toHaveAttribute('data-mark', 'sure');
  for (const [pc, name, sure] of [[9, 'Am', true], [5, 'F', true], [7, 'G7', false]] as const) { await page.locator(`#song-work [data-pc="${pc}"]`).click(); await page.locator('#to-chord').click(); await page.locator(`[data-chord="${name}"]`).click(); await page.locator(sure ? '#thats-it' : '#not-sure').click(); }
  await page.locator('#bars-prev').click(); await expect(cell(page, 4)).toHaveAttribute('data-mark', 'unsure');
  // the loop keeps running while it is slowed, lifted and compared
  if (await page.getByRole('button', { name: 'Play the loop' }).count()) await page.locator('#song-play').click();
  const head = () => page.locator('.sg-wave .hd').evaluate((e) => ({ on: e.style.opacity, x: e.style.transform })); const a = await head(); await page.waitForTimeout(400); const b = await head(); expect(b.on).toBe('1'); expect(b.x).not.toBe(a.x);
  await page.getByRole('button', { name: 'Both' }).click(); await page.getByRole('button', { name: '50%' }).click(); await page.locator('#lift-bass').click(); await expect(page.locator('#song-play')).toHaveAttribute('aria-label', 'Stop'); await shot(page, '39-both-half'); await sane(page, 'comparing at half speed');
  await page.getByRole('button', { name: '8', exact: true }).click(); await shot(page, '40-eight-bars'); await sane(page, 'eight bars'); await page.locator('#song-play').click();
  await page.locator('#song-back').click(); await expect(page.locator('#song-rows')).toContainText('Made up band'); await shot(page, '41-songs'); await sane(page, 'songs'); await filled(page);
  await page.reload(); await tab(page, 'Lab'); await page.locator('#lab-songs').click(); await page.locator('#song-rows .rowbtn').click(); await expect(page.locator('.sg-wave')).toBeVisible({ timeout: 20_000 }); await expect(cell(page, 2)).toContainText('Am');
});

test('a chart: pasted, and every sheet of a song', async ({ page }) => {
  await page.locator('#song-paste').click(); await page.locator('#paste-text').fill('[Verse]\nAm  F  C  G\n[Chorus]\nF#m7b5 | G/B | Am Am7/G | Bbmaj7/D'); await expect(page.locator('#paste-read')).toContainText('8 bars'); await shot(page, '42-paste'); await sane(page, 'paste'); await page.locator('#paste-make').click();
  await page.locator('#first-skip-home').click(); await page.locator('#bars-next').click(); await shot(page, '43-chart'); await sane(page, 'chart'); await inView(page, '#song-play');
  await page.locator('#song-where').click(); await shot(page, '44-bar'); await sane(page, 'bar sheet'); await page.locator('#bar-copy').click(); await page.locator('[data-from="1"]').click(); await shot(page, '45-copy'); await sane(page, 'copy sheet'); await page.locator('.sheetx').click();
  for (const [id, name] of [['more-name', '46-name'], ['more-delete', '47-delete']]) { await page.locator('#song-more').click(); await sane(page, 'song menu'); await shot(page, '46-more'); await page.locator(`#${id}`).click(); await shot(page, name); await sane(page, name); await page.locator('.sheetx').click(); await expect(page.locator('.sheet')).toHaveCount(0); }
  await cell(page, 5).click(); if (!(await page.locator('#any-chord').count())) await page.locator('#to-chord').click(); await page.locator('#any-chord').first().click(); await shot(page, '48-any'); await sane(page, 'any chord'); await page.locator('[data-q="maj"]').click(); await page.locator('#any-done').click();
  await tab(page, 'Ear'); await tab(page, 'Lab'); await expect(page.locator('.sg-name')).toHaveText('Untitled');
});
