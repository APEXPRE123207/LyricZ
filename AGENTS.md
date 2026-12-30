# Lyricz workspace instructions

- Work on the active roadmap phase only. Compile, test, and document the phase before starting another.
- Target Windows first. Keep idle and active CPU, GPU and RAM usage low. Validate Windows capabilities before promising lock-screen behavior.
- Capture system audio through WASAPI loopback. Never use the microphone or send raw audio to React.
- Verify lyrics-provider API behavior and licensing before distribution. Use original or authorized assets and code.
- Preserve existing files. Obtain permission before deleting existing files, installing system prerequisites, changing global PATH or security settings, creating remotes, committing, or pushing. Keep changes scoped to this workspace.
- Record actual commands and results in [the test report](docs/TEST_REPORT.md). Report unverified behavior and blockers explicitly.
- Keep source searches targeted and exclude generated directories. Avoid unrelated refactors and document decisions once.
- Update [the installation inventory](docs/INSTALL_INVENTORY.md) when adding tools, dependencies, caches, or build outputs. Record their locations and whether they are shared before proposing cleanup.
