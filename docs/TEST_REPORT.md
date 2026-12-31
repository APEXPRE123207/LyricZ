# Phase 0 test report

## Environment

- Windows 26H2 x64, build 26300.10253, with WebView2 159.0.4402.78.
- Node.js 26.15.1, npm 11.21.3, and Git 2.45.2.windows.1. No Node.js installation was needed.
- Initial probes used `cmd /c ver`, the Windows version registry key, `Get-Command`, the standard Cargo home, Visual Studio Installer and SDK directories, and the suggested `W:\CODE\NodeJS` location. The CIM OS query was denied.
- The approved Rust installation succeeded with `rustup-init.exe -y --no-modify-path --profile default --default-host x86_64-pc-windows-msvc`. The bootstrapper required its original filename. `rustc -Vv` and `cargo -V` confirmed Rust and Cargo 1.101.0 on the MSVC host. Rustup is 1.29.4.
- The approved `winget install --id Microsoft.VisualStudio.2022.BuildTools --exact --source winget --accept-source-agreements --accept-package-agreements --override '--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended'` succeeded. Visual Studio Build Tools 17.14.47 installed MSVC 14.44.35207 and Windows SDK 10.0.26100.0. Verified the SDK's x64 `kernel32.lib`.

## Frontend and Git

| Command                                                                                | Result                                                                                                         |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `git init -b main`                                                                     | Created the local repository.                                                                                  |
| `npm.cmd install --no-fund --cache .npm-cache`                                         | Failed with ENOTCACHED because the shell defaults to offline npm.                                              |
| `npm.cmd install --offline=false --no-fund --cache .npm-cache`                         | Passed with zero reported vulnerabilities. npm reported esbuild's postinstall as uncovered by script policy.   |
| `npm.cmd install --save-dev eslint@^10 --offline=false --no-fund --cache .npm-cache`   | Replaced deprecated ESLint 9 with ESLint 10 and updated the lockfile. Zero reported vulnerabilities.           |
| `.\node_modules\.bin\prettier.cmd --write .`                                           | Formatted the scaffold.                                                                                        |
| `npm.cmd run typecheck`                                                                | Passed.                                                                                                        |
| `npm.cmd run build`                                                                    | The first run failed with esbuild spawn EPERM in the sandbox. The production build passed outside the sandbox. |
| `npm.cmd run check`                                                                    | Formatting, lint, TypeScript, and Vite production build passed. JS output was 223.46 kB, 69.78 kB gzip.        |
| `npm.cmd ls --depth=0`                                                                 | Confirmed the installed top-level dependency versions.                                                         |
| `npm.cmd run tauri -- info`                                                            | After installation, detected WebView2, Visual Studio Build Tools, Rust, Cargo, and the MSVC toolchain.         |
| `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 1421 --strictPort` | Production HTML, JS, and CSS each returned HTTP 200. The preview process was stopped after the check.          |

Resolved versions include React and React DOM 19.3.1, Vite 7.3.8, TypeScript 5.9.3, Tauri JS API 2.13.0, Tauri CLI 2.13.1, ESLint 10.17.0, and Prettier 3.10.3. See the npm lockfile for the full resolved set.

## Native validation

- `cargo fmt --manifest-path src-tauri/Cargo.toml --check` passed.
- `cargo fetch --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc` resolved 377 packages. Crate downloads timed out and the fetch was interrupted. A `curl.exe -I` probe of the crate server returned HTTP 200.
- The same Cargo fetch with `--locked` passed after setting `CARGO_HTTP_PROXY` to the existing `HTTPS_PROXY` and disabling Cargo HTTP multiplexing for that process. The lockfile pins Tauri 2.13.1, tauri-build 2.8.1, Tao 0.38.0, and Wry 0.58.2.
- `npm.cmd run rust:check` passed rustfmt, Cargo check, and Clippy with warnings denied. Cargo test compiled and passed its test harness with zero tests defined.
- `npm.cmd run tauri -- build --debug --no-bundle` built `src-tauri/target/debug/lyricz.exe`. Installer generation is deferred.
- `Start-Process` launched the executable. The process survived the startup check and Windows Computer Use found a window titled **Lyricz** belonging to that executable.
- Windows Computer Use refused access to the app with “Computer Use was not approved to use lyricz.” The user manually confirmed that the shell rendered and that selecting **Check backend** displayed **Rust backend connected.**

Git status confirmed the scaffold is untracked in a local repository with zero commits and no remotes.

## Independent Phase 0 verification

| Command or observation                                                              | Result                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Get-Location`, `git status --short --ignored`, `git ls-files`, and `git remote -v` | Confirmed the Lyricz root, an unborn local main branch, an empty index, no remotes, and ignored generated directories.                                                                                                                                                                                                                                                          |
| `node -v`, `npm -v`, and `npm.cmd ls --depth=0`                                     | Node 26.15.1 and npm 11.21.3. Installed direct packages matched the npm lockfile, including React 19.3.1, TypeScript 5.9.3, Vite 7.3.8, and Tauri API 2.13.0 / CLI 2.13.1.                                                                                                                                                                                                      |
| `rustc -Vv`, `cargo -V`, and local Visual Studio, SDK, and WebView2 probes          | Rust and Cargo 1.101.0 x64 MSVC via the process-local Cargo PATH. Build Tools 2022 installation 17.14.38010.16, MSVC 14.44.35207, SDK 10.0.26100.0 with x64 kernel32.lib, and WebView2 159.0.4402.78. Cargo.lock pins Tauri 2.13.1.                                                                                                                                             |
| `npm.cmd run typecheck` and `npm.cmd run check`                                     | Both exited 0. Prettier, ESLint, TypeScript, and Vite production build passed. JS was 223.46 kB, 69.78 kB gzip.                                                                                                                                                                                                                                                                 |
| `npm.cmd run rust:check` with process-local Cargo PATH and offline Cargo            | Exit 0. Rust formatting, Cargo check, Clippy with warnings denied, and Cargo test harness passed. The harness ran zero tests.                                                                                                                                                                                                                                                   |
| `npm.cmd run tauri -- dev --locked`                                                 | CLI rejected the extra option with exit 1. Retried with the documented command and offline Cargo.                                                                                                                                                                                                                                                                               |
| `npm.cmd run tauri -- dev` and `Invoke-WebRequest http://127.0.0.1:1420/`           | Shell returned HTTP 200. Tauri built and launched the native executable.                                                                                                                                                                                                                                                                                                        |
| Computer Use window capture and `Alt+F4`                                            | Computer Use had access. The native shell rendered and the status changed from “Ready to check the Rust backend.” to “Rust backend connected.” during inspection. The tool also detected intervening user input. Normal close removed the window and ended the dev command with exit 0. Process inspection and the port 1420 listener check found no Lyricz dev processes left. |

Resource profiling, installer behavior, and future Windows media, audio, and overlay integrations were NOT TESTED. The audit reused the build locations already listed in the installation inventory.

## Phase 1 verification

| Command or check                            | Observed result                                                                                                                                                                                                                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd run typecheck`                     | Exit 0.                                                                                                                                                                                                                                                                                                    |
| `npm.cmd test`                              | Seven passed, zero failed. Covers defaults, field validation, corrupt or missing data, schema version behavior, independent switches, and both style catalogues.                                                                                                                                           |
| `npm.cmd run check`                         | Prettier, ESLint, TypeScript, and Vite production build passed. Final build JS was 257.22 kB, 78.92 kB gzip.                                                                                                                                                                                               |
| `npm.cmd run rust:check`                    | With process-local Cargo PATH and offline Cargo, rustfmt, Cargo check, Clippy with warnings denied, and Cargo test all passed. Rust ran zero tests. Phase 1 added window capability configuration and did not change Rust logic.                                                                           |
| `npm.cmd run tauri -- dev` and Computer Use | Inspected all six pages. Verified native Windows version and IPC diagnostics, sidebar collapse, Light theme, independent lighting toggle, Fisheye and Microdots selection, and preference persistence after a normal close and relaunch. Selected System theme and restored defaults after testing.        |
| Native window controls                      | The custom buttons minimized, maximized, restored, and closed the window. Resized from 1122 to 513 screenshot pixels using the Windows Size command and inspected the compact Overview. Automated pointer edge drags did not change the bounds. Pointer resizing and title-bar dragging remain unverified. |
| Isolated native settings recovery           | Started the dev app with a workspace-local WebView profile and a process-local debugging port. Through Node and the WebView debugger, seeded malformed settings, reloaded, verified valid schema 1 defaults, and visually confirmed the recovery notice.                                                   |
| Shutdown                                    | Closed all three dev runs normally with exit 0. Process and listener checks found no Lyricz, associated Vite or WebView processes, or listeners on ports 1420 and 48327.                                                                                                                                   |

Computer Use returned screenshots of the dark Lyrics Studio, Light Settings, normal and compact Overview, and the recovery notice. Windows-wide changes to the system theme, packaging, resource profiling, and integrations deferred beyond Phase 1 were NOT TESTED.

## Phase 2 verification

| Command or check                                                                   | Observed result                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo fetch --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc` | Resolved dependencies after proxy transfer retries. Subsequent Rust compilation and tests ran offline with a process-local Cargo PATH.                                                                                                                                                                                                                                                       |
| `npm.cmd run typecheck`, `npm.cmd test`, and `npm.cmd run check`                   | TypeScript, formatting, ESLint, and the Vite production build passed. Nine frontend tests passed, including schema 1 migration, preference validation, and clock projection.                                                                                                                                                                                                                 |
| `npm.cmd run rust:check`                                                           | rustfmt, Cargo check, and Clippy with warnings denied passed. Nine Rust tests passed. The first run exposed a new-track timeline boundary error and an incorrect grayscale contrast expectation. Both were corrected.                                                                                                                                                                        |
| `npm.cmd run tauri -- dev` with an isolated WebView profile                        | Launched on Windows. Computer Use inspected the native Overview, player settings, and the artwork-derived gradient in Lighting Studio.                                                                                                                                                                                                                                                       |
| Spotify and Windows Media Player                                                   | GSMTC reported both concurrently. Spotify supplied paused metadata, position, artwork, palette, and capability flags. Closing Spotify cleared its session and reopening it restored the paused session. Selecting Media Player in Settings persisted the preference. The whitelist overrode it when Media Player was excluded. Closing the preferred Media Player fell back to Spotify.      |
| Local silent playback fixtures                                                     | Native Media Player play, pause, toggle, and resume worked. The position remained unchanged across a 650 ms paused interval. A playing seek to roughly 32 seconds reconciled to the native timeline. Next and previous changed tracks in the two-track queue. The new track reset the clock and replaced the artwork and palette. The Overview displayed both swatches and cover thumbnails. |
| Custom frame and shutdown                                                          | Computer Use moved the title bar and resized the right edge from 1120 to 788 capture pixels. The custom Close button exited the dev command with code 0. Process and TCP checks found no Lyricz, Vite, test WebView, or listeners on 1420 and 48327.                                                                                                                                         |

