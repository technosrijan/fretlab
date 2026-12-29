import type { Item } from '../../learn/items';
import type { Skill } from '../../learn/skills';
import { ALL_DEGREES, SEMIS } from '../../modules/ear/functional/degrees';
import { BY } from '../../modules/ear/qualities/data';
import { chordPcs } from '../../theory/chords';
import type { Key } from '../../theory/keys';
import { parseNumeral } from '../../theory/parse';
import { display, parseNote, pc } from '../../theory/pitch';
import { QUALITIES } from '../../theory/qualities';

/** One thing to touch: what it says, the note its colour means, and what sounds. */
export interface Dot { label: string; pc: number; midis: number[] }
/** The one to work on, with its neighbours below it on the left and above it on the right, each low to high. */
export interface Hero { big: Dot; left: Dot[]; right: Dot[] }

const mod = (a: number) => ((a % 12) + 12) % 12;
const MAJOR = ['1', '2', '3', '4', '5', '6', '7'];
export const degreeDot = (d: string, k: Key, oct = 0): Dot => ({ label: d, pc: mod(pc(k.tonic) + SEMIS[d]), midis: [48 + pc(k.tonic) + SEMIS[d] + 12 * oct] });

function ofDegree(d: string, k: Key, around?: string[]): Hero {
  const n = Number(d.replace(/\D/g, '')), lo = Math.min(3, Math.max(1, n - 3));
  const near = (around ?? MAJOR.slice(lo - 1, lo + 4)).filter((x) => x !== d);
  return { big: degreeDot(d, k), left: near.filter((x) => SEMIS[x] < SEMIS[d]).map((x) => degreeDot(x, k)), right: near.filter((x) => SEMIS[x] > SEMIS[d]).map((x) => degreeDot(x, k)) };
}
/** A chord: the name large in its root's colour, its notes around it. */
function ofChord(label: string, rootPc: number, tones: { label: string; semis: number }[]): Hero {
  const r = 48 + rootPc, dots = tones.slice(0, 5).map((t) => ({ label: t.label, pc: mod(rootPc + t.semis), midis: [r + t.semis] }));
  const half = Math.ceil(dots.length / 2);
  return { big: { label, pc: rootPc, midis: tones.map((t) => r + t.semis) }, left: dots.slice(0, half), right: dots.slice(half) };
}
const ofQuality = (id: string, k: Key, label?: string): Hero | null => {
  const q = QUALITIES.find((x) => x.id === id || x.chordlabId === id);
  return q ? ofChord(label ?? BY[id]?.name ?? q.id, pc(k.tonic), q.intervals.map((i) => ({ label: i.label, semis: i.semis }))) : null;
};
function ofNumeral(token: string, k: Key): Hero | null {
  const r = parseNumeral(token.replace(/♭/g, 'b').replace(/♯/g, '#'), k);
  if (!('chord' in r)) return null;
  const root = pc(r.chord.root), semis = chordPcs(r.chord).map((p) => mod(p - root)).sort((a, b) => a - b);
  return ofChord(token.replace(/b(?=[IV])/i, '♭'), root, semis.map((s) => ({ label: ALL_DEGREES[mod(root + s - pc(k.tonic))], semis: s })));
}

const FIRST: Record<Skill, (k: Key) => Hero> = {
  degrees: (k) => ofDegree('3', k, ['1', '3', '5']), think: (k) => ofDegree('5', k, ['1', '3', '5']), bass: (k) => ofDegree('4', k, ['1', '4', '5']),
  sing: (k) => ofDegree('5', k, ['1', '3', '5']), progressions: (k) => ofNumeral('IV', k)!, qualities: (k) => ofQuality('maj7', k)!,
  neck: (k) => ({ big: { ...degreeDot('1', k), label: display(k.tonic) }, left: [], right: [] }),
};
/** What to draw large for a skill: the item missed most, or the skill's first notes when nothing has been missed yet. */
export function heroOf(skill: Skill, item: Pick<Item, 'id'> | undefined, k: Key): Hero {
  const [kind, a, b] = (item?.id ?? '').split(':');
  const deg = (d?: string) => (d && d in SEMIS ? ofDegree(d, k) : null);
  const hit = kind === 'degree' || kind === 'bass' ? deg(a)
    : kind === 'think' ? deg(a) ?? (a === 'line' ? null : ofNumeral(a, k))
    : kind === 'prog' ? ofNumeral(a, k)
    : kind === 'quality' ? ofQuality(a, k)
    : kind === 'sing' ? deg(b)
    : kind === 'neck' && a === 'note' ? noteHero(b)
    : kind === 'neck' && a === 'degree' ? deg(b)
    : kind === 'neck' && a === 'shell' ? ofQuality(b, k) : null;
  return hit ?? FIRST[skill](k);
}
const noteHero = (n: string): Hero => { const t = parseNote(n.replace('♭', 'b').replace('♯', '#')); return { big: { label: display(t), pc: pc(t), midis: [48 + pc(t)] }, left: [], right: [] }; };
