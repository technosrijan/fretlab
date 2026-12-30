# Decisions

- 2026-12-10 · App lives in `fretlab/` inside the chordlab repo · The session can only push to technosrijan/chordlab; the spec asks for a separate fretlab repo. Moving it later is a `git subtree split`.
- 2026-12-10 · ChordLab samples copied unchanged to `fretlab/public/samples/` · Spec rule.
- 2026-12-10 · Analyzer rule 4 follows its rule text ("root a semitone above the next chord's root"), so the example is `G♭7 → F` (subV7/IV), not `D♭7 → F` · `D♭7 → F` has no semitone resolution; `D♭7 → C` is the plain subV7 (label `subV7`, no target).
- 2026-12-10 · Rule 6 example `C → C♯°7 → Dm7` is caught by rule 2 as `vii°7/ii` (first match wins), so the passing-dim test uses `Am → B♭°7 → Bm7♭5` · Spec's own ordering.
- 2026-12-10 · Rule 7 example `E major in C` is caught by rule 2 as `V/vi` · Same reason; rule 7 is still reachable (30 chord/key combinations in a brute-force sweep).
- 2026-12-10 · A major triad on the tonic in a minor key skips rule 2 so the Picardy third reaches rule 5 · Otherwise `C` in C minor reads as `V/iv`, contradicting the spec's Picardy note.
- 2026-12-10 · identify() allows an omitted 5th only for qualities that contain a 7th · Otherwise F–A–D with bass F ranks `F6(no5)` above `Dm/F`, contradicting the spec's fix ranking.
- 2026-12-10 · Fix ranking: notes changed, motion, keeps root letter, stacked-thirds diatonic chord, triad over 4-note, sus last · Spec gives the first three; the rest make `G7 → Gmaj7` beat `G6` and `Dm/F` beat `Am7/G`.
- 2026-12-10 · A raised 7th in a minor key drops its accidental (vii°7, not ♯vii°7) and carries the "harmonic minor" source tag · Spec numeral rule.
- 2026-12-10 · Unspellable chords (a triple accidental) analyze as `outside` and are never diatonic instead of throwing · A key sweep found roots like E𝄫 + ♯9.
- 2026-12-10 · Guitar samples 39 (E♭2) and 42 (G♭2) downloaded from gleitz/midi-js-soundfonts `FluidR3_GM/acoustic_guitar_nylon-mp3/{Eb2,Gb2}.mp3` · Spec's preferred source; same 128 kbps encoding as the existing grid. Credit to be added to Settings › About (CC BY 3.0).
- 2026-12-10 · `stopAll(scope, fade)` replaces ChordLab's `stopAll(fade)`; `play()` calls `stopAll('music', 0.05)` · So the drone survives a new chord.
- 2026-12-10 · Engine teardown runs registered hooks (drone, transport, metronome stop themselves) · A rebuilt context orphans their nodes, and the spec says to stop them when the page is hidden.
- 2026-12-10 · Drone pluck peak is 0.8 before the −12 dB bus gain · Measured in headless Chromium: drone RMS ≈ chord peak RMS at 1.6, so halved. Needs an ear check on a real iPhone.
- 2026-12-10 · Count-in clicks always sound; `click` only controls the clicks during the progression · A silent count-in would be a bare gap.

## M4 Lab
- Key picker stays the 6-column grid used by Neck (not the SVG circle of fifths); the Keep numerals / Keep chords choice is added above it when the progression is non-empty. Circle can replace the grid later without touching callers.
- Preset numerals use `*n` (n bars on one slot, beats = 4n) and `xn` (n repeated bars). The 12-bar blues expands to twelve 4-beat slots, within the 16-slot cap. Editor beats stepper is 1–8; longer slots only come from presets.
- Shell voicings need a 7th. Plain triads in a shell-family progression fall back to triad, then CAGED, then drop-2 voicings, so Pop, Doo-wop and Canon play. Same helper feeds Neck's "Lab progression" chord.
- Chord editor's "inversion" is the slash-bass field (any pitch class), which is how inversions are written in the chord model.
- Keep numerals across a mode change (major to minor) re-derives each chord from its numeral in the new key; within a mode it respells the same pitch shift relative to the new key.

