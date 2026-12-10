import { signal } from '@preact/signals';
import { audio } from '../audio/engine';
import { canvasNoteColor } from './palette';
import { appHeight } from './viewport';

/** Every note you hear also shows: a soft ring and a few sparks in the note's colour.
 *  The engine reports each scheduled note; taps tell us where to draw. One canvas, one rAF loop that
 *  sleeps when nothing is blooming. */
interface Bloom { x: number; y: number; pc: number; t0: number; k: number; sparks: { a: number; s: number }[] }
const blooms: Bloom[] = [];
export const bloomOn = signal(true);

let lastTap = { x: 0, y: 0, at: -1e9 };
let canvas: HTMLCanvasElement | null = null;
let running = false;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const DUR = 1100;

export function trackTaps() {
  const f = (e: PointerEvent) => { lastTap = { x: e.clientX, y: e.clientY, at: performance.now() }; };
  window.addEventListener('pointerdown', f, { capture: true, passive: true });
  audio.onNote = (midi, when) => {
    if (!bloomOn.value) return;
    const delay = Math.max(0, (when - audio.now) * 1000);
    const pcv = midi % 12;
    const w = window.innerWidth, h = window.innerHeight;
    const tapped = performance.now() - lastTap.at < 450;
    // taps bloom where you touched; scheduled playback spreads notes across the screen by pitch
    const x = tapped ? lastTap.x + ((midi % 5) - 2) * 14 : 28 + ((midi - 36) / 56) * (w - 56);
    const y = tapped ? lastTap.y - 6 : h * 0.34 + ((midi * 37) % 90) - 45;
    setTimeout(() => spawn(x, y, pcv, tapped ? 1 : 0.6), delay);
  };
}

function spawn(x: number, y: number, pc: number, k = 1) {
  blooms.push({ x, y, pc, k, t0: performance.now(), sparks: Array.from({ length: 8 }, (_, i) => ({ a: (i / 8) * 6.283 + Math.random() * 0.7, s: 40 + Math.random() * 60 })) });
  if (blooms.length > 24) blooms.shift();
  if (!running && canvas) { running = true; requestAnimationFrame(frame); }
}

export function attachCanvas(c: HTMLCanvasElement | null) { canvas = c; }

function frame(now: number) {
  const c = canvas;
  if (!c) { running = false; return; }
  const dpr = window.devicePixelRatio || 1, w = window.innerWidth, h = appHeight();
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const x = c.getContext('2d')!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  const col = canvasNoteColor(), calm = reduced();
  const dark = !document.documentElement.matches('[data-theme="maple"]') &&
    (document.documentElement.matches('[data-theme="ebony"]') || !window.matchMedia('(prefers-color-scheme: light)').matches);
  x.globalCompositeOperation = dark ? 'lighter' : 'source-over';
  // additive light piles up when many notes sound at once (fast taps, strums): share out the brightness
  const live = blooms.filter((b) => now - b.t0 < DUR * 0.6).length;
  const share = Math.min(1, 2.2 / Math.sqrt(Math.max(1, live)));
  for (let i = blooms.length - 1; i >= 0; i--) {
    const b = blooms[i], k = (now - b.t0) / DUR;
    if (k >= 1) { blooms.splice(i, 1); continue; }
    const e = 1 - Math.pow(1 - k, 3), a = (1 - k) * share, r = 10 + e * (calm ? 40 : 150) * b.k;
    const g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
    g.addColorStop(0, col(b.pc, 0.5 * a * b.k)); g.addColorStop(1, col(b.pc, 0));
    x.fillStyle = g; x.beginPath(); x.arc(b.x, b.y, r, 0, 7); x.fill();
    x.strokeStyle = col(b.pc, 0.85 * a * b.k); x.lineWidth = 3 * (1 - k) + 0.5;
    x.beginPath(); x.arc(b.x, b.y, 10 + e * (calm ? 30 : 105) * b.k, 0, 7); x.stroke();
    if (!calm) {
      x.fillStyle = col(b.pc, a);
      for (const s of b.sparks) { const d = e * s.s; x.beginPath(); x.arc(b.x + Math.cos(s.a) * d, b.y + Math.sin(s.a) * d - e * 14, 2.6 * (1 - k) + 0.4, 0, 7); x.fill(); }
    }
  }
  if (blooms.length) requestAnimationFrame(frame); else { running = false; x.clearRect(0, 0, w, h); }
}
