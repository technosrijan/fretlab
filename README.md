# FretLab

Offline iPhone PWA for ear, fretboard and harmony training. Build spec: the "FretLab — Build Spec" doc.

Live at **https://technosrijan.github.io/fretlab/**. Open it in Safari on the iPhone, Share, Add to Home Screen.
The original ChordLab ear trainer was retired in 1.1.0: its training lives in Ear, Qualities. Its code is at commit
`0ca4260`, in the history of `main`, and https://technosrijan.github.io/fretlab/legacy/ shows a short goodbye page that clears the old offline copy.

Version 1.4.0. Every push to `main` runs `.github/workflows/pages.yml`: tests, build (base path `/fretlab/`), the screens
in Safari's engine at iPhone 15 size, then deploy to GitHub Pages. Pushes to `claude/**` run the same checks without deploying.

```
npm install
npm test          # design lint + vitest
npm run build     # tsc + vite build + service worker
npm run dev
npm run icons     # regenerate public/icons from design/icon.svg
```

```
npm run screens   # e2e/: WebKit at iPhone 15 size, both themes, pictures in shots/ (npx playwright install webkit first)
```

Status: all milestones M0 to M9 are built. Today (one thing to start with in the day's home colour, the rest of a short set, progress, settings), Lab (with Songs: work a song out by ear from a file on the phone), Neck, Ear (Degrees, In your head, Bass, Progressions, Qualities, Sing) work offline. Only Sing needs the mic; nothing in Ear needs a guitar. Initial JS is about 96 KB gzipped, precache about 1.7 MB. See DECISIONS.md for every judgement call.

## Device checklist (cannot be verified in a headless browser)

1. Open https://technosrijan.github.io/fretlab/ in Safari on the iPhone, Share, Add to Home Screen.
2. Open once online, wait until Settings says Guitar recordings: Ready, then switch to airplane mode and relaunch: every tab should still play.
3. Silent switch on and off, lock and unlock, a phone call or Control Center interruption: sound should resume after a tap.
4. Drone and tanpura level by ear, headphones and speaker.
5. Sing: allow the mic, sing a note and compare with a tuner. The mic needs iOS to be in record mode before it is asked for (1.1.0 fixed the order). If a YIN frame costs more than 4 ms on the device, move it to an AudioWorklet (see DECISIONS.md M7).
6. Guitar samples at the extreme registers of Degrees (clamped to MIDI 40 to 88).
7. Settings, Export backup: the share sheet should open. Then Import it back.
8. In your head, by ear: the silence, the note after it, and whether the time to answer feels right.
9. Start a set, swipe FretLab away, open it again: Today should offer Carry on.
10. After the next release: the note that a new version is ready, and its Update button.
11. Home colour (1.3.0): the day's colour should reach behind the clock, the clock should stay readable, and the notes on Today and Ear should sound when touched.
12. Songs (1.4.0), with a real recording, since every test uses a made-up band: opening an MP3 or M4A from Files; tapping beat 1 on the speaker and then over Bluetooth; how drums sound at 75% and 50%; the lifted bass; whether the loudest notes make sense in a dense mix; a long song staying open without Safari reloading the page.
