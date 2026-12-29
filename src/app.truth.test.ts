// @vitest-environment jsdom
/** Behaviour that only shows in the running app: sounds load at launch, rounds never stick, the mic is asked for in the right order. */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }) });
const { initStore } = await import('./store/persist'); await initStore();
const { audio } = await import('./audio/engine');
const { GUITAR_NOTES } = await import('./audio/instruments');
const { healReplay } = await import('./audio/heal');
const { bankStatus, preloadTones, whenReady } = await import('./audio/banks');
const { ALL } = await import('./modules/ear/qualities/data');
const { midisFor } = await import('./modules/ear/qualities/logic');
const { qdata, patchQ } = await import('./modules/ear/qualities/store');
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const tapClosest = (target: Element) => { const e = new Event('touchend'); Object.defineProperty(e, 'target', { value: target }); return e; };

afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('recordings', () => {
  it('launch asks for all the guitar recordings before any tap, and says so while they load', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (u: string) => { asked.push(u); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }); });
    const buf = { sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array([0, 1, 0]) };
    vi.stubGlobal('AudioContext', class {}); vi.stubGlobal('OfflineAudioContext', class { decodeAudioData() { return Promise.resolve(buf); } });
    expect(audio.ready('guitar')).toBe(false);
    preloadTones(() => ['guitar']);
    expect(bankStatus('guitar').state).toBe('loading');
    expect(asked.filter((u) => u.includes('/guitar/')).length).toBe(GUITAR_NOTES.length);
    expect(await whenReady('guitar')).toBe(true);
    expect(bankStatus('guitar')).toEqual({ state: 'ready', pct: 100 });
    vi.unstubAllGlobals();
    Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }) });
  });
  it('the app does call it at launch', async () => {
    const main = (await import('./main.tsx?raw')).default as string;
    expect(main).toMatch(/preloadTones\(/);
  });
});

describe('Qualities', () => {
  const mount = async () => {
    const { QualitiesScreen } = await import('./modules/ear/qualities/QualitiesScreen');
    const played: number[][] = [];
    Object.defineProperty(audio, 'live', { get: () => true, configurable: true });
    vi.spyOn(audio, 'unlock').mockImplementation(() => {}); vi.spyOn(audio, 'stopAll').mockImplementation(() => {});
    vi.spyOn(audio, 'ready').mockReturnValue(true);
    vi.spyOn(audio, 'play').mockImplementation((m) => { played.push(m); return { onset: 0, total: 0.1 }; });
    const root = document.createElement('div'); document.body.append(root); render(h(QualitiesScreen, { onBack() {} }), root); await wait(40);
    return { root, played, done: () => render(null, root) };
  };
  const answered = () => document.querySelectorAll('.dots i.ok, .dots i.bad').length;

  it('a sheet opened right after a correct answer does not strand the round', async () => {
    const m = await mount();
    $('#q-start').click(); await wait(40);
    // work out which chord was played, and tap that one
    const heard = m.played.at(-1)!, shape = (x: number[]) => x.map((n) => n - x[0]).join();
    const id = ALL.find((x) => shape(midisFor(x, 48)) === shape(heard))!;
    $(`.qtile[data-id="${id}"]`).click(); await wait(30);
    expect($('#q-feedback').textContent).toMatch(/^Correct/);
    const n = answered();
    $('#q-stats').click(); await wait(2000); $('.scrim').click(); await wait(1000);
    expect($('#q-feedback').textContent).toMatch(/^Listen/);
    expect(answered()).toBe(n);
    m.done();
  }, 15000);

  it('the tap that brings sound back plays the question again, unless it was on a button', async () => {
    const m = await mount();
    $('#q-replay').click(); await wait(40);
    const q = m.played.at(-1)!, n = m.played.length;
    healReplay.current!(tapClosest($('.qtile'))); expect(m.played.length).toBe(n);
    healReplay.current!(tapClosest($('.qstage'))); expect(m.played.length).toBe(n + 1); expect(m.played.at(-1)).toEqual(q);
    m.done(); await wait(30); expect(healReplay.current).toBeNull();
  });

  it('comes back to the custom stack you built', async () => {
    patchQ((d) => ({ ...d, custom: ['dim7', 'm7b5'], last: { ...d.last, mode: 'practice', stack: 'custom' } }));
    const m = await mount();
    expect(qdata().value.last.stack).toBe('custom');
    expect([...document.querySelectorAll('.qtile')].map((x) => x.getAttribute('data-id')).sort()).toEqual(['dim7', 'm7b5']);
    m.done();
  });
});

describe('microphone', () => {
  const setup = (gum: () => Promise<unknown>) => {
    const session = { type: 'playback' }; const seen: string[] = [];
    Object.assign(navigator, { audioSession: session });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => { seen.push(session.type); return gum(); } } });
    vi.spyOn(audio, 'unlock').mockImplementation(() => { seen.push(`unlock:${session.type}`); });
    Object.defineProperty(audio, 'live', { get: () => true, configurable: true });
    const node = { connect() {}, disconnect() {} };
    audio.ctx = { createMediaStreamSource: () => node, createAnalyser: () => node, sampleRate: 48000 } as unknown as AudioContext;
    return { session, seen };
  };
  it('switches the phone to recording before it asks for the mic, and back when done', async () => {
    const { mic } = await import('./modules/sing/mic');
    const stopped = vi.fn();
    const { session, seen } = setup(() => Promise.resolve({ getTracks: () => [{ stop: stopped }] }));
    expect(await mic.start()).toBe('live');
    expect(seen).toEqual(['unlock:play-and-record', 'play-and-record']);
    mic.stop(); expect(session.type).toBe('playback'); expect(stopped).toHaveBeenCalled();
  });
  it('goes back to normal playback when the mic is refused', async () => {
    const { mic } = await import('./modules/sing/mic');
    const { session } = setup(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })));
    expect(await mic.start()).toBe('denied'); expect(session.type).toBe('playback');
  });
  it('lets go of the mic if you leave while the phone is still asking', async () => {
    const { mic } = await import('./modules/sing/mic');
    const stopped = vi.fn(); let give!: (v: unknown) => void;
    const { session } = setup(() => new Promise((r) => { give = r; }));
    const p = mic.start(); mic.stop(); give({ getTracks: () => [{ stop: stopped }] });
    expect(await p).toBe('idle'); expect(stopped).toHaveBeenCalled(); expect(session.type).toBe('playback');
  });
});
