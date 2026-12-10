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
