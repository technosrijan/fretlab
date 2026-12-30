import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import { toast } from '../../app/Toast';
import { audio } from '../../audio/engine';
import { barAt } from '../../songs/bars';
import { type Loud, loudNotes, noteStrengths } from '../../songs/clues';
import { type Guess, barOfChart, barText, chordsOver, copyBars, otherTime, outside, partAt, readChord, setGuess, slide, songKey, splitBar, withBass, withChord } from '../../songs/model';
import { bassSpec, chordSpecs, gridOf, guessCues, rangeOf } from '../../songs/play';
import { type Hear, player, songPlaying } from '../../songs/player';
import { attach, closeSong, openSong, removeSong, song, songHome, songView, sound, update } from '../../songs/state';
import { markPractice } from '../../state/session';
import { settings } from '../../state/settings';
import { type Chord, chord, chordName } from '../../theory/chords';
import type { Key } from '../../theory/keys';
import { numeral } from '../../theory/numerals';
import { display, pc } from '../../theory/pitch';
import { QUALITIES } from '../../theory/qualities';
import { spellPc } from '../../theory/spelling';
import { ChordName, QualitySymbol } from '../../ui/ChordName';
import { Segmented } from '../../ui/Controls';
import { keyLabel } from '../../ui/KeyPicker';
import { Numeral } from '../../ui/Numeral';
import { haptic } from '../../ui/haptics';
import { Icon } from '../../ui/icons';
import { noteColor } from '../../ui/palette';
import { HomeSheet } from './HomeSheet';
import { AUDIO_FILES } from './SongsScreen';
import { Wave } from './Wave';

type Size = 1 | 2 | 4 | 8;
type Open = null | 'home' | 'more' | 'any' | 'copy' | 'name' | 'delete' | 'bar';
/** The lowest note's name, spelled the way its chord spells it: F♯m7♭5 stands on F♯, never on G♭. */
const lowName = (p: number, c: Chord | null, k?: Key) => display(c && pc(c.bass ?? c.root) === p ? c.bass ?? c.root : spellPc(p, k));
const PARTS = ['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Bridge', 'Solo', 'Outro'];
const play = (specs: { midi: number; string?: number }[]) => { audio.unlock(true); if (!audio.live) return; if (!songPlaying.peek() || player.hear === 'song') audio.stopAll('music', 0.05); audio.scheduleNotes(specs, audio.now + 0.02, { tone: 'guitar', dir: specs.length > 1 ? 'down' : 'block', dur: 1.8 }); };

