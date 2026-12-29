// @vitest-environment jsdom
/** Practice that counts: free practice and sets, a set that survives iOS closing the app, fair passing, and what Today says. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ComponentType, h, render } from 'preact';

const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }) });
const { initStore, readKv, getStore } = await import('./store/persist'); await initStore();
const { audio } = await import('./audio/engine');
const { model } = await import('./learn/model');
const S = await import('./state/session');
const { settings } = await import('./state/settings');
const { earModule } = await import('./modules/ear/route');
const { levelOf, setLevel } = await import('./modules/neck/state');
const { clears } = await import('./modules/ear/functional/Shell');
const { pickBass } = await import('./modules/ear/functional/BassScreen');
const { pickProg } = await import('./modules/ear/functional/ProgressionsScreen');
const { tokenDegree, BASS_LEVELS } = await import('./modules/ear/functional/bass');
const { PROG_LEVELS } = await import('./modules/ear/functional/progressions');
const { keyFromName } = await import('./modules/ear/functional/degrees');
const { SETTLED } = await import('./learn/items');
S.wireSession();
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const T0 = new Date(2026, 11, 29, 12, 0, 0).getTime();
let root: HTMLElement;
const show = async (C: ComponentType<never>, props = {}) => { root = document.createElement('div'); document.body.append(root); render(h(C as ComponentType<object>, props), root); await wait(); };

beforeEach(() => {
  Object.defineProperty(audio, 'live', { get: () => true, configurable: true });
  vi.spyOn(audio, 'unlock').mockImplementation(() => {}); vi.spyOn(audio, 'stopAll').mockImplementation(() => {});
  vi.spyOn(audio, 'ready').mockReturnValue(true);
});
afterEach(() => {
  if (root) render(null, root); document.body.innerHTML = ''; vi.restoreAllMocks(); vi.useRealTimers();
  model.items.clear(); S.days.value = []; S.session.value = null; S.finished.value = null; earModule.value = null; S.pausePractice();
});

describe('time', () => {
  it('practice on its own counts, and only the active part of it', () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    earModule.value = 'bass';
    S.markPractice();
    for (let i = 0; i < 12; i++) { vi.setSystemTime(T0 + (i + 1) * 15_000); model.report('bass:4', true); }
    expect(S.days.value).toEqual([{ date: '2026-12-29', minutes: 3, sessions: 0 }]);
    vi.setSystemTime(T0 + 9 * 3600_000); model.report('bass:4', true);
    expect(S.days.value[0].minutes).toBe(3);
  });
  it('looking around without answering is not practice', () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    earModule.value = 'bass';
    for (let i = 0; i < 20; i++) { vi.setSystemTime(T0 + i * 20_000); S.markPractice(); }
    earModule.value = null; S.markPractice();
    expect(S.days.value.reduce((a, d) => a + d.minutes, 0)).toBeLessThan(7);
  });
  it('a set is counted once, not twice', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    S.startSession([{ skill: 'bass', minutes: 5 }]);
    S.markPractice();
    for (let i = 0; i < 8; i++) { vi.setSystemTime(T0 + (i + 1) * 30_000); model.report('bass:1', i % 2 === 0); }
    await S.endSession(T0 + 8 * 30_000);
    expect(S.days.value).toEqual([{ date: '2026-12-29', minutes: 4, sessions: 1 }]);
    expect(S.finished.value).toMatchObject({ n: 8, c: 4 }); expect(S.finished.value!.minutes).toBeCloseTo(4, 5);
  });
});

describe('a set survives iOS closing the app', () => {
  it('stops its clock while away, waits on Today, and carries on where it was', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    S.startSession([{ skill: 'bass', minutes: 5 }, { skill: 'neck', minutes: 4 }]);
    vi.setSystemTime(T0 + 60_000); model.report('bass:1', true);
    S.pausePractice(T0 + 120_000);
    S.session.value = null; earModule.value = null;                 // iOS throws the page away
    const later = T0 + 3 * 3600_000; vi.setSystemTime(later);
    await S.restoreSession(later);
    expect(S.session.value).toMatchObject({ idx: 0, away: true, used: 120_000 });
    expect(S.blockRemainingMs(S.session.value!, later)).toBe(180_000);
    const { TodayScreen } = await import('./modules/today/TodayScreen'); await show(TodayScreen as never);
    expect($('#today-pick').textContent).toMatch(/1 of 2, 3 min left/);
    $('#carry-on').click();
    expect(earModule.value).toBe('bass'); expect(S.session.value!.away).toBe(false);
    expect(S.blockRemainingMs(S.session.value!, later + 60_000)).toBe(120_000);
    expect(S.session.value!.blocks[0]).toMatchObject({ n: 1, c: 1 });
  });
  it('the clock of a new block never shows more than the block', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    const { SessionBar } = await import('./app/SessionBar'); await show(SessionBar as never);
    vi.setSystemTime(T0 + 90_000); S.startSession([{ skill: 'bass', minutes: 11 }]); await wait();
    expect($('#sessbar').textContent).toContain('11:00 left');
  });
  it('yesterday\'s set is closed instead', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date'] });
    S.startSession([{ skill: 'bass', minutes: 5 }]); model.report('bass:1', true); S.pausePractice();
    S.session.value = null; vi.setSystemTime(T0 + 24 * 3600_000);
    const before = (await getStore().getAll('sessions')).length;
    await S.restoreSession(); expect(S.session.value).toBeNull(); expect(readKv('activeSession', 1)).toBeNull();
    expect((await getStore().getAll('sessions')).length).toBe(before + 1);
  });
});

describe('weak spots come back', () => {
  it('Bass asks more for the bass notes you miss', () => {
    for (let i = 0; i < 12; i++) { for (const d of ['1', '4', '5', '6', '2', '3']) model.report(`bass:${d}`, d !== '3'); }
    const pool = BASS_LEVELS[2].pool; let n = 0; const N = 3000;
    for (let i = 0; i < N; i++) if (tokenDegree(pickBass(pool)) === '3') n++;
    expect(n / N).toBeGreaterThan(1.6 / 6);
  });
  it('Bass knows what every chord puts in the bass', () => {
    expect(Object.fromEntries(BASS_LEVELS.flatMap((l) => l.pool).map((t) => [t, tokenDegree(t)]))).toEqual({
      I: '1', IV: '4', V: '5', vi: '6', ii: '2', iii: '3', Imaj7: '1', ii7: '2', iii7: '3', IVmaj7: '4', V7: '5', vi7: '6', bVII: '♭7', bVI: '♭6', 'I/3': '3', 'V/7': '4', 'IV/3': '6',
    });
  });
  it('Progressions brings back borrowed chords and secondary dominants under the id they were reported with', () => {
    const k = keyFromName('C', 'major');
    for (const lv of [7, 8]) {
      model.items.clear();
      const pool = PROG_LEVELS[lv - 1].extras, missed = pool[0], ids: string[] = [];
      const spy = vi.spyOn(model, 'pick').mockImplementation((c) => { ids.push(...c); return c[0]; });
      expect(pickProg(k)(pool)).toBe(missed); spy.mockRestore();
      for (const id of ids) for (let i = 0; i < 10; i++) model.report(id, id !== ids[0]);
      let n = 0; for (let i = 0; i < 3000; i++) if (pickProg(k)(pool) === missed) n++;
      expect(n / 3000, `level ${lv}`).toBeGreaterThan(1.6 / 3);
    }
  });
});

describe('rounds', () => {
  const mount = async (id: 'bass' | 'progressions' | 'degrees') => {
    const played: number[] = [];
    vi.spyOn(audio, 'scheduleNotes').mockImplementation((n) => { played.push(Math.min(...n.map((x) => x.midi))); return { onset: 0, total: 0.1, tone: 'guitar' }; });
    const mod = id === 'bass' ? (await import('./modules/ear/functional/BassScreen')).BassScreen : id === 'degrees' ? (await import('./modules/ear/functional/DegreesScreen')).DegreesScreen : (await import('./modules/ear/functional/ProgressionsScreen')).ProgressionsScreen;
    await show(mod as never, { onBack() {} });
    return played;
  };
  it('a line with one chord wrong still counts for the others', () => {
    expect(clears(32, 40)).toBe(true); expect(clears(31, 40)).toBe(false); expect(clears(8, 10)).toBe(true); expect(clears(9, 10, 0.9)).toBe(true); expect(clears(8, 10, 0.9)).toBe(false);
  });
  /** Answer a Bass question from the model's own reports: fill every slot, `wrong` of them badly. */
  const answerBass = async (wrong: number) => {
    const seen: { id: string; ok: boolean }[] = [];
    const sp = vi.spyOn(model, 'report').mockImplementation(((id: string, ok: boolean) => { seen.push({ id, ok }); }) as never);
    void wrong; while ($('#f-submit')?.hasAttribute('disabled')) { document.querySelectorAll<HTMLElement>('.padkey')[0].click(); await wait(2); }
    $('#f-submit').click(); await wait(5); sp.mockRestore(); return seen;
  };
  it('the summary counts bass notes, and a pass is judged on them', async () => {
    await mount('bass'); settings().value = { ...settings().value, autoAdvance: false };
    $('#f-start').click(); await wait();
    let c = 0, n = 0;
    for (let i = 0; i < 10; i++) { const r = await answerBass(0); c += r.filter((x) => x.ok).length; n += r.length; $('#f-next').click(); await wait(5); }
    expect(n).toBe(30); expect($('#f-summary').textContent).toBe(`${c}/30`);
    expect(levelOf('ear:bass').unlocked).toBe(clears(c, n) ? 2 : 1);
    $('.sheetx').click(); await wait(); expect($('.sheet')).toBeNull(); expect($('#f-start')).not.toBeNull();
  });
  it('"New key every question" really does change the key', async () => {
    const names = async (on: boolean) => {
      settings().value = { ...settings().value, newKeyEveryQuestion: on, autoAdvance: false };
      const keys = vi.spyOn(model, 'exposeKey').mockImplementation(() => {});
      await mount('bass'); $('#f-start').click(); await wait();
      for (let i = 0; i < 4; i++) { await answerBass(0); $('#f-next').click(); await wait(5); }
      const n = keys.mock.calls.length; render(null, root); document.body.innerHTML = ''; keys.mockRestore(); return n;
    };
    expect(await names(false)).toBe(1); expect(await names(true)).toBe(5);
    settings().value = { ...settings().value, newKeyEveryQuestion: false };
  });
  it('the ten-question check opens levels and never closes one', async () => {
    setLevel('ear:degrees', { current: 1, unlocked: 2 });
    settings().value = { ...settings().value, autoAdvance: false };
    await mount('degrees'); $('#f-check').click(); await wait();
    for (let i = 0; i < 10; i++) {
      const pads = document.querySelectorAll<HTMLElement>('.padkey'); pads[0].click(); await wait(3); if (!$('#f-next')) { document.querySelectorAll<HTMLElement>('.padkey')[1].click(); await wait(3); }
      $('#f-next').click(); await wait(5);
    }
    const start = Number($('#f-summary').textContent), lv = levelOf('ear:degrees');
    expect(start).toBeGreaterThanOrEqual(1); expect(lv.current).toBe(start); expect(lv.unlocked).toBe(Math.max(2, start));
    setLevel('ear:degrees', { current: 1, unlocked: 1 });
  });
});