During the initial native probe, automatic selection switched from a paused fixture to Spotify and the probe briefly resumed and sought Spotify. Spotify was paused and returned to its recorded position of 144995 ms. Subsequent playback probes bound requests to the fixture provider and verified the fixture title. Spotify was left reopened and paused.

Spotify next and previous, Apple Music, paused seeking in Media Player, resource profiling, packaging, and later rendering integrations were NOT TESTED or not confirmed. Native capabilities and timeline fidelity vary by player. Test fixture files and the isolated profile are listed in the installation inventory.

## Phase 3 verification

| Command or check                                                                   | Observed result                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo fetch --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc` | Resolved and downloaded the native shortcut dependency. Later Rust checks used the process-local Cargo PATH and offline Cargo.                                                                                                                                                                                                                                                                                                                                                  |
| `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run check`                       | TypeScript, formatting, ESLint, and Vite production build passed. All 13 frontend tests passed.                                                                                                                                                                                                                                                                                                                                                                                 |
| `npm.cmd run rust:check`                                                           | rustfmt, Cargo check, Clippy with warnings denied, and all 17 Rust tests passed. Deterministic fixtures cover multiple monitor coordinates and scales, invalid geometry, role lifecycle, and stale media targets.                                                                                                                                                                                                                                                               |
| `npm.cmd run tauri -- dev` with an isolated WebView profile                        | Executed on Windows and inspected with Computer Use. The initial startup exposed main-thread shortcut registration blocking startup. Deferring registration off the main thread resolved it.                                                                                                                                                                                                                                                                                    |
| Native presentation                                                                | Inspected Minimal Player, fullscreen Immersive Artwork, and windowed Immersive Lyrics. Verified fit and fill, applied blur, dim, saturation and opacity, clock and date, keyboard wake and inactivity hiding of the dock, and the playback controls preference. Escape returned fullscreen to windowed and then closed the presentation. Missing artwork displayed the fallback.                                                                                                |
| Track transitions                                                                  | Existing local silent Windows Media Player fixtures drove artwork and the edge palette. The presentation rendered one, then two, then one artwork layer. The lighting property transitioned from red to green through intermediate colors. Disabling the top edge left the other three active. A stale playback request was rejected without dispatch. No Spotify playback was commanded.                                                                                       |
| Floating lyrics and click-through                                                  | The initial passive window stole focus. The Windows no-activation show path corrected it. Control Centre retained focus when either passive overlay opened. Clicks through the lyric region changed the underlying Control Centre page, and Media Player's Back control worked through the lighting overlay. In edit mode, native input moved and resized lyrics from 440 to 367 DIP wide. Saved geometry was `{x:320,y:236,width:367,height:185}`, and normal display resumed. |
| Windows display and settings                                                       | One primary 1920 × 1080 display at 125% scale reported 1536 × 864 DIP and a 1920 × 1020 physical work area. A missing display fell back to the primary. Restart preserved schema 3 settings and saved geometry while all auxiliary windows started closed. Physical multi-monitor, mixed-DPI and hotplug behavior were NOT TESTED.                                                                                                                                              |
| Recovery and shutdown                                                              | Global Ctrl+Alt+Shift+H fired with Media Player focused and closed all three visual windows. Repeated presentation opens used one window. Closing Control Centre with all visual windows open exited the dev command with code 0. Computer Use, process checks, and listener checks found no remaining Lyricz windows, application or test WebView processes, or listeners on 1420 and 48327.                                                                                   |

The Computer Use results contain representative screenshots of the three presentation modes, floating lyrics and the transparent edge lighting over ordinary applications. Packaging and final performance benchmarking were NOT TESTED.

### Preliminary resource samples

Windows dev build, isolated WebView profile, one 125% display, settled local-fixture state. The sampler took one three-second process-tree CPU delta and a memory and GPU-engine snapshot per configuration. CPU uses one logical core as 100%. Summed working set includes shared pages. GPU engine snapshots exclude DWM and can miss brief spikes.

| Configuration     | Processes | CPU, one-core % | Working set MiB | Private MiB | GPU engine % |
| ----------------- | --------- | --------------- | --------------- | ----------- | ------------ |
| Control Centre    | 7         | 0.00            | 453.1           | 191.5       | 0            |
| Lighting only     | 8         | 0.00            | 567.8           | 268.8       | 0            |
| Lyrics only       | 8         | 0.52            | 561.9           | 261.4       | 0            |
| Presentation only | 8         | 2.60            | 562.6           | 258.0       | 0            |
| Combined          | 10        | 0.00            | 738.2           | 356.8       | 0            |

## Phase 4 verification

| Command or check                                                                   | Observed result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo fetch --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc` | Resolved and downloaded the SQLite, HTTPS, parsing, and normalization dependencies after proxy retries. Rust checks used the process-local Cargo PATH and offline Cargo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `npm.cmd run typecheck`, `npm.cmd test`, and `npm.cmd run check`                   | TypeScript, formatting, lint, and Vite production build passed. All 17 frontend tests passed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `npm.cmd run rust:check`                                                           | rustfmt, Cargo check, and Clippy with warnings denied passed. All 31 Rust tests passed. Automated tests used deterministic sources and did not require the network or a media player.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Live LRCLIB integration                                                            | An HTTPS metadata-only API probe returned candidate records. The native app returned a genuine miss for a silent test fixture, then manually searched for traditional “Auld Lang Syne” and retrieved LRCLIB record 12198974. The app parsed 36 line-timed Lyricsfile cues. This verified live search and selected-record retrieval. The silent fixture was a controlled test association rather than the recording represented by the LRCLIB result. No remote lyric text was printed in test logs.                                                                                                                                                                    |
| `npm.cmd run tauri -- dev` with isolated settings and database                     | Verified local media detection in Windows Media Player. The native file-input path imported enhanced LRC and plain UTF-8 text. Computer Use inspected both lyrics windows. The paused fixture showed the same active line and authentic segment in both windows, tinted by album colors. Positive offset reached an instrumental gap in both. A negative track offset restored the earlier line. Resume, pause, and native forwards and backwards seek updates were observed. One narrow seek assertion did not settle. A retry observed the backwards native clock movement. All playback-changing commands were bound to the silent fixture in Windows Media Player. |
| Track changes and cache                                                            | Switching tracks cleared the old document before the new import. Plain lyrics rendered without timing. A live LRCLIB result remained usable from memory with online lookup disabled. Removing the selection restored automatic behavior and the negative cache. After restarting, the negative entry and imported enhanced-LRC override were still available along with the saved global −200 ms and per-track +125 ms corrections.                                                                                                                                                                                                                                    |
| Emergency recovery and shutdown                                                    | The global Hide All shortcut removed visual windows from Media Player. Closing Lyricz with both lyrics surfaces open removed all windows and exited the dev run with status 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

LRCLIB automatic success against a real matching audio recording and a live word-timed LRCLIB record were NOT TESTED. Authentic word highlighting was verified with an enhanced-LRC file and deterministic Lyricsfile fixtures. Offline mode and cache reuse were tested. A network outage and a real HTTP 429 were not induced.

`npm.cmd run tauri -- build --debug --no-bundle` built the Windows executable with the production frontend assets. An additional direct launch of that executable was NOT TESTED because the host rejected the standalone launch command with “blocked by policy.” Both native development runs had already completed. The final process and TCP checks showed no Lyricz process, test WebView, Vite process, or listener on 1420 or 48327.

## Phase 5A

- `npm.cmd run check` passed Prettier, ESLint, TypeScript, and the Vite production build. The production JavaScript was 301.94 kB (92.89 kB gzip) and CSS was 21.91 kB (5.86 kB gzip).
- `npm.cmd test` passed all 24 frontend tests, including the existing 17. `npm.cmd run rust:check` passed rustfmt, Cargo check, Clippy with warnings denied, and all 35 Rust tests, including the existing 31. The new tests are deterministic and use synthetic lyrics with no provider requests.
- `node scripts/build-emoji-index.mjs src-tauri/target/phase5a-unicode src-tauri/target/phase5a-unicode/emoji-en.regenerated.json` generated 170 entries and 275 associations. A SHA-256 comparison confirmed that the regenerated JSON was byte-identical to the repository copy.
- `npm.cmd run tauri -- build --no-bundle` exited 0 and built the optimized Windows executable at `src-tauri/target/release/lyricz.exe` (14,338,048 bytes). Runtime observations used the native development build. A separate launch of the optimized executable was NOT TESTED.
- `npm.cmd run tauri -- dev` connected to the Windows backend in two runs using the same isolated WebView profile and database. The actual Lyrics Studio file input imported the synthetic enhanced LRC against Silent Fixture One in Windows Media Player. Spotify playback was untouched.
- Windows Computer Use captured Off, Low, Medium, and High in Immersive Lyrics, plus the High floating overlay and Lyrics Studio preview. Native WebView probes observed total annotations of 0, 2, 6, and 12. At the paused second line, that was 0, 0, 1, and 3. Setting changes took effect without restarting playback. Identical High annotation IDs appeared across all three surfaces, and a repeated High selection reproduced the identical set. The entire serialized original lyrics document was identical across Off and High and after playback changes.
- Pause held at 12.20 seconds while cycling frequencies. Forward seek selected the mixed-script cue around 22 seconds and backward seek returned to the earlier cue. A 3.8-second native frame sampling run saw 27 distinct transform values during a line entrance after resume. Original enhanced-LRC token highlighting, combining characters, Hebrew, Japanese, existing emoji sequences, and multiline wrapping were visible. The native probes confirmed album-derived tint, Georgia, start alignment, custom white, and a static reduced-motion cue. Underlining distinguished the active token even with a white custom palette.
- After restart, the same local override loaded with 12 High annotations, Georgia, start alignment, custom colors, and reduced motion. Ctrl+Alt+Shift+H from Media Player hid both visual windows. Closing the restarted app with both visuals open exited with status 0. The filtered process check found zero Lyricz, test WebView2, or Vite processes and zero listeners on 1420 or 48327.

