import { persisted } from '../../../store/persist';
import { type QData, defaultQData } from './logic';

let sig: ReturnType<typeof persisted<QData>> | null = null;
/** Qualities progress, merged over defaults so older saves gain new fields. */
export const qdata = () => {
  if (!sig) {
    sig = persisted<QData>('qualities', defaultQData());
    const d = defaultQData(), s = sig.value as Partial<QData>;
    sig.value = { ...d, ...s, hi: { ...d.hi, ...(s.hi ?? {}) }, last: { ...d.last, ...(s.last ?? {}) }, settings: { ...d.settings, ...(s.settings ?? {}) } };
  }
  return sig;
};
export const patchQ = (f: (d: QData) => QData) => { qdata().value = f(qdata().value); };
