/** Standard tuning, index 0 = string 6 (low E). */
export const TUNING = [40, 45, 50, 55, 59, 64] as const;
export const STRING_LABELS = [6, 5, 4, 3, 2, 1] as const;
export const MAX_FRET = 15;
export const midiAt = (string: number, fret: number) => TUNING[string] + fret;
