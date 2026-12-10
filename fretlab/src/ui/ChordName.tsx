import type { ComponentChildren } from 'preact';
import { type Chord } from '../theory/chords';
import { type Note } from '../theory/pitch';
import { qualityOf } from '../theory/qualities';
import { Acc, accOf } from './Acc';
import { Sup } from './Sup';

/** Render a symbol fragment, swapping ♭ ♯ ° ø Δ for inline SVG glyphs. */
export function glyphs(text: string, delta = false): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let buf = '';
  const flush = () => { if (buf) { out.push(buf); buf = ''; } };
  const src = delta ? text.replace(/maj/g, 'Δ') : text;
  for (const ch of src) {
    if (ch === '♭') { flush(); out.push(<Acc k="b" />); }
    else if (ch === '♯') { flush(); out.push(<Acc k="#" />); }
    else if (ch === '°') { flush(); out.push(<Acc k="dim" />); }
    else if (ch === 'ø') { flush(); out.push(<Acc k="half" />); }
    else if (ch === 'Δ') { flush(); out.push(<Acc k="maj" />); }
    else buf += ch;
  }
  flush();
  return out;
}

export function QualitySymbol({ symbol, delta = false }: { symbol: string; delta?: boolean }) {
  if (!symbol) return null;
  // a leading "m" (not "maj") is body text; the rest is superscript
  if (symbol.startsWith('m') && !symbol.startsWith('maj')) return <>m{symbol.length > 1 && <Sup>{glyphs(symbol.slice(1), delta)}</Sup>}</>;
  if (symbol.startsWith('°') || symbol.startsWith('ø')) return <>{glyphs(symbol[0])}{symbol.length > 1 && <Sup>{glyphs(symbol.slice(1), delta)}</Sup>}</>;
  if (symbol === '+') return <>+</>;
  return <Sup>{glyphs(symbol, delta)}</Sup>;
}

export function NoteName({ n }: { n: Note }) {
  return <>{n.letter}{accOf(['bb', 'b', '', '#', '##'][n.acc + 2])}</>;
}

/** Chord name in Source Serif: root, accidental glyph, superscripted quality, optional /bass. */
export function ChordName({ chord, delta = false }: { chord: Chord; delta?: boolean }) {
  const q = qualityOf(chord.quality);
  return (
    <span class="chordname" style="font-family:var(--font-serif);font-weight:600">
      <NoteName n={chord.root} /><QualitySymbol symbol={q.symbol} delta={delta} />
      {chord.bass && (chord.bass.letter !== chord.root.letter || chord.bass.acc !== chord.root.acc) ? <>/<NoteName n={chord.bass} /></> : null}
    </span>
  );
}
