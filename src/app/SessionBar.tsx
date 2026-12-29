import { useEffect, useState } from 'preact/hooks';
import { SKILL_LABEL } from '../learn/skills';
import { blockRemainingMs, endSession, nextBlock, session } from '../state/session';

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Sits above the tab bar while a planned session runs. Never interrupts a question: at zero it only says so. */
export function SessionBar() {
  const s = session.value;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!s || s.away) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [!!s && !s.away]);
  if (!s || s.away) return null;
  const left = blockRemainingMs(s, Math.max(now, s.blockStart));   // the last tick can be older than the block
  const last = s.idx + 1 >= s.blocks.length;
  const b = s.blocks[s.idx];
  return (
    <div class="sessbar" role="status" id="sessbar">
      <div style="flex:1;min-width:0">
        <div class="caption">{SKILL_LABEL[b.skill]} · {s.idx + 1} of {s.blocks.length}</div>
        <div class="mono" style="font-size:13px">{left > 0 ? `${clock(left)} left` : 'Time is up. Finish the question.'}</div>
      </div>
      <button class={`btn small${left <= 0 ? ' primary' : ''}`} id="sess-next" onClick={() => nextBlock()}>{last ? 'Finish' : 'Next block'}</button>
      <button class="btn small" id="sess-end" onClick={() => void endSession()}>End</button>
    </div>
  );
}
