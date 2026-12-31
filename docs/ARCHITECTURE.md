# Architecture

## Phase 0

- `src/app` owns the React shell and its styles. `src/platform` wraps the Tauri IPC boundary. Vite serves the shell on loopback for development.
- `src-tauri/src/main.rs` starts Tauri. `src-tauri/src/commands.rs` exposes a single backend status command. It lets the desktop window verify IPC on demand.
- The browser preview renders the shell independently. Native checks run inside the WebView2 desktop window.

## Development commands

Run from the project root in PowerShell. If Rust was installed without changing PATH, make its proxies available to this shell with `$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"`.

- `npm.cmd ci` installs locked frontend dependencies.
- `npm.cmd run check` verifies frontend formatting and lint and builds the frontend with TypeScript checks.
- `npm.cmd run rust:check` verifies Rust formatting, checks compilation, runs Clippy, and runs Rust tests.
- `npm.cmd run tauri -- dev` launches the desktop dev window. Diagnostics displays the backend connection and provides a **Check connection** button.
- `npm.cmd run tauri -- build --debug --no-bundle` builds the standalone debug executable at `src-tauri/target/debug/lyricz.exe`.

## Planned boundaries

- Rust will own GSMTC session state, WASAPI loopback capture, FFT analysis, SQLite persistence, and network access through extensible lyrics providers beginning with LRCLIB.
- React will consume playback state, timestamped lyrics, and compact audio features. Lyrics, lighting and artwork renderers will subscribe to the shared state independently and stop work when disabled.
- The Windows overlay layer will own window placement, DPI and monitor changes, and click-through behavior. Select Canvas, WebGL, or CSS per effect after measuring frame cost.

## Phase 1

- `src/app/App.tsx` owns the shell, navigation, Overview, Settings, and Diagnostics. `Studios.tsx` contains the three independent studio surfaces, `catalogue.ts` registers styles and effects, and `ui.tsx` contains shared controls.
- `settings.ts` defines the preference schema, defaults, and validation. `useSettings.ts` owns centralized React state and stores the versioned settings document in WebView local storage. Playback and audio state have no dependency on this store.
- `src/platform/desktop.ts` wraps native version, window APIs, and the existing backend status command. The `main` capability scopes window actions and version access to the main window.
- Run `npm.cmd test` with Node 22.18+ or the verified Node 26 toolchain to execute the frontend tests with Node's test runner and native TypeScript stripping.

## Phase 2

- The Rust media worker owns the Windows GSMTC manager and session timeline. It uses manager events for discovery and active-session events for track, playback, and timeline updates. It reconciles every four seconds when sessions exist and every 20 seconds when idle. Player preferences are saved by settings schema 2, which migrates schema 1.
- The worker exposes compact snapshots through an initial invocation and a window-scoped Tauri event. Session and track generations reject obsolete control or artwork results. The browser advances only the mounted playback control from a native position anchor using monotonic time. No audio is captured.
- Album art uses a separate bounded decode path and an eight-entry LRU. The frontend requests the active thumbnail as binary IPC when its ID changes. The media snapshot exposes reusable color stops and contrasting foreground and background colors.
- Later lighting and background renderers can consume this palette and artwork boundary without fetching media themselves. Smooth track-change transitions and optional beat-reactive intensity belong to the lighting phase. Background effects and legitimate optional track video with an animated artwork fallback belong to the artwork phase. The rendering surfaces must remain independently controllable and able to run simultaneously.

Phase 2 uses the documented [Windows media session manager](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessionmanager) and [native timeline properties](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessiontimelineproperties). Metadata also reconciles every 12 seconds for an active session. Artwork bytes are requested once per track activation or served from the cache.

## Phase 3

- The Rust visual manager owns three lazily created auxiliary WebViews with fixed labels. The immersive surface combines background, adjustments, artwork or diagnostic lyrics, metadata, and controls. Floating lyrics and edge lighting have separate windows because their input and Z-order differ from the presentation.
- The passive overlays are topmost, unfocusable, and click-through. Only explicit lyrics editing enables interaction. The editor saves monitor-relative geometry in device-independent pixels. Placement converts to physical bounds using the destination display's scale and work area. A bounded two-second topology check runs only while auxiliary windows are active.
- Settings schema 3 migrates player and app preferences from schemas 1 and 2. It saves display assignments and which modules Ambient Desktop should show. All visual windows start closed. Hide All destroys the auxiliary WebViews and brings Control Centre forward.
- Presentation artwork reuses the media engine's bounded thumbnail and crossfades between frames. The edge overlay uses CSS gradients with independent edge masks and transitions between custom properties. Renderer inputs support future reactive modulation without changing the native windows.

