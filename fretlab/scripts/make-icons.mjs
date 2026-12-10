import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
mkdirSync('public/icons', { recursive: true });
const src = 'design/icon.svg';
const out = (n, s) => sharp(src).resize(s, s).png().toFile(`public/icons/${n}.png`);
await Promise.all([out('icon-192', 192), out('icon-512', 512), out('apple-touch-icon', 180)]);
// Maskable: shrink the artwork into the 80% safe zone on the ground colour.
const inner = await sharp(src).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#121010' } })
  .composite([{ input: inner, left: 51, top: 51 }]).png().toFile('public/icons/icon-512-maskable.png');
console.log('icons written');
