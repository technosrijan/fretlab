import { signal } from '@preact/signals';
import { audio } from '../../audio/engine';
import { drone } from '../../audio/drone';
import { transport } from '../../audio/transport';
import type { Pattern, Step } from '../../audio/scheduler';
import { settings } from '../../state/settings';
import { type Slot, labBpm, labFamily, labKey, labPattern, labSlots } from '../../state/lab';
import { type Voicing, type Family } from '../../guitar/fretboard';
import { transitionCost } from '../../guitar/voiceLeading';
import { voiceLead } from '../../guitar/voiceLeading';
import { voicingsFor } from '../../guitar/voicings';
import type { Chord } from '../../theory/chords';
import { pc } from '../../theory/pitch';

export const labLoop = signal(true);
export const labClick = signal(true);
export const labDrone = signal(false);
export const labPlayhead = signal(-1);

/** Shells need a 7th; plain triads fall back to triad voicings, then CAGED. */
const FALLBACK: Family[] = ['triad', 'caged', 'drop2'];
function pool(c: Chord, family: Family): Voicing[] {
  for (const f of [family, ...FALLBACK]) { const v = voicingsFor(c, f); if (v.length) return v; }
  return [];
}
const nearest = (all: Voicing[], prev: Voicing | null) => (prev ? all.reduce((a, b) => (transitionCost(prev, b) < transitionCost(prev, a) ? b : a)) : all[0]);

let last: Voicing | null = null;
/** Voicing for a one-off preview: nearest to the previous one played. */
export function previewVoicing(c: Chord, family: Family): Voicing | null {
  const all = pool(c, family);
  if (!all.length) return null;
  return last ? nearest(all, last) : voiceLead([c], { family, startFret: 3 })[0] ?? all[0];
}
export function playChordNow(c: Chord, family: Family = labFamily.value) {
  const v = previewVoicing(c, family);
  if (!v) return null;
  last = v;
  audio.unlock(true);
  audio.playVoicing(v, { tone: settings().value.tone });
  return v;
}

/** One voicing per slot: voice-led globally, then per-slot family overrides placed nearest their neighbour. */
export function voicingsForSlots(slots: Slot[], family: Family): (Voicing | null)[] {
  const base = voiceLead(slots.map((s) => s.chord), { family, startFret: 3 });
  const out: (Voicing | null)[] = [];
  base.forEach((v, i) => {
    const f = slots[i].family;
    const prev = out[i - 1] ?? null;
    if (f && f !== family) { const all = pool(slots[i].chord, f); out.push(all.length ? nearest(all, prev) : v); }
    else if (v) out.push(v);
    else { const all = pool(slots[i].chord, family); out.push(all.length ? nearest(all, prev) : null); }
  });
  return out;
}

export function stepsFor(slots: Slot[], family: Family): Step[] {
  const vs = voicingsForSlots(slots, family);
  return slots.flatMap((s, i) => (vs[i] ? [{ voicing: vs[i]!, beats: s.beats }] : []));
}

export function playProgression() {
  const slots = labSlots.value;
  if (!slots.length) return;
  audio.unlock(true);
  const steps = stepsFor(slots, labFamily.value);
  transport.start({ steps, bpm: labBpm.value, loop: labLoop.value, countIn: labClick.value ? 1 : 0, click: labClick.value, pattern: labPattern.value as Pattern, tone: settings().value.tone });
  labPlayhead.value = -1;
  startPlayheadLoop();
}
export function stopProgression() { transport.stop(); labPlayhead.value = -1; }

let raf = 0;
function startPlayheadLoop() {
  cancelAnimationFrame(raf);
  const tick = () => {
    const q = transport.queue;
    while (q.length && q[0].time <= audio.now) labPlayhead.value = q.shift()!.index;
    if (transport.running) raf = requestAnimationFrame(tick); else labPlayhead.value = -1;
  };
  raf = requestAnimationFrame(tick);
}

export function setDrone(on: boolean) {
  labDrone.value = on;
  if (on) { drone.tone = settings().value.droneTone; drone.levelDb = settings().value.droneDb; drone.start(pc(labKey.value.tonic)); } else drone.stop();
}
export function syncDroneKey() { if (drone.running) drone.setKey(pc(labKey.value.tonic)); }
