import { expect, test } from '@playwright/test';
import { BASS_DAY, OTHER_DAY, asPhone, filled, inView, onDay, sane, shot, tab, with11 } from './helpers';

test.beforeEach(async ({ page }, info) => { await asPhone(page); await onDay(page, info.title.startsWith('the other day') ? OTHER_DAY : BASS_DAY); });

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
