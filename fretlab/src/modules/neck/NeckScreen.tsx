import { useEffect, useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import { Header } from '../../app/Header';
import { Icon } from '../../ui/icons';
import { model } from '../../learn/model';
import { DRILL_IDS, DRILL_NAME, DROP2_UNLOCK, type DrillId, advances } from './drills';
import { DrillRun } from './DrillRun';
import { Explore } from './Explore';
import { levelOf, neckLaunch, setLevel } from './state';
import { Segmented } from '../../ui/Controls';

const size = () => {
  const w = Math.max(320, Math.min(480, window.innerWidth));
  return { width: w, viewportH: Math.max(380, window.innerHeight - 330) };
};

export function NeckScreen() {
  const [mode, setMode] = useState<'explore' | { drill: DrillId; level: number } | 'picker'>('explore');
  const [summary, setSummary] = useState<null | { drill: DrillId; correct: number; total: number; up: boolean }>(null);
  const [sz, setSz] = useState(size);
  useEffect(() => { const f = () => setSz(size()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);

  useEffect(() => { const l = neckLaunch.value; if (l) { neckLaunch.value = null; setMode({ drill: l.drill, level: l.level }); } });

  const unlockedDrill = (d: DrillId) => d !== 'drop2' || levelOf(DROP2_UNLOCK.drill).unlocked >= DROP2_UNLOCK.level;

  if (typeof mode === 'object') {
    const { drill, level } = mode;
    return (
      <div style="flex:1;min-height:0;display:flex;flex-direction:column">
        <div style="padding:var(--s4) var(--margin) 0"><button class="back" onClick={() => setMode('explore')}><Icon name="back" /> Neck</button></div>
        <DrillRun key={`${drill}${level}`} drill={drill} level={level} width={sz.width} viewportH={sz.viewportH}
          onDone={(r) => {
            const lv = levelOf(drill);
            const up = advances(r.correct, r.total) && level === lv.unlocked && lv.unlocked < 3;
            if (up) setLevel(drill, { current: level + 1, unlocked: level + 1 });
            setSummary({ drill, correct: r.correct, total: r.total, up });
            setMode('explore');
          }} />
      </div>
    );
  }
  return (
    <>
      <div class="row between" style="padding-right:var(--margin)">
        <Header title="Neck" />
        <button class="btn small" aria-label="Drills" id="open-drills" onClick={() => setMode('picker')}><Icon name="settings" size={20} /> Drills</button>
      </div>
      {summary && (
        <div class="ident" role="status" style="border-top:0;border-bottom:var(--hair) solid var(--rule)">
          <span>{DRILL_NAME[summary.drill]}: {summary.correct} of {summary.total} correct.{summary.up ? ` Level ${levelOf(summary.drill).unlocked} unlocked.` : ''}</span>
          <button class="btn small" onClick={() => setSummary(null)}>Dismiss</button>
        </div>
      )}
      <Explore width={sz.width} viewportH={sz.viewportH} />
      {mode === 'picker' && (
        <Sheet onClose={() => setMode('explore')}>
          <h2 class="title" style="margin:0 0 var(--s4)">Drills</h2>
          <ul class="list">
            {DRILL_IDS.map((d) => {
              const lv = levelOf(d);
              const open = unlockedDrill(d);
              const weak = model.weakest('neck', 1, undefined)?.[0];
              void weak;
              return (
                <li key={d}>
                  <div class="row between">
                    <div><strong>{DRILL_NAME[d]}</strong><div class="hint">{open ? `Level ${lv.current} of 3` : 'Unlocks after Shell builder level 3'}</div></div>
                    {open ? (
                      <div class="row">
                        <Segmented label="Level" value={String(lv.current) as '1' | '2' | '3'} options={[1, 2, 3].filter((n) => n <= lv.unlocked).map((n) => ({ id: String(n) as '1', label: String(n) }))} onChange={(v) => setLevel(d, { ...lv, current: Number(v) })} />
                        <button class="btn small primary" id={`drill-${d}`} onClick={() => setMode({ drill: d, level: lv.current })}>Start</button>
                      </div>
                    ) : <Icon name="lock" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
    </>
  );
}