## M5 Qualities
- ChordLab chord ids are kept as-is for storage and the learning model (`quality:min7`, `quality:m7b5`), not remapped to the theory catalog ids. `chordlabId` on the catalog maps them for Guitar voicings and Show on neck.
- The replay button's ring changes ink (rule, then signal while sounding, then the answer's family ink); the thin envelope-following waveform ring from the restyle map is deferred to M9 polish.
- Qualities settings (zen, auto-advance, arpeggio, guitar voicings) live in the `qualities` kv record; haptics and volume are the shared global settings.
- "Show on neck" passes the chord through `neckAdhoc`, which Neck's chord select offers as its own entry; it does not overwrite the Lab progression.
- Timer pause conditions: sheet open, page hidden, audio sick. Closing the settings sheet restarts a timer that Zen had stopped.

## M6 Ear: Degrees, Bass, Progressions
- One generic `FunctionalEar` shell runs all three modules (key-establishing cadence, 10-question rounds, 8/10 unlock, Replay / Cadence / Slower / Bass only / Loop). Each module supplies a `Spec` (generator, playback, answer component).
- The cadence uses triad voicings: shells need a 7th, and I, IV and the closing I are triads. Bass and Progressions playback use shells with the triad/CAGED fallback from M4.
- Bass level 6 "V/7" is a V7 with its flat seventh in the bass (G7/F in C, answer 4); "IV/3" is F/A (answer 6). Slash-bass notes are added as a low note below the voicing, since guitar voicings carry no bass override.
- Chord playback in these modules goes through a small `SeqPlayer` (looping, lookahead-scheduled, with a tick queue for the playhead) instead of the Lab transport, because slash chords need an extra low note the `Voicing` type cannot hold.
- Degrees: `walkHome` takes the shorter way home for diatonic degrees (so 5 resolves 5→6→7→1; ties go down) and steps chromatic degrees to the neighbour named in the degree descriptions (♭2→1, ♭3→2, ♯4→5, ♭6→5, ♭7→6) first. Registers are clamped to MIDI 40–88.
- After a correct Bass or Progressions answer the progression plays once with the playhead, then auto-advances 1.2 s later (if enabled); the spec's loop-until-next on results is available through the Loop toggle only before answering.
- New setting `earDrone` (off): drone under the cadence.

## M7 Sing

- YIN runs on the main thread (frame 2048, window 1024, threshold 0.12, gate -45 dBFS). If a frame costs more than 4 ms on an iPhone 12, move it to an AudioWorklet.
- Match tolerance 35 cents, hold 0.4 s, gap forgiveness 80 ms; median-5 smoother with octave fold.
- Frames are ignored while the prompt note is sounding. The Bass exercise uses a relaxed music threshold plus an RMS margin to cope with speaker bleed. Not verified on a real phone.
- The mic is opened with echo cancellation, noise suppression and AGC off, analyser only, and stops after 60 s idle or when the page is hidden.
- `window.__sing` exposes the capture and mic for headless checks.
- Verified headlessly with a fake-mic wav (196 Hz reads G, +0 cents). Real singing and iPhone behaviour still need a device check.

## M8 Today, settings, first run

- The learning model was never persisted before this milestone. Boot now loads items and key exposure, saves dirty items 1.5 s after a change and on `visibilitychange`.
- Session runner: a global `session` signal and a bar above the tab bar. Blocks open the matching module (Neck opens one drill, chosen from the weakest neck item, else rotated by day). The timer never interrupts a question; at zero the bar only says so. A session with no answered questions is not recorded.
- Planner change: the "weakest skill gets +5 minutes" rule is skipped when mastery spread is under 5 points, otherwise a new player's first plan drained Neck to 2 minutes for no reason.
- Unseen skills show a dash instead of the model's neutral 50%.
- Streak: consecutive local days with any recorded session, counting through yesterday so the streak is not shown as broken before today's practice.
- A snapshot of mastery is written once per day (at boot if there is data, and at session end) to feed the sparklines.
- Storage persistence is requested after the first recorded session. Sing joins the plan only after the mic explainer was accepted and Degrees level 3 is unlocked.
- First-run sheet is gated by kv `firstRun`. Reset clears all stores and settings.

## M9 Polish

