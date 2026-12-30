import { useMemo, useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import { keyText, likelyKeys, newSong } from '../../songs/model';
import { readChart } from '../../songs/paste';
import { saveNow, song, songView, update } from '../../songs/state';
import { keyLabel } from '../../ui/KeyPicker';

export function PasteSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(''), [name, setName] = useState(''), [k, setK] = useState<string | null>(null);
  const c = useMemo(() => readChart(text), [text]), keys = useMemo(() => likelyKeys(c.chords), [c]);
  const make = () => {
    song.value = newSong(name.trim() || 'Untitled', { key: k, count: c.bars.length, parts: Object.fromEntries(Object.entries(c.parts).filter(([b]) => Number(b) < c.bars.length)), bars: Object.fromEntries(c.bars.map((b, i) => [i, b] as const).filter(([, b]) => b.some((g) => Object.keys(g).length))) });
    update((d) => d); void saveNow().catch(() => {}); songView.value = 'song'; onClose();
  };
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s2)">Paste a chart</h2>
      <p class="hint" style="margin:0 0 var(--s3)">Chords with or without the words. Lyrics are left out. Each chord counts as one bar unless you use bar lines, like | Am G | F |.</p>
      <input aria-label="Song name" placeholder="Song name" value={name} style="width:100%" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
      <textarea class="sg-paste" id="paste-text" aria-label="Chart" placeholder={'[Verse]\nAm  F  C  G'} value={text} onInput={(e) => { setText((e.target as HTMLTextAreaElement).value); setK(null); }} autocapitalize="off" autocorrect="off" spellcheck={false} />
      {text.trim() && <p id="paste-read" style="margin:var(--s3) 0">{c.bars.length ? `${c.bars.length} ${c.bars.length === 1 ? 'bar' : 'bars'} read.` : 'No chord lines found yet.'}{c.unread.length ? ` These need a look: ${[...new Set(c.unread)].slice(0, 6).join(', ')}.` : ''}</p>}
      {keys.length > 0 && (
        <>
          <p class="caption">Which key? This is only a guess from the chords</p>
          <div class="chips">{keys.map((x) => <button key={keyText(x)} class="chip" aria-pressed={k === keyText(x)} onClick={() => setK(k === keyText(x) ? null : keyText(x))}>{keyLabel(x)}</button>)}</div>
        </>
      )}
      <button class="btn primary big" id="paste-make" style="margin-top:var(--s4)" disabled={!c.bars.length} onClick={make}>Make the chart</button>
    </Sheet>
  );
}
