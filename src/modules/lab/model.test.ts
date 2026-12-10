import { describe, expect, it } from 'vitest';
import { key } from '../../theory/keys';
import { chordName } from '../../theory/chords';
import { History, PRESETS, changeKey, loadPreset, palette, slotFromString, slotString, slotsFromNumerals, slotsFromText, summaryLine } from './model';
import { parseNote } from '../../theory/pitch';

const names = (s: { chord: Parameters<typeof chordName>[0] }[]) => s.map((x) => chordName(x.chord)).join(' ');
describe('presets', () => {
  it('every preset parses fully in every tonic', () => {
    for (const p of PRESETS) for (const t of ['C', 'F#', 'Eb', 'A', 'Db']) {
      const { slots } = loadPreset(p, parseNote(t));
      const tokens = p.numerals.split(/\s+/).reduce((n, x) => n + (/x(\d+)$/.test(x) ? Number(/x(\d+)$/.exec(x)![1]) : 1), 0);
      expect(slots.length, `${p.name} in ${t}`).toBe(tokens);
    }
  });
  it('known spellings', () => {
    expect(names(slotsFromNumerals('I V vi IV', key('G', 'major')))).toBe('G D Em C');
    expect(names(slotsFromNumerals('ii7 V7 Imaj7*2', key('C', 'major')))).toBe('Dm7 G7 Cmaj7');
    expect(slotsFromNumerals('ii7 V7 Imaj7*2', key('C', 'major'))[2].beats).toBe(8);
    expect(names(slotsFromNumerals('i VII VI V', key('A', 'minor')))).toBe('Am G F E');
    expect(slotsFromNumerals('I7x4 IV7x2 I7x2 V7 IV7 I7 V7', key('E', 'major')).length).toBe(12);
  });
});
describe('key change', () => {
  it('keeps numerals by transposing', () => {
    const s = slotsFromNumerals('I vi7 ii7 V7', key('C', 'major'));
    expect(names(changeKey(s, key('C', 'major'), key('Eb', 'major'), 'numerals'))).toBe('E♭ Cm7 Fm7 B♭7');
    expect(names(changeKey(s, key('C', 'major'), key('G', 'major'), 'chords'))).toBe('C Am7 Dm7 G7');
  });
  it('across modes re-derives from numerals', () => {
    const s = slotsFromNumerals('I IV V', key('C', 'major'));
    expect(names(changeKey(s, key('C', 'major'), key('A', 'minor'), 'numerals'))).toBe('A D E');
  });
});
describe('typed input, storage, history', () => {
  it('parses chords and flags bad tokens', () => {
    const r = slotsFromText('Dm7 G7 Cmaj7 Q', key('C', 'major'));
    expect(r.slots.length).toBe(3); expect(r.errors.length).toBe(1);
  });
  it('round-trips slots', () => {
    for (const s of slotsFromNumerals('Imaj7 V7/ii iiø7 I', key('Bb', 'major'))) {
      const back = slotFromString(slotString({ ...s, beats: 6 }))!;
      expect(chordName(back.chord)).toBe(chordName(s.chord)); expect(back.beats).toBe(6);
    }
  });
  it('history caps at 50 and clears redo on push', () => {
    const h = new History<number>();
    for (let i = 0; i < 60; i++) h.push(i);
    let n = 0, cur = 60; for (;;) { const p = h.undo(cur); if (p === undefined) break; cur = p; n++; }
    expect(n).toBe(50);
    expect(h.redo(cur)).toBe(11);
  });
});
describe('palette and summary', () => {
  it('major palette has all four sections, every chord spellable', () => {
    const p = palette(key('C', 'major'));
    expect(p.map((s) => s.title.split(' ')[0])).toEqual(['Borrowed', 'Secondary', 'Substitutes', 'Colour']);
    const flat = p.flatMap((s) => s.entries.map((e) => `${e.numeral}=${chordName(e.chord)}`));
    expect(flat).toContain('V7/ii=A7'); expect(flat).toContain('subV7/I=D♭7'); expect(flat).toContain('♭VII7=B♭7');
    expect(flat).toContain('iiø7=Dm7♭5'); expect(flat).toContain('♯i°7=C♯°7');
  });
  it('minor palette', () => {
    const flat = palette(key('A', 'minor')).flatMap((s) => s.entries.map((e) => `${e.numeral}=${chordName(e.chord)}`));
    expect(flat).toContain('V7=E7'); expect(flat).toContain('vii°7=G♯°7'); expect(flat).toContain('I=A'); expect(flat).toContain('V7/iv=A7');
  });
  it('cadence and counts', () => {
    expect(summaryLine(key('C', 'major'), slotsFromNumerals('I vi ii V7 I', key('C', 'major')))).toBe('5 diatonic. Ends V→I, an authentic cadence.');
    expect(summaryLine(key('C', 'major'), slotsFromNumerals('I IV iv V', key('C', 'major')))).toBe('3 diatonic, 1 borrowed. Ends on V, a half cadence.');
  });
});
