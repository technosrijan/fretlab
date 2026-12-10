import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
mkdirSync('public/icons', { recursive: true });
const src = 'design/icon.svg';
const out = (n, s) => sharp(src).resize(s, s).png().toFile(`public/icons/${n}.png`);
await Promise.all([out('icon-192', 192), out('icon-512', 512), out('apple-touch-icon', 180)]);
// Maskable: shrink the artwork into the 80% safe zone on the ground colour.
const inner = await sharp(src).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#15111f' } })
  .composite([{ input: inner, left: 51, top: 51 }]).png().toFile('public/icons/icon-512-maskable.png');
console.log('icons written');

// Launch screens. Without these iOS shows a blank white screen while a Home Screen app starts.
// Portrait only, one per current iPhone screen: [css width, css height, pixel ratio].
export const SPLASH = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2], [320, 568, 2],
];
mkdirSync('public/splash', { recursive: true });
for (const [w, h, r] of SPLASH) {
  const W = w * r, H = h * r, s = Math.round(Math.min(W, H) * 0.26), rad = Math.round(s * 0.225);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${rad}"/></svg>`);
  const icon = await sharp(src).resize(s, s).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><radialGradient id="g" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#3a2a6e"/><stop offset="1" stop-color="#15111f"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/></svg>`);
  await sharp(bg).composite([{ input: icon, left: Math.round((W - s) / 2), top: Math.round(H * 0.45 - s / 2) }])
    // full colour and opaque, like the launch images in working examples (palette PNGs ruled out)
    .removeAlpha().png({ compressionLevel: 9 }).toFile(`public/splash/${W}x${H}.png`);
}
console.log('splash written');
