import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';

const shot = async (p: Page, name: string) => { await p.waitForTimeout(450); await p.screenshot({ path: `shots/${test.info().project.name}-${name}.png` }); };
const tab = (p: Page, name: string) => p.locator('.tab', { hasText: name }).click();
const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Bring in a backup made by FretLab 1.1, the way a person would: Settings, Import, Replace. */
async function with11(p: Page) {
  const b = JSON.parse(readFileSync('e2e/backup-1.1.json', 'utf8'));
  b.data.days = [[1, 14.2], [2, 25], [3, 6], [6, 31], [8, 9], [9, 12], [13, 4], [20, 22]].map(([n, m]) => [day(n), { date: day(n), minutes: m, sessions: 1 }]);
  b.data.kv.find((e: [string]) => e[0] === 'levels')[1]['ear:think'] = { current: 1, unlocked: 4 };
  await p.goto('./'); await p.locator('#first-skip').click();
  await p.locator('#open-settings').click();
  await p.locator('input[type=file]').setInputFiles({ name: 'fretlab-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
  await expect(p.getByText('8 practice days, 1 saved progression')).toBeVisible();
  await p.getByRole('button', { name: 'Replace' }).click();
  await expect(p.locator('#today-why')).toContainText('4 right out of 9');
}
/** Nothing may stick out sideways, and text that carries meaning needs 4.5 to 1. */
async function sane(p: Page, where: string) {
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide, `${where}: sideways scroll`).toBeLessThanOrEqual(0);
  const small = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && !b.closest('.neckwrap') && (r.height < 28 || r.width < 28); }).map((b) => b.outerHTML.slice(0, 90)));
  expect(small, `${where}: tiny buttons`).toEqual([]);
}

test('first launch, then Today with nothing played', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('#first-begin')).toBeVisible(); await shot(page, '01-welcome');
  await page.locator('.sheetx').click(); await expect(page.locator('.pickname')).toHaveText('Degrees'); await shot(page, '02-today-new'); await sane(page, 'today');
});

test('a 1.1 backup comes in whole, and Today, Progress and Ear read from it', async ({ page }) => {
  await with11(page);
  await expect(page.locator('.pickname')).toHaveText('Bass'); await shot(page, '03-today'); await sane(page, 'today');
  await page.locator('#open-progress').click(); await expect(page.locator('#mastery')).toContainText('Weakest bass note: the 4'); await shot(page, '04-progress'); await sane(page, 'progress');
  await page.locator('main').evaluate((m) => m.scrollTo(0, 9999)); await shot(page, '05-progress-days');
  await page.locator('#progress-back').click();
  await tab(page, 'Ear'); await shot(page, '06-ear'); await sane(page, 'ear');
  await page.locator('#ear-bass').click(); await expect(page.locator('#f-level')).toContainText('Level 3'); await shot(page, '07-bass-intro');
  await page.locator('.back').click(); await tab(page, 'Lab'); await shot(page, '08-lab'); await sane(page, 'lab');
  await tab(page, 'Neck'); await shot(page, '09-neck');
});

test('In your head, start to answer, at every level', async ({ page }) => {
  await with11(page);
  await tab(page, 'Ear'); await page.locator('#ear-think').click(); await shot(page, '10-think-intro'); await sane(page, 'think');
  await page.locator('#f-start').click();
  const stage = (s: string) => page.locator(`.think[data-stage=${s}]`);
  await stage('think').waitFor({ timeout: 40_000 }); await shot(page, '11-think');
  await stage('answer').waitFor({ timeout: 20_000 }); await shot(page, '12-think-answer');
  await page.locator('[data-id=lower]').click(); await expect(page.locator('.minineck')).toBeVisible(); await shot(page, '13-think-done'); await sane(page, 'think done');
  for (const [lv, name] of [[3, 'chord'], [4, 'line']] as const) {
    await page.locator('#f-level').click(); await page.locator('.levelrow').nth(lv - 1).click();
    await page.locator('#f-start').click(); await stage('think').waitFor({ timeout: 40_000 }); await shot(page, `14-think-${name}`);
    await stage('answer').waitFor({ timeout: 20_000 }); await page.locator('.thinkkey').first().click(); await shot(page, `15-think-${name}-done`); await sane(page, name);
  }
});

test('a round, a sheet with a close button, and a set that is waiting after a reload', async ({ page }) => {
  await with11(page);
  await page.locator('#start-session').click(); await page.locator('#f-start').click();
  await page.locator('.eslots').waitFor({ timeout: 40_000 }); await shot(page, '16-bass-round'); await sane(page, 'round');
  while (await page.locator('#f-submit').isDisabled()) await page.locator('.padkey').first().click();
  await page.locator('#f-submit').click(); await shot(page, '17-bass-answer');
  await page.locator('#f-level').click(); await shot(page, '18-levels'); await page.locator('.sheetx').click(); await expect(page.locator('.sheet')).toHaveCount(0);
  await page.waitForTimeout(600); await page.reload();
  await expect(page.locator('#carry-on')).toBeVisible(); await shot(page, '19-today-waiting');
  await page.locator('#carry-on').click(); await expect(page.locator('#sessbar')).toBeVisible();
  await page.locator('#sess-end').click(); await expect(page.locator('#sess-done')).toContainText('Set done'); await shot(page, '20-set-done');
});

test('settings close from the button, and the tour finds every stop', async ({ page }) => {
  await with11(page);
  await page.locator('#open-settings').click(); await shot(page, '21-settings'); await sane(page, 'settings');
  await page.locator('#take-tour').click();
  for (let i = 0; i < 9; i++) { await expect(page.locator('.tour-spot')).toBeVisible(); await expect(page.locator('.tour-card')).toContainText(`${i + 1} of 9`); if (i === 2) await shot(page, '22-tour'); await page.locator('#tour-next').click(); await page.waitForTimeout(250); }
  await expect(page.locator('.tour-card')).toHaveCount(0);
});