On Windows the passive surfaces use `SetWindowPos` with `SWP_SHOWWINDOW | SWP_NOACTIVATE` to preserve the foreground WebView. The lyrics editor explicitly shows and focuses its window only after editing is requested, then restores the click-through flags and returns focus to Control Centre.

## Phase 4

- A single Rust lyrics worker follows the authoritative GSMTC track generation. It serializes provider requests, cancels abandoned lookups, and rejects results from older tracks or requests. Tauri broadcasts compact status changes. Each visible renderer fetches the current document once per document ID and applies the existing playback clock to binary-searched boundaries.
- The versioned document stores the original text, source, match confidence, identifiers, timestamps, gaps, and an optional annotation list. Global, track, and source-file offsets are separate from timestamps. A positive offset advances display. Settings schema 4 migrates older application settings with online lookup off.
- Native parsing supports UTF-8 plain text, LRC, enhanced LRC, and the documented Lyricsfile 1.0 timing fields. A Lyricsfile token is timed only when real source timing is present and consistent with the line.
- Phase 5A generates deterministic annotations against inclusive token ranges, per line. An emoji remains a rendering decoration and inherits its source token or line timing. Annotations can cover single words or phrases without mutating the source document.

## Phase 5A

- The renderer contract separates source lines, stable tokens, annotation ranges, typography, viewport, palette, and frame sampling. The registry keeps one available DOM reference renderer outside the 19 planned production entries. Future styles can render against the same inputs and declare their backend, timing, emoji, and reduced-motion support.
- All surfaces project the GSMTC snapshot through the existing playback clock. A boundary timer updates React only when the cue or token changes. Short, cancellable animation frames sample that same clock and update compositor-friendly properties. Pause holds the animation position, seek reprojects it, and hidden surfaces stop their timers.
- The central Rust lyrics worker builds annotation sets from each original document and frequency. A bounded cache shares immutable results by document identity. WebViews receive a small annotation ID and fetch the same transient annotations once. A frequency or typography change does not rewrite a source document, persist decorations, or fetch lyrics again.
- The reference renderer uses grapheme-safe inline runs, Unicode direction per line, fallback fonts, and responsive DOM layout. Custom and album-derived colors, line spacing, weight, tracking, opacity, alignment, and reduced motion use settings schema 5.

## Phases 5B–5D — production lyrics

Original interpretations of the user-supplied combined brief and the existing catalogue. No claim of visual equivalence to Verci. One selected DOM renderer uses CSS transforms, inline SVG and a shared Stage in Reference.tsx. The style ID keys the component so a switch cancels the previous animation and removes its visibility listener. All layouts use the existing frame sampler. Cue-relative speed affects entrances only. Reduced motion settles each entrance and fixes scene geometry. No audio input or idle animation loop is added.

Settings store a partial map of per-style amounts (10–100, default 60). Only the selected style and its amount are needed by the Rust Appearance relay. An unknown style falls back to Reference. The Studio preview follows the selected live style. Inline annotations are grouped with their token before transforms. The overlay drops neighboring lines in compact mode. Untimed documents use shared plain text. The existing palette, artwork and separate lighting paths remain in place.

| Phase | Style                       | Layout and control                                    |
| ----- | --------------------------- | ----------------------------------------------------- |
| 5B    | Ship                        | Perspective entrance and receding neighbors, depth    |
| 5B    | Fisheye                     | Opposing arcs around a flat line, curvature           |
| 5B    | Visual                      | Centered line stack with icons, focus depth           |
| 5B    | Fisheye Visual              | Opposing arcs with inline icons, lens depth           |
| 5B    | Wall                        | Six inward-facing lyric panels, cube depth            |
| 5B    | Butter                      | Sequential word reveals with a light sweep, soft glow |
| 5B    | Slot Machine                | Three staggered reels with a changing icon, travel    |
| 5B    | Silk                        | In-place word focus with soft history, focus depth    |
| 5C    | Codestyle                   | Timed grapheme reveal and red cursor, type glow       |
| 5C    | Codestyle Visual            | Timed typing with matched icons, type glow            |
| 5C    | Branches                    | Curved stem and offshoots, twig count                 |
| 5C    | Web                         | Animated spider and radial silk, connections          |
| 5C    | Constellation               | Offset lines with star paths, star count              |
| 5D    | Record                      | Rotating vinyl beside lyrics, grooves                 |
| 5D    | Magnetic Rose               | Swaying stem, leaf and petal particles, density       |
| 5D    | Native Design               | Message thread with a bubble per line                 |
| 5D    | Native Design Money         | Simulated payment per line, entry travel              |
| 5D    | Native Design Map           | Street route and attached lyric pin, camera travel    |
| 5D    | Native Design Notifications | In-app clock and playback ring, stacked alerts        |

