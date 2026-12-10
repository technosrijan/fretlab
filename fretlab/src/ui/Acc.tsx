import type { JSX } from 'preact';

export type AccKind = 'b' | '#' | 'n' | 'dim' | 'half' | 'maj' | 'bb' | '##';

/** Inline SVG accidentals so they look identical in every face. */
const glyph = (k: AccKind): JSX.Element => {
  const s = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'square' as const };
  switch (k) {
    case 'b':
      return <g {...s}><path d="M3 0V13" /><path d="M3 8.5C8 5.5 11 8 8.5 11.5L3 13" /></g>;
    case '#':
      return <g {...s}><path d="M4 1V14M9 0V13M1 5.5L12 3.5M1 10.5L12 8.5" /></g>;
    case 'n':
      return <g {...s}><path d="M3 0V9.5L9 8M9 4V14" /><path d="M3 5.5L9 4M3 9.5L9 8" /></g>;
    case 'dim':
      return <circle cx="6" cy="6" r="3.8" fill="none" stroke="currentColor" stroke-width="1.6" />;
    case 'half':
      return <g {...s}><circle cx="6" cy="7" r="4" /><path d="M2 12L10 2" /></g>;
    case 'maj':
      return <path d="M6 1.5L11 12H1Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter" />;
    case 'bb':
      return <g {...s}><path d="M2 0V13M8 0V13" /><path d="M2 8.5C5 6 6.5 9 4.5 11L2 13M8 8.5C11 6 12 9 10 11L8 13" /></g>;
    case '##':
      return <g {...s}><path d="M2 2L10 12M10 2L2 12" /></g>;
  }
};

export function Acc({ k }: { k: AccKind }) {
  const label = { b: 'flat', '#': 'sharp', n: 'natural', dim: 'diminished', half: 'half-diminished', maj: 'major', bb: 'double flat', '##': 'double sharp' }[k];
  return (
    <svg class="acc" viewBox="0 0 12 14" role="img" aria-label={label}>
      <title>{label}</title>
      {glyph(k)}
    </svg>
  );
}

/** Convert an accidental string ('b', '#', 'bb', '##', '') to a glyph. */
export function accOf(text: string) {
  if (text === 'b') return <Acc k="b" />;
  if (text === '#') return <Acc k="#" />;
  if (text === 'bb') return <Acc k="bb" />;
  if (text === '##') return <Acc k="##" />;
  if (text === 'n') return <Acc k="n" />;
  return null;
}