describe('Today', () => {
  it('opens on the weakest skill, with a reason taken from real answers', async () => {
    for (const s of ['degree:1', 'quality:maj7', 'neck:note:C', 'think:5', 'prog:I', 'bass:1']) for (let i = 0; i < 6; i++) model.report(s, true);
    for (const ok of [true, false, false, true, false]) { model.report('quality:min7', ok); }
    for (let i = 0; i < 8; i++) model.report('quality:min7', false);
    const { TodayScreen } = await import('./modules/today/TodayScreen'); await show(TodayScreen as never);
    expect($('.pickname').textContent).toBe('Qualities');
    expect($('#today-why').textContent).toBe('Your weakest chord sound is Min7, right twice in 13 so far.');
    expect($('#plan').textContent).not.toMatch(/Qualities/);
    $('#start-session').click(); expect(earModule.value).toBe('qualities');
  });
  it('shows a percentage only once there are enough answers', async () => {
    for (let i = 0; i < SETTLED - 1; i++) model.report('degree:1', true);
    const { ProgressScreen } = await import('./modules/today/ProgressScreen'); await show(ProgressScreen as never, { onBack() {} });
    expect($('#mastery').textContent).not.toMatch(/%/); expect($('#mastery').textContent).toMatch(/9 answers/);
    render(null, root); model.report('degree:1', true); await show(ProgressScreen as never, { onBack() {} });
    expect($('#mastery').textContent).toMatch(/9\d%/);
  });
  it('says when a new version is waiting, and only then', async () => {
    const { updateReady } = await import('./app/update'); const { TodayScreen } = await import('./modules/today/TodayScreen');
    await show(TodayScreen as never); expect($('#update-note')).toBeNull();
    const go = vi.fn(); updateReady.value = go; await wait(); $('#update-note button').click(); expect(go).toHaveBeenCalled(); updateReady.value = null;
  });
});

