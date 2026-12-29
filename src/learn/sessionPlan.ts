import { SKILLS, type Skill } from './skills';

export type Minutes = 10 | 15 | 25 | 40;
export interface PlanInput {
  minutes: Minutes;
  mastery: Record<Skill, number>;
  micAllowed: boolean;
  dayIndex: number;           // days since epoch, for alternating Bass / Progressions and Sing / In your head
  unlocked?: Skill[];
  tried?: (s: Skill) => boolean;   // has it been answered at all
}
export interface Block { skill: Skill; minutes: number }

/** Degrees 20%, Neck 24%, Qualities 20%, Bass or Progressions 24%, In your head 12% (every other day Sing, once the mic is allowed). */
export function planSession(p: PlanInput): Block[] {
  const even = p.dayIndex % 2 === 0;
  const third: Skill = even ? 'bass' : 'progressions';
  const inner: Skill = p.micAllowed && !even ? 'sing' : 'think';
  const shares: [Skill, number][] = [
    ['degrees', 0.2], ['neck', 0.24], ['qualities', 0.2], [third, 0.24], [inner, 0.12],
  ];
  let blocks: Block[] = shares.map(([skill, s]) => ({ skill, minutes: Math.max(1, Math.round(p.minutes * s)) }));
  // fix rounding so the total is exact
  let diff = p.minutes - blocks.reduce((a, b) => a + b.minutes, 0);
  for (let i = 0; diff !== 0 && i < 20; i++) { const b = blocks[i % blocks.length]; const d = Math.sign(diff); if (b.minutes + d >= 1) { b.minutes += d; diff -= d; } }
  // adaptation: the weakest unlocked skill gets +5 min, taken from the strongest block
  const unlocked = blocks.filter((b) => (p.unlocked ?? [...SKILLS]).includes(b.skill));
  const weakest = [...unlocked].sort((a, b) => p.mastery[a.skill] - p.mastery[b.skill])[0];
  // donors: strongest first, each keeps at least 2 minutes; the weakest gets whatever was freed (up to 5)
  const spread = Math.max(...unlocked.map((b) => p.mastery[b.skill])) - (weakest ? p.mastery[weakest.skill] : 0);
  let need = spread < 0.05 ? 0 : 5; // nothing to rebalance when every skill is equally strong (a new player)
  for (const d of [...blocks].sort((a, b) => p.mastery[b.skill] - p.mastery[a.skill])) {
    if (!weakest || d === weakest || need === 0) continue;
    const give = Math.min(need, Math.max(0, d.minutes - 2));
    d.minutes -= give; weakest.minutes += give; need -= give;
  }
  blocks = blocks.filter((b) => b.minutes > 0);
  // the set opens with the one thing to practise today
  const first = openWith(blocks.map((b) => b.skill), p.mastery, p.tried);
  return [...blocks.filter((b) => b.skill === first), ...blocks.filter((b) => b.skill !== first)];
}

/** The skill to open with: the weakest one tried so far. Something new only comes first once the rest is in decent shape. */
export function openWith(skills: Skill[], mastery: Record<Skill, number>, tried: (s: Skill) => boolean = () => true): Skill {
  const score = (s: Skill) => (tried(s) ? mastery[s] : 0.6);
  if (!skills.some(tried)) return skills[0];
  return [...skills].sort((a, b) => score(a) - score(b))[0];
}