- Initial JS is 79 KB gzipped, under the 90 KB budget, so tab roots stay eager and nothing is lazy-loaded. Precache is about 1.7 MB, under 3 MB.
- Offline verified in headless Chromium: after the service worker took control, an offline reload and tab switching worked with no console errors.
- `npm run shots` is a CommonJS script because it relies on a globally installed Playwright. Output goes to `shots/` (git-ignored).
- Deferred: replay-ring waveform in Qualities, circle-of-fifths key picker, a global audio bar. The existing key picker and per-screen controls cover the same needs.
- Separate repository and Vercel deploy were not done: this session can only push to `technosrijan/chordlab`, so the app lives in `fretlab/`.

## M10 Redesign: sound you can see

- Every pitch class has its own hue on the circle of fifths (C gold, G amber … F♯ blue … F green), all at one OKLCH lightness and chroma per theme. `--h` follows the current key's tonic and tints the app; Neck follows its own key, other tabs follow Lab's.
- Fonts: Bricolage Grotesque (display, chord names) and the system font. Source Serif 4 and IBM Plex Mono removed.
- design-lint now allows gradients, glow, blur and shadows (light comes from sound); text-shadow, emoji and exclamation marks are still banned.
- The engine reports each scheduled note (`audio.onNote`) so one full-screen canvas can bloom it in its colour: at the tap point for taps, spread by pitch for playback. This is the only audio change.
- Fretboard zoom 60–240 %, remembered (kv `neckZoom`). Pinch, ctrl+wheel or the − / % / + control. Zooming in keeps all six strings on screen and stretches frets and dots; zooming out shrinks the whole board. Fret rows can drop below 44 pt when zoomed out, by the user's choice.
- Preact dropped numeric width/height from a style object on re-render, so Neck's root and canvas styles are strings.
- iOS standalone launched with a translucent status bar reports the window about one status bar (≈59 pt) short. In standalone portrait the app is sized from `screen` when the shortfall is ≤ 80 pt (`--app-h`, `--app-gap`); bottom-anchored fixed elements extend by `--app-gap`. Not yet confirmed on a device.
- Launch images for eleven iPhone sizes (`public/splash`), excluded from the precache because iOS reads them once at Add to Home Screen.

## Repository layout

- 2026-12-10 · Repository renamed `chordlab` → `fretlab`. FretLab moved from `fretlab/` to the root of `main`; the old ChordLab app lives unchanged on `legacy/chordlab-v3`.
- 2026-12-10 · Hosting is GitHub Pages only (Vercel project removed). One Pages site per repo, so a workflow builds FretLab with base `/fretlab/` and copies ChordLab into `/legacy/`. FretLab's service worker skips `/legacy/` navigations; ChordLab registers its own worker with the narrower `/fretlab/legacy/` scope.
- 2026-12-10 · Pages cannot set headers, so `vercel.json`'s no-cache rule for `sw.js` is gone. Browsers fetch service-worker updates past the HTTP cache by default, and Pages caches for 10 minutes at most.
- The old Pages URL `technosrijan.github.io/chordlab/` stops working after the rename: GitHub redirects repository URLs, not Pages sites.

## 1.0.0 production pass (2026-12-10)

- iOS stand-alone: an in-page launch screen (icon on the app background) paints before any script, so a cold start is never blank even if iOS skips the launch image. Launch images are opaque full-colour PNGs.
- Guided tour (`src/app/Tour.tsx`): nine spotlight steps across the tabs, offered from the welcome sheet; Settings › Help › Take the tour replays it. kv `tourDone`.
- One volume: every slider writes `settings.vol`, and one effect drives the engine. The slider is in loudness steps over 30 dB (0 mutes). Instrument trims (`TONES[].gain`) were measured with a phone-speaker weighting so guitar, piano, keys and pad chords match within about 1 dB; +9 dB make-up after the glue compressor and a limiter (−3 dB) after the volume.
- Lab's working progression, key, tempo, pattern and voicing family persist (kv `labWork`); iOS often ends a Home Screen app in the background.
- Sheets, scrim and toast sit above the floating tab bar. Neck has room above the nut for string names and open-string dots. Many simultaneous blooms share their brightness instead of adding up to white.
- The audio debug page (`#debug`) is a lazy chunk, out of the main bundle.
- CI uses the Node 24 releases of the GitHub Actions. Known: build-time dev dependencies report moderate advisories; nothing that ships to users does.

