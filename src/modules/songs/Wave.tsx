import { useEffect, useMemo, useRef } from 'preact/hooks';
import { player, songPlaying } from '../../songs/player';

/** The recording between two moments, with bar lines and a line that follows the sound. */
export function Wave({ from, to, lines = [], h = 48, onSeek }: { from: number; to: number; lines?: number[]; h?: number; onSeek?: (t: number) => void }) {
  const x = player.mono, N = 118, head = useRef<HTMLElement>(null);
  const d = useMemo(() => {
    if (!x) return '';
    const a = from * player.sr, step = ((to - from) * player.sr) / N, v: number[] = [];
    for (let i = 0; i < N; i++) { let m = 0; const s = Math.max(0, Math.floor(a + i * step)), e = Math.min(x.length, a + (i + 1) * step), by = Math.max(1, Math.floor(step / 400)); for (let j = s; j < e; j += by) { const y = Math.abs(x[j]); if (y > m) m = y; } v.push(m); }
    const top = Math.max(1e-4, ...v);
    return v.map((m, i) => { const y = Math.max(1, (m / top) * (h / 2 - 2)); return `M${i * 3 + 1.5} ${h / 2 - y}V${h / 2 + y}`; }).join('');
  }, [x, from, to, h]);
  const on = songPlaying.value;
  useEffect(() => {
    let id = 0; const el = head.current; if (!el) return;
    const put = () => { const p = (player.at() - from) / (to - from); el.style.transform = `translateX(${Math.max(0, Math.min(1, p)) * 100}%)`; el.style.opacity = on && p >= 0 && p <= 1 ? '1' : '0'; if (on) id = requestAnimationFrame(put); };
    put(); return () => cancelAnimationFrame(id);
  }, [on, from, to]);
  return (
    <div class="sg-wave" style={`height:${h}px`} onClick={onSeek && ((e) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); onSeek(from + ((e.clientX - r.left) / r.width) * (to - from)); })}>
      <svg viewBox={`0 0 ${N * 3} ${h}`} preserveAspectRatio="none" aria-hidden="true"><path d={d} stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke" /></svg>
      {lines.map((t) => <i key={t} class="ln" style={`left:${((t - from) / (to - from)) * 100}%`} />)}
      <span class="hd" ref={head} />
    </div>
  );
}
