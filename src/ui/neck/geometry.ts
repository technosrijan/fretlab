import { MAX_FRET } from '../../guitar/tuning';

/** Distance from the nut to fret n as a fraction of the 0–15 span: d(n)/d(15), d(n) = 1 − 2^(−n/12). */
export const d = (n: number) => 1 - Math.pow(2, -n / 12);
export const MIN_ROW = 44;
export const NUT = 6;
export const OPEN_ZONE = 48;           // string names, then open-string markers, above the nut

export interface NeckGeom {
  width: number; height: number;       // total drawing size including open zone
  gutter: number;                      // left gutter for fret numbers
  stringX: number[];                   // 6 x positions, index 0 = low E (mirrored when left-handed)
  wireY: number[];                     // y of the nut (index 0) and fret wires 1..15
  noteY(fret: number): number;         // marker centre: open above the nut, else between wires
  rowH(fret: number): number;
  fretAt(y: number): number;           // inverse for hit testing (−1 above the open zone)
}

export function geometry(width: number, viewportH: number, leftHanded = false, minRow = MIN_ROW): NeckGeom {
  const gutter = 28;
  const side = 12;
  const colW = (width - gutter - side) / 6;
  const x0 = gutter + colW / 2;
  const stringX = Array.from({ length: 6 }, (_, i) => x0 + i * colW);
  if (leftHanded) stringX.reverse();
  // true proportions, but never a row under 44pt: size to the smallest row (fret 15)
  const minRowFraction = (d(15) - d(14)) / d(15);
  const span = Math.max(viewportH - OPEN_ZONE - 16, minRow / minRowFraction);
  const wireY = Array.from({ length: MAX_FRET + 1 }, (_, n) => OPEN_ZONE + (d(n) / d(15)) * span);
  const noteY = (f: number) => (f === 0 ? OPEN_ZONE - 16 : (wireY[f - 1] + wireY[f]) / 2);
  return {
    width, height: wireY[15] + 16, gutter, stringX, wireY, noteY,
    rowH: (f) => wireY[f] - wireY[f - 1],
    fretAt: (y) => {
      if (y < OPEN_ZONE) return 0;
      for (let f = 1; f <= MAX_FRET; f++) if (y <= wireY[f]) return f;
      return MAX_FRET;
    },
  };
}
/** String gauge strokes (px): E2 2.4, A2 2.0, D3 1.6, G3 1.3, B3 1.0, E4 0.8. */
export const GAUGE = [2.4, 2.0, 1.6, 1.3, 1.0, 0.8];
export const WOUND = [true, true, true, false, false, false];
export const INLAYS: { fret: number; double?: boolean }[] = [
  { fret: 3 }, { fret: 5 }, { fret: 7 }, { fret: 9 }, { fret: 12, double: true }, { fret: 15 },
];
