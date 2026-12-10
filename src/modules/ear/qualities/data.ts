/** Copied from ChordLab (index.html lines 319–380). iv = theoretical tones, v = voicing played (root in bass). */
export type Fam = 'maj' | 'min' | 'dom' | 'sus' | 'ten';
export interface QChord { id: string; name: string; sub: string; fam: Fam; tier: 1 | 2; iv: number[]; v: number[]; f: string[]; formula: string; note?: string; i: number }

export const NOTES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const FAMS: Record<Fam, string> = { maj: 'major', min: 'minor', dom: 'dominant', sus: 'suspended', ten: 'tension' };

type Raw = Omit<QChord, 'v' | 'formula' | 'i'> & { v?: number[] };
const RAW: Raw[] = [
  { id: 'maj7', name: 'Maj7', sub: 'major 7', fam: 'maj', tier: 1, iv: [0, 4, 7, 11], f: ['1', '3', '5', '7'] },
  { id: 'min7', name: 'Min7', sub: 'minor 7', fam: 'min', tier: 1, iv: [0, 3, 7, 10], f: ['1', '♭3', '5', '♭7'] },
  { id: 'dom7', name: 'Dom7', sub: 'dominant 7', fam: 'dom', tier: 1, iv: [0, 4, 7, 10], f: ['1', '3', '5', '♭7'] },
  { id: 'sus2', name: 'Sus2', sub: 'suspended 2', fam: 'sus', tier: 1, iv: [0, 2, 7], f: ['1', '2', '5'] },
  { id: 'sus4', name: 'Sus4', sub: 'suspended 4', fam: 'sus', tier: 1, iv: [0, 5, 7], f: ['1', '4', '5'] },
  { id: 'dim', name: 'Dim', sub: 'dim triad', fam: 'ten', tier: 1, iv: [0, 3, 6], f: ['1', '♭3', '♭5'] },
  { id: 'aug', name: 'Aug5', sub: 'aug triad', fam: 'ten', tier: 1, iv: [0, 4, 8], f: ['1', '3', '♯5'] },
  { id: 'm7b5', name: 'Half-Dim', sub: 'm7♭5', fam: 'ten', tier: 2, iv: [0, 3, 6, 10], f: ['1', '♭3', '♭5', '♭7'] },
  { id: 'dim7', name: 'Dim7', sub: 'full dim', fam: 'ten', tier: 2, iv: [0, 3, 6, 9], f: ['1', '♭3', '♭5', '♭♭7'] },
  { id: 'add9', name: 'Add9', sub: 'major add 9', fam: 'maj', tier: 2, iv: [0, 4, 7, 14], f: ['1', '3', '5', '9'] },
  { id: 'madd9', name: 'mAdd9', sub: 'minor add 9', fam: 'min', tier: 2, iv: [0, 3, 7, 14], f: ['1', '♭3', '5', '9'] },
  { id: 'add11', name: 'Add11', sub: 'major add 11', fam: 'maj', tier: 2, iv: [0, 4, 7, 17], f: ['1', '3', '5', '11'], v: [0, 5, 7, 16], note: '11 voiced below the 3rd (avoids a ♭9 clash)' },
  { id: 'maj9', name: 'Maj9', sub: 'major 9', fam: 'maj', tier: 2, iv: [0, 4, 7, 11, 14], f: ['1', '3', '5', '7', '9'] },
  { id: 'min9', name: 'Min9', sub: 'minor 9', fam: 'min', tier: 2, iv: [0, 3, 7, 10, 14], f: ['1', '♭3', '5', '♭7', '9'] },
  { id: 'dom9', name: 'Dom9', sub: 'dominant 9', fam: 'dom', tier: 2, iv: [0, 4, 7, 10, 14], f: ['1', '3', '5', '♭7', '9'], v: [0, 4, 10, 14, 19], note: '5th moved to the top for clarity' },
  { id: 'dom11', name: 'Dom11', sub: 'dominant 11', fam: 'dom', tier: 2, iv: [0, 4, 7, 10, 14, 17], f: ['1', '3', '5', '♭7', '9', '11'], v: [0, 7, 10, 14, 17], note: '3rd omitted in the voicing (standard practice)' },
  { id: 'maj13', name: 'Maj13', sub: 'major 13', fam: 'maj', tier: 2, iv: [0, 4, 7, 11, 14, 21], f: ['1', '3', '5', '7', '9', '13'], v: [0, 4, 11, 14, 21], note: '11 omitted (avoid note); 5th dropped from the voicing' },
  { id: 'dom13', name: 'Dom13', sub: 'dominant 13', fam: 'dom', tier: 2, iv: [0, 4, 7, 10, 14, 21], f: ['1', '3', '5', '♭7', '9', '13'], v: [0, 10, 14, 16, 21], note: '11 omitted; voiced 1 · ♭7 · 9 · 3 · 13' },
];
export const CHORDS: QChord[] = RAW.map((c, i) => ({ ...c, v: c.v ?? c.iv, formula: c.f.join(' – '), i }));
export const BY: Record<string, QChord> = Object.fromEntries(CHORDS.map((c) => [c.id, c]));
export const T1 = CHORDS.filter((c) => c.tier === 1).map((c) => c.id);
export const T2 = CHORDS.filter((c) => c.tier === 2).map((c) => c.id);
export const ALL = CHORDS.map((c) => c.id);

