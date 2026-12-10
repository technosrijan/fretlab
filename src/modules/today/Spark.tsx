import { sparkPoints } from '../../learn/progress';
export function Spark({ values, w = 72, h = 22 }: { values: number[]; w?: number; h?: number }) {
  const pts = sparkPoints(values, w, h);
  if (!pts) return <span style={`width:${w}px;height:${h}px;display:inline-block`} aria-hidden="true" />;
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style="overflow:visible"><polyline points={pts} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter" /></svg>;
}