Scene point generation is deterministic and capped at 32. These small scenes use SVG to avoid a second animation scheduler. The Native designs use no financial, map, notification or lock-screen services. Routine connection and storage status are confined to Diagnostics. Failures remain visible elsewhere.

## Phase 5E renderer

This section supersedes the earlier all-DOM and SVG scene descriptions. The style registry retains the original configuration keys and advertises the main drawing backend. All renderers retain an accessible DOM text layer.

- LiveLyrics samples the existing playback anchor, offsets and lyrics index. Demo uses the same sampleFrame function with a looping synthetic anchor. Each mounted demo starts at its own cue. The original fixture and its deterministic annotation examples are separate from the Rust provider and emoji engine.
- The scene layout estimates available space using viewport dimensions, grapheme clusters and wider scripts. Reference groups token fragments around annotations. React changes the cue at boundaries. The animation loop reads the current playback position and writes transforms, highlights and timed reveal fractions directly. The slot reels use paused Web Animations with playback-controlled currentTime. Hidden and offscreen stages stop requesting frames. Paused and reduced scenes paint their sampled pose and stop.
- MotionStage samples wordScore against playback time. Silk reserves word positions and animates focus and opacity. Both code views number non-gap lines and show up to three previous rows. Codestyle reserves the untyped suffix to avoid reflow and reveals grapheme clusters beside one red cursor. Codestyle Visual uses the per-style icon switch. Branches and Web draw one node or strand per word on a resolution-capped canvas. The main line advances through each full cue while the next connection grows in advance. Cached Path2D geometry and label widths survive clock updates. Longer lines use consecutive groups sized for the viewport. Reduced motion uses a complete static pose or annotated text for long lines.
- Canvas 2D also handles star paths and map routes. The street plan is drawn locally and cached per canvas. The map draws a continuous strip of shoreline from cached tiles. The street blocks, route vertices and marker all use the same tilted grid. Each lyric follows its pin above the end of the blue path. Progress depends on cue duration and speed. Seeking restores the same route position. Record and Magnetic Rose use WebGL2 points with deterministic angular sampling, a glyph mask from measured words, reusable typed arrays, shader programs and vertex buffers scoped to each canvas. Particle count depends on area and intensity and is capped at 20,000. The DOM remains visible if WebGL2 is unavailable. The shader reads the start and end of each word from the glyph mask vertices. Dots follow circular paths into glyphs and back around the record spindle or bloom center. The stem and leaves stay anchored. Adaptive mode follows animation frames, with explicit 20 and 30 FPS settings preserved. Reduced motion uses static text. Both shapes part around the pointer and replenish as the words settle.
- NativeStage derives the visible history from the current lyric index so seeking also rewinds the conversation, simulated payments and notification stack. The clock uses local time. These displays run entirely inside the renderer without payment services or OS notifications. The map uses an procedural waterfront illustration inspired by San Francisco in walk.ts. It needs no network, map key or user location and is intended for illustration only.
- Existing preferences still reach the Rust backend through configureLyrics. The new visual-only settings use validated browser storage under lyricz.stage.v1, storage events between WebViews and a same-window subscription. Restore defaults resets these too. No schema or provider migration.
- VITE_STYLE_AUDIT=phase5e selects the synthetic comparison entry for development. VITE_PROFILE_5E=yes selects a single Record timing probe in that entry. Leave both unset for normal builds. The release renderer does not require the audit entry or any test fixtures beyond Paper Harbour.

## Phase 6

One Rust worker owns a COM apartment and a shared-mode WASAPI loopback client for the active render endpoint. It checks endpoint identity every second, follows the default unless pinned, and retries failed connections every two seconds. The worker releases acquired packets on its own thread, stops the client before leaving COM and joins on exit. The 100 ms endpoint buffer is drained in bounded batches. The worker sleeps longer during silence and parks when there are no consumers.

