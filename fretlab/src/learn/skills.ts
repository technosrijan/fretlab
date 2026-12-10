export const SKILLS = ['degrees', 'qualities', 'bass', 'progressions', 'neck', 'sing'] as const;
export type Skill = (typeof SKILLS)[number];
export const SKILL_LABEL: Record<Skill, string> = {
  degrees: 'Degrees', qualities: 'Qualities', bass: 'Bass', progressions: 'Progressions', neck: 'Neck', sing: 'Sing',
};
const PREFIX: Record<string, Skill> = { degree: 'degrees', quality: 'qualities', bass: 'bass', prog: 'progressions', neck: 'neck', sing: 'sing' };

/** Item ids: degree:♭3, quality:m7b5, bass:4, prog:♭VII, neck:note:C, neck:degree:♭7, neck:shell:m7:S5, sing:degree:5 */
export function skillOf(id: string): Skill {
  const s = PREFIX[id.split(':')[0]];
  if (!s) throw new Error(`unknown item id ${id}`);
  return s;
}
