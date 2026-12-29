import type { Chord } from '../theory/chords';
import { type Family, type Voicing, lowFret } from './fretboard';
import { playable } from './voicings';

export function transitionCost(a: Voicing, b: Voicing): number {
  let cost = 0;
  for (let s = 0; s < 6; s++) {
    const fa = a.frets[s];
    const fb = b.frets[s];
    if (fa !== null && fb !== null) cost += Math.abs(fa - fb);
    else if (fa !== null || fb !== null) cost += 3;
  }
  if (a.rootString !== b.rootString) cost += 4;
  cost += 2 * Math.max(0, Math.abs(lowFret(a) - lowFret(b)) - 2);
  return cost;
}

function candidates(c: Chord, family: Family, startFret: number, low: boolean): Voicing[] {
  const every = playable(c, family);
  const onLow = low ? every.filter((v) => v.frets[0] !== null || v.frets[1] !== null) : every;
  const all = onLow.length ? onLow : every;
  let win = all.filter((v) => lowFret(v) >= startFret - 3 && lowFret(v) <= startFret + 5);
  // Widen the window rather than fail when a chord has no voicing nearby.
  for (let w = 1; win.length === 0 && w <= 16; w++) {
    win = all.filter((v) => lowFret(v) >= startFret - 3 - w && lowFret(v) <= startFret + 5 + w);
  }
  return win;
}

/** `lowBass` keeps the bass on the two low strings, so the ear can find it.
 *  One voicing per chord, minimising total transition cost (Viterbi). Returns null entries for chords with no voicing. */
export function voiceLead(chords: Chord[], opts: { family?: Family; startFret?: number; lowBass?: boolean } = {}): (Voicing | null)[] {
  const family = opts.family ?? 'shell';
  const start = opts.startFret ?? 3;
  const layers = chords.map((c) => candidates(c, family, start, !!opts.lowBass));
  const result: (Voicing | null)[] = chords.map(() => null);
  // Treat chords without candidates as breaks: solve each run of playable chords independently.
  let i = 0;
  while (i < chords.length) {
    if (!layers[i].length) { i++; continue; }
    let j = i;
    while (j + 1 < chords.length && layers[j + 1].length) j++;
    const run = layers.slice(i, j + 1);
    const best = run.map((l) => l.map(() => 0));
    const from = run.map((l) => l.map(() => -1));
    for (let t = 1; t < run.length; t++) {
      run[t].forEach((v, k) => {
        let min = Infinity;
        let arg = 0;
        run[t - 1].forEach((u, m) => {
          const cst = best[t - 1][m] + transitionCost(u, v);
          if (cst < min) { min = cst; arg = m; }
        });
        best[t][k] = min;
        from[t][k] = arg;
      });
    }
    let k = best[run.length - 1].indexOf(Math.min(...best[run.length - 1]));
    for (let t = run.length - 1; t >= 0; t--) {
      result[i + t] = run[t][k];
      k = from[t][k];
    }
    i = j + 1;
  }
  return result;
}
