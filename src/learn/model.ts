import type { Store } from '../store/db';
import { type Item, type Standing, applyOutcome, mastery, newItem, standing, weight } from './items';
import { SKILLS, type Skill, skillOf } from './skills';

/** One shared model: every question in every module reports here. */
export class LearningModel {
  items = new Map<string, Item>();
  keyExposure: Record<string, number> = {};
  private dirty = new Set<string>();
  private lastReported = new Map<Skill, string>();
  onChange: () => void = () => {};
  onReport: (id: string, ok: boolean) => void = () => {};

  get(id: string): Item {
    let it = this.items.get(id);
    if (!it) { it = newItem(id); this.items.set(id, it); }
    return it;
  }
  report(id: string, ok: boolean, credit: 1 | 0.5 = 1, now = Date.now()) {
    const next = applyOutcome(this.get(id), ok, credit, now);
    this.items.set(id, next);
    this.dirty.add(id);
    this.lastReported.set(skillOf(id), id);
    this.onChange();
    this.onReport(id, ok);
    return next;
  }
  /** Weighted draw over candidate item ids. `rand` is injectable for tests. */
  pick(candidates: string[], opts: { previous?: string; rand?: () => number; now?: number } = {}): string {
    const now = opts.now ?? Date.now();
    const rand = opts.rand ?? Math.random;
    const ws = candidates.map((id) => weight(this.get(id), now, id === opts.previous));
    let r = rand() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < candidates.length; i++) { r -= ws[i]; if (r <= 0) return candidates[i]; }
    return candidates[candidates.length - 1];
  }
  masteryOf(skill: Skill, unlockedIds?: string[]): number {
    const pool = unlockedIds ? unlockedIds.map((id) => this.get(id)) : [...this.items.values()].filter((i) => i.skill === skill);
    return mastery(pool);
  }
  /** True once any item of the skill has been answered; unseen skills show a dash rather than a made-up percentage. */
  practised(skill: Skill): boolean { for (const i of this.items.values()) if (i.skill === skill && i.n > 0) return true; return false; }
  standing(skill: Skill): Standing { return standing([...this.items.values()].filter((i) => i.skill === skill)); }
  /** The item missed most in a skill, once it has been asked three times. */
  weakSpot(skill: Skill): Item | undefined { return this.weakest(skill, 99).find((i) => i.n >= 3); }
  allMastery(): Record<Skill, number> {
    return Object.fromEntries(SKILLS.map((s) => [s, this.masteryOf(s)])) as Record<Skill, number>;
  }
  weakest(skill: Skill | undefined, n: number, ids?: string[]): Item[] {
    const pool = ids ? ids.map((id) => this.get(id)) : [...this.items.values()].filter((i) => !skill || i.skill === skill);
    return pool.filter((i) => i.n > 0).sort((a, b) => a.ewma - b.ewma).slice(0, n);
  }
  exposeKey(k: string) { this.keyExposure[k] = (this.keyExposure[k] ?? 0) + 1; this.dirty.add('__keys'); }
  /** Key weighted toward the least-practised so all 12 get covered. */
  pickKey(keys: string[], rand: () => number = Math.random): string {
    const max = Math.max(0, ...keys.map((k) => this.keyExposure[k] ?? 0));
    const ws = keys.map((k) => 1 + (max - (this.keyExposure[k] ?? 0)));
    let r = rand() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < keys.length; i++) { r -= ws[i]; if (r <= 0) return keys[i]; }
    return keys[keys.length - 1];
  }

  async load(store: Store) {
    for (const it of (await store.getAll('items')) as Item[]) this.items.set(it.id, it);
    const ke = (await store.get('kv', 'keyExposure')) as Record<string, number> | undefined;
    if (ke) this.keyExposure = ke;
  }
  /** Set while a backup is being put back, so nothing from this session lands on top of it. */
  sealed = false;
  async save(store: Store) {
    if (this.sealed) return;
    const ids = [...this.dirty]; this.dirty.clear();
    for (const id of ids) {
      if (id === '__keys') await store.put('kv', this.keyExposure, 'keyExposure');
      else { const it = this.items.get(id); if (it) await store.put('items', it); }
    }
  }
}
export const model = new LearningModel();
