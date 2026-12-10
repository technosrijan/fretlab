import { useRef } from 'preact/hooks';

/** Fires `onLong` after `ms` of stillness; `onTap` on a normal release. Movement beyond 8px cancels (it was a scroll). */
export function useLongPress(onTap: () => void, onLong: () => void, ms = 400) {
  const st = useRef<{ t: number; x: number; y: number; fired: boolean } | null>(null);
  const clear = () => { if (st.current) clearTimeout(st.current.t); };
  return {
    onPointerDown: (e: PointerEvent) => {
      const s = { t: 0, x: e.clientX, y: e.clientY, fired: false };
      s.t = window.setTimeout(() => { s.fired = true; onLong(); }, ms);
      st.current = s;
    },
    onPointerMove: (e: PointerEvent) => { const s = st.current; if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) { clear(); st.current = null; } },
    onPointerUp: () => { const s = st.current; clear(); st.current = null; if (s && !s.fired) onTap(); },
    onPointerCancel: () => { clear(); st.current = null; },
    onContextMenu: (e: Event) => e.preventDefault(),
  };
}