Preliminary measurements used `src-tauri/target/phase3-verification/resources.ps1` with three surfaces open, a paused local track, the Studio foreground, and nine Lyricz/WebView2 processes. Each CPU sample covered approximately three seconds. GPU is a point-in-time sum of engine counters for that process tree. It excludes the desktop compositor.

| Emoji mode | One-core CPU | GPU engines | Working set | Private memory |
| ---------- | -----------: | ----------: | ----------: | -------------: |
| Off        |        6.20% |          0% |   720.5 MiB |      365.7 MiB |
| High       |        6.72% |          0% |   694.5 MiB |      339.3 MiB |

The observed difference was +0.52 percentage points of one-core CPU, with no difference in the GPU snapshots. High was sampled first and had lower memory readings. These short, sequential development samples do not isolate annotation memory or establish an app-wide performance baseline. Sustained active-playback profiling, installer generation, and testing on a second display were NOT TESTED in Phase 5A.

## Phases 5B–5D

- Read AGENTS.md, roadmap, previous test evidence, shared renderer and catalogue. No external assets or provider calls were required for these original interpretations.
- Phase 5B ran npm run typecheck and node --test tests/rendering.test.mjs tests/settings.test.mjs. Fixed a widened catalogue key type and clamping behavior. 16 passed. A loopback Vite attempt timed out in WebView2. Used an embedded build and isolated WEBVIEW2_USER_DATA_FOLDER instead. Native contact sheet showed a split final letter in curved annotated tokens. Grouping same-token fragments corrected it.
- Phase 5C repeated the targeted tests (17 passed) and npm run build. The running initial window locked the debug output. A temporary named audit target built, but UI approval timed out. Its Cargo target declaration was removed. A later combined native inspection covered these five styles.
- Phase 5D repeated the two targeted test files (17 passed) and npm run typecheck. VITE_STYLE_AUDIT=profile with npm run build and cargo build --manifest-path src-tauri/Cargo.toml --offline --features tauri/custom-protocol embedded tests/audit.jsx. Computer Use captured the three groups with keys 1–3 and R for reduced motion in the actual 1120 × 760 Tauri window. All 19 rendered the synthetic lines, fixed moon annotation and selected word legibly. This directly exercises renderer components and bypasses the normal Studio, media bridge and provider. Screenshots were observed in-session. After inspection, adjusted point spacing, fixed reduced scene seed, palette mixing and plain fallback. Final pixel differences were not re-captured in those sheets.
- node --test tests/production.test.mjs initially caught token wrapping in the untimed fallback, then passed. npm test passed 28 tests. npm run rust:check with CARGO_NET_OFFLINE=true passed formatting, check, Clippy and all 35 tests. npm run build with no audit flag produced the normal index JS and CSS with no audit chunk.
- npm run format:check and npm run lint passed. cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol completed in 2m25s. No installer.

### Renderer fixture sampling

PowerShell Start-Process on target/debug/lyricz.exe with an isolated profile. Get-Process lyricz,msedgewebview2 in the launch session returned seven processes. For each scheduled configuration, used 100 times the change in summed CPU seconds divided by 30 and summed PrivateMemorySize64 divided by 1 MiB at each endpoint. Each 30-second window started about four seconds into a 35-second slot, subject to WebView startup delay. The fixture updates every 2.2 seconds. The reference and style samples are a single window. The combined sample uses the edge CSS in the same window. Computer Use confirmed Silk, Record, edges and automatic switching during this run.

| Configuration      | One-core CPU | Private MiB start |   End |
| ------------------ | -----------: | ----------------: | ----: |
| Reference          |       22.55% |             269.8 | 241.9 |
| Silk               |       31.93% |             237.8 | 243.6 |
| Constellation      |       32.29% |             246.5 | 252.1 |
| Record             |       24.95% |             249.1 | 241.5 |
| Record + edges     |       28.33% |             248.3 | 247.0 |
| Repeated switching |       34.01% |             247.4 | 275.2 |

These are approximate synthetic transition costs in a debug host while builds were running. No GPU, frame-rate, desktop compositor, separate lighting window or sustained media-session figures. Switching grew by 27.8 MiB. Longer repeated cycles are needed to assess retention. Alt+F4 returned application exit code 0. The immediate process snapshot still showed six WebView helpers, while the subsequent window inventory was clear. Full process teardown remained unconfirmed.

### Normal application

Rebuilt the debug custom-protocol target without VITE_STYLE_AUDIT, set WEBVIEW2_USER_DATA_FOLDER to target/phase5d-webview and LYRICZ_LYRICS_DB to its fixture.sqlite3 copy of the 5A database. Computer Use selected every gallery item in the normal Studio and verified each live preview label. Record persisted through navigation and restart. Immersive Lyrics opened. Ctrl+Alt+Shift+H sent to the main window did not dismiss the presentation. Hide all visuals did. Title-bar close exited 0 on both launches. Four seconds after the last close Get-Process lyricz,msedgewebview2 returned zero matches in the launch session. Get-NetTCPConnection -LocalPort 1420 -State Listen returned no rows. Session isolation limits this observation.

Start-Process on phase2-media-fixtures/fixture-1.mp3 failed to resolve a launcher. Diagnostics reported Windows media access denied (0x80070005) twice. No Spotify actions. Live word timing, all four real annotation frequencies, album-derived artwork and color changes, active floating and immersive playback, global shortcut outside the app, GPU and frame rate remain unverified in this run. Recheck these and repeated switching before Phase 6.

### Style screenshot samples

Ran `Get-Content -Raw src-tauri/target/capture-samples.mjs | node --input-type=module` twice from the project root (first frame, then remaining frames). Edge headless captured the production components with a synthetic cue and fixed emoji. Node verified 19 distinct 1600 × 900 PNGs in sample. Inspected all 19 together via a System.Drawing contact sheet. These stills do not test playback.

## Phase 5E review

**Gate remains open.** The 19 styles have renderer implementations. Live media access, native shortcut behavior and performance coverage still prevent Phase 6 sign-off.

### Evidence and scope

Open [index.html](../sample/Phase-5E/index.html) for the original and updated samples. The two sets use different synthetic text. The final directory contains 19 individual 1600 × 900 Edge screenshots of the production renderers. The checkpoint directory contains three moments per initial style, review contains the corrected Record sequence, and styles contains the first gallery pass. The [silent motion sample](../sample/Phase-5E/Checkpoint-motion.apng) combines 48 deterministic Edge frames at 100 ms intervals. It is a playback reconstruction, not a native screen recording or a frame-rate benchmark. Computer Use showed native screenshots in session but offered no video or filesystem export.

