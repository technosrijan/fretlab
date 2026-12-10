import type { ActiveVoice } from '../../audio/activeVoice';
import { envelopeAt } from '../../audio/activeVoice';
import { TUNING } from '../../guitar/tuning';
import type { NeckGeom } from './geometry';

/** Points of a standing wave on a string of length `len`: half-sine envelope × `loops` loops, displaced by amp·sin(phase). */
export function wavePoints(len: number, loops: number, amp: number, phase: number, steps = 24): { y: number; dx: number }[] {
  const pts: { y: number; dx: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    pts.push({ y: u * len, dx: amp * Math.sin(Math.PI * u) * Math.sin(loops * Math.PI * u + phase) });
  }
  return pts;
}
export const loopsFor = (fret: number) => (fret <= 4 ? 3 : 2);
const MAX_DISP = 6;                    // px at full amplitude

/** Redraws only strings with a sounding voice. Time comes from the audio clock, never setTimeout. */
export function drawWaves(ctx: CanvasRenderingContext2D, g: NeckGeom, voices: ActiveVoice[], now: number, color: string, reduced: boolean) {
  ctx.clearRect(0, 0, g.width, g.height);
  ctx.strokeStyle = color; ctx.lineCap = 'butt';
  for (const v of voices) {
    if (v.string === undefined) continue;
    const a = envelopeAt(v, now);
    if (a < 0.01) continue;
    const fret = Math.max(0, v.midi - TUNING[v.string]);
    const x = g.stringX[v.string];
    const y0 = g.wireY[0];
    const len = (fret === 0 ? g.wireY[15] : g.wireY[fret]) - y0;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = Math.min(1, 0.25 + a);
    ctx.beginPath();
    if (reduced) { ctx.moveTo(x, y0); ctx.lineTo(x, y0 + len); }
    else {
      const pts = wavePoints(len, loopsFor(fret), a * MAX_DISP, now * 2 * Math.PI * 22);
      pts.forEach((p, i) => (i ? ctx.lineTo(x + p.dx, y0 + p.y) : ctx.moveTo(x + p.dx, y0 + p.y)));
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
