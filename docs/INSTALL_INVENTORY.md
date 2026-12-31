# Installation inventory

Track installations and generated files added for Lyricz so they can be reviewed for cleanup after the project. Shared tools and caches may be used by other projects by then. Check before uninstalling or clearing them.

## Phase 0

| Item                                                                                                                         | Location                                                                                                | Cleanup after the project                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rustup 1.29.4 and Rust/Cargo 1.101.0 stable MSVC toolchain                                                                   | `%USERPROFILE%\.cargo\bin` and `%USERPROFILE%\.rustup`                                                  | Uninstall through Rustup if no other projects need it. Review the Cargo registry cache under `%USERPROFILE%\.cargo\registry` separately because it is shared. |
| Visual Studio Build Tools 2022 17.14.47, MSVC 14.44.35207, Windows SDK 10.0.26100.0, and recommended C++ workload components | `%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools` and `%ProgramFiles(x86)%\Windows Kits\10` | Remove through Visual Studio Installer after checking other workloads and projects. Review SDK removal separately if it remains registered.                   |
| npm dependencies and project npm cache                                                                                       | `node_modules\` and `.npm-cache\`                                                                       | Project-local and reproducible from `package-lock.json`.                                                                                                      |
| Vite and Tauri build artifacts                                                                                               | `dist\`, `src-tauri\target\`, and `src-tauri\gen\` if present                                           | Project-local and regenerable. Includes the debug executable.                                                                                                 |
| Rustup bootstrapper copies                                                                                                   | `lyricz-rustup-init.exe` and `rustup-init.exe` in the installation shell's `%TEMP%`                     | Review and remove the Lyricz copies if still present.                                                                                                         |

Node.js, npm, Git, and the Edge WebView2 runtime were already present. The local Git repository stores project history and should be preserved with the source and lockfiles.

## Phase 1

| Item                                   | Location                                       | Scope                                                                               |
| -------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| Native WebView preferences and cache   | `%LOCALAPPDATA%\app.lyricz.desktop\EBWebView\` | App-specific WebView2 profile. Contains persisted preferences.                      |
| Isolated recovery test WebView profile | `src-tauri/target/phase1-webview-audit/`       | Ignored workspace build output. Contains only test profile data and is regenerable. |

No new tool or dependency was installed. Frontend tests use the existing Node runtime. Production frontend output and native build output reuse the Phase 0 paths.

## Phase 2

| Item                                        | Location                                                 | Scope                                                                                                                                             |
| ------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cargo dependencies and sources              | Shared Cargo registry at `%USERPROFILE%\.cargo\registry` | The lockfile pins Windows 0.62.2, Tokio 1.55.0, Serde 1.0.230, and Image 0.25.10. Do not clear the shared cache without reviewing other projects. |
| Verification WebView profile                | `src-tauri/target/phase2-webview-audit/`                 | Project-local, ignored test profile. The loopback debugging endpoint only existed while the verification instance was running.                    |
| Silent playback fixtures and DevTools probe | `src-tauri/target/phase2-media-fixtures/`                | Project-local, ignored verification output. Contains generated silent MP3s, original color-block artwork, playlists and a test probe.             |

No system prerequisites or players were installed.

## Phase 3

| Item                                         | Location                                                 | Scope                                                                                                                                                 |
| -------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native shortcut plugin and transitive crates | Shared Cargo registry at `%USERPROFILE%\.cargo\registry` | `tauri-plugin-global-shortcut` 2.4.1 and `global-hotkey` 0.8.0, pinned in the Cargo lockfile. Review other projects before cleaning the shared cache. |
| Isolated visual verification WebView profile | `src-tauri/target/phase3-webview-audit/`                 | Ignored workspace output. Contains audit settings and the WebView cache.                                                                              |
| DevTools and resource probes                 | `src-tauri/target/phase3-verification/`                  | Ignored workspace verification output. Uses the existing Node and PowerShell runtimes and Phase 2 silent fixtures.                                    |

## Phase 4

| Item                                                         | Location                                                 | Scope                                                                                                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rust lyrics dependencies                                     | Shared Cargo registry at `%USERPROFILE%\.cargo\registry` | Reqwest 0.13.5, rusqlite 0.38.0 with bundled SQLite, serde_yaml_ng 0.10.0, and Unicode normalization. Transitive dependencies are pinned in Cargo.lock. |
| Application lyrics database                                  | `%LOCALAPPDATA%\app.lyricz.desktop\lyrics-v1.sqlite3`    | App-specific data. May contain local imports, settings and cache entries. Preserve with user data.                                                      |
| Verification database, lyrics fixtures and file-picker probe | `src-tauri/target/phase4-verification/`                  | Workspace-local and ignored. Reused the Phase 2 local silent audio fixtures.                                                                            |
| Verification WebView profile                                 | `src-tauri/target/phase4-webview-audit/`                 | Workspace-local and ignored. Contains only settings and cache from controlled dev runs.                                                                 |

No new system prerequisites were installed.

## Phase 5A

| Item                          | Location                                                                            | Scope                                                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Unicode segmentation 1.14     | Shared Cargo registry at `%USERPROFILE%\.cargo\registry`                            | Promoted an existing transitive crate to a direct dependency. Check other projects before cleaning the shared cache. |
| Unicode source files          | `src-tauri/target/phase5a-unicode/`                                                 | Ignored workspace copies of CLDR annotations, Emoji 17.0 sequence data, and the Unicode license.                     |
| Runtime index and attribution | `src-tauri/data/emoji-en.json`, `src-tauri/licenses/Unicode-3.0.txt`                | Project source and required attribution. Preserve both.                                                              |
| Isolated verification data    | `src-tauri/target/phase5a-verification/`, `src-tauri/target/phase5a-webview-audit/` | Ignored workspace fixture, SQLite database, and test preferences. Reused the Phase 2 silent media fixture.           |
| Optimized app build           | `src-tauri/target/release/` and `dist/`                                             | Ignored, regenerable workspace outputs.                                                                              |

## Phases 5B–5D

No new dependencies or global changes. Workspace-only generated data under src-tauri/target includes phase5b-webview and phase5d-webview (isolated WebView2 profiles), debug/lyricz-audit.exe and symbols (temporary audit target), debug and release Lyricz builds. The existing dist directory is reused for both test and normal frontend builds. Cargo and npm caches remain shared as previously recorded.

Screenshot samples are in sample/. The local helper src-tauri/target/capture-samples.mjs and src-tauri/target/style-screens/ (HTML, proof sheet and isolated Edge profile) are workspace-only. Reused existing Edge and esbuild.

## Phase 5E

No installation, dependency, global PATH or system configuration changes. Reused installed Edge, WebView2, Node, esbuild, npm, Rust and the existing shared caches. Build commands prepended the Cargo bin folder only in the invoking shell.

- Workspace-only generated data in src-tauri/target/phase5e-webview and phase5e-checkpoint includes WebView2 profiles and an isolated fixture.sqlite3 test database in the latter.
- src-tauri/target/evidence5e contains the local screenshot page, Edge profile, preview sheets and individual motion frames. The normal dist, target/debug and target/release outputs were rebuilt after the audit runs.
- sample/Phase-5E contains the comparison viewer, four-style APNG, early checkpoint, Record correction, first pass and final PNG sets. These are project evidence. Existing sample PNGs remain in place.

## Phase 6

The existing windows 0.62.2 crate now enables WASAPI, COM variants and endpoint properties. Cargo registry sources remain shared. The release executable and build caches are project-local under src-tauri/target. The ignored phase6-verification subdirectory holds an isolated WebView profile and lyrics database, a probe, and a synthetic calibration WAV and generator. No captured audio is written. No new system prerequisite was installed.

## Phase 7

Native evidence is in sample/Phase-7. The ignored phase7-verification directory under src-tauri/target holds the isolated profile, database and capture tools. The optimized executable is under src-tauri/target/release. No new prerequisites.

## Phase 8A

No new dependencies or system tools. Project-local outputs include dist, src-tauri/target/release/lyricz.exe, and the ignored src-tauri/target/phase8a directory with a WebView2 test profile, native probes and captures. The optimized build uses the existing application lyrics database. The database environment override only applies in debug builds. Reused the local Phase 2 and 6 fixtures. Keep the gallery, PNG and silent WebM files in sample/Phase-8A as deliverables.

## Phase 8B

No system installation. Enabled the Windows common-dialog feature of the existing windows crate. Cargo artifacts remain in src-tauri/target, with local native probes, test profile, invalid and range fixtures in its phase8b directory. Shared Cargo caches are unchanged in location. dist and src-tauri/target/release/lyricz.exe are regenerated builds. Keep sample/Phase-8B as evidence. %LOCALAPPDATA%/app.lyricz.desktop/backgrounds.sqlite3 is a per-user Lyricz database of selected file references, shared across Lyricz profiles. Removing an assignment does not delete the source file or its library entry.

## Phase 9

Enabled Tauri tray-icon and declared windows-sys 0.61.2 directly from the existing Rust dependency graph. No new npm package, system service, elevated install or PATH change. Cargo registry and Git caches under the user's Cargo home are shared. Project-local outputs include dist/, src-tauri/target/{debug,release}, and src-tauri/target/phase9/ (isolated WebView2 profile, test database, JSON round trips and measurement utilities). Native evidence lives in sample/Phase-9/. The temporary HKCU Run registration was removed after verification.

## Phase 10

Project-local source recovery archive and verification outputs are in src-tauri/target/phase10, including isolated WebView2 folders, a debug SQLite file, captures, timing and installer logs. Release SQLite uses existing per-user storage. Rebuilt dist, Cargo debug and release outputs, NSIS scripts and src-tauri/target/release/bundle/nsis. The Tauri icon command wrote staging images under target/phase10/brand. Keep src-tauri/icons/lyricz.svg, lyricz.ico, src-tauri/licenses, sample/Phase-10 and release/Lyricz-0.1.0-RC.

Shared Cargo home now also caches rusqlite 0.44, libsqlite3-sys 0.41 and serde-saphyr 3.2 with transitive dependencies. Tauri downloaded and hash-checked NSIS 3.13 and nsis-tauri-utils 0.6.1 into %LOCALAPPDATA%/tauri/NSIS-3.13 and NSIS-plugins. These are shared bundler caches. No system PATH changes. The temporary installer test path was src-tauri/target/phase10/install.

The immersive artwork layout check used a temporary Edge profile and HTML fixture in src-tauri/target/phase10. The rebuilt executable is at src-tauri/target/release/lyricz.exe.

The playback polish pass uses project-local src-tauri/target/style-review/ for the Edge profile, synthetic visual fixture, screenshots and separate optimized release build. This keeps the running src-tauri/target/release/lyricz.exe intact. No new dependencies or global tools.

The six-style check generated the standalone Lyricz-animations.html preview, six-*.png snapshots, scripts and a profile6 Edge test profile under project-local src-tauri/target/style-review/. It reused the existing Edge installation, frontend dependencies, dist/ and src-tauri/target/release/. No new dependencies.

The follow-up check reused the same project-local style-review directory for long.mjs, long.html and long-5660.png. No shared tools or dependencies changed.

Cube and three-line checks reused src-tauri/target/style-review/ for project-local snapshots (six-4310, six-5570, six-8275 and long-6650), the animated preview and Edge profile. No new dependencies.

The magnetic and cover review reused the project-local src-tauri/target/style-review/ directory and test profiles for mag*.mjs, cubecover.mjs, portrait.mjs, HTML fixtures (including Magnetic-preview.html) and PNG snapshots. Existing dist/ and src-tauri/target/release/ outputs were regenerated. No new dependencies or shared tools.

- Native and magnetic style review reused project-local src-tauri/target/style-review/ for native*.mjs, scenes-motion.mjs, native*.png, mini-*.png, Lyricz-scenes.html and the Edge test profile (profile6). Rebuilt dist/ and src-tauri/target/release/ in place. No new packages or shared tools.

- The four motion styles reuse project-local src-tauri/target/style-review/ for type*.mjs, motion and long-motion HTML fixtures, Lyricz-motion.html, _motion-_.png and the existing Edge profile6. Reused dist/ and src-tauri/target/release/. No packages or global tools added.

- The eight-style playback check reused the project-local Edge profile and generated flow scripts, screenshots and Lyricz-flow.html under src-tauri/target/style-review/. Existing dist/ and src-tauri/target/release/ outputs were reused. No new tools or packages.
- The before/after timing check also wrote pace.mjs, pace-preview.mjs and Lyricz-pace.html under the same project-local style-review directory.

- The editor and wider map preview reused the same local build paths and profile with journey scripts, screenshots, journey.html and Lyricz-journey.html under src-tauri/target/style-review/. No new dependencies.

- Street alignment and Overview checks use the existing project-local src-tauri/target/style-review/ area for street scripts, preview HTML, screenshots and Edge profile. No new packages or tools.
- A separate local copy of the linked executable and licenses remains in src-tauri/target/release/street-map/ from a locked executable retry. Use the later standard release/lyricz.exe.
- Album comparisons, gallery HTML, fixture scripts, screenshots and isolated Edge profiles remain under the project-local src-tauri/target/style-review/ directory. Rebuilt dist/ and src-tauri/target/release/ using installed tools.
- RC 2 packaging reused dist/ and src-tauri/target/release/ including bundle/nsis/. The project-local release/Lyricz-0.1.0-RC2/ directory holds the installer, executable, notes, notices and SHA256SUMS.txt. No new dependencies.
