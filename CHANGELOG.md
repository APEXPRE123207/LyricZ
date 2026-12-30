# Changelog

## Unreleased

- Added the Lyricz Windows desktop scaffold with a React shell and a Rust IPC status check.
- Added development checks and Phase 0 project documentation.
- Completed the Phase 0 product requirements in the specification.
- Added the custom desktop shell, three studios, theme and accessibility preferences, versioned local settings, and desktop diagnostics.
- Added seven settings and catalogue regression tests.
- Added Windows media sessions, capability-aware playback controls, and versioned player preferences.
- Added a shared playback timeline, bounded artwork decoding, album palette previews, and media diagnostics.
- Added the immersive presentation modes, monitor-aware floating lyrics and edge lighting, diagnostic artwork backgrounds, and emergency window recovery.
- Bound playback commands to their original session and track across visual windows.
- Added a shared Rust lyrics engine, LRCLIB read-only lookup, local imports, SQLite overrides, and timing calibration.
- Added synchronized lyrics to Lyrics Studio, the immersive presentation, and the click-through overlay. Prepared token-range annotations for Phase 5A.
- Added a shared lyrics renderer contract and DOM reference renderer with playback-relative motion and typography controls.
- Added offline English emoji annotations with four persisted frequency settings and bundled Unicode attribution.

## 0.1.0 RC · Windows x64

- Put playback and presets first. Refined the three studios, all 37 styles, phrase-based emoji placement, presentation contrast and Minimal Player.
- Added carried lighting deadlines, throttled diagnostic readouts and hidden-panel suspension. An accepted seek now holds its new position across stale player updates.
- Updated SQLite, replaced the unmaintained YAML dependency chain, added original Windows icons, notices and a per-user NSIS installer.
- See [verification limitations](RELEASE_NOTES.md) before distribution.
