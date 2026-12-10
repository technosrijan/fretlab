const range = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let m = from; m <= to; m += step) out.push(m);
  return out;
};
/** ChordLab's sample grid (minor thirds, A2..E♭6). */
export const PIANO_NOTES = range(45, 87, 3);
/** Guitar adds E♭2 (39) and G♭2 (42) so the open low E range is covered. */
export const GUITAR_NOTES = [39, 42, ...PIANO_NOTES];

export type ToneId = 'piano' | 'guitar' | 'pad' | 'keys';
export interface Tone {
  name: string;
  kind: 'sample' | 'pad' | 'ep';
  dir?: string;
  notes?: number[];
  strum: number; arp: number; rel?: number; wet: number; len: number;
  /** Loudness trim so every instrument sounds equally loud, measured on chords through a phone-speaker weighting. */
  gain?: number;
  /** Amplitude decay constant (s) for the neck's string animation; Infinity = sustained. */
  decayTau: number;
}
export const TONES: Record<ToneId, Tone> = {
  piano:  { name: 'Piano',  kind: 'sample', dir: `${import.meta.env.BASE_URL}samples/piano/`,  notes: PIANO_NOTES,  strum: 0.012, arp: 0.15, rel: 0.3,  wet: 0.13, len: 2.8, gain: 1.0, decayTau: 1.6 },
  guitar: { name: 'Guitar', kind: 'sample', dir: `${import.meta.env.BASE_URL}samples/guitar/`, notes: GUITAR_NOTES, strum: 0.032, arp: 0.14, rel: 0.22, wet: 0.11, len: 2.8, gain: 0.71, decayTau: 1.1 },
  pad:    { name: 'Pad',    kind: 'pad',    strum: 0.008, arp: 0.19, wet: 0.3,  len: 2.9, gain: 1.53, decayTau: Infinity },
  keys:   { name: 'Keys',   kind: 'ep',     strum: 0.015, arp: 0.15, wet: 0.17, len: 2.3, gain: 1.46, decayTau: 0.9 },
};
export const TONE_IDS = Object.keys(TONES) as ToneId[];