## 1.1.0 · Sound you can trust, and ChordLab retired (2026-12-29)
- Recordings load at launch (`audio/banks.ts`), guitar first, with retries. Before this nothing outside Qualities loaded them, so every tab played the Keys synth. Ear rounds wait up to 8 s for the guitar, then go on with Keys.
- `playable(chord, family)` is the only way chords reach the speaker. It keeps the family's grips that sound every tone that names the chord, and otherwise uses `rooted` grips. A plain 5th may be left out of a four-note chord, an 11th chord leaves out its 3rd, a 13th chord may leave out its 9th.
- Ear exercises always use `rooted` grips on the two low strings: the lowest note is the bass the answer names, slash chords included. The cadence is root position throughout.
- A drop-2 or drop-3 inversion is named by the note in the bass, not by the close-position chord it was built from.
- The shell drills build m7♭5 and °7 with their ♭5, since without it they are the same notes as m7 and m6. The m7 to m7♭5 morph adds the ♭5. Any reachable ♭5 above the root is accepted.
- Bass, Inversions: the answer shows chord over bass degree (I/3, V7/4, IV/6).
- The mic switches the audio session to play-and-record before `getUserMedia`: iOS refuses capture while the session is `playback`. Not testable without a phone.
- Kept from ChordLab: a slight roll on block chords, replaying the question on the tap that revives sound, remembering the custom stack, carrying on when a sheet closes.
- `src/truth.test.ts` compares the notes played with the answer for every level, key, chord type and drill. `src/app.truth.test.ts` covers launch loading, stuck rounds and mic order.
- ChordLab's page is replaced by `public/legacy/`, whose worker removes only the `chordlab-*` caches and then itself. Old scores in the browser's storage are left alone.

## 1.2.0 · Practice that counts, and practice without a guitar (2026-12-29)
Release 1 of the 1.2 plan. To go back: `3717c77` (1.1.0). The stored data keeps schema 1, so 1.1 can read it; it ignores the `think:*` items, the `ear:think` level and the `activeSession` key.
- **In your head** (`think.ts`, `ThinkScreen.tsx`, item ids `think:3`, `think:V7`, `think:line`). Cadence, home note, silence, then the sound. Levels 1 and 2 compare a note (lower, that's it, higher, a third each); level 3 a chord (that's it or not); level 4 a four-note bass line with one note changed. "Think 1" is the octave above, because the home note itself was just heard. Chords have two answers, so that level asks for nine of ten. Every clock runs on the audio clock, so an interruption pauses the question too. A question whose time runs out is a miss; one covered by a sheet is asked again.
- **Time.** `ActiveClock` adds up gaps between taps and answers of up to 60 s, in any exercise or neck drill, once something has been answered. A set no longer logs wall-clock time. A running set is saved as `activeSession`; if iOS closes the app it waits on Today until midnight.
- **Passing** is judged on notes or chords named (80%), not on perfect lines. A dot is half filled when at least half the line was right.
- **Find my level**: ten questions that climb by two until the first miss, then move by one. It opens levels and never closes one. Guessing lands above level 2 about one time in eight, which costs nothing.
- **Weak spots.** Bass and Progressions now pick by the same ids they report. Before, Bass picked `prog:*` and reported `bass:*`, so misses never came back.
- **Percentages** need ten answers. The planner still reads unseen items as 0.5.
- **The plan**: Bass and Progressions take turns from day one, In your head takes the 12% that went to Degrees without a mic, and the set opens on the weakest skill. The reason on Today only quotes stored counts.
- **Backups**: entries are checked before anything is cleared, a failed import is rolled back, and nothing else can write while one is read in. Export uses the share sheet where there is one.
- **Colour always means a note.** Today and Ear have no key, so `data-tint="ink"` makes their controls plain ink. Lab and Neck keep the home note's colour. Chord functions, skills and calendar days are ink. Qualities keeps its five family colours. In the light theme the accent went from L .62 to .50, because white on it read at 3.0 to 3.8 to 1; it is now at least 4.9.
- The neck's string animation sleeps until a note wakes it. Before, it redrew every frame while the neck was on screen.
- Playwright is a development dependency for `npm run screens`. It never ships.
- **1.2.1** (same day, after looking at the live site): the close button has its own strip, so it no longer covers controls as a sheet scrolls; "right 4 times in 9" instead of "the 4: 4 right"; Ear uses the same plain rows as Today; exercise intros put Start in thumb reach; Lab's chord tiles lost a stray grey notch.
- **1.2.2**: a set's block clock starts at the right time; a chord you ran out of time on is named, and its dots carry their chord tones; level rows line up; answers sit in thumb reach, and empty slots read 1st to 4th so they don't look like more answers.

