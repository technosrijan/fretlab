import { BY } from '../modules/ear/qualities/data';
import type { Item } from './items';
import type { LearningModel } from './model';
import type { Skill } from './skills';

/** Why a skill comes first when nothing has been answered in it yet. */
const FIRST: Record<Skill, string> = {
  degrees: 'Start here: knowing how each note pulls toward home is what the rest leans on.',
  think: 'You have not tried this one. It trains hearing a note before you play it.',
  bass: 'You have not tried this one. The bass note is the quickest way into a chord.',
  progressions: 'You have not tried this one. It is where songs start to sound familiar.',
  qualities: 'You have not tried this one. It is how you tell a maj7 from a 7 by sound.',
  neck: 'You have not tried this one. It puts the sounds you know under your fingers.',
  sing: 'You have not tried this one. Singing a note proves you can hear it.',
};
const STEP: Record<string, string> = { maj7: 'maj7', m7: 'm7', '7': '7', m7b5: 'm7♭5', dim7: '°7', '6': '6' };

/** What an item is, in the player's words: "bass note is the 4". Null when it has no short name. */
export function weakName(id: string): string | null {
  const [kind, a, b] = id.split(':');
  switch (kind) {
    case 'degree': return `degree is the ${a}`;
    case 'bass': return `bass note is the ${a}`;
    case 'prog': return `chord is ${a}`;
    case 'quality': return `chord sound is ${BY[a]?.name ?? a}`;
    case 'think': return a === 'line' ? null : /^[IiVv]/.test(a) ? `chord to imagine is ${a.replace('b', '♭')}` : `note to imagine is the ${a}`;
    case 'sing': return a === 'chordtone' ? `chord tone to sing is the ${b}` : a === 'degree' ? `degree to sing is the ${b}` : null;
    case 'neck': return a === 'note' ? `note to find is ${b.replace('b', '♭').replace('#', '♯')}` : a === 'degree' ? `degree on the neck is the ${b}` : a === 'shell' ? `shell shape is ${STEP[b] ?? b}` : null;
  }
  return null;
}
const times = (c: number) => (c === 0 ? 'never right' : c === 1 ? 'right once' : c === 2 ? 'right twice' : `right ${c} times`);
/** "right 4 times in 9": words between the numbers, since the item is often a number itself. */
export const sofar = (it: Pick<Item, 'n' | 'c'>) => `${times(it.c)} in ${it.n}`;

/** One sentence on why this skill, from answers that were really given. */
export function reasonFor(model: LearningModel, skill: Skill): string {
  if (!model.practised(skill)) return FIRST[skill];
  const it = model.weakSpot(skill);
  const name = it && weakName(it.id);
  if (it && name) return `Your weakest ${name}, ${sofar(it)} so far.`;
  const { n } = model.standing(skill);
  return `You have only just started this one: ${n} ${n === 1 ? 'answer' : 'answers'} so far.`;
}
