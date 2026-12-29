import type { Analysis } from '../../theory/analyze';

const TAGS: Record<string, string> = {
  diatonic: 'DIATONIC', 'diatonic-color': 'DIATONIC', neapolitan: 'NEAPOLITAN', 'tritone-sub': 'SUBV7', 'passing-dim': 'PASSING °7', 'chromatic-mediant': 'CHROMATIC MEDIANT', outside: 'OUTSIDE',
};
export function statusTag(a: Analysis): string {
  const lab = a.label.split(' ')[0];
  if (a.status === 'secondary') return a.resolves === null ? lab : `${lab} → ${a.resolves ? 'RESOLVES' : "DOESN'T RESOLVE"}`;
  if (a.status === 'borrowed') return `BORROWED · ${(a.source ?? '').toUpperCase()}`;
  if (a.status === 'tritone-sub') return lab.replace(/^sub/i, 'SUB');
  return TAGS[a.status] ?? a.status.toUpperCase();
}