## 1.3.0 · Home colour (2026-12-29)
Today and Ear in 1.2 looked bare because they had no key, so the note rule left them with nothing to colour. To go back: `6c235e2` (1.2.2). Nothing new is stored, so 1.2 reads the same data.
- **The day's home note** (`learn/home.ts`) is worked out from the date: one fifth a day, D on 29 December 2026. The app turns to the new note when it is opened after midnight.
- **Colour still only means a note.** The field on Today, Ear, Progress and the start of an exercise is the day's home note. In an ear round the controls take the key of the question. Qualities has no key, so its controls stay ink.
- **The first question** after opening an exercise is in the day's key (its minor on the same note at a minor level). After that the least heard keys come up, as before.
- **The large note** (`ui/motif/hero.ts`) is the weakest item of that exercise, with its neighbours lower on the left and higher on the right. A chord shows its notes round its name. Touching one plays it. `src/home.test.ts` checks that every number, colour and sound agree in all twelve keys.
- **Small scores** (`ui/motif/Score.tsx`): height is pitch. In Ear they play when touched, and the name opens the exercise.
- **Progress** has a column for each note, from every exercise that asks for it by number, after ten answers. The calendar paints each practised day in that day's key; the minutes moved into the sentence above it.
- On paper the notes on these screens are L .72; Lab and Neck keep .66, where thin lines need the depth.
- The screen checks now add an iPhone 15's status bar and home bar. That showed one In your head answer needing a scroll, and the close button on the Qualities welcome sheet doing nothing. Both are fixed.
- **1.3.1**: 1.3.0 was live for under an hour. Its painted page style was called `.field`, a name that rows of controls already had, so the sliders in Settings and three controls in Lab's chord sheet were painted too. The page style is now `.wash`, and the screen checks open Settings and Lab's sheets and fail on any strip in the day's colour.


## 1.4.0 · Songs by ear (2026-12-30)
Release 2, step 1 of the plan. Lab, Songs: open a recording, mark the bars, loop, slow, find home, then the bass and the chord of each bar. To go back: `5a53524` (1.3.1). The store's schema is unchanged; 1.3 shows a song chart as an ordinary saved progression.
- **The ear judges.** FretLab never marks a guess right or wrong, never fills in a chord, and shows its clues only after a guess. Songs move no levels and no scores, though the time counts as practice.
- **Clues**: the loudest notes of the bar and which of them the chord lacks (it may be the tune); a chord outside the key; an earlier pass, linked by copying, where the chart differs.
- **Bars come from the person**: four or more taps on beat 1, a line through them, then a move of a few hundredths onto the nearest strong attacks. Clicks over the song check it. A song that drifts gets a second mark from a later bar.
- **Slowing** is WSOLA (`songs/stretch.ts`) on the loop only, made when asked for. The loop's end fades into the bar before it, so beat 1 keeps its attack. No library.
- **Lift the bass** keeps what is under 190 Hz and doubles it an octave up, because an iPhone's speaker has little below that.
- **The recording** goes past the bus compressor, which is set for FretLab's own instruments, and is levelled to one loudness. It sits in its own database (`fretlab-songs`), stays on the phone and is not in backups. Songs are held to 15 minutes, because an open minute costs about 20 MB.
- **Charts** live in the `progressions` store with a `song` field, so backups carry them without a new schema.
- **Colour**: a song's screens take its home note once home is found, and stay plain ink until then. A settled bar is filled with its root's colour, an unsettled one is only outlined.
- **1.4.1**, from the first look at the live site: the clues sit above Not sure and That’s it, where they show without scrolling; the notes in Find home stay in place while you try them; Play starts over once the recording has ended; the tap pad takes a key press.
