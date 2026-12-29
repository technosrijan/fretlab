import { MAX_FRET, TUNING } from '../../guitar/tuning';
import { ON_NOTE, noteColor } from '../palette';

export interface Dot { string: number; fret: number; label: string; pc: number; /** what was played instead of what you thought of */ ring?: boolean }

/** Five frets of the neck lying flat, low E at the bottom like tab: enough to see where a sound lives under the hand. */
export function MiniNeck({ base, dots, left, label }: { base: number; dots: Dot[]; left?: boolean; label: string }) {
  const W = 340, H = 132, padL = 22, padR = 10, top = 12, frets = 5, gap = 18;
  const start = Math.min(Math.max(1, base), MAX_FRET - frets + 1);   // first fret drawn; open notes sit left of it
  const fw = (W - padL - padR) / frets;
  const flip = (x: number) => (left ? W - x : x);
  const y = (s: number) => top + (5 - s) * gap;
  const x = (f: number) => flip(f < start ? padL - 9 : padL + (f - start + 0.5) * fw);
  return (
    <svg class="minineck" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {Array.from({ length: frets + 1 }, (_, i) => <line key={i} x1={flip(padL + i * fw)} x2={flip(padL + i * fw)} y1={y(5)} y2={y(0)} stroke="var(--ink-3)" stroke-width={i === 0 && start === 1 ? 4 : 1} opacity={i === 0 && start === 1 ? 1 : 0.6} />)}
      {TUNING.map((_, s) => <line key={s} x1={flip(padL)} x2={flip(W - padR)} y1={y(s)} y2={y(s)} stroke="var(--ink-3)" stroke-width={0.7 + (5 - s) * 0.28} opacity="0.75" />)}
      {Array.from({ length: frets }, (_, i) => start + i).filter((f) => [3, 5, 7, 9, 12, 15].includes(f)).map((f) => <text key={f} x={x(f)} y={H - 6} text-anchor="middle" class="mnf">{f}</text>)}
      {dots.map((d, i) => (
        <g key={i} transform={`translate(${x(d.fret)} ${y(d.string)})`}>
          <circle r="10.5" fill={d.ring ? 'var(--ground)' : noteColor(d.pc)} stroke={d.ring ? noteColor(d.pc) : 'none'} stroke-width="2.5" />
          <text y="4.5" text-anchor="middle" class="mnl" fill={d.ring ? 'var(--ink)' : ON_NOTE}>{d.label}</text>
        </g>
      ))}
    </svg>
  );
}