export interface Level { name: string; pool: string[]; fresh: string[] }
export const LEVELS: Level[] = [
  { name: 'Major vs Minor', pool: ['maj7', 'min7'], fresh: ['maj7', 'min7'] },
  { name: 'The Dominant', pool: ['maj7', 'min7', 'dom7'], fresh: ['dom7'] },
  { name: 'Suspensions', pool: ['sus2', 'sus4', 'maj7', 'min7', 'dom7'], fresh: ['sus2', 'sus4'] },
  { name: 'Tension Triads', pool: ['dim', 'aug', 'sus2', 'sus4'], fresh: ['dim', 'aug'] },
  { name: 'Tier 1 Boss Mix', pool: T1, fresh: [] },
  { name: 'Diminished Family', pool: ['m7b5', 'dim7', 'min7', 'dim'], fresh: ['m7b5', 'dim7'] },
  { name: 'Add Chords', pool: ['add9', 'madd9', 'add11', 'sus2'], fresh: ['add9', 'madd9', 'add11'] },
  { name: '9th Chords', pool: ['maj9', 'min9', 'dom9', 'add9'], fresh: ['maj9', 'min9', 'dom9'] },
  { name: '11ths & 13ths', pool: ['dom11', 'maj13', 'dom13', 'dom9'], fresh: ['dom11', 'maj13', 'dom13'] },
  { name: 'Grandmaster Mix', pool: ALL, fresh: [] },
];
export interface Stack { id: string; name: string; pool: string[] }
export const PRESETS: Stack[] = [
  { id: 'jazz', name: 'Jazz 7ths', pool: ['maj7', 'min7', 'dom7', 'm7b5', 'dim7'] },
  { id: 'sus', name: 'Suspensions', pool: ['sus2', 'sus4', 'add11', 'dom11'] },
  { id: 'dimf', name: 'Diminished Family', pool: ['dim', 'dim7', 'm7b5', 'min7'] },
  { id: 'color', name: 'Color / Add Chords', pool: ['add9', 'madd9', 'add11', 'sus2'] },
  { id: 'ext', name: 'Extended Voicings', pool: ['maj9', 'min9', 'dom9', 'dom11', 'maj13', 'dom13'] },
  { id: 'bvd', name: 'Bright vs Dark', pool: ['maj7', 'min7', 'add9', 'madd9', 'maj9', 'min9'] },
  { id: 'tri', name: 'Triad Shapes', pool: ['sus2', 'sus4', 'dim', 'aug'] },
  { id: 'domc', name: 'Dominant Colors', pool: ['dom7', 'dom9', 'dom11', 'dom13'] },
  { id: 'majf', name: 'Major Family', pool: ['maj7', 'add9', 'maj9', 'maj13'] },
  { id: 'minf', name: 'Minor Family', pool: ['min7', 'madd9', 'min9', 'm7b5'] },
  { id: 't1', name: 'All Tier 1', pool: T1 },
  { id: 't2', name: 'All Tier 2', pool: T2 },
  { id: 'all', name: 'Full Chromatic Gauntlet', pool: ALL },
];
export const ROUND = 10, PASS = 0.8, ROOT_LO = 48, ROOT_HI = 65;
export const rootName = (m: number) => NOTES[((m % 12) + 12) % 12];
export const fullName = (id: string, root: number) => `${rootName(root)} ${BY[id].name}`;
