import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = 'src';
const ALLOW_GRADIENT = new Set(['src/styles/hatch.css']);
const ALLOW_SHADOW = new Set(['src/styles/base.css']); // sheet only
const rules = [
  { name: 'gradient/blur/backdrop/text-shadow', re: /(linear|radial|conic)-gradient|backdrop-filter|text-shadow|filter:\s*blur/, allow: ALLOW_GRADIENT, css: true },
  { name: 'emoji', re: /\p{Extended_Pictographic}/u },
  { name: 'exclamation mark in UI copy', re: /copy\.ts$/, special: 'copy' },
  { name: 'box-shadow outside the sheet', re: /box-shadow/, allow: ALLOW_SHADOW },
  { name: 'font-family outside system / Source Serif 4 / IBM Plex Mono', special: 'font' },
];
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(ROOT);

const bad = [];
for (const f of files) {
  const rel = relative('.', f).replaceAll('\\', '/');
  if (/\.test\.ts$/.test(rel)) continue;
  const txt = readFileSync(f, 'utf8');
  const lines = txt.split('\n');
  lines.forEach((line, i) => {
    for (const r of rules) {
      if (r.special) continue;
      if (r.allow?.has(rel)) continue;
      if (r.re.test(line)) bad.push(`${rel}:${i + 1} ${r.name}`);
    }
    if (rel.endsWith('.css') && /font-family/.test(line)) {
      const ok = /var\(--font-(ui|serif|mono)\)|^\s*--font-/.test(line) || /'Source Serif 4|IBM Plex Mono|system-ui|-apple-system/.test(line);
      if (!ok) bad.push(`${rel}:${i + 1} font-family`);
    }
    if (/copy\.ts$/.test(rel) && /!/.test(line.replace(/!==|!=|!\./g, ''))) bad.push(`${rel}:${i + 1} exclamation mark`);
    if (/\.tsx$/.test(rel)) {
      const m = line.match(/>[^<>{}]*[\w.)'’”]!(?=[\s<]|$)[^<>{}]*</);   // text like "Nice!", not `a !== b` or `!x`
      if (m) bad.push(`${rel}:${i + 1} exclamation mark in JSX text`);
    }
  });
}
if (bad.length) { console.error('design-lint failed:\n' + bad.join('\n')); process.exit(1); }
console.log(`design-lint ok (${files.length} files)`);
