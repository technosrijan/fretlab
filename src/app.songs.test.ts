// @vitest-environment jsdom
/** Working a song out by ear, screen by screen: a pasted chart, a recording, and what is kept. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { POP, SR, band } from './songs/testBand';

const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }) });
const { initStore, getStore } = await import('./store/persist'); await initStore();
const { audio } = await import('./audio/engine');
const { player } = await import('./songs/player');
const St = await import('./songs/state');
const { Songs } = await import('./modules/songs/SongsScreen');
const { listSaved } = await import('./modules/lab/LabSheets');
const { practising, days } = await import('./state/session');
const { tab } = await import('./app/router');
const { startKeyTint, noteHue } = await import('./ui/palette');
const { exportAll, validateBackup, summarize } = await import('./store/backup');

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const click = async (s: string) => { expect($(s), s).toBeTruthy(); $(s).click(); await wait(); };
const cell = (n: number, h = 0) => document.querySelectorAll<HTMLElement>(`[data-bar="${n}"]`)[h];
const type = async (s: string, v: string) => { const e = $<HTMLInputElement>(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); await wait(); };
let root: HTMLElement, off: () => void;

beforeEach(async () => {
  Object.defineProperty(audio, 'live', { get: () => true, configurable: true }); Object.defineProperty(audio, 'now', { get: () => 1, configurable: true });
  vi.spyOn(audio, 'unlock').mockImplementation(() => {}); vi.spyOn(audio, 'stopAll').mockImplementation(() => {}); vi.spyOn(audio, 'scheduleNotes').mockImplementation(() => undefined as never);
  vi.spyOn(player, 'playLoop').mockImplementation(() => {}); vi.spyOn(player, 'playFrom').mockImplementation(() => {});
  tab.value = 'lab'; St.songView.value = 'list'; off = startKeyTint(); root = document.createElement('div'); document.body.append(root); render(h(Songs, {}), root); await wait();
});
afterEach(async () => { await St.closeSong(null); render(null, root); off(); document.body.innerHTML = ''; await getStore().clear('progressions'); days.value = []; vi.restoreAllMocks(); });

const paste = async (text: string) => { await click('#song-paste'); await type('#paste-text', text); await click('#paste-make'); };

describe('a chart', () => {
  it('is pasted in, and its chords become things to check, not answers', async () => {
    await paste('[Verse]\nAm F C G\n[Chorus]\nF | G/B | Am Am7/G | E7');
    expect(St.songView.value).toBe('song'); expect(practising()).toBe(true);
    expect(cell(1).textContent).toContain('Am'); expect(cell(1).dataset.mark).not.toBe('sure');
    expect($('#song-where').textContent).toContain('Verse');
    await click('#bars-next'); expect($('#song-where').textContent).toContain('Chorus'); expect(document.querySelectorAll('[data-bar="7"]').length).toBe(2);
  });
  it('spells the lowest note the way its chord does', async () => {
    await paste('| F#m7b5 | Am Am7/G | Bbmaj7/D |'); await click('#first-skip-home');
    expect(cell(1).querySelector('small')!.textContent).toBe('F♯'); expect(cell(2, 1).querySelector('small')!.textContent).toBe('/G');
    expect($('#chords-out [aria-pressed="true"]').dataset.chord).toBe('F♯m7♭5'); expect($('#chords-out').textContent).not.toContain('G♭'); const s = [...document.querySelectorAll<HTMLElement>('[aria-label="What to find"] button')]; s[0].click(); await wait(); expect($('#song-work [data-pc="6"]').textContent).toBe('F♯');
  });
  it('finds home, then the bass, then a chord over it, and says nothing until there is a guess', async () => {
    await click('#song-blank');
    expect(document.documentElement.dataset.tint).toBe('ink'); expect($('#song-first')).toBeTruthy();
    await click('#first-home'); expect($<HTMLButtonElement>('#home-set').disabled).toBe(true);
    expect($<HTMLButtonElement>('#home-minor').disabled).toBe(true); await click('.sheet [data-pc="9"]'); expect($('#home-set').textContent).toBe('Pick major or minor'); await click('#home-minor'); await click('#home-set');
    expect(St.song.value!.data.key).toBeTruthy(); expect(document.documentElement.dataset.tint).toBe('day');
    expect(document.documentElement.style.getPropertyValue('--hh')).toBe(String(noteHue(9)));
    expect($('#clues')).toBeNull(); expect($<HTMLButtonElement>('#to-chord').disabled).toBe(true); expect($('#thats-it')).toBeNull();
    await click('#song-work [data-pc="0"]'); await click('#to-chord');
    const inKey = [...document.querySelectorAll('#chords-in [data-chord]')].map((e) => e.getAttribute('data-chord'));
    expect(inKey).toEqual(expect.arrayContaining(['C', 'Am/C', 'F/C'])); expect($('#thats-it')).toBeNull();
    await click('[data-chord="Am/C"]'); expect(audio.scheduleNotes).toHaveBeenCalled(); await click('#thats-it');
    expect(cell(1).dataset.mark).toBe('sure'); expect(cell(2).dataset.on).toBe('true');
    expect(document.body.textContent).not.toMatch(/\b(correct|incorrect|wrong|right answer)\b/i);
  });
  it('points out a chord outside the key and an earlier time through that differs, and leaves both alone', async () => {
    await paste('[Verse]\nC G Am F\n[Verse]\nC G Am Fm');
    await click('#song-home'); await click('.sheet [data-pc="0"]'); await click('#home-major'); await click('#home-set');
    await click('#bars-next'); await click('#song-where'); await click('#bar-copy'); await click('[data-from="1"]'); expect($('#copy-clash').textContent).toContain('Bar 8'); await click('#copy-empty'); cell(8).click(); await wait();
    expect($('#clues').textContent).toContain('Fm is outside C major'); expect($('#clues').textContent).toContain('bar 4, where you have F');
    await click('#not-sure'); expect(cell(8).dataset.mark).toBe('unsure'); expect(cell(8).textContent).toContain('?');
  });
  it('can split a bar, copy a part, clear a bar, get longer, change its name, and go', async () => {
    await paste('Am F C G'); await click('#song-more'); await click('#more-longer'); expect($('#song-where').textContent).toContain('of 12');
    await click('#bars-next'); await click('#song-where'); await click('#bar-copy'); await click('[data-from="1"]'); await click('#copy-empty');
    expect(cell(5).textContent).toContain('Am'); expect(cell(5).dataset.mark).not.toBe('sure');
    await click('#song-where'); await click('#bar-split'); expect(document.querySelectorAll('[data-bar="5"]').length).toBe(2);
    await click('#song-where'); await click('#bar-clear'); expect(cell(5).getAttribute('aria-label')).toContain('empty');
    await click('#song-more'); await click('#more-name'); await type('#name-in', 'Slow one'); await click('#name-ok'); expect($('.sg-name').textContent).toBe('Slow one');
    await click('#song-back'); await wait(60); expect($('#song-rows').textContent).toContain('Slow one');
    await click('#song-rows .rowbtn'); await click('#song-more'); await click('#more-delete'); await click('#delete-yes'); await wait(40);
    expect($('#song-rows')).toBeNull(); expect(await getStore().getAll('progressions')).toEqual([]);
  });
  it('is kept with the progressions, so backups hold it, and stays out of Lab’s own list', async () => {
    await paste('Am F C G'); await click('#song-back'); await wait(60);
    const all = await getStore().getAll('progressions'); expect(all.length).toBe(1); expect(await listSaved()).toEqual([]);
    const b = await exportAll(getStore()), v = validateBackup(JSON.parse(JSON.stringify(b))); expect(v.ok).toBe(true); expect(JSON.stringify(b)).toContain('"song"'); expect(summarize(b)).toBeTruthy();
  });
});

describe('a recording', () => {
  const made = band(12, 120, POP), fake = { sampleRate: SR, duration: made.x.length / SR, length: made.x.length, numberOfChannels: 1, getChannelData: () => made.x };
  const file = () => Object.assign(new File([new Uint8Array(64)], '03 - My_Song.mp3'), { arrayBuffer: async () => new ArrayBuffer(64) });
  const choose = async (sel: string, f: File) => { const i = $<HTMLInputElement>(sel); Object.defineProperty(i, 'files', { value: [f], configurable: true }); i.dispatchEvent(new Event('change', { bubbles: true })); await wait(40); await vi.waitFor(() => expect($('#song-open')?.textContent ?? '').not.toContain('Opening'), 5000); await wait(60); };
  it('is opened, marked by tapping, and its bars fit the band', async () => {
    vi.spyOn(audio, 'decoder').mockReturnValue({ decodeAudioData: async () => fake } as never);
    await choose('#song-file', file());
    expect(St.song.value!.name).toBe('My Song'); expect(St.songView.value).toBe('bars'); expect($<HTMLButtonElement>('#bars-tap').disabled).toBe(true);
    const { songPlaying } = await import('./songs/player'); 
    const at = vi.spyOn(player, 'at').mockReturnValue(0); songPlaying.value = true; await wait();
    const off = [0.05, -0.03, 0.02, -0.04, 0.03];
    for (let i = 0; i < 5; i++) { at.mockReturnValue(made.lead + 2 + i * 2 + off[i]); $('#bars-tap').dispatchEvent(new Event('pointerdown', { bubbles: true })); await wait(); }
    at.mockReturnValue(made.lead + 12); $('#bars-tap').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); await wait(); expect($('#bars-tap').textContent).toContain('6');
    await click('#bars-use'); expect($('#bars-check').textContent).toContain('About 120 beats');
    songPlaying.value = false; await click('#bars-done');
    const g = St.song.value!.data.grid!; const m = g.marks[0], first = m.at - m.bar * m.len;
    expect(Math.abs(first - made.lead)).toBeLessThan(0.03); expect(m.len).toBeCloseTo(2, 1);
    // the clue looks at the recording only once there is a guess, and never calls it wrong
    await click('#first-skip-home'); expect($('#clues')).toBeNull(); await click('#song-work [data-pc="0"]'); await click('#to-chord'); await click('[data-chord="C"]');
    expect($('#clues').textContent).toContain('Loud in this bar');
    // closed and opened again, the recording is still there
    await click('#song-back'); await wait(60); await click('#song-rows .rowbtn'); await wait(120); expect(St.sound.value).toBe('ready'); expect(St.songView.value).toBe('song');
  }, 20_000);
  it('that will not open leaves nothing behind and says why', async () => {
    vi.spyOn(audio, 'decoder').mockReturnValue({ decodeAudioData: async () => { throw new Error('no'); } } as never);
    await choose('#song-file', file()); expect($('#songs-error').textContent).toContain('did not open'); expect(await getStore().getAll('progressions')).toEqual([]);
  }, 20_000);
});
