import { type NoteSpec, type PlayOpts, audio } from './engine';
import { Scheduler, type SchedulerHost, type TransportInput } from './scheduler';
import { transportRunning } from './state';

const host: SchedulerHost = {
  now: () => audio.now,
  notes: (notes: NoteSpec[], t: number, o: PlayOpts) => { if (audio.live) audio.scheduleNotes(notes, Math.max(t, audio.now), o); },
  click: (t, accent) => audio.click(t, accent),
};

/** The app-wide progression transport (Lab, Today drills). */
export const transport = new Scheduler(host);
const baseStart = transport.start.bind(transport);
const baseStop = transport.stop.bind(transport);
transport.start = (input: TransportInput, at?: number) => {
  audio.unlock(false);
  if (!audio.live) return;
  baseStart(input, at);
  transportRunning.value = transport.running;
};
transport.stop = () => {
  const was = transport.running;
  baseStop();
  transportRunning.value = false;
  if (was && audio.live) audio.stopAll('music', 0.08);
};
transport.onEnd = () => { transportRunning.value = false; };
audio.teardownHooks.push(() => { baseStop(); transportRunning.value = false; });