export function SongScreen() {
  const s = song.value!, d = s.data, k = songKey(d), delta = settings().value.delta, st = sound.value;
  const [lo, hi] = useMemo(() => rangeOf(d), [d]);
  const [size, setSize] = useState<Size>(4);
  const [from, setFrom] = useState(lo);
  const [at, setAt] = useState<{ bar: number; half: number }>({ bar: lo, half: 0 });
  const [step, setStep] = useState<'bass' | 'chord'>(barOfChart(d, lo)[0]?.bass === undefined ? 'bass' : 'chord');
  const [hear, setHear] = useState<Hear>('song');
  const [rate, setRate] = useState(1);
  const [lift, setLift] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null), main = useRef<HTMLElement>(null);
  const playing = songPlaying.value, real = st === 'ready' && !!d.grid, g = gridOf(d);
  const n = Math.min(size, hi - from + 1), bars = Array.from({ length: n }, (_, i) => from + i);
  const bar = barOfChart(d, at.bar), cur: Guess = bar[at.half] ?? {}, c = readChord(cur.chord), no = (b: number) => b - lo + 1;

  // what is played along follows every change to the chart at once
  player.cues = guessCues(d, from, n);
  const loop = (o: Partial<{ from: number; size: number; rate: number; lift: boolean; keep: boolean }> = {}) => {
    const a = o.from ?? from, m = Math.min(o.size ?? size, hi - a + 1);
    player.hear = real ? hear : 'guess'; player.cues = guessCues(song.peek()!.data, a, m);
    player.playLoop(barAt(g, a), barAt(g, a + m), { rate: o.rate ?? rate, lift: real && (o.lift ?? lift), keep: o.keep });
  };
  const again = (o: Parameters<typeof loop>[0]) => { if (songPlaying.peek()) loop(o); };
  const toggle = () => { if (playing) player.stop(); else loop(); };
  const go = (a: number, m: Size = size, sel = a, half = 0) => {
    const f = Math.max(lo, Math.min(a, Math.max(lo, hi - m + 1)));
    const b = Math.max(f, Math.min(sel, f + m - 1, hi)); setFrom(f); setSize(m); setAt({ bar: b, half }); if (b !== at.bar) setStep(barOfChart(song.peek()!.data, b)[half]?.bass === undefined ? 'bass' : 'chord'); if (f !== from || m !== size) again({ from: f, size: m });
  };
  const choose = (b: number, half: number) => { const x = barOfChart(song.peek()!.data, b)[half] ?? {}; setAt({ bar: b, half }); setStep(x.bass === undefined ? 'bass' : 'chord'); main.current?.scrollTo?.({ top: 0 }); };
  useEffect(() => () => player.stop(), []);
  useEffect(() => { if (from > hi) go(lo); }, [lo, hi]);

  const put = (x: Guess) => { haptic(); update((q) => setGuess(q, at.bar, at.half, x)); markPractice(Date.now(), true); };
  const setBass = (p: number) => { put(withBass(cur, p, k)); play([bassSpec(p)]); };
  const setChord = (x: Chord) => { put(withChord(x)); play(chordSpecs(x)); };
  const settle = (mark: 'sure' | 'unsure') => {
    put({ ...cur, mark, said: undefined });
    if (at.half + 1 < bar.length) { choose(at.bar, at.half + 1); return; }
    if (at.bar >= hi) { toast('That was the last bar.'); return; }
    const next = at.bar + 1; if (next >= from + n) go(from + size, size, next); choose(next, 0);
  };

  /* clues, only once there is a guess to weigh against them */
  const loud = useMemo<Loud[]>(() => {
    if (!real || !c || !player.mono) return [];
    const a = barAt(g, at.bar), len = barAt(g, at.bar + 1) - a, w = len / bar.length;
    return loudNotes(noteStrengths(player.mono, player.sr, a + at.half * w, a + (at.half + 1) * w), c);
  }, [real, cur.chord, at.bar, at.half, bar.length, d.grid]);
  const strange = loud.filter((x) => !x.inChord).map((x) => display(spellPc(x.pc, k ?? undefined)));
  const other = otherTime(d, at.bar), offer = useMemo(() => {
    if (cur.bass === undefined) return null;
    const own = c && pc(c.bass ?? c.root) === cur.bass ? c.bass ?? c.root : undefined, o = chordsOver(cur.bass, k, own);
    // the bar's own chord is always among those shown
    return c && ![...o.inKey, ...o.other].some((x) => chordName(x) === chordName(c)) ? { ...o, other: [c, ...o.other] } : o;
  }, [cur.bass, cur.chord, d.key]);
  const part = partAt(d, from), wash = songHome() !== null;

  const chip = (x: Chord) => (
    <button key={chordName(x)} class="sg-chord" aria-pressed={!!c && chordName(c) === chordName(x)} style={`background:${noteColor(pc(x.root))}`} data-chord={chordName(x)} onClick={() => setChord(x)}>
      <ChordName chord={x} delta={delta} />{k && <small><Numeral n={numeral(k, x)} delta={delta} /></small>}
    </button>
  );
  const file = async (f: File) => { setBusy(true); const why = await attach(song.peek()!, f); setBusy(false); if (why) { toast(why, 7000); if (sound.peek() !== 'ready') void openSong(song.peek()!); } };

  return (
    <div class="qscreen sg-song">
      <div class={wash ? 'wash topfield sg-top' : 'sg-top'}>
        <div class="row between" style="margin:0;flex-wrap:nowrap">
          <button class="back" id="song-back" onClick={() => void closeSong()}><Icon name="back" /> Songs</button>
          <span class="row" style="margin:0;flex-wrap:nowrap"><button class="btn small" id="song-home" onClick={() => setOpen('home')}>{k ? keyLabel(k) : 'Find home'}</button><button class="iconbtn" id="song-more" aria-label="More for this song" onClick={() => setOpen('more')}><Icon name="settings" size={20} /></button></span>
        </div>
        <h2 class="sg-name">{s.name}</h2>
      </div>

      <main class="screen sg-main" ref={main}>
        <input ref={pick} type="file" accept={AUDIO_FILES} hidden id="song-refile" onChange={(e) => { const i = e.target as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (f) void file(f); }} />
        {st === 'opening' && <p class="hint" role="status">Opening the recording.</p>}
        {(st === 'missing' || st === 'broken') && (
          <div class="notice" role="status" id="song-missing"><span>{st === 'missing' ? 'The recording isn’t on this phone. The chart is all here.' : 'The recording would not open.'}</span><button class="btn small" disabled={busy} onClick={() => pick.current?.click()}>Choose it again</button></div>
        )}
        <div class="row between sg-pass">
          <button class="iconbtn" aria-label="Earlier bars" id="bars-prev" disabled={from <= lo} onClick={() => go(from - size)}><Icon name="back" size={20} /></button>
          <button class="sg-where" id="song-where" onClick={() => setOpen('bar')}><b>{part ?? 'Bars'}</b><span>{n > 1 ? `${no(from)} to ${no(from + n - 1)}` : no(from)} of {hi - lo + 1}</span></button>
          <button class="iconbtn" aria-label="Later bars" id="bars-next" disabled={from + size > hi} onClick={() => go(from + size)}><Icon name="chevron" size={20} /></button>
          <Segmented label="Bars to loop" value={String(size)} options={['1', '2', '4', '8'].map((id) => ({ id, label: id }))} onChange={(v) => go(from, Number(v) as Size, at.bar)} />
        </div>
        {real && <Wave from={barAt(g, from)} to={barAt(g, from + n)} h={40} lines={bars.slice(1).map((b) => barAt(g, b))} />}
        <div class="sg-cells" data-n={n > 4 ? 4 : n} role="group" aria-label="Bars">
          {bars.map((b) => (
            <div key={b} class="sg-bar">
              {barOfChart(d, b).map((x, h) => {
                const y = readChord(x.chord), narrow = barOfChart(d, b).length > 1, low = x.bass !== undefined ? lowName(x.bass, y, k ?? undefined) : null, col = y ? pc(y.root) : x.bass;
                return (
                  <button key={h} class="sg-cell" data-mark={x.mark ?? 'open'} data-on={at.bar === b && at.half === h} data-bar={no(b)} aria-pressed={at.bar === b && at.half === h}
                    aria-label={`Bar ${no(b)}${h ? ', second half' : ''}: ${y ? chordName(y) : low ? `bass ${low}` : 'empty'}${x.mark === 'sure' ? ', settled' : x.mark === 'unsure' ? ', not sure' : ''}`}
                    style={col === undefined ? '' : x.mark === 'sure' ? `background:${noteColor(col)};color:var(--on-field)` : `border-color:${noteColor(col)}`} onClick={() => choose(b, h)}>
                    <b>{y ? <ChordName chord={narrow ? { ...y, bass: undefined } : y} delta={delta} /> : x.said && !low ? x.said : '–'}{x.mark === 'unsure' && '?'}</b><small>{y?.bass ? (narrow ? `/${low}` : '') : low ?? no(b)}</small>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {!k && !skip ? (
          <section class="sg-work" id="song-first">
            <h3 class="then">First, find home</h3>
            <p class="hint" style="margin:0 0 var(--s3)">Loop a few bars and find the note the song rests on. FretLab can then offer the chords that belong to that key, and this screen takes its colour.</p>
            <div class="sg-two"><button class="btn primary" id="first-home" onClick={() => setOpen('home')}>Find home</button><button class="btn" id="first-skip-home" onClick={() => setSkip(true)}>Later</button></div>
          </section>
        ) : (
          <section class="sg-work" id="song-work">
            <div class="row between" style="margin:0"><h3 class="then" style="margin:0">Bar {no(at.bar)}{bar.length > 1 ? (at.half ? ', second half' : ', first half') : ''}</h3>
              <Segmented label="What to find" value={step} options={[{ id: 'bass', label: 'Bass' }, { id: 'chord', label: 'Chord' }]} onChange={setStep} /></div>
            {step === 'bass' ? (
              <>
                <p class="hint" style="margin:var(--s1) 0 0">Which note is lowest? Tap to hear each one over the loop.</p>
                <div class="sg-notes" role="group" aria-label="Lowest note">{Array.from({ length: 12 }, (_, i) => (i + (k ? pc(k.tonic) : 0)) % 12).map((p) => <button key={p} class="sg-note" aria-pressed={cur.bass === p} data-pc={p} style={`background:${noteColor(p)}`} onClick={() => setBass(p)}>{lowName(p, cur.bass === p ? c : null, k ?? undefined)}</button>)}</div>
                <button class="btn big" id="to-chord" disabled={cur.bass === undefined} onClick={() => setStep('chord')}>Now the chord</button>
              </>
            ) : !offer ? <><p class="hint">Find the bass note first. It narrows the chords down to a few.</p><button class="btn small" id="any-chord" onClick={() => setOpen('any')}>Any chord</button></> : (
              <>
                {cur.said && <p class="hint" id="cell-said">Your chart said {cur.said}.</p>}
                {offer.inKey.length > 0 && <><p class="caption sg-cap">In {keyLabel(k!)}, with {lowName(cur.bass!, c, k!)} lowest</p><div class="sg-chords" id="chords-in">{offer.inKey.map(chip)}</div></>}
                <p class="caption sg-cap">{k ? 'Outside the key' : `With ${lowName(cur.bass!, c)} lowest`}</p>
                <div class="sg-chords" id="chords-out">{offer.other.map(chip)}<button class="sg-chord plain" id="any-chord" onClick={() => setOpen('any')}>Any chord</button></div>
                {c && (
                  <div class="sg-clues" id="clues" aria-live="polite">
                    {loud.length > 0 && <p><span class="sg-dots">{loud.map((x) => <i key={x.pc} data-in={x.inChord} style={`--c:${noteColor(x.pc)}`}>{display(spellPc(x.pc, k ?? undefined))}</i>)}</span>{strange.length ? `Loud in this bar. ${strange.join(' and ')} ${strange.length > 1 ? 'aren’t' : 'isn’t'} in ${chordName(c)}, but it could be the tune.` : `Loud in this bar, and all in ${chordName(c)}.`}</p>}
                    {outside(k, c) && <p>{chordName(c)} is outside {keyLabel(k!)}. Songs do that on purpose, so trust your ear.</p>}
                    {other && <p>This part repeats bar {no(other.bar)}, where you have {barText(other.guess)}.</p>}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>

      {(k || skip) && step === 'chord' && c && (
        <div class="sg-verdict"><button class="btn" id="not-sure" onClick={() => settle('unsure')}>Not sure</button><button class="btn primary" id="thats-it" onClick={() => settle('sure')}>That’s it</button></div>
      )}
      <div class="sg-play" role="group" aria-label="Listen">
        <button class="btn primary sg-go" id="song-play" aria-label={playing ? 'Stop' : 'Play the loop'} onClick={toggle}><Icon name={playing ? 'stop' : 'play'} size={22} /></button>
        {real ? <Segmented label="Listen to" value={hear} options={[{ id: 'song', label: 'Song' }, { id: 'both', label: 'Both' }, { id: 'guess', label: 'My guess' }]} onChange={(v) => { setHear(v); player.setHear(v); }} /> : <span class="hint" style="margin:0">Plays your chart at {d.grid ? 'the song’s tempo' : `${d.bpm} beats a minute`}</span>}
        {real && (
          <div class="sg-how"><Segmented label="Speed" value={String(rate)} options={[{ id: '1', label: 'Full' }, { id: '0.75', label: '75%' }, { id: '0.5', label: '50%' }]} onChange={(v) => { setRate(Number(v)); again({ rate: Number(v), keep: true }); }} />
            <button class="btn small" id="lift-bass" aria-pressed={lift} onClick={() => { haptic(); setLift(!lift); again({ lift: !lift, keep: true }); }}>Lift the bass</button></div>
        )}
      </div>

      {open === 'home' && <HomeSheet s={s} onClose={() => setOpen(null)} onPlay={toggle} onPick={(key) => { update((q) => ({ ...q, key })); markPractice(Date.now(), true); }} />}
      {open === 'any' && <AnyChord now={c} bass={cur.bass} onPick={setChord} onClose={() => setOpen(null)} />}
      {open === 'copy' && <CopySheet from={from} n={n} lo={lo} hi={hi} onClose={() => setOpen(null)} />}
      {open === 'bar' && (
        <Sheet onClose={() => setOpen(null)}>
          <h2 class="title" style="margin:0 0 var(--s3)">Bar {no(at.bar)}</h2>
          <p class="caption">A part starts here</p>
          <div class="chips">{PARTS.map((p) => <button key={p} class="chip" aria-pressed={d.parts[at.bar] === p} onClick={() => update((q) => { const parts = { ...q.parts }; if (parts[at.bar] === p) delete parts[at.bar]; else parts[at.bar] = p; return { ...q, parts }; })}>{p}</button>)}</div>
          <ul class="list" style="margin-top:var(--s3)">
            <li><button class="tile" style="width:100%" id="bar-split" onClick={() => { update((q) => splitBar(q, at.bar)); setAt({ bar: at.bar, half: 0 }); setOpen(null); }}>{bar.length > 1 ? 'One chord for the whole bar' : 'The chord changes halfway'}</button></li>
            <li><button class="tile" style="width:100%" id="bar-copy" onClick={() => setOpen('copy')}>These {n} {n === 1 ? 'bar repeats' : 'bars repeat'} an earlier part</button></li>
            <li><button class="tile" style="width:100%" id="bar-clear" onClick={() => { update((q) => setGuess({ ...q, bars: { ...q.bars, [at.bar]: [{}] } }, at.bar, 0, {})); setAt({ bar: at.bar, half: 0 }); setStep('bass'); setOpen(null); }}>Clear this bar</button></li>
          </ul>
        </Sheet>
      )}
      {open === 'more' && (
        <Sheet onClose={() => setOpen(null)}>
          <h2 class="title" style="margin:0 0 var(--s2)">{s.name}</h2>
          <ul class="list">
            <li><button class="tile" style="width:100%" id="more-name" onClick={() => setOpen('name')}>Rename</button></li>
            {st === 'ready' && <li><button class="tile" style="width:100%" id="more-bars" onClick={() => { player.stop(); songView.value = 'bars'; }}>{d.grid ? 'Fix the bar lines' : 'Mark the bars'}</button></li>}
            {!d.file && <li><button class="tile" style="width:100%" id="more-file" disabled={busy} onClick={() => pick.current?.click()}>Add the song’s recording</button></li>}
            {!d.file && <li class="row between"><span>Tempo</span><span class="row" style="margin:0"><button class="btn small" aria-label="Slower" onClick={() => update((q) => ({ ...q, bpm: Math.max(40, q.bpm - 5) }))}><Icon name="minus" size={18} /></button><span class="mono">{d.bpm}</span><button class="btn small" aria-label="Faster" onClick={() => update((q) => ({ ...q, bpm: Math.min(220, q.bpm + 5) }))}><Icon name="plus" size={18} /></button></span></li>}
            {!d.file && <li><button class="tile" style="width:100%" id="more-longer" onClick={() => { update((q) => ({ ...q, count: Math.min(400, q.count + 8) })); setOpen(null); }}>Add 8 bars</button></li>}
            {d.file && <li class="row between"><span>Move every chord</span><span class="row" style="margin:0"><button class="btn small" id="slide-back" onClick={() => update((q) => slide(q, -1))}>A bar earlier</button><button class="btn small" id="slide-on" onClick={() => update((q) => slide(q, 1))}>A bar later</button></span></li>}
            <li><button class="tile" style="width:100%" id="more-delete" onClick={() => setOpen('delete')}>Delete this song</button></li>
          </ul>
        </Sheet>
      )}
      {open === 'name' && <NameSheet now={s.name} onSave={(v) => { update((q) => q, v); setOpen(null); }} onClose={() => setOpen(null)} />}
      {open === 'delete' && (
        <Sheet onClose={() => setOpen(null)}>
          <h2 class="title" style="margin:0 0 var(--s2)">Delete {s.name}?</h2>
          <p class="hint">The chart{d.file ? ' and FretLab’s copy of the recording' : ''} will be gone.{d.file ? ' The file you opened stays where it is.' : ''}</p>
          <div class="sg-two"><button class="btn" onClick={() => setOpen(null)}>Keep it</button><button class="btn crimson" id="delete-yes" onClick={() => void removeSong(s.id)}>Delete</button></div>
        </Sheet>
      )}
    </div>
  );
}

function NameSheet({ now, onSave, onClose }: { now: string; onSave: (v: string) => void; onClose: () => void }) {
  const [v, set] = useState(now), ok = v.trim().slice(0, 60);
  return <Sheet onClose={onClose}><h2 class="title" style="margin:0 0 var(--s3)">Song name</h2><input id="name-in" aria-label="Song name" value={v} style="width:100%" onInput={(e) => set((e.target as HTMLInputElement).value)} onKeyDown={(e) => { if (e.key === 'Enter' && ok) onSave(ok); }} /><button class="btn primary big" id="name-ok" style="margin-top:var(--s4)" disabled={!ok} onClick={() => onSave(ok)}>Save</button></Sheet>;
}

/** Every root and every chord FretLab knows, over any bass. */
function AnyChord({ now, bass, onPick, onClose }: { now: Chord | null; bass?: number; onPick: (c: Chord) => void; onClose: () => void }) {
  const k = songKey(song.value!.data) ?? undefined, delta = settings().value.delta;
  const [root, setRoot] = useState(now ? pc(now.root) : bass ?? 0), [q, setQ] = useState(now?.quality ?? 'maj');
  const make = (r: number, t: string) => { const n = spellPc(r, k); setRoot(r); setQ(t); onPick(chord(n, t, bass !== undefined && bass !== r ? spellPc(bass, k) : undefined)); };
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Any chord</h2>
      <p class="caption">Root</p>
      <div class="sg-notes">{Array.from({ length: 12 }, (_, p) => <button key={p} class="sg-note" aria-pressed={root === p} data-pc={p} style={`background:${noteColor(p)}`} onClick={() => make(p, q)}>{display(spellPc(p, k))}</button>)}</div>
      <p class="caption">Chord</p>
      <div class="chips">{QUALITIES.map((x) => <button key={x.id} class="chip" aria-pressed={q === x.id} data-q={x.id} onClick={() => make(root, x.id)}><QualitySymbol symbol={x.symbol || 'maj'} delta={delta} /></button>)}</div>
      {bass !== undefined && <p class="hint">{lowName(bass, now, k)} stays the lowest note.</p>}
      <button class="btn primary big" id="any-done" style="margin-top:var(--s3)" onClick={onClose}>Done</button>
    </Sheet>
  );
}

/** The same bars as before, somewhere else in the song: copy them, and see where the two times differ. */
function CopySheet({ from, n, lo, hi, onClose }: { from: number; n: number; lo: number; hi: number; onClose: () => void }) {
  const d = song.value!.data, starts: number[] = [];
  for (let b = lo; b + n - 1 <= hi; b += n) if (b + n <= from && Array.from({ length: n }, (_, i) => d.bars[b + i]).some((x) => x?.some((g) => g.chord))) starts.push(b);
  for (const p of Object.keys(d.parts).map(Number)) if (p + n <= from && !starts.includes(p) && d.bars[p]) starts.push(p);
  const take = (b: number, over: boolean) => { update((q) => copyBars(q, b, from, n, over)); onClose(); toast(over ? 'Copied over. Check them by ear.' : 'Copied into the empty bars. Check them by ear.'); };
  const [src, setSrc] = useState<number | null>(null), clash = src !== null && Array.from({ length: n }, (_, i) => i).filter((i) => { const x = d.bars[src + i], y = d.bars[from + i]; return x && y && y.some((g) => g.chord) && barText(x) !== barText(y); });
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s2)">Which bars does this repeat?</h2>
      {!starts.length && <p class="hint">Work out an earlier part first, then it can be copied here.</p>}
      <ul class="list">{starts.sort((a, b) => a - b).map((b) => <li key={b}><button class="tile" style="width:100%" aria-pressed={src === b} data-from={b - lo + 1} onClick={() => setSrc(b)}><span><strong>{partAt(d, b) ?? 'Bars'} {b - lo + 1}{n > 1 ? ` to ${b - lo + n}` : ''}</strong><span class="hint" style="margin:0;display:block">{Array.from({ length: n }, (_, i) => barText(barOfChart(d, b + i))).join('  |  ')}</span></span></button></li>)}</ul>
      {src !== null && (
        <>
          {Array.isArray(clash) && clash.length > 0 && <p id="copy-clash">{clash.map((i) => `Bar ${from + i - lo + 1}: here you have ${barText(d.bars[from + i])}, there ${barText(d.bars[src + i])}.`).join(' ')}</p>}
          <div class="sg-two"><button class="btn primary" id="copy-empty" onClick={() => take(src, false)}>Fill empty bars</button><button class="btn" id="copy-over" onClick={() => take(src, true)}>Replace all</button></div>
        </>
      )}
    </Sheet>
  );
}
