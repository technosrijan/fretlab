# FretLab

Offline iPhone PWA for ear, fretboard and harmony training. Build spec: the "FretLab — Build Spec" doc.

```
npm install
npm test          # design lint + vitest
npm run build     # tsc + vite build + service worker
npm run dev
npm run icons     # regenerate public/icons from design/icon.svg
```

Status: M0 (scaffold), M1 (theory and guitar engines) and M2 (audio engine) done in code. Open `/#debug` to audition voicings, the drone and the transport. See DECISIONS.md.
