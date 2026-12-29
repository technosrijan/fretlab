import { useState } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { noteHue, ON_NOTE } from '../palette';
import type { Dot, Hero } from './hero';

/** Play notes a person touched. Falls back to the built-in keys until the guitar has loaded, so a touch always answers. */
export function touch(notes: { midi: number; at: number }[]) {
  audio.unlock(true);
  const t = audio.now + 0.04;
  for (const n of notes) audio.scheduleNotes([{ midi: n.midi }], t + n.at, { tone: 'guitar', dir: 'block', dur: 1.5 });
}
const said = (l: string) => l.replace('♭', 'flat ').replace('♯', 'sharp ');

/** The note to work on, large, with its neighbours climbing round it: lower on the left, higher on the right. */
export function Climb({ hero, tall }: { hero: Hero; tall?: boolean }) {
  const [on, setOn] = useState(-1);
  const { left, right, big } = hero;
  const R = tall ? 116 : 92, r = tall ? 30 : 25, W = 393, H = 2 * R + 22, cy = H / 2, rad = R + r + 6;
  const cx = W / 2 + Math.sign(left.length - right.length) * (left.length && right.length ? 6 : left.length + right.length ? 24 : 0);
  const at = (i: number, n: number, side: -1 | 1) => {
    const top = Math.asin((cy - r - 4) / rad), a = n === 1 ? (side < 0 ? 0.35 : -0.5) : top - (2 * top * i) / (n - 1);
    return [cx + side * Math.cos(a) * rad, cy + Math.sin(a) * rad];
  };
  const hit = (i: number, d: Dot) => { setOn(i); setTimeout(() => setOn(-1), 160); touch(d.midis.map((midi, k) => ({ midi, at: k * 0.03 }))); };
  const disc = (d: Dot, i: number, x: number, y: number, rr: number) => {
    const n = [...d.label].length, fs = Math.min(rr * 1.52, (rr * 2.35) / n);
    return (
      <g key={i} class={`tone-disc${on === i ? ' on' : ''}`} role="button" tabIndex={0} aria-label={`Hear ${said(d.label)}`} data-label={d.label} data-pc={d.pc}
        onClick={() => hit(i, d)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(i, d); } }}>
        <circle cx={x} cy={y} r={rr} fill={ON_NOTE} />
        <text x={x} y={y + fs * 0.35} font-size={fs} text-anchor="middle" fill={`oklch(.82 .15 ${noteHue(d.pc)})`}>{d.label}</text>
      </g>
    );
  };
  return (
    <svg class={`climb${tall ? ' tall' : ''}`} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${said(big.label)} and the notes around it. Touch one to hear it`}>
      {left.map((d, i) => { const [x, y] = at(i, left.length, -1); return disc(d, i + 1, x, y, r); })}
      {right.map((d, i) => { const [x, y] = at(i, right.length, 1); return disc(d, i + 10, x, y, r); })}
      {disc(big, 0, cx, cy, R)}
    </svg>
  );
}