Reviewed the existing 19 samples and both local videos, example.mp4 and example1.mp4. Compared word hierarchy and bubble progression with [Verci](https://www.verci.xyz/) and artwork-led lighting with [Lumn](https://www.trylumn.xyz/). Kept the existing independent lighting. No third-party assets were added.

### Native comparison

Built the embedded comparison with VITE_STYLE_AUDIT=phase5e. Used Computer Use in the actual 1120 × 760 Tauri window. The first build lacked the new stylesheet. The styled four-way checkpoint exposed a duplicate particle outline. Changed glyph targets to measured word positions and reviewed the corrected frames before expanding the set. The remaining styles were inspected in groups using multiple changing frames on the same fixture. This was qualitative observation, without a frame-by-frame timing guarantee.

| Group | Renderers and observations                                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Visual moved words over a ribbon, Fisheye changed curved focus, Record moved between disc and type, Conversation advanced through fitted bubbles. |
| 2     | Ship tilted the typography plane, Fisheye Visual carried raised symbols, Wall filled outlined rows, Butter moved the phrase and highlight.        |
| 3     | Slot Machine rolled words, Silk brought text into focus, Codestyle typed along the cue, Codestyle Visual paired typing with moving trace bars.    |
| 4     | Branches lit word nodes, Web expanded strands, Constellation moved stars along the phrase, Magnetic Rose gathered into type and reformed petals.  |
| 5     | Transactions advanced a fictional feed, Map moved its marker and street grid, Notifications layered and expanded cards.                           |

Used Space, Left and Right for pause, resume and four-second seeks, T for line and untimed modes, R for reduced motion, E for emoji changes and C for a synthetic accent change. Observed mixed-script rendering and moving word focus. The four frequency levels have automated coverage. These checks did not inject a live provider result. The full interaction matrix was not repeated separately on every style.

Later adjustments included emoji clearance, initial demo cue selection, avoiding a selector conflict with Studio fields, caching particle buffers and the map plan, and playback-scrubbed reels. Retested the revised reels and particle styles in release Studio. Saved PNGs preceded the last buffer and reel adjustments. The first release launch that used direct shell invocation did not retain a window. Start-Process with WaitForExit kept the test session alive.

### Normal release

- The Studio preview ran with no player. Map persisted across restart. Verified the repaired Studio controls, Visual selection and maximized layout. The opt-in demo appeared on a windowed Map presentation, a transparent overlay and fullscreen Visual. Navigated to Settings through the visible overlay. Escape restored the fullscreen window and a second Escape closed it.
- The title-bar Hide all visuals button dismissed the overlay. Ctrl+Alt+Shift+H sent by Computer Use did not dismiss it or the fullscreen presentation. Physical keyboard and global shortcut behavior remain unresolved. Native title-bar close and Alt+F4 both worked. Earlier normal release runs returned exit 0 with zero Lyricz or WebView2 processes visible to the launch session after four seconds.
- Windows reported media sessions unavailable. Live track replacement, real album colour and artwork transitions, transport auto-hide during music, actual provider sync and per-track calibration, independent monitor behavior and real-player overlay transitions remain unverified. No WASAPI or Spotify Canvas work.

### Optimized sample

Used an embedded release Record fixture with VITE_PROFILE_5E=yes, default amount 60, medium emoji, one 1120 × 760 window on Intel Core i7-11800H, 16 logical processors. The 20.26-second process sample began about 12 seconds after launch. PowerShell Get-Process lyricz,msedgewebview2 in the launch session counted seven processes. Summed CPU rose from 4.734375 to 9.8125 seconds, approximately 25.06% of one logical core. Summed private memory rose from 244.79 to 276.62 MiB. This short run predates final buffer reuse. It cannot establish a steady-state memory ceiling.

A separate in-page requestAnimationFrame probe over 24 seconds observed 3,444 intervals with median 6.9 ms and p95 7.0 ms. This is callback cadence. Record intentionally limits painting to roughly 30 FPS at this intensity. Actual presented FPS was not measured. Get-CimInstance Win32_VideoController denied access and Get-Counter for GPU Engine utilization failed with c0000bb8. GPU load is unknown. Repeat measurements across styles, long switching sessions, paused and idle states on an unrestricted host before accepting the performance target.

### Checks and reproduction

- npm run build followed by cargo build --manifest-path src-tauri/Cargo.toml --offline --features tauri/custom-protocol produced embedded debug builds. Used cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol for the optimized runs. Rebuilt normal targets without audit variables. Used isolated WEBVIEW2_USER_DATA_FOLDER and LYRICZ_LYRICS_DB for release testing.
- node tests/capture5e.mjs used CHECKPOINT=1 for the quartet, CHECKPOINT=1 with REVIEW=1 for Record, no flags for first pass, FINAL=1 for the gallery and MOTION=1 for motion frames. One incomplete initial canvas frame was captured again with MOTION=1 and RETAKE=1. node tests/motion5e.mjs assembled the APNG. Inspected contact sheets with System.Drawing.
- node --test tests/phase5e.test.mjs passed its first four tests. Added a fifth for responsive layout and graphemes. npm test passed all 33 tests. npm run rust:check with CARGO_NET_OFFLINE=true passed formatting, check, Clippy and 35 Rust tests. The first npm run check flagged Markdown formatting in this report and the installation inventory. Formatted the touched files before the final rerun.
- The final npm run check passed Prettier, ESLint, TypeScript and the normal Vite production build. npm test passed 33 of 33 on the rerun. A Node verification script run with node --input-type=module matched the original filenames, verified 19 distinct final PNGs at 1600 × 900 and checked APNG chunk CRCs, sequence numbers and decompressed scanline lengths for all 48 frames.

## Phase 6

- Ran npm.cmd test and npm.cmd run rust:check with Cargo offline. All 36 frontend and 42 Rust tests passed including all previous cases. Rustfmt, Cargo check and Clippy with warnings denied passed. The first smoothing test checked silence before the partially filled FFT hop had cleared. The corrected test waits for an entirely silent window and verifies residual smoothed level and peak decay.
- Built with npm.cmd run build and cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol. Used Start-Process and WaitForExit with isolated WEBVIEW2_USER_DATA_FOLDER and LYRICZ_LYRICS_DB under src-tauri/target/phase6-verification. Windows Computer Use inspected the release UI. Native probes read compact snapshots and exercised settings in the isolated WebView.
- Ran node src-tauri/target/phase6-verification/tones.mjs. Windows Media Player played the generated 18-second WAV on Realtek speakers at 48 kHz. The strongest band moved from bass (94 Hz) to midrange (1100 Hz) to treble (8100 Hz). A threefold fixture amplitude change increased measured bass RMS from approximately 0.0041 to 0.0116. The beat count held at 20 through two seconds of silence, then advanced to 32 during 120 BPM pulses with estimates around 119–121 BPM. System volume and existing music playback were untouched.
- Verified enabled preferences after restart, capture on opening the panel, automatic idle on leaving, and resumed analysis after restoring the minimized window. WebView visibility alone initially reported visible when minimized. Added a native minimized/visible check and observed idle while minimized. Selected-player mode displayed Unsupported. A nonexistent pinned render ID produced Disconnected and returning to the default recovered Active. Only one output was available. Physical disconnect, Bluetooth, automatic hardware switching, multichannel hardware and Spotify isolation were NOT TESTED.
- Emergency Ctrl+Alt+Shift+H from Media Player dismissed the presentation, floating lyrics and edge lighting together. The native visibility flags were all false and only Control Centre remained after 600 ms. Repeated successfully from the focused presentation. Windows reported global registration successful. The Phase 5E failure did not reproduce. Physical keystrokes and simulated registration conflict were NOT TESTED. Added a foreground keyboard fallback. Normal exit with audio enabled returned 0.

### Optimized process measurements

Used src-tauri/target/phase3-verification/resources.ps1 for three-second CPU deltas across seven Lyricz/WebView2 processes. Percentages refer to one logical core. GPU figures are snapshots summed across process GPU engines. These short sequential samples include UI and WebView costs, exclude Media Player, and do not establish a steady-state ceiling.

| Condition                                         |    CPU | Working set MiB | Private MiB | GPU | Native updates/s |
| ------------------------------------------------- | -----: | --------------: | ----------: | --: | ---------------: |
| Disabled in Settings                              |  2.59% |           427.9 |       188.0 |  0% |                0 |
| Enabled, silent in Settings                       |  6.74% |           454.1 |       222.2 |  0% |              4.7 |
| Diagnostics visible, silence                      |  4.65% |           461.8 |       218.6 |  0% |               ~5 |
| Minimized                                         |  1.55% |           454.2 |       211.3 |  0% |                0 |
| Overview, diagnostics hidden                      |  0.00% |           482.6 |       228.6 |  0% |                0 |
| Active fixture, hidden meter with test consumer   |  6.21% |           478.6 |       224.4 |  0% |        25.5–27.3 |
| Active fixture, visible Settings before meter cap | 70.38% |           483.7 |       232.1 |  1% |             25.5 |

The test consumer renewed a single lease every 900 ms. WASAPI delivered 10 ms packets. Measured native drain and processing time ranged from 0.007 to 0.094 ms in the active hidden-meter sample. At 48 kHz the FFT window spans 42.7 ms and advances every 21.3 ms. End-to-end speaker-to-display latency and exact dropped sample counts were NOT TESTED. The hidden-meter sample and first playback reported zero discontinuities. One subsequent playback reported one discontinuity and continued. The disabled baseline predates the minimized-window guard. Skipping redundant silence paints reduced observed standalone silent diagnostics CPU from 19.67% to 4.65%.

The final build caps calibration display polling at 12 Hz while retaining the configured native target for shared consumers. Repeating active playback with Settings visible measured 63.10% of one core, 502.8 MiB working set, 267.5 MiB private, 1% GPU, 26.3 native publications/s at a 30 Hz target, 0.02 ms processing and zero discontinuities. This is still a significant visible-panel cost. Profile WebView painting and IPC in Phase 10. Native publication rates are best-effort limits. A final Alt+F4 while the audio snapshot reported active exited 0.

Phase 7 readiness is **YES** for system-output consumers. Use the shared snapshot independently of the calibration panel. Player isolation, additional hardware, and sustained performance validation remain open.

Final npm.cmd run check passed Prettier, ESLint, TypeScript and Vite. npm.cmd test passed 36 of 36 again. Get-CimInstance Win32_Process and Get-NetTCPConnection found zero remaining Lyricz or test-profile WebView processes and zero listeners on port 48327.

## Phase 7

All eight effects rendered on Windows at 1920 × 1080 and 125% scaling. PNGs and silent WebMs are in sample/Phase-7. Verified click-through, focus preservation, fullscreen, independent lyrics, persistence, context-loss fallback and Emergency Hide All. Local fixtures exercised audio and a 2.2-second album crossfade. Spotify, multiple physical displays and end-to-end response latency were not tested.

Three-second optimized process-tree samples on an i7-11800H with Intel UHD and RTX 3050 Laptop graphics. CPU is percent of one logical core. GPU is a summed engine snapshot.

| Condition                                 |    CPU | Private MiB | GPU |
| ----------------------------------------- | -----: | ----------: | --: |
| Disabled                                  |     0% |       184.5 |  0% |
| Static                                    |     0% |       238.2 |  0% |
| Music Sync at 30 FPS limit                | 21.16% |       263.2 |  5% |
| Music Sync at 60 FPS limit                | 27.45% |       264.9 |  9% |
| Music Sync with animated lyrics           | 41.34% |       365.9 |  7% |
| Studio minimized, desktop lighting active | 12.93% |       265.0 |  4% |
| Visual windows dismissed                  |  2.59% |       243.5 |  0% |

Phase 6 active capture with meters hidden measured 6.21% CPU and 224.4 MiB private memory. Phase 7 submitted 101 and 168 shader draws over 3.5 seconds at the two limits, with p95 intervals of 36.2 and 22.3 ms. Actual presented frames and dropped frames were not measured.

The optimized build passed. The frontend suite passed 41 tests and Rust passed 42 with formatting, check and Clippy. Phase 8A readiness is YES.

## Phase 8A

### Checks and evidence

- `npm.cmd test` passed 49 tests. `npm.cmd run check` passed Prettier, ESLint, TypeScript and Vite production compilation. Final JS was 361.59 kB and 116.89 kB gzip.
- `npm.cmd run rust:check` passed formatting, Cargo check, Clippy with warnings denied and 42 Rust tests. `cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol` passed. Ran src-tauri/target/release/lyricz.exe with a dedicated WebView2 profile. No installers built.
- Computer Use inspected native Studio and comparison. The local WebView2 probe used a temporary debug port for native WebView inspection. Before extending the four prototypes, `node src-tauri/target/phase8a/checkpoint.mjs` captured spaced frames. A separate captureStream video callback probe measured changes across 24–25 frames per prototype over about 1.2 seconds. All ten later produced changing canvas video samples over 14–15 intervals each. Reviewed native PNGs for all ten. See the [gallery](../sample/Phase-8A/index.html), including six silent clips. Combined.png composites consecutive captures of the active presentation and edge layers. Samples span development builds.
- `node src-tauri/target/phase8a/verify.mjs` compared two passes of 128 × 128 pixel samples from the procedural landscape. Initially Static Liquid matched Original. After freezing the ripple field, all ten hashes differed and repeated exactly, with zero subsequent draws in the observation windows and no WebGL errors. Native probes and evidence scripts are local ignored build artifacts.
- Verified two local GSMTC cover changes, zero additional Image.decode calls when returning from offline preview to the cached cover, quality switching, density 49 and size 110 retained across restart, both divider orientations, render width 465 → 500 → 465 on maximize and restore, and forced context loss to 2D and recovery. Disabling and re-enabling artwork changed active canvas count from one to zero and back.
- Existing synthetic calibration.wav exercised shared WASAPI. Beat IDs advanced from 4 to 15 during recording. Final shader samples showed bass falling from 0.274 to 0.003 as midrange rose from 0.012 to 0.694. Verified fullscreen Liquid with local calibration lyrics and edge lighting. Ctrl+Alt+Shift+H cleared all visual visibility flags. Exit code 0 with no remaining Lyricz or test-profile WebView2 processes.

### Optimized Windows measurements

Used `src-tauri/target/phase3-verification/resources.ps1` for three-second process-tree CPU deltas, private memory and summed GPU engine snapshots. Total CPU divides one-core values by 16 logical processors. Concurrent `node src-tauri/target/phase8a/timing.mjs 30` or `60` sampled WebGL submissions over 3.5 seconds. Grouped calls within 5 ms for comparison. Rate means artwork submissions per second. Late intervals exceeded 1.5 target periods. Three textures per active context, two covers and one glyph atlas. Each count is instances per submission. Studio used 465 × 465, fullscreen used a 1080 × 1080 artwork buffer. Liquid and combined rows were refreshed on the final release. Other rows are earlier optimized Phase 8A runs before the aspect ratio and highlight changes.

| Scene                       | CPU core % | CPU total % | Private MiB | GPU % | Rate | p95 ms | Late |   Instances |
| --------------------------- | ---------: | ----------: | ----------: | ----: | ---: | -----: | ---: | ----------: |
| Original static, settled    |          0 |           0 |       234.1 |     0 |    0 |      — |    0 | 1 on change |
| Microdots 30                |      18.09 |        1.13 |       248.3 |     3 |   30 |   34.9 |    0 |       16900 |
| Microdots 60                |      13.43 |        0.84 |       235.9 |     4 |   60 |   21.0 |    0 |       16900 |
| Codestyle                   |      19.17 |        1.20 |       236.3 |     1 |   30 |   35.1 |    0 |        3721 |
| Point Cloud                 |       9.84 |        0.62 |       245.1 |     4 |   30 |   35.3 |    0 |       54289 |
| Liquid                      |      10.34 |        0.65 |       267.2 |     1 | 29.7 |   35.0 |    0 |           1 |
| Liquid and Original         |      11.40 |        0.71 |       239.3 |     1 |   30 |   35.1 |    0 |       1 + 1 |
| Liquid, lyrics and lighting |      64.11 |        4.01 |       455.2 |    23 | 30.3 |   34.9 |    0 |   1 artwork |
| Hidden, Studio unmounted    |       1.03 |        0.06 |       239.2 |     0 |    0 |      — |    0 |           0 |

Phase 6 measured 6.21% of a core and 224.4 MiB with capture active. Phase 7 lighting at 30 measured 21.16% and 263.2 MiB. All three layers cost substantially more than either baseline. Short samples include WebView2 and monitoring overhead. The lower 60 Hz CPU sample does not establish better efficiency. No instability observed. Physical presentation rate and display drops, Spotify, multiple physical monitors, exhaustive 19 × 8 × 10 combinations and long-duration thermal behavior were NOT TESTED. Phase 8B readiness is YES for development.

## Phase 8B

### Verification

- `npm.cmd test` passed 55 tests including schema 8 migration, profile precedence, global defaults, validation, fallback, transitions, playback suspension and module independence. `npm.cmd run check` passed formatting, ESLint, TypeScript and Vite. JavaScript measured 380.02 kB, 123.62 kB gzip. `npm.cmd run rust:check` passed fmt, check, Clippy with warnings denied and all 44 tests including missing files, invalid image decoding and bounded video ranges.
- `cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol` passed. Ran src-tauri/target/release/lyricz.exe with a dedicated WebView2 test profile and temporary local debugging endpoint. Computer Use inspected the native picker and fullscreen clip. Local probes under src-tauri/target/phase8b exercised the optimized WebViews. [Gallery](../sample/Phase-8B/index.html) includes developer-build captures and final-build checks. CombinedArt and CombinedVideo pair separately captured active layers. Desktop samples contain only the transparent Lyricz layers. No personal desktop content is included.
- Verified solid colour, all four gradient variants, custom fallback palette, GSMTC album colours, original and Microdots artwork, a PNG selected through the native picker, muted MP4 playback, persisted track assignment, Automatic global fallback and Transparent routing. Exiting fullscreen resized presentation to 1051 × 680 CSS pixels. Switching fixture tracks showed two buffers during overlap and one after settling. Track video resumed on calibration playback and paused when Media Player paused. Verified 1920 × 1080 H.264 looping with no video audio, including a test file containing a 3 MiB free box that required more than one range. A nonexistent library ID and a deliberately truncated local MP4 produced an error and artwork fallback. An earlier incorrectly retimed test file stalled. Corrected the synthetic fixture timing before measurements.
- Verified synchronized local calibration lyrics over video and animated artwork, gradient with Constellation lyrics, fullscreen without lyrics, passive lyrics with lighting and independent lighting. A Computer Use click reached Settings through both overlays. Ctrl+Alt+Shift+H cleared all native visual flags. Normal exit returned 0. No Lyricz process or matching WebView2 subprocess remained.

### Performance

Optimized development samples on the Phase 8A Windows host, Intel i7-11800H, 16 logical processors, Intel UHD and RTX 3050 Laptop, 1920 × 1080 at 125%. `src-tauri/target/phase3-verification/resources.ps1` sampled the process tree for three seconds. GPU is a summed engine snapshot. `node src-tauri/target/phase8b/timing.mjs` sampled for 3.5 seconds concurrently. Gradient and artwork count grouped canvas submissions. Video uses requestVideoFrameCallback and browser playback quality counters. None measure physical display refresh.

| Scene                              | CPU core % | CPU total % | Private MiB | GPU % |   Hz | p95 ms |
| ---------------------------------- | ---------: | ----------: | ----------: | ----: | ---: | -----: |
| Local PNG                          |          0 |           0 |       383.6 |     0 |    0 |      — |
| Flow                               |       9.82 |        0.61 |       343.2 |     7 | 30.3 |   35.2 |
| Microdots                          |      12.94 |        0.81 |       367.1 |     8 | 30.0 |   35.2 |
| Current30 video                    |      10.35 |        0.65 |       422.1 |    43 | 30.0 |   35.3 |
| Current30 with lyrics and lighting |      40.36 |        2.52 |       510.9 |    26 | 30.0 |   41.7 |
| Hidden, visual windows closed      |       2.07 |        0.13 |       319.7 |     0 |    0 |      — |
| After ten source changes, paused   |      10.34 |        0.65 |       499.5 |     1 |    0 |      — |

The first variable-rate Tide test source had 40 encoded frames over 3.84 seconds. It yielded 9.1 callbacks/s and four reported drops out of 36 frames. For a controlled cadence the silent Current30 fixture uses 60 frames from Drift over two seconds. Standalone and combined samples reported zero drops out of 104 and 105 frames respectively and one and two loop wraps. Hardware decoder selection was not confirmed. After ten changes one video and one layer remained. Memory exceeded the standalone sample, so long-run stability needs profiling. Phase 8A combined Liquid measured 4.01% total CPU and 455.2 MiB. Combined video used less CPU and about 56 MiB more private memory in these short, different workloads. GPU snapshots are not averages.

NOT TESTED: physical presented FPS, hardware decoder selection, all codec variants, physical multi-monitor behavior, long soaks, live Spotify and every module combination. No behind-icons mode was implemented or measured. No supported Spotify Canvas route was identified. Phase 9 development readiness is YES.

## Phase 9

Windows optimized builds with an isolated WebView2 profile and lyrics database under src-tauri/target/phase9. Ran `npm.cmd run check` (Prettier, ESLint, TypeScript and Vite, 99 modules), `npm.cmd test` (64 passed) and `cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol` (passed). Ran the resulting lyricz.exe with Computer Use and a local WebView2 probe. See [native evidence](../sample/Phase-9/).

- Completed the tour. Opened the shared native tray menu through Quick access, played Silent Fixture One and selected Ship from favourites. Auto-play enabled lyrics and lighting. Applied Cosmic and observed Constellation, Aurora and album gradient. A custom preset and favourites survived restart.
- Ctrl+Alt+Shift+G toggled lighting. Reassigned to Y with the same modifiers and tested the new global key and persistence. Ctrl+Alt+Shift+H set native suppression. New playback stayed hidden until manual activation.
- Exported configuration and a preset through Save As, passed the exported files back through WebView input and confirmed import. Invalid JSON produced an error. Sign-in registration was absent initially, enabled and read back, then disabled and verified absent.
- Alt+F4 with close-to-tray left PID 28392 alive. A second launch restored that instance and exited. Explicit menu Quit exited with code 0. Verified track information, transport and progress in Minimal Player. Fixed WebView2 dragging with app-region. The final release restored the dragged position (691,302) and 440 × 460 size. Cleared isolated test preferences. Quit with the player open returned 0. Get-Process and Get-CimInstance found zero Lyricz and zero test WebView2 processes. HKCU Run contained no Lyricz value.

### Optimized Windows samples

Used `src-tauri/target/phase3-verification/resources.ps1` and `node src-tauri/target/phase9/timing.mjs` on Phase 9 builds before the final drag and power guard changes. i7-11800H, 16 logical processors, Intel UHD and RTX 3050 Laptop, 1920 × 1080 at 125%, on battery. Three-second tree CPU normalized to machine capacity, summed private memory, GPU snapshots and about 3.5 seconds of grouped canvas activity. Synthetic playback, analysis disabled. Submissions are not physical frame rates.

| Scenario                                | CPU % | Private MiB | GPU % | Canvas/s |
| --------------------------------------- | ----: | ----------: | ----: | -------: |
| Main, playing without surfaces          |  2.36 |       211.3 |     0 |        0 |
| Tray only                               |  0.23 |       248.0 |     0 |        0 |
| Tray and floating lyrics, no timed text |  0.35 |       271.5 |     0 |        0 |
| Tray and Aurora                         |  0.84 |       278.8 |     8 |     24.3 |
| Minimal Player and Overview             |  3.12 |       267.9 |     4 |     30.0 |
| Cosmic fullscreen, main hidden          |  4.42 |       432.9 |    34 |     30.3 |
| Same with Power Saver, Low quality      |  2.62 |       427.5 |    29 |     30.0 |
| Paused, inactive                        |  0.00 |       225.3 |     0 |        0 |

Main and tray trees had seven processes, one surface eight and combined nine. Warm WebViews retain memory. Combined lyrics produced 98 DOM mutation batches and Saver 89. The floating lyrics sample had none. Phase 8A combined Liquid measured 4.01% CPU and 455.2 MiB, Phase 8B combined local video 2.52% and 510.9 MiB. Workloads differ. Profile visible Overview CPU and retained memory further in Phase 10B.

NOT TESTED directly in Phase 9 — Windows notification-area icon clicks and timing, real sign-in, live Spotify, hardware suspend/resume, AC transitions, display sleep prevention, device hot-swap, physical monitor changes, forced renderer/GPU failure, a hung controller and long sessions.

Final `npm.cmd run rust:check` passed rustfmt, Cargo check, Clippy with warnings denied and 46 tests with zero failures. Phase 10A development readiness is YES with the native coverage limits above.

## Phase 10A

Inspected the Phase 9 executable, checked native studio motion and the fullscreen lookup state. The Phase 9 log overstates database isolation. WEBVIEW2_USER_DATA_FOLDER isolates WebView preferences. The LYRICZ_LYRICS_DB override is debug only. Release checks used existing SQLite storage without resets or lyric imports. Baseline offline Constellation and Microdots fullscreen with no separate edge window measured 33.71% of a core, 392.9 MiB private, summed GPU engines 14%, 30.0 grouped canvas submissions/s. Phase 10A with Aurora additionally enabled measured 54.31%, 492.3 MiB, 30%, 30.0/s. Minimal Rim studio measured 28.9/s. All use the Phase 3 resources script and Phase 9 timing probe.

npm.cmd run check and npm.cmd test passed (64). Corrected a lighting picker import. An initial test incorrectly assumed single light was in the index. Replaced with explicit phrases mapped to the CLDR light bulb and water drop entries. npm.cmd run rust:check passed (47). cargo build --release --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol passed. Native WebView captures in sample/Phase-10 include 19 lyric, eight lighting and ten artwork styles. The first recorder log referenced an expired variable after writing Aurora. Resumed remaining captures. WEBGL_lose_context simulation switched artwork to the fallback and back. Windows Ctrl+Alt+Shift+H cleared presentation and lighting and set suppression.

## Phase 10B

Windows WebView2, optimized custom protocol builds, 16 logical CPUs. For the same offline Constellation and Microdots scene, sampled three seconds of the entire process tree with phase10/tree.ps1 (Phase 3 method plus GPU memory). The Phase 9 timing.mjs probe separately groups canvas calls within 6 ms over 3.5 seconds. GPU figures sum engine counters at one instant. The machine was shared with other tasks. Separate launches, cache state and time-varying effects limit these comparisons.

| Scenario                | One core % | Machine % | Private MiB | GPU sum % | Shared GPU MiB | Canvas/s |
| ----------------------- | ---------: | --------: | ----------: | --------: | -------------: | -------: |
| Phase 9 fullscreen      |      33.71 |      2.11 |       392.9 |        14 |              — |     30.0 |
| 10B fullscreen          |      42.43 |      2.65 |       395.9 |        22 |            162 |     30.0 |
| 10A fullscreen + Aurora |      54.31 |      3.39 |       492.3 |        30 |              — |     30.0 |
| 10B fullscreen + Aurora |      48.02 |      3.00 |       468.3 |        22 |          190.3 |     30.0 |
| 10A Minimal Rim preview |      11.38 |      0.71 |       324.1 |         1 |              — |     28.9 |
| 10B Minimal Rim preview |      15.49 |      0.97 |       274.5 |         1 |           64.2 |     30.0 |
| 10B Current30 + Aurora  |      50.08 |      3.13 |       498.2 |        22 |          231.9 |        — |

Dedicated GPU counters returned zero. Draw cadence improved at some CPU cost. Neither the standalone CPU nor the preview CPU improved in these samples. Current30 was muted, 1920 pixels wide and looped from 365 to 520 total video frames with zero reported drops. A missing local ID recovered to Animated artwork. No proof of hardware decoding or physical presentation rate.

### Continuous run

Optimized 10B before dependency and final contrast changes. Main hidden, windowed 1051 × 680, timed offline demo, Constellation, Aurora, Microdots and 30 artwork changes. No live audio. Logged phase10/watch.mjs every 30 seconds and tree.ps1 roughly every minute. Last complete sample at 1620 seconds of a planned 1800. The application exited with code 0 for an undetermined reason, interrupting the observer. No matching crash event found. The 30-minute target remains unverified. No test WebView2 survivors.

- 48,468 grouped WebGL draw bursts (29.92/s), 18 gaps above 60 ms. No observed script errors or unhandled rejections. 90 texImage2D and zero bufferData calls after warmup. This does not count driver allocations or establish leakage bounds.
- 28 samples. Private memory 440.6 MiB initially, 490 peak, 436.7 final. Nine processes in the first and last samples. Average CPU 51.44% of one core or 3.22% of machine. Shared GPU memory 139.6–176.3 MiB. Some samples overlap compilation. No sustained upward trend observed.
- The late resource observer was lost at exit. No complete IPC total or end-to-end audio latency measurement. A separate debug Diagnostics sample recorded 14 audio_read requests over three seconds of silence. WASAPI system output reported 48 kHz. Switching to Overview returned idle after 3.5 s. No player isolation claim.

### Native checks and regression

Spotify was initially available through GSMTC with a paused timeline, artwork and advertised controls. Excluding it from the whitelist cleared selection and cover. No user playback actions were sent. On resumption no Spotify or Apple Music session was exposed. Opened fixtures.m3u in Windows Media Player. Ran phase10/media.mjs isolated against the debug custom-protocol binary with an isolated SQLite file. Automatic selection, explicit preference, whitelist, pause and frozen clock, resume, playing seek to 31 seconds, next, previous and artwork revision passed. A paused seek failed to update the reported clock. Plain, line and enhanced word imports and -150 ms track/+225 ms global offsets passed. Duplicate emergency assignment returned a conflict and restoring keys returned no errors.

npm.cmd test passed 67, npm.cmd run check passed. npm.cmd run rust:check passed 49 including loopback peer disconnect, invalid YAML, source timing and simulated display/scale recovery. The first parser build needed the deserialize feature. Cargo debug custom-protocol build passed. Control Centre hides unmount inactive panels. Keep independent contexts for click-through surfaces and independent monitors. Share audio analysis and focus on retained WebViews and IPC in future profiling.

NOT TESTED in this run — physical multi-monitor and mixed DPI changes, hot unplug, Bluetooth, audio device swap, resume from sleep, actual Windows login, shell restart, concurrent real players, direct notification icon click timing, playback with live Spotify, Apple Music, real online lyric matches, physical input-to-photon latency, forced hung process and display power release. No system settings were changed for these tests.

## Phase 10C

**RELEASE CANDIDATE — VERIFICATION LIMITATIONS** · 0.1.0 x64 on Windows 11 Home Single Language build 26300. Local artifacts only.

### Builds and security review

- Tauri icon generated a multi-size ICO from src-tauri/icons/lyricz.svg. Ran npm.cmd run tauri -- build --bundles nsis --ci. Tauri downloaded and hash-checked NSIS 3.13 and nsis-tauri-utils 0.6.1. Vite built 100 modules. Optimized binary and installer passed packaging. Get-AuthenticodeSignature reported NotSigned on the candidate builds. No signing requested or applied.
- npm.cmd audit returned zero findings. cargo audit was unavailable. Queried [OSV](https://google.github.io/osv.dev/post-v1-querybatch/) with only public registry package names and versions from Cargo.lock. Initial 441 packages flagged [RUSTSEC-2026-0459](https://rustsec.org/advisories/RUSTSEC-2026-0459.html), stale memory exposure from a crafted local database/WAL pair, and [RUSTSEC-2024-0449](https://rustsec.org/advisories/RUSTSEC-2024-0449.html), unmaintained unsafe-libyaml. Upgraded rusqlite 0.38 to 0.44, bundled libsqlite3-sys 0.36 to 0.41 and switched to serde-saphyr 3.2 with deserialize. The second query returned no matches for 448 registry entries. A scan cannot rule out unknown vulnerabilities.
- Reviewed CSP, Tauri capabilities, Rust command gates, media generation checks, JSON consent preservation, canonical local media lookup, diagnostics and online preferences. No shell capability, hardcoded credentials or raw audio transport identified. LRCLIB is opt-in, uses HTTPS and a client contact, enforces limits and rejects redirects. Live licensing clearance for redistribution remains open. Included Unicode and versioned dependency notices. No imported music or cover art in the installer.
- npm.cmd run rust:check passed after the last Rust change (50 tests). Frontend checks include formatting, ESLint, TypeScript, Vite and 67 tests. Final automated total 117. Known limitations below remain manual coverage gaps.

### Installer exercise

1. Verified no existing Lyricz registration or matching shortcuts. Ran the x64 NSIS installer /S with /D pointing to the project-local target/phase10/install and launched the installed app using a separate WebView2 folder. Verified Start menu and desktop shortcuts, current-user uninstall entry, both license resources, initial tour and skip. After Hide to tray a second launch returned 0 and restored the same PID 17208.
2. A live installed test exposed a stale timestamp on accepted seeks. Added a native anchor that preserves duplicate-sample rejection and yields to fresh player updates. Ran the rebuilt setup /S /UPDATE into the same test path. The updated binary differed from the standalone output by the three-byte NSIS package marker. Light theme preference, completed tour and Constellation persisted. This was a same-version update. Three rounds of studio changes, fullscreen entry, Escape to windowed mode and close succeeded. Native Hide All cleared the three visible flags and set suppression.
3. The first pause assertion compared the immediate projected value with a delayed player correction differing by about 13 ms. After allowing 600 ms for the native correction the clock remained fixed for the next 900 ms. Paused and playing seek anchors, resume, next, previous and changed artwork passed with the synthetic Media Player playlist. This verifies Lyricz's timeline, not speaker output.
4. Screenshot review caught incorrect dark surfaces in Light mode. Scoped the dark tokens to the theme cascade layer, rebuilt and installed again. Verified the new light screenshot, measured text and rail colours and repeated media checks. The final installed Performance scene measured 123.85% of a core (7.74% total), 670.5 MiB private, 258.3 MiB shared GPU, summed engine snapshot 87%, 50.6 grouped submissions/s. Power Saver measured 83.94% (5.25% total), 462.4 MiB, 190.8 MiB shared GPU, 41%, 30.0/s. After hiding visuals and entering the tray, 1.03% of a core (0.064% total), 307.2 MiB private and zero summed GPU. These are short samples. Performance missed the requested 60 and costs materially more at High quality. Warm tray memory remains significant.
5. Explicit Quit returned 0. No surviving test WebViews or Lyricz processes. Native uninstaller /S returned 0 and removed the test installation, shortcuts and uninstall entry without the data removal flag. Cleared the new test-only install-location key after checking its exact value. Startup was absent. No clean-machine, cross-version or missing-WebView2 scenario was exercised.

Computer Use worked during the initial review, redesigned interface inspection and global Hide All check. After resuming, the native pipe returned “The system cannot find the file specified. (os error 2)” including after reset. Installed UI assertions used local WebView2 instrumentation. No direct notification icon verification. The gallery identifies the shared menu capture as a Phase 9 archive. Current Windows sign-in, sleep, display, Bluetooth, physical click-through and live streaming checks retain the 10B limitations. No public publication or code signing. The standalone build still uses the OS WebView runtime and per-user data, so no portable mode is claimed.

## LRCLIB search fallback

Lyricz uses Windows media sessions for Spotify playback metadata. When an opted-in LRCLIB lookup returns no structured search candidates, it retries with a combined artist and title query. Automatic selection still requires the existing recording checks.

`cargo fmt --manifest-path src-tauri/Cargo.toml --check` passed. `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline lyrics::` passed 21 tests. Live Spotify-to-LRCLIB lookup was not tested.

## Immersive artwork and lyrics setup

The Immersive shortcut opens fullscreen. Album artwork sources render a centered cover with a palette-derived glow. LRCLIB stays opt-in. Enabling it supplies the project homepage if the contact field is empty.

`npm.cmd run check` and `npm.cmd test` passed (67 tests). `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol` passed. A headless Edge layout fixture using the production background CSS confirmed square dimensions, centering and an active shadow. The existing Lyricz instance was left running. Native fullscreen and live lyrics lookup were not retested with this build.

## Automatic LRCLIB setup

Settings schema 11 enables online lyrics with the public Lyricz project URL. The previous disabled setting with an empty contact migrates to this default. An opt-out saved in schema 11 survives reload and configuration import. Existing custom contacts are preserved.

`npm.cmd run check` and `npm.cmd test` passed, including all 68 frontend tests. Both LRCLIB v2 search forms returned HTTP 200 with the built-in user agent on synthetic queries. Live track matching and synchronization were not exercised.

## Playback polish and cover visibility

- `npm.cmd test` passed 70 tests including bounded entrance timing, seeking and cover placement. `npm.cmd run check` passed formatting, lint, TypeScript and the production build. `git diff --check` passed.
- `cargo fmt --manifest-path src-tauri/Cargo.toml --check` emitted no differences. `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --quiet` passed 50 tests.
- Sampled frames from all three local reference videos without audio. Headless Edge fixtures checked text bounds and reduced motion for ten kinetic and console styles. A synthetic canvas test sampled Map, Branches, Web, Constellation, Record and Magnetic Rose at 5%, 48% and 92%. All reproduced the middle frame after seeking back. Both particle programs returned zero WebGL errors.
- `node src-tauri/target/style-review/check.mjs art-1 art-4 lyrics-8100 lyrics-9750 album-10400` rendered the ten artwork and nineteen lyric styles at two times plus a conversation example. Inspected the resulting grids. A simulated Windows JPEG with a visible title initially produced blank album scenes in Edge. Removed the extra frame gate and kept the first artwork buffer visible. Rechecked `live-lyrics live-gap live-cover` with the same script. The cover and halo appeared in each and timed gaps showed no lyric text. One Edge process timed out after writing its screenshot. The repeat completed normally. The solid background test also showed the cover.
- The running app was left untouched. Computer Use returned an unrelated visible surface for the Lyricz window. Native Spotify thumbnail recovery, multi-monitor presentation and sustained hardware performance are unverified.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --target-dir src-tauri/target/style-review --features tauri/custom-protocol` passed. The final optimized executable is 16,652,800 bytes.

## Ship and Constellation playback

- Sampled frames of broken-lyrics-showcase.mp4. The lower scrollbar appeared at 4, 9.33 and 12 seconds. No audio synchronization measurement.
- npm.cmd test passed 74 tests covering both whitespace conventions, emoji, word timing, seeded positions and seekable connector progress. The first run caught missing style and density attributes. Restored both and retained the original tests.
- node src-tauri/target/style-review/check.mjs ship-10450 sky-9940 sky-10070 rendered synthetic word-timed screenshots in Edge. Confirmed stacked phrases and the connector just before and after a destination sparkle.
- node src-tauri/target/style-review/motion.mjs ran synthetic line-timed playback at 1280 by 720 in headless Edge. Ship recorded 856 animation callbacks over 5983 ms and Constellation 863 over 5969 ms. Both had a 7 ms p95 callback interval and zero scrollbar or missing-label samples. These are browser callbacks, not measured GPU presentations. Live Spotify and native display timing remain unverified.
- After correcting Markdown formatting, `npm.cmd run check` and `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --target-dir src-tauri/target/style-review --features tauri/custom-protocol` passed.

## Night sky, lighting and clock correction

- npm.cmd test passed 75 tests including playback projection for delayed snapshots. npm.cmd run check passed. cargo fmt --manifest-path src-tauri/Cargo.toml --check and cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --quiet passed (50 tests), including same-display versus second-display lighting routing.
- Headless Edge screenshots from node src-tauri/target/style-review/check.mjs showed the initial gradient mask was ignored. After correction, gradient-11070 and plain-11070 showed a local halo, dark edges, stars, a larger word area and visible lighting. desktop-11050 exercised the separate edge renderer.
- node src-tauri/target/style-review/motion.mjs injected a canvas gradient failure and dispatched contextrestored during synthetic line playback. Across 852 callbacks over 5.91 seconds, three lines appeared with no missing labels, scrollbars or uncaught errors. The intermittent native white screen was not reproduced. Live Spotify timing, real WebView2 context loss and desktop overlay stacking on Windows remain unverified.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Output is src-tauri/target/release/lyricz.exe.

## 2026-12-31 ? Six kinetic lyric styles

- `npm.cmd test` passed 78 tests, including reverse seeks, timed and estimated word positions, lens curvature, and independent icon preferences. `npm.cmd run check` passed formatting, ESLint, TypeScript and the Vite production build.
- `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --quiet` passed 51 tests including repeated emoji matches. The initial Rust format check flagged a long expression. After `rustfmt --edition 2021 src-tauri/src/lyrics/emoji.rs`, `cargo fmt --manifest-path src-tauri/Cargo.toml --check` passed.
- `node src-tauri/target/style-review/six.mjs 4570 6150 7480` rendered the six demo styles in Edge. Checked focus, opposite curves, icons, the wall, sweep and staggered drops. `node src-tauri/target/style-review/compact.mjs 4570` showed all six in reduced motion.
- `node src-tauri/target/style-review/preview.mjs` generated the animated fixture. After fixing a quoting error in the temporary harness, `node src-tauri/target/style-review/motion6.mjs` sampled 753 frames with changing states in all six styles, zero empty stages, page overflow or uncaught errors. Live Spotify, native overlay playback and full Verci animation cycles remain unverified.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Node verified both current dist/assets filenames (index-AI3mqNgl.js and index-DdfuVP7p.css) in src-tauri/target/release/lyricz.exe.

## Kinetic motion follow-up

- Computer Use opened Verci and showed successive main-menu preview frames for Fisheye, Visual, Fisheye Visual, Wall, Butter and Slot Machine. These samples informed the motion and layout. Exact timing, live Spotify sync and native overlay playback were not measured.
- `npm.cmd test` passed 80 tests including poster wrapping and reel staggering. `npm.cmd run check` initially reported a missing memo dependency for the Wall start index. Added it before the final build.
- In src-tauri/target/style-review, `node six.mjs 4570 6220`, `node long.mjs 5660` and `node compact.mjs 4570` provided Edge snapshots of the reel cascade, two-line Butter layout and compact reduced-motion rendering. `node preview.mjs` and `node motion6.mjs` exercised the demo across 513 frames. All six styles changed with zero missing stages, page overflow or uncaught errors.
- Final `npm.cmd run check` passed without warnings. `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Node confirmed index-DY46sN6S.css and index-wWoaY23S.js in the optimized executable.

## Three-line stacks, cube interior and progressive Butter

- Checked Butter in the running Verci preview. Successive frames showed partial letter entrances and earlier words remaining in the phrase.
- `npm.cmd test` passed 82 tests, including line grouping, progressive reveal, cube boundaries and repeatable turns. `npm.cmd run check` passed formatting, lint, TypeScript and the production build.
- Project-local Edge checks under src-tauri/target/style-review used `node six.mjs 5570 8275`, `node long.mjs 6650` and `node compact.mjs 4570`. Reviewed three full lines, a mid-turn cube, an incomplete two-line phrase and reduced motion. `node preview.mjs` regenerated the animated preview. `node motion6.mjs` sampled 468 frames with no missing stages, page overflow or uncaught errors. Live Spotify and the native display were not tested.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Confirmed the executable references index-CxlRjXs6.css and index-C_z2V3cF.js.

## Butter descenders, immersive Wall and magnetic styles

- `npm.cmd test` passed 82 tests. `npm.cmd run check` passed Prettier, ESLint, TypeScript and the Vite production build.
- Edge fixtures under src-tauri/target/style-review used original demo text and synthetic artwork. `node cubecover.mjs gradient-5570` showed the side-by-side layout at 1080 × 608. `node portrait.mjs gradient-5570` showed the centered stacked layout at 700 × 900. Checked album glow and fading cube edges.
- `node mag.mjs 6120`, `node mag-long.mjs 7630` and `node mag-compact.mjs 6620` showed single and double lines with visible descenders, particle travel, readable settled words and the restored compact canvas. The compact run logged an Edge profile access warning but exited successfully and produced the inspected screenshot.
- `node mag-preview.mjs` generated the standalone preview. `node mag-motion.mjs` sampled 852 frames with both WebGL fields present, zero detected errors or viewport overflow and zero through four completed words in each field. Real Spotify, WebView2 display and physical monitor behavior remain unverified.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Verified index-B7JjYLFf.js and index-dksJ2ajI.css in src-tauri/target/release/lyricz.exe.

### Record, Magnetic Rose and four Native Design styles

- Compared successive frames of Record, Magnetic Rose and Native Design in Verci on Windows. Money, Map and Notifications were absent from the available previews. Used the supplied descriptions for those three.
- `node --test tests/native-scenes.test.mjs` passed 2 tests. `npm.cmd test` passed 84 tests. `npm.cmd run check` passed formatting, ESLint, TypeScript and Vite.
- Local Edge fixtures in src-tauri/target/style-review/ used synthetic lyrics. Inspected the six scenes with `node native.mjs 15300` and compact layout with `node native-small.mjs 14700`. Generated Lyricz-scenes.html with `node native-preview.mjs`. The final `node scenes-motion.mjs` run sampled 833 frames, three cues, pointer input and zero through four formed words in both WebGL fields. No detected errors, missing fields or viewport overflow. Live Spotify and actual WebView2 playback remain untested.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Confirmed index-DBJ-ZVbS.css and index-FM0-nYZa.js are embedded in src-tauri/target/release/lyricz.exe.

## Motion scenes — Codestyle, Codestyle Visual, Branches and Web

- Inspected successive frames of the four installed Verci previews using the carousel. Used original code, a procedural spider and the local Lyricz demo lyrics.
- `node --test tests/motion-scenes.test.mjs` passed 2 tests covering grapheme timing, reverse seeks, icon preferences and node placement. The first full suite caught missing compact metadata and the long Unicode annotation fallback. After the fix, `node --test tests/production.test.mjs` passed and `npm.cmd test` passed all 86 tests.
- Under src-tauri/target/style-review/ the local Edge fixtures `node type.mjs 7370`, `node type-small.mjs 15260`, `node type-long.mjs 7880` and `node type-reduced.mjs 4270` produced desktop, compact, line-timed and reduced-motion frames. Reviewed branch tips, spider scale, word placement and previous-line clearance. Some runs logged Edge profile or sync warnings but returned success and produced the requested frames.
- `node type-preview.mjs` generated Lyricz-motion.html. The final `node type-check.mjs` run observed 488 frames across three cues, 20 typing states, both cursor states and changing pixels on both canvases. No detected page overflow or script errors. Live Spotify and native WebView2 playback were not tested.
- `npm.cmd run check` passed formatting, lint, TypeScript and the Vite production build. `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` succeeded. Verified both index-C9QbD_Ap.css and index-DHbMIHS-.js in src-tauri/target/release/lyricz.exe.

## Playback smoothing and map travel

- Reopened the Verci Windows carousel and inspected Silk, Codestyle, Codestyle Visual, Branches and Web. Compared word placement, cursor movement, previous-line focus and strand progression using previews only.
- Added cue progression and travel checks. The first targeted run missed a test import. Corrected it and ran `npm.cmd test` successfully (88 tests). `npm.cmd run check` passed Prettier, ESLint, TypeScript and Vite. A 180-line fixture had 123–302 map units between consecutive stops, rounded.
- In src-tauri/target/style-review/, `node flow.mjs 6740 7080` verified the rose's stem stayed in place after correcting an orbital return error seen in earlier frames. Edge reported a background sync warning and wrote the screenshots. `node flow-preview.mjs` and `node flow-profile.mjs` sampled eight simultaneous scenes in Edge. 641 frames, both magnetic scenes ready for 639, no detected errors or viewport overflow. Branches and Web each drew 639 times, with 95th percentile redraw gaps of 22 ms.
- `node pace-preview.mjs`, `node pace.mjs Lyricz-motion` and `node pace.mjs Lyricz-pace` compared the old and updated four-scene fixtures. The 95th percentile canvas redraw interval went from 28 to 14 ms for both Branches and Web. Maximum observed gaps were 82/83 ms before and 63 ms after. These are headless Edge canvas calls, not hardware frame presentation measurements. Real Spotify timing and native WebView2 playback remain unverified.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Confirmed index-D9L9Ebxw.css and index-AySE5WN_.js in src-tauri/target/release/lyricz.exe.

## Numbered editors and wider map

- `npm.cmd test` passed 88 tests. After correcting a TypeScript canvas nullability error, `npm.cmd run check` passed formatting, lint, TypeScript and Vite. `node --test tests/motion-scenes.test.mjs tests/native-scenes.test.mjs tests/production.test.mjs` passed 7 tests, including skipped gaps, compact Unicode and forward progress over 180 stops.
- In src-tauri/target/style-review/ inspected Edge screenshots from `node journey.mjs 19090 22850` after correcting tile seams and moving the route above the caption. Edge logged a background sync warning but produced the frames. `node journey-preview.mjs` and `node journey-check.mjs` exercised synthetic playback with line numbers present in both editors across all 783 samples, 53 distinct sampled map checksums, and no detected errors or page overflow. Live Spotify and WebView2 playback remain untested.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` passed. Confirmed index-DA1dqtyg.js and index-YuVu_PbI.css in src-tauri/target/release/lyricz.exe.

## Street-aligned route and status cleanup

- `node --test tests/native-scenes.test.mjs tests/motion-scenes.test.mjs` passed 7 tests including street alignment and marker positions at seven phases of each of 180 legs. `npm.cmd test` passed 89 tests. `npm.cmd run check` passed formatting, lint, TypeScript and Vite.
- In src-tauri/target/style-review/, inspected the compass, pin and frame using `node street.mjs 19320 14800` and `node street-mini.mjs 7200`. `node street-preview.mjs` and `node street-check.mjs` sampled 683 frames and 253 marker positions with no detected errors, label misalignment or overflow. `node street-app.mjs overview` showed onboarding. `node street-home.mjs home` used an in-memory onboarded fixture and confirmed the clean Overview in Edge. Edge logged background sync warnings but produced the images. Native playback and connection failures were not exercised.
- `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` initially failed to replace the running executable (Windows error 5). Verified the compiled binary and copied it to street-map. After the running process closed, the same command succeeded. Verified both index-DnBpJerQ.css and index-E6xGFsOl.js in the standard release/lyricz.exe.

## Immersive album comparison

- Ran `npm.cmd test` (89 passed), `npm.cmd run check` (formatting, lint, TypeScript and Vite passed) and `cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --quiet` (exit 0). Confirmed the release executable contains index-CXreEmMY.css and index-V5spGr8A.js.
- In src-tauri/target/style-review/ the initial `pairs.mjs` grids showed Map compressed beneath the cover. After switching to the bundled stylesheet and waiting for artwork, inspected all 19 styles at 1280 × 720 with and without artwork using `node poster.mjs review 40123 15300` and `node accelerated.mjs gpucheck 3 15300` for WebGL particles. Generated the comparison with `node gallery.cjs`.
- Portrait checks used `node poster.mjs narrow 42 7400 scene 720 1080` and `node poster.mjs portraitMap 4 7400 gradient 720 1080`. One scene capture had empty cover boxes. The foreground cover retry rendered correctly. Edge reported background sync warnings. These are headless snapshots with sample lyrics and artwork, not live Spotify or native WebView2 verification.

## Windows RC 2 packaging

- `npm.cmd run tauri -- build --bundles nsis --ci -- --locked` succeeded offline with the existing Cargo cache. Confirmed both production asset names in the optimized executable. The x64 NSIS package and executable are unsigned. No fresh install or launch was attempted during packaging.
- Published `v0.1.0-rc.2` at `4712a1c`. Checked local hashes with `Get-FileHash` against GitHub asset digests and SHA-256 of six unauthenticated downloads. All matched. `git ls-remote origin refs/tags/v0.1.0-rc.2` confirmed the source revision.