describe('the day\'s home note', () => {
  it('names Today and Ear, and the first question of an exercise is in that key', async () => {
    const { home, homeName, day, weekday } = await import('./learn/home'); const { pc } = await import('./theory/pitch');
    const { TodayScreen } = await import('./modules/today/TodayScreen'); await show(TodayScreen as never);
    expect($('.fieldtitle').textContent).toBe(`${weekday(day.value)} in ${homeName(home())}`);
    render(null, root); earModule.value = null;
    const { EarScreen } = await import('./modules/ear/EarScreen'); await show(EarScreen as never);
    expect($('.fieldtitle').textContent).toBe(`Ear, in ${homeName(home())}`); expect(root.querySelectorAll('.hear').length).toBe(6);
    render(null, root);
    const notes: number[][] = []; vi.spyOn(audio, 'scheduleNotes').mockImplementation((n) => { notes.push(n.map((x) => x.midi)); return { onset: 0, total: 0.1, tone: 'guitar' }; });
    const { DegreesScreen } = await import('./modules/ear/functional/DegreesScreen'); await show(DegreesScreen as never, { onBack() {} });
    $('.tone-disc').dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(notes.length).toBe(1); notes.length = 0;
    $('#f-start').click(); await wait(60);
    expect(Math.min(...notes[3]) % 12).toBe(pc(home().tonic));          // the cadence comes to rest on the day's note
  });
  it('fills a note\'s column only after ten answers, wherever they were given', async () => {
    const { ProgressScreen, noteStanding } = await import('./modules/today/ProgressScreen');
    for (let i = 0; i < 5; i++) { model.report('degree:4', true); model.report('bass:4', true); }
    expect(noteStanding('4').n).toBeGreaterThanOrEqual(10);
    await show(ProgressScreen as never, { onBack() {} });
    expect([...root.querySelectorAll('#known button')][3].textContent).toMatch(/^\d+%4$/); expect([...root.querySelectorAll('#known button')][6].textContent).toBe('7');
  });
});

