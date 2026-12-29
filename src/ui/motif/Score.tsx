import { SKILL_LABEL, type Skill } from '../../learn/skills';
import { SEMIS } from '../../modules/ear/functional/degrees';
import type { Key } from '../../theory/keys';
import { noteColor, ON_NOTE } from '../palette';
import { touch } from './Climb';
import { degreeDot } from './hero';

/** An exercise as a small score of its own notes in the day's key: higher on the screen is higher in pitch. */
const LINE: Partial<Record<Skill, string[]>> = { degrees: ['1', '2', '3', '4', '5'], bass: ['1', '6', '4', '5'], sing: ['1', '2', '3'], neck: ['1', '3', '5', '7'] };
const CHORDS = [['1', '3', '5'], ['2', '5', '7'], ['1', '3', '6'], ['1', '4', '6']];
const STACK = ['1', '3', '5', '7'];

/** What the score sounds like, in the order it is drawn. */
export function scoreNotes(skill: Skill, k: Key): { midi: number; at: number; label: string }[] {
  const n = (d: string, at: number, oct = 0) => ({ midi: degreeDot(d, k, oct).midis[0], at, label: d });
  if (skill === 'progressions') return CHORDS.flatMap((c, i) => c.map((d, j) => n(d, i * 0.6 + j * 0.02)));
  if (skill === 'qualities') return STACK.map((d, i) => n(d, i * 0.03));
  if (skill === 'think') return [n('1', 0), n('6', 1.4)];                 // home, a silence to think in, then the note
  return LINE[skill]!.map((d, i) => n(d, i * 0.34, skill === 'bass' ? -1 : 0));
}
export function Score({ skill, k, w = 150, h = 76, play }: { skill: Skill; k: Key; w?: number; h?: number; play?: boolean }) {
  const col = (d: string) => noteColor(degreeDot(d, k).pc);
  const num = (d: string, x: number, y: number, fs: number, fill = ON_NOTE) => <text x={x} y={y + fs * 0.35} font-size={fs} text-anchor="middle" fill={fill}>{d}</text>;
  let art;
  if (skill === 'progressions') {
    const cw = (w - 12) / 4, ch = h / 3 - 3;
    art = CHORDS.map((c, i) => c.map((d, j) => { const x = i * (cw + 4), y = h - (j + 1) * (ch + 3) + 1; return <g key={`${i}${j}`}><rect x={x} y={y} width={cw} height={ch} rx={ch * 0.3} fill={col(d)} />{num(d, x + cw / 2, y + ch / 2, ch * 0.66)}</g>; }));
  } else if (skill === 'qualities') {
    const r = Math.min(h * 0.3, w / 6.4), step = (w - 2 * r - 2) / 3;
    art = STACK.map((d, i) => <g key={d}><circle cx={r + 1 + i * step} cy={h / 2} r={r} fill={col(d)} />{num(d, r + 1 + i * step, h / 2, r * 0.95)}</g>);
  } else if (skill === 'think') {
    art = <><circle cx={w / 2} cy={h / 2} r={h * 0.43} fill="none" stroke={col('6')} stroke-width="3" stroke-dasharray="5 4" />{num('6', w / 2, h / 2, h * 0.46, 'var(--ink)')}</>;
  } else {
    const ds = LINE[skill]!, r = Math.min(h * 0.24, (w / ds.length) * 0.5), step = (w - 2 * r - 4) / (ds.length - 1);
    const p = ds.map((d, i) => ({ d, x: r + 2 + i * step, y: h - r - 3 - (SEMIS[d] / 11) * (h - 2 * r - 6) }));
    art = <>{skill === 'sing' && <path d={`M${p.map((q) => `${q.x} ${q.y}`).join('L')}`} fill="none" stroke="var(--ink-2)" stroke-width="3" stroke-linecap="round" />}
      {p.map((q) => <g key={q.d}><circle cx={q.x} cy={q.y} r={r} fill={col(q.d)} />{num(q.d, q.x, q.y, r * 1.1)}</g>)}</>;
  }
  const svg = <svg class="score" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">{art}</svg>;
  return play ? <button class="hear" aria-label={`Hear ${SKILL_LABEL[skill]}`} onClick={() => touch(scoreNotes(skill, k))}>{svg}</button> : svg;
}
