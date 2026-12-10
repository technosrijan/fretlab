import type { Voicing } from '../../guitar/fretboard';
import { MAX_FRET, TUNING } from '../../guitar/tuning';
import { type Chord, chordPcs, chordTones } from '../../theory/chords';
import { type Key, keyNotes } from '../../theory/keys';
import { display, pc } from '../../theory/pitch';
import { qualityOf } from '../../theory/qualities';
import { spellPc } from '../../theory/spelling';
import { keyScaleName } from '../../theory/keys';
import { scaleNotes } from '../../theory/scales';

export type ShowMode = 'notes' | 'degrees' | 'intervals' | 'off';
export type MarkerKind = 'root' | 'tone' | 'scale' | 'out' | 'tapped' | 'right' | 'wrong';
export interface Label { acc: '' | 'b' | '#'; text: string }
export interface Marker { string: number; fret: number; kind: MarkerKind; label: Label; pc: number }

const DEG = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
const split = (s: string): Label => (s[0] === 'b' || s[0] === '#' ? { acc: s[0] as 'b' | '#', text: s.slice(1) } : { acc: '', text: s });

/** Degree label (relative to the key's tonic) for a pitch class. */
export const degreeLabel = (key: Key, p: number): Label => split(DEG[(p - pc(key.tonic) + 12) % 12]);
export function noteLabel(key: Key, p: number): Label {
  const n = spellPc(p, key);
  const t = display(n);
  return { acc: n.acc === -1 ? 'b' : n.acc === 1 ? '#' : '', text: t[0] };
}

export interface MarkerOpts {
  key: Key;
  show: ShowMode;
  chord?: Chord | null;
  voicing?: Voicing | null;
  chromatic?: boolean;
  tapped?: { string: number; fret: number }[];
  maxFret?: number;
}

export function computeMarkers(o: MarkerOpts): Marker[] {
  const max = o.maxFret ?? MAX_FRET;
  const keyPcs = new Set(scaleNotes(o.key.tonic, keyScaleName(o.key)).map(pc));
  const out: Marker[] = [];
  const labelFor = (p: number, chord?: Chord | null): Label => {
    if (o.show === 'off') return { acc: '', text: '' };
    if (o.show === 'notes') return chord ? noteLabelInChord(chord, p, o.key) : noteLabel(o.key, p);
    if (o.show === 'degrees') return degreeLabel(o.key, p);
    if (!chord) return degreeLabel(o.key, p);
    const iv = qualityOf(chord.quality).intervals.find((i) => (pc(chord.root) + i.semis) % 12 === p);
    return iv ? split(iv.label) : { acc: '', text: '' };
  };
  const tappedKey = new Set((o.tapped ?? []).map((t) => `${t.string}:${t.fret}`));

  if (o.voicing) {
    o.voicing.frets.forEach((f, s) => {
      if (f === null) return;
      const p = (TUNING[s] + f) % 12;
      const isRoot = o.chord ? p === pc(o.chord.root) : false;
      out.push({ string: s, fret: f, kind: isRoot ? 'root' : 'tone', label: labelFor(p, o.chord), pc: p });
    });
  } else {
    const chordSet = o.chord ? new Set(chordPcs(o.chord)) : null;
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= max; f++) {
        const p = (TUNING[s] + f) % 12;
        if (chordSet) {
          if (!chordSet.has(p)) continue;
          out.push({ string: s, fret: f, kind: p === pc(o.chord!.root) ? 'root' : 'tone', label: labelFor(p, o.chord), pc: p });
        } else if (keyPcs.has(p)) {
          out.push({ string: s, fret: f, kind: p === pc(o.key.tonic) ? 'root' : 'scale', label: labelFor(p), pc: p });
        } else if (o.chromatic) {
          out.push({ string: s, fret: f, kind: 'out', label: labelFor(p), pc: p });
        }
      }
    }
  }
  // tapped frets sit on top
  for (const t of o.tapped ?? []) {
    const p = (TUNING[t.string] + t.fret) % 12;
    const i = out.findIndex((m) => m.string === t.string && m.fret === t.fret);
    const mk: Marker = { string: t.string, fret: t.fret, kind: 'tapped', label: labelFor(p, o.chord), pc: p };
    if (i >= 0) out[i] = mk; else out.push(mk);
  }
  void tappedKey;
  return out;
}

/** Notes spelled from the chord's own tones when possible (so a ♭5 is not a ♯4). */
function noteLabelInChord(chord: Chord, p: number, key: Key): Label {
  const tone = chordTones(chord).find((n) => pc(n) === p);
  if (tone) {
    const t = display(tone);
    return { acc: tone.acc === -1 ? 'b' : tone.acc === 1 ? '#' : '', text: t[0] };
  }
  return noteLabel(key, p);
}
export { keyNotes };