The Windows application loopback API targets a PID and descendants. The current media session contract exposes the application user model ID, which can refer to several processes. A reliable session-to-process mapping is missing. The player option remains explicitly unsupported. Never infer a PID from a display name or silently expand capture scope. [Microsoft application loopback sample](https://learn.microsoft.com/en-us/samples/microsoft/windows-classic-samples/applicationloopbackaudio-sample/) · [Windows media session](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssession)

- Settings schema 6 adds enabled, mode, device ID, sensitivity, smoothing, attack, release, 5–60 Hz target and 32/64 spectrum bands. Only Control Centre can configure audio. A visible consumer renews a three-second lease per WebView via audio_read. Closing or hiding the panel unsubscribes. Multiple readers retrieve one latest snapshot without queuing frames. Future modules in the same WebView should share its subscription.
- Integer PCM (8/16/24/32) and floating point (32/64), including extensible formats, are normalized and averaged across channels. Opposite-phase channels may cancel. A 2048-sample Hann-windowed radix-2 FFT advances every 1024 samples. Spectrum cells hold maximum amplitude on logarithmic edges. Five energy sums split at 150, 500, 2000 and 6000 Hz. RMS, peak, exponential attack/release and peak decay use sample time.
- Positive spectral flux plus rising bass energy is compared to an adaptive baseline with sensitivity scaling and a 240 ms refractory interval. Consistent onset intervals produce approximate tempo and confidence. Beat ID is a stream-local counter. Strength decays between events. Gaps and device changes reset analysis history. The snapshot carries monotonic milliseconds since worker launch, device, status, raw and smoothed levels, energies, spectrum, onset count, tempo, silence, discontinuities, publication rate, packet duration and processing time. No sample buffers cross IPC. The media clock remains authoritative.
- A foreground key handler supplements the registered Windows shortcut. Both use the same Hide All action. The title-bar button remains available.

## Phase 7

Lighting Studio and the passive desktop overlay share one WebGL2 perimeter renderer with a Canvas fallback. Settings schema 7 migrates legacy effects. Music Sync interpolates the shared WASAPI analysis and the existing album palette without per-frame React updates. Static lighting settles and minimizing Studio stops its preview while desktop lighting continues.

## Phase 8A artwork

Artwork Studio and presentation mount the same WebGL2 engine. Each WebView caches four decoded covers by native artwork ID and lazily generates the seeded Solstice fallback. Rust retains its 384-pixel thumbnail limit. Preserve the previous image during pending cover changes. Animated track transitions mix two reusable textures over 650 ms. A third texture contains a locally rasterized glyph atlas. Mip levels support soft highlights. Each pane uses one instanced triangle strip draw, with cell positions derived from instance IDs. Liquid and Original use one full quad. Comparison shares the same time, interpolated levels, textures and viewport via complementary scissor rectangles. The divider and second selection last only for this Studio visit.

The Phase 7 approach of direct WebGL2 and a visibility-scoped Phase 6 audio lease fits the fixed pipeline. See [design references](DESIGN_REFERENCES.md) for alternatives. No external engine was adopted. Schema 8 preserves all five earlier style IDs and validated per-style settings. Version 7 lighting bypasses legacy migration. Shared settings propagate to presentation by storage events. Audio analysis remains native. The frontend smooths levels, weights band and spectrum energy, gates tempo on confidence and decays impulses from new beat IDs.

Low, Balanced and High cap the longest edge at 640, 1080 and 1920 pixels and scale instance counts. Silence in music mode caps animation at 15 Hz. Static and reduced motion redraw on changes only. Visibility, intersection and Studio minimization suspend work. On WebGL loss or initialization failure a separate 2D canvas displays the source. Restoration recreates GPU state. Unmount releases subscriptions, observers, textures, program and context.

## Phase 8B backgrounds

Settings schema 9 stores source choices, overrides and appearance extensions in scene. The existing native visual configuration still supplies fit, dimming, blur, opacity, saturation, monitor placement and transport. Earlier black backgrounds migrate to a solid source. Track identity uses normalized title and artist. Album identity uses album and artist. Metadata collisions remain possible. The local TrackVideoProvider resolves saved references only.

Only the main window can open the Windows file dialog. Rust canonicalizes the selection, checks the header and extension, and persists the path in a per-user SQLite library. Frontend settings contain random 128-bit references. Only the presentation WebView can load them through the lyriczmedia protocol. No general file URL or shell permission was added. Decoding is serialized and bounded to 64 MiB input, 12000 pixels per axis and a 192 MiB allocation limit. Images scale to a maximum 2560-pixel edge. Video responses use byte ranges up to 2 MiB. WebView2 handles looping and codec selection for muted MP4/M4V or WebM. The resolution limit checks display dimensions when media loads. No transcoding. Hardware acceleration depends on host support.

The active source and one outgoing layer share a presentation window. Load events gate transitions. Unmount cancels handlers, clears media sources, unloads video and disposes observers and renderers. In-flight native reads can finish. Canvas gradients draw at a reduced internal resolution. CSS composites colour, position and dimming. Artwork reuses the Phase 8A renderer. Effects read compact Phase 6 measurements only when needed. Video cadence is independent of the effects limit. Reduced motion freezes media. Ambient Desktop continues to use the existing click-through windows, with no Explorer or wallpaper mutation.

## Phase 9 Windows desktop lifecycle

- Rust owns the notification icon, menu, visibility, emergency suppression and global registrations. Quick access uses the same native menu. The main WebView publishes a compact menu model and handles settings, presets and automation. Native Hide All can dismiss the surfaces without a React round trip. Automatic requests are checked again under the visual runtime lock.
- A session-local Windows event signals the original process on relaunch. One worker waits on that event, samples AC status and holds a thread-scoped display request only with opt-in and native playback. Exit releases it. Sign-in uses the current user's Run value with a quoted executable and --login. A mismatched registration is left alone.
- Schema 10 preserves earlier custom performance choices. Saved preferences, the effective rendering snapshot and the editable preset library have distinct local storage keys. Battery and pause overrides are transient. A preset merges visual fields into current preferences, preserving machine settings. Portable exports omit private references. Full backups can include sensitive metadata. Neither reset nor preset import deletes SQLite records.
- The floating player reuses the presentation surface. WebView2 app-region handles header drag. Native bounds persistence is debounced and placement is constrained to the work area. Background operation keeps the controller alive for media and shortcuts. Hidden visual surfaces release rendering work.
- Enable Tauri's tray feature and use existing global shortcuts plus windows-sys bindings. This avoids extra startup, instance and UI runtimes for Windows. Platform-specific lifecycle code lives in windows_session.rs and desktop.rs.

## Phase 10

The desktop shell uses a shared finish stylesheet, original SVG mark, responsive typography, a single animated stage per studio and a preset strip. The lyrics renderer keeps source times immutable. Lens, perspective, spatial trails and particle convergence bind to the same playback sample. A successful Windows seek anchors the local clock until the next distinct native sample. The last sample identity survives the seek. Rejections never use the requested position. Reading shade derives from palette, source detail and dimming without per-frame pixel transfers.

Lighting uses a carried deadline to avoid resetting its cadence on every late animation callback. The diagnostics spectrum and numeric labels have different update limits. Hidden pages unmount their subscriptions. Separate WebViews remain necessary for distinct monitor placement and hit testing. React's root failure handler requests emergency dismissal on the controller and interactive surfaces. Native global dismissal stays independent of React.

Replaced serde_yaml_ng with serde-saphyr using only deserialize, and moved bundled rusqlite to 0.44. NSIS packages the Windows x64 binary for the current user and downloads a WebView2 bootstrapper if required. The original SVG is the icon source. Tauri uses its multi-resolution ICO for the binary, installer, uninstaller and tray. Keep the app identifier stable across installs. Release designation 0.1.0 RC retains the existing 0.1.0 file version.

### Kinetic lyric timing

KineticStage projects the shared playback clock onto word cues. Line-only sources use weighted interpolation. Wall maps groups of up to six words onto the inner faces of a CSS 3D cube. Playback drives seeded quarter turns so seeks reproduce the same view. Neighboring panels wrap at song boundaries. Reduced motion uses a flat stack. Butter reveals each word at its cue and recenters the growing phrase. Slot Machine offsets each letter within its reel. Fisheye and Visual styles show the previous, current and next lines, with word-level emphasis. Reduced motion uses unsplit words and skips animated transforms. Matched icons can repeat in Visual, Fisheye Visual, Butter and Slot Machine, with limits of 32 annotations per line and 4096 per song.
