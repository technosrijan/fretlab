import { useLayoutEffect, useRef } from 'preact/hooks';
import { persisted } from '../../store/persist';
import { haptic } from '../haptics';
import { Icon } from '../icons';
import { MIN_ROW } from './geometry';
import { Neck, type NeckProps } from './Neck';

export const ZOOM_MIN = 0.6, ZOOM_MAX = 2.4;
const clamp = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
/** Zoom is remembered between visits and shared by Explore and the drills. */
let _zoom: ReturnType<typeof persisted<number>> | null = null;
export const neckZoom = () => (_zoom ??= persisted<number>('neckZoom', 1));   // one signal: persisted() makes a new one per call

/** The fretboard with zoom: pinch with two fingers (or ctrl + scroll on a trackpad), or use the buttons.
 *  Zooming out shrinks the whole board. Zooming in keeps all six strings on screen and stretches the frets and note dots. */
export function ZoomableNeck(p: NeckProps & { id?: string }) {
  const zoom = neckZoom();
  const z = clamp(zoom.value);
  const wrap = useRef<HTMLDivElement>(null);
  const pending = useRef<{ ratio: number; fx: number; fy: number } | null>(null);
  const last = useRef(z);
  last.current = z;

  // keep the point under your fingers (or the centre) where it was
  const set = (next: number, fx?: number, fy?: number) => {
    const el = wrap.current; next = clamp(next);
    if (!el || next === last.current) return;
    pending.current = { ratio: next / last.current, fx: fx ?? el.clientWidth / 2, fy: fy ?? el.clientHeight / 2 };
    last.current = next;
    zoom.value = next;
  };
  useLayoutEffect(() => {
    const el = wrap.current, q = pending.current;
    if (!el || !q) return;
    el.scrollTop = (el.scrollTop + q.fy) * q.ratio - q.fy;
    el.scrollLeft = (el.scrollLeft + q.fx) * q.ratio - q.fx;
    pending.current = null;
  }, [z]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let d0 = 0, z0 = 1;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const focal = (t: TouchList) => { const r = el.getBoundingClientRect(); return [(t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top]; };
    const start = (e: TouchEvent) => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = last.current; } };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();                         // two fingers zoom the board, not the page
      const [fx, fy] = focal(e.touches);
      set(z0 * (dist(e.touches) / d0), fx, fy);
    };
    const end = (e: TouchEvent) => { if (e.touches.length < 2) d0 = 0; };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;                      // trackpad pinch arrives as ctrl + wheel
      e.preventDefault();
      const r = el.getBoundingClientRect();
      set(last.current * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', end, { passive: true });
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); el.removeEventListener('wheel', wheel);
    };
  }, []);

  const step = (f: number) => { haptic(); set(last.current * f); };
  return (
    <div class="neckzone">
      <div ref={wrap} class="neckwrap" id={p.id}>
        <Neck {...p} width={Math.round((p.width ?? 390) * Math.min(z, 1))} minRow={MIN_ROW * z} scale={Math.min(1.4, Math.max(0.8, Math.sqrt(z)))} />
      </div>
      <div class="zoomctl" role="group" aria-label="Zoom the fretboard">
        <button aria-label="Zoom out" disabled={z <= ZOOM_MIN + 0.001} onClick={() => step(1 / 1.25)}><Icon name="minus" size={20} /></button>
        <button class="pct" aria-label="Reset zoom" onClick={() => { haptic(); set(1); }}>{Math.round(z * 100)}%</button>
        <button aria-label="Zoom in" disabled={z >= ZOOM_MAX - 0.001} onClick={() => step(1.25)}><Icon name="plus" size={20} /></button>
      </div>
    </div>
  );
}
