import { SKILLS, type Skill } from './skills';

export type Minutes = 10 | 15 | 25 | 40;
export interface PlanInput {
  minutes: Minutes;
  mastery: Record<Skill, number>;
  micAllowed: boolean;
  bassLevel: number;
  dayIndex: number;           // days since epoch, for alternating Bass / Progressions
  unlocked?: Skill[];
}
export interface Block { skill: Skill; minutes: number }

/** Degrees 20%, Neck 24%, Qualities 20%, Bass-or-Progressions 24%, Sing 12% (to Degrees until the mic is allowed). */
export function planSession(p: PlanInput): Block[] {
  const useBass = p.bassLevel < 4 || p.dayIndex % 2 === 0;
  const third: Skill = useBass ? 'bass' : 'progressions';
  const shares: [Skill, number][] = [
    ['degrees', 0.2 + (p.micAllowed ? 0 : 0.12)], ['neck', 0.24], ['qualities', 0.2], [third, 0.24],
  ];
  if (p.micAllowed) shares.push(['sing', 0.12]);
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
  return blocks;
}
