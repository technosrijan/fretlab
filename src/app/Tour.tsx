import { closeSong } from '../songs/state';
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { persisted } from '../store/persist';
import { earModule } from '../modules/ear/route';
import { haptic } from '../ui/haptics';
import { type Tab, tab } from './router';

/** A short spotlight tour: it moves between tabs, lights up one control at a time and explains it. */
export type TourStep = { tab: Tab; sel: string; title: string; body: string };

export const TOUR: TourStep[] = [
  { tab: 'today', sel: '#today-pick', title: 'One thing to start with', body: 'Today opens on the one thing that needs work most, and says why. Start plays it, then the rest of a short set.' },
  { tab: 'today', sel: '#plan', title: 'If you have time', body: 'The rest of the set, in order. Tap any of them to practise it on its own. Pick how long the set runs underneath.' },
  { tab: 'today', sel: '#open-progress', title: 'How you are doing', body: 'Every skill, what you miss most in it, and the days you have practised.' },
  { tab: 'lab', sel: '.dia', title: 'Lab: play with harmony', body: 'These are the chords of the key. Tap one to hear it, tap it again to add it to your progression.' },
  { tab: 'lab', sel: '#play', title: 'Hear it back', body: 'Play loops your progression. Change the key, the tempo or the feel, and load songs from the menu.' },
  { tab: 'neck', sel: '.neckzone', title: 'Neck: see the fretboard', body: 'Every note keeps its colour wherever it appears. Tap a dot to hear it.' },
  { tab: 'neck', sel: '.zoomctl', title: 'Zoom the neck', body: 'Pinch with two fingers or use these buttons. Tap the percentage to reset.' },
  { tab: 'ear', sel: '#ear-degrees', title: 'Ear: train what you hear', body: 'Six trainers. Only Sing needs the mic, and none of them needs a guitar in your hands. Each levels up as you improve. Degrees is a good place to start.' },
  { tab: 'today', sel: '#open-settings', title: 'Make it yours', body: 'Sound, theme, left-handed neck and backups live here. You can take this tour again from Settings at any time.' },
];

export const tourOpen = signal(false);
let _done: ReturnType<typeof persisted<boolean>> | undefined;
export const tourDone = () => (_done ??= persisted<boolean>('tourDone', false));
export const startTour = () => { void closeSong(null); tourOpen.value = true; };

type Box = { x: number; y: number; w: number; h: number };
const PAD = 8;

export function Tour() {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(180);
  const open = tourOpen.value;
  const step = TOUR[i];

  useEffect(() => { if (open) setI(0); }, [open]);

  // Go to the step's tab, then find and frame its control once that screen has rendered.
  useEffect(() => {
    if (!open) return;
    if (step.tab === 'ear') earModule.value = null;
    tab.value = step.tab;
    setBox(null);
    let raf = 0, tries = 0, alive = true;
    const measure = () => {
      const el = document.querySelector(step.sel);
      if (!el) { if (tries++ < 40 && alive) raf = requestAnimationFrame(measure); return; }
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.top < 70 || r.bottom > vh - 120) el.scrollIntoView({ block: 'center' });
      requestAnimationFrame(() => {
        if (!alive) return;
        const q = el.getBoundingClientRect();
        // keep tall targets (the fretboard) inside the screen
        const top = Math.max(PAD, q.top - PAD), bottom = Math.min(vh - PAD, q.bottom + PAD);
        setBox({ x: q.left - PAD, y: top, w: q.width + PAD * 2, h: Math.max(40, bottom - top) });
      });
    };
    raf = requestAnimationFrame(measure);
    const onResize = () => { cancelAnimationFrame(raf); tries = 0; raf = requestAnimationFrame(measure); };
    window.addEventListener('resize', onResize);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  }, [open, i]);

  useLayoutEffect(() => { if (card.current) setCardH(card.current.offsetHeight); });

  if (!open) return null;

  const finish = () => { tourOpen.value = false; tourDone().value = true; tab.value = 'today'; };
  const go = (d: number) => { haptic(); const n = i + d; if (n >= TOUR.length) finish(); else if (n >= 0) setI(n); };
  const last = i === TOUR.length - 1;

  // Card below the spotlight when there is room, otherwise above it.
  const vh = window.innerHeight, gap = 14;
  let cardTop = vh / 2 - cardH / 2;
  if (box) {
    const below = box.y + box.h + gap;
    cardTop = below + cardH < vh - 12 ? below : Math.max(12, box.y - gap - cardH);
    if (cardTop + cardH > vh - 12) cardTop = vh - 12 - cardH;   // target fills the screen: overlap its bottom
  }

  return (
    <div class="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" onKeyDown={(e) => { if (e.key === 'Escape') finish(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
      {!box && <div class="tour-shade" />}
      {box && <div class="tour-spot" style={`left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`} />}
      <div class="tour-card" ref={card} style={`top:${cardTop}px`} key={i}>
        <div class="row between" style="margin-bottom:var(--s2)">
          <span class="caption" style="margin:0">{i + 1} of {TOUR.length}</span>
          {!last && <button class="tour-skip" id="tour-skip" onClick={finish}>Skip tour</button>}
        </div>
        <h2 class="tour-title" id="tour-title">{step.title}</h2>
        <p class="tour-body">{step.body}</p>
        <div class="tour-dots" aria-hidden="true">{TOUR.map((_, k) => <i class={k === i ? 'on' : k < i ? 'done' : ''} />)}</div>
        <div class="row" style="justify-content:flex-end;gap:var(--s2)">
          {i > 0 && <button class="btn small" id="tour-back" onClick={() => go(-1)}>Back</button>}
          <button class="btn small primary" id="tour-next" onClick={() => go(1)}>{last ? 'Start playing' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
