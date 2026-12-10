import { type Interval, interval } from './pitch';

export type Family = 'maj' | 'min' | 'dom' | 'sus' | 'ten';
export interface Quality {
  id: string;
  degrees: string[];            // interval labels, ASCII (b, #)
  intervals: Interval[];
  family: Family;
  symbol: string;               // display suffix (unicode ♭ ♯ ° ø)
  numeralSuffix: string;
  aliases: string[];            // parser aliases (ASCII-normalised: ♭→b, ♯→#)
  chordlabId?: string;
}

const q = (
  id: string, degrees: string, family: Family, symbol: string, numeralSuffix: string,
  aliases: string[], chordlabId?: string,
): Quality => {
  const d = degrees.split(' ');
  return { id, degrees: d, intervals: d.map(interval), family, symbol, numeralSuffix, aliases, chordlabId };
};

export const QUALITIES: Quality[] = [
  q('maj', '1 3 5', 'maj', '', '', ['', 'maj', 'M']),
  q('min', '1 b3 5', 'min', 'm', '', ['m', 'min', '-']),
  q('dim', '1 b3 b5', 'ten', '°', '°', ['dim', '°', 'o'], 'dim'),
  q('aug', '1 3 #5', 'ten', '+', '+', ['aug', '+'], 'aug'),
  q('sus2', '1 2 5', 'sus', 'sus2', 'sus2', ['sus2'], 'sus2'),
  q('sus4', '1 4 5', 'sus', 'sus4', 'sus4', ['sus4', 'sus'], 'sus4'),
  q('maj7', '1 3 5 7', 'maj', 'maj7', 'maj7', ['maj7', 'M7', 'ma7', 'Δ', 'Δ7'], 'maj7'),
  q('m7', '1 b3 5 b7', 'min', 'm7', '7', ['m7', 'min7', '-7'], 'min7'),
  q('7', '1 3 5 b7', 'dom', '7', '7', ['7', 'dom7'], 'dom7'),
  q('m7b5', '1 b3 b5 b7', 'ten', 'm7♭5', 'ø7', ['m7b5', 'ø', 'ø7', '-7b5'], 'm7b5'),
  q('dim7', '1 b3 b5 bb7', 'ten', '°7', '°7', ['dim7', '°7', 'o7'], 'dim7'),
  q('mMaj7', '1 b3 5 7', 'min', 'm(maj7)', '(maj7)', ['m(maj7)', 'mMaj7', '-Δ7', 'mM7', 'mmaj7']),
  q('6', '1 3 5 6', 'maj', '6', '6', ['6']),
  q('m6', '1 b3 5 6', 'min', 'm6', '6', ['m6', 'min6']),
  q('7sus4', '1 4 5 b7', 'sus', '7sus4', '7sus4', ['7sus4', '7sus']),
  q('add9', '1 3 5 9', 'maj', 'add9', 'add9', ['add9'], 'add9'),
  q('madd9', '1 b3 5 9', 'min', 'm(add9)', '(add9)', ['m(add9)', 'madd9'], 'madd9'),
  q('add11', '1 3 5 11', 'maj', 'add11', 'add11', ['add11'], 'add11'),
  q('maj9', '1 3 5 7 9', 'maj', 'maj9', 'maj9', ['maj9', 'M9'], 'maj9'),
  q('m9', '1 b3 5 b7 9', 'min', 'm9', '9', ['m9', 'min9', '-9'], 'min9'),
  q('9', '1 3 5 b7 9', 'dom', '9', '9', ['9'], 'dom9'),
  q('11', '1 3 5 b7 9 11', 'dom', '11', '11', ['11'], 'dom11'),
  q('maj13', '1 3 5 7 9 13', 'maj', 'maj13', 'maj13', ['maj13', 'M13'], 'maj13'),
  q('13', '1 3 5 b7 9 13', 'dom', '13', '13', ['13'], 'dom13'),
  q('7b9', '1 3 5 b7 b9', 'dom', '7♭9', '7♭9', ['7b9']),
  q('7#9', '1 3 5 b7 #9', 'dom', '7♯9', '7♯9', ['7#9']),
];

export const QUALITY: Record<string, Quality> = Object.fromEntries(QUALITIES.map((x) => [x.id, x]));
export const qualityOf = (id: string): Quality => {
  const x = QUALITY[id];
  if (!x) throw new Error(`unknown quality ${id}`);
  return x;
};
/** Dominant-family qualities that may act as secondary dominants (rule 2). */
export const DOMINANT_FAMILY = new Set(['maj', '7', '9', '13', '7b9', '7#9']);
/** Qualities whose seventh is a real 7 (b7, 7 or bb7): needed for "omitted 5th". */
export const hasSeventh = (x: Quality) => x.intervals.some((i) => i.num === 7);
