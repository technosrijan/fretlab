import { useEffect, useRef } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { MAX_FRET, TUNING } from '../../guitar/tuning';
import { Acc } from '../Acc';
import { GAUGE, INLAYS, NUT, WOUND, type NeckGeom, geometry } from './geometry';
import type { Marker } from './markers';
import { drawWaves } from './StringWave';
import { display, parseNote } from '../../theory/pitch';

export interface NeckProps {
  width?: number;
  viewportH?: number;
  leftHanded?: boolean;
  markers: Marker[];
  extra?: { string: number; fret: number; kind: 'right' | 'wrong' }[];   // drill feedback rings
  onTap?: (string: number, fret: number) => void;
  ariaFor?: (string: number, fret: number) => string;
  active?: { string: number; fret: number } | null;                     // voicing to keep in view
}

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'E'];
export const defaultAria = (s: number, f: number) => {
  const midi = TUNING[s] + f;
  const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  return `String ${6 - s}, fret ${f}, ${names[midi % 12]}`;
};

export function Neck(p: NeckProps) {
  const width = p.width ?? 390;
  const g: NeckGeom = geometry(width, p.viewportH ?? 560, p.leftHanded);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const aria = p.ariaFor ?? defaultAria;

  // Only runs while voices sound: a single rAF loop reading the audio clock.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = g.width * dpr; c.height = g.height * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const color = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#ECE5D8';
    let raf = 0;
    let idle = true;
    const loop = () => {
      const act = audio.activeNow();
      if (act.length) { drawWaves(ctx, g, act.map((a) => a.v), audio.now, color, reduced); idle = false; }
      else if (!idle) { ctx.clearRect(0, 0, g.width, g.height); idle = true; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [g.width, g.height]);

  // keep the active voicing in view (280 ms ease)
  useEffect(() => {
    if (!p.active || !wrap.current) return;
    const y = g.noteY(p.active.fret);
    const parent = wrap.current.parentElement;
    if (parent) parent.scrollTo({ top: Math.max(0, y - parent.clientHeight / 2), behavior: 'smooth' });
  }, [p.active?.fret, p.active?.string]);

  const R = 15;
  const markerEl = (m: Marker, i: number) => {
    const x = g.stringX[m.string], y = g.noteY(m.fret);
    const filled = m.kind === 'root';
    const label = m.label;
    const style =
      m.kind === 'root' ? { fill: 'var(--signal)', stroke: 'var(--signal)' }
      : m.kind === 'tapped' ? { fill: 'var(--raised)', stroke: 'var(--ink)' }
      : m.kind === 'scale' ? { fill: 'none', stroke: 'var(--rule)' }
      : m.kind === 'out' ? { fill: 'none', stroke: 'var(--crimson)' }
      : { fill: 'none', stroke: 'var(--ink)' };
    const r = m.kind === 'scale' ? 11 : R;
    const sw = m.kind === 'scale' ? 1 : 1.5;
    const ink = filled ? 'var(--on-signal)' : m.kind === 'scale' ? 'var(--ink-2)' : 'var(--ink)';
    return (
      <g key={`${m.string}:${m.fret}:${i}`} pointer-events="none">
        <circle cx={x} cy={y} r={r} fill={style.fill} stroke={style.stroke} stroke-width={sw} stroke-dasharray={m.kind === 'out' ? '3 2' : undefined} />
        {label.text && (
          <g style={{ color: ink }}>
            {label.acc && <svg x={x - 9} y={y - 5} width="7" height="9" viewBox="0 0 12 14"><Acc k={label.acc === 'b' ? 'b' : '#'} /></svg>}
            <text x={label.acc ? x + 1 : x} y={y + 4} text-anchor="middle" font-family="var(--font-mono)" font-size="12" font-weight="500" fill="currentColor">{label.text}</text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div ref={wrap} class="neck" style={{ position: 'relative', width: g.width, height: g.height }}>
      <svg width={g.width} height={g.height} role="img" aria-label="Guitar fretboard">
        <rect x={g.gutter} y={g.wireY[0]} width={g.width - g.gutter - 6} height={g.wireY[15] - g.wireY[0] + 12} fill="var(--wood)" />
        {INLAYS.map((i) => {
          const y = g.noteY(i.fret);
          const mid = (g.stringX[2] + g.stringX[3]) / 2;
          return i.double
            ? <g key={i.fret}><circle cx={(g.stringX[1] + g.stringX[2]) / 2} cy={y} r="4" fill="var(--rule)" /><circle cx={(g.stringX[3] + g.stringX[4]) / 2} cy={y} r="4" fill="var(--rule)" /></g>
            : <circle key={i.fret} cx={mid} cy={y} r="4" fill="var(--rule)" />;
        })}
        {g.wireY.slice(1).map((y, i) => <line key={i} x1={g.gutter} x2={g.width - 6} y1={y} y2={y} stroke="var(--nickel)" stroke-width="2" />)}
        <rect x={g.gutter} y={g.wireY[0] - NUT / 2} width={g.width - g.gutter - 6} height={NUT} fill="var(--bone)" />
        {g.stringX.map((x, si) => (
          <line key={si} x1={x} x2={x} y1={g.wireY[0]} y2={g.wireY[15] + 12} stroke="var(--nickel)" stroke-width={GAUGE[si]} stroke-dasharray={WOUND[si] ? '1 1' : undefined} opacity={WOUND[si] ? 0.85 : 1} />
        ))}
        {[1, 3, 5, 7, 9, 12, 15].map((f) => <text key={f} x={g.gutter - 6} y={g.noteY(f) + 4} text-anchor="end" font-family="var(--font-mono)" font-size="11" fill="var(--ink-3)">{f}</text>)}
        {g.stringX.map((x, si) => <text key={si} x={x} y={10} text-anchor="middle" font-family="var(--font-mono)" font-size="10" fill="var(--ink-3)">{STRING_NAMES[si]}</text>)}
        {(p.extra ?? []).map((e, i) => (
          <circle key={i} cx={g.stringX[e.string]} cy={g.noteY(e.fret)} r={R + 4} fill="none" stroke={e.kind === 'right' ? 'var(--moss)' : 'var(--crimson)'} stroke-width="2" pointer-events="none" />
        ))}
        {p.markers.map(markerEl)}
      </svg>
      <canvas ref={canvas} style={{ position: 'absolute', left: 0, top: 0, width: g.width, height: g.height, pointerEvents: 'none' }} />
      {p.onTap && Array.from({ length: 6 }, (_, s) => Array.from({ length: MAX_FRET + 1 }, (_, f) => (
        <button key={`${s}:${f}`} aria-label={aria(s, f)} onClick={() => p.onTap!(s, f)}
          style={{
            position: 'absolute', background: 'transparent', border: 0, padding: 0,
            left: g.stringX[s] - (g.stringX[1] - g.stringX[0]) / 2,
            width: Math.abs(g.stringX[1] - g.stringX[0]),
            top: f === 0 ? 0 : g.wireY[f - 1], height: f === 0 ? g.wireY[0] : g.rowH(f),
          }} />
      )))}
    </div>
  );
}
export { display, parseNote };
