// Screenshots of every tab for review: npm run build && npx vite preview --port 4173 & npm run shots
const { chromium } = require('playwright'); // needs playwright resolvable (global install + NODE_PATH, or a local one)
const { mkdirSync } = require('node:fs');
const out = process.env.SHOTS_DIR || 'shots';
const url = process.env.URL || 'http://localhost:4173/';
mkdirSync(out, { recursive: true });
(async () => {
const b = await chromium.launch();
for (const theme of ['ebony', 'maple']) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme === 'ebony' ? 'dark' : 'light' });
  const p = await ctx.newPage();
  await p.goto(url);
  await p.click('#first-begin').catch(() => {});
  for (const t of ['today', 'lab', 'neck', 'ear']) {
    await p.click(`.tab:has-text("${t}")`, { strict: false }).catch(() => {});
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${theme}-${t}.png` });
  }
  await ctx.close();
}
await b.close();
})();
