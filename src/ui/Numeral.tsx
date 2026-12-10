import { Acc, accOf } from './Acc';
import { Sup } from './Sup';

export interface NumeralParts { acc: string; roman: string; upper: boolean; suffix: string; secondaryOf?: string }

/** Roman numeral in Source Serif with proper case, accidentals and superscripts. */
export function Numeral({ n, delta = false }: { n: NumeralParts; delta?: boolean }) {
  const roman = n.roman.startsWith('sub') ? n.roman : n.upper ? n.roman.toUpperCase() : n.roman.toLowerCase();
  let suffix: preact.ComponentChildren = n.suffix;
  if (n.suffix.startsWith('ø')) suffix = <><Acc k="half" /><Sup>{n.suffix.slice(1)}</Sup></>;
  else if (n.suffix.startsWith('°')) suffix = <><Acc k="dim" /><Sup>{n.suffix.slice(1)}</Sup></>;
  else if (n.suffix.startsWith('maj') && delta) suffix = <><Acc k="maj" /><Sup>{n.suffix.slice(3)}</Sup></>;
  else if (n.suffix) suffix = <Sup>{n.suffix}</Sup>;
  return (
    <span class="numeral">
      {accOf(n.acc)}{roman}{suffix}
      {n.secondaryOf ? <>/{n.secondaryOf}</> : null}
    </span>
  );
}