describe('In your head, on screen', () => {
  it('stays shut until the note sounds, plays what it says, then times out as a miss', async () => {
    let now = 0; Object.defineProperty(audio, 'now', { get: () => now, configurable: true });
    const notes: { m: number[]; at: number }[] = [];
    vi.spyOn(audio, 'scheduleNotes').mockImplementation((n, at) => { notes.push({ m: n.map((x) => x.midi), at }); return { onset: 0, total: 0.1, tone: 'guitar' }; });
    settings().value = { ...settings().value, autoAdvance: false };
    const { ThinkScreen } = await import('./modules/ear/functional/ThinkScreen'); await show(ThinkScreen as never, { onBack() {} });
    $('#f-start').click(); await wait(90);
    const [home, probe] = notes.slice(-2);
    expect(notes.length).toBe(6);                                     // four cadence chords, home, then the note
    expect(probe.at - home.at).toBeGreaterThan(3); expect(home.m[0] % 12).toBe(notes[3].m[0] % 12);
    now = home.at + 2; await wait(90);
    expect($('.think').dataset.stage).toBe('think'); expect($('[data-id=lower]').hasAttribute('disabled')).toBe(true);
    now = probe.at + 0.5; await wait(90); expect($('[data-id=lower]').hasAttribute('disabled')).toBe(false);
    const degree = $('.thinkbig').textContent!, target = home.m[0] + ({ 1: 12, 3: 4, 5: 7 } as Record<string, number>)[degree];
    const right = probe.m[0] < target ? 'lower' : probe.m[0] > target ? 'higher' : 'same';
    $(`[data-id=${right}]`).click(); await wait(90);
    expect($(`[data-id=${right}]`).classList.contains('ok')).toBe(true); expect($('.minineck')).not.toBeNull(); expect($('#f-hero').textContent).toMatch(/Correct/);
    expect(model.get(`think:${degree}`)).toMatchObject({ n: 1, c: 1 });
    now += 5; $('#f-next').click(); await wait(20); now += 30; await wait(150);
    expect($('#f-hero').textContent).toMatch(/Time ran out/);
    expect(document.querySelectorAll('.dots .ok').length).toBe(1); expect(document.querySelectorAll('.dots .bad').length).toBe(1);
    delete (audio as unknown as Record<string, unknown>).now;
  });
});
