# Lyricz product specification

Lyricz is developed for Windows first. It combines Verci-inspired synchronized animated lyrics with Lumn-inspired music-reactive ambient lighting and album artwork visualization. Lyrics, lighting, and artwork have independent controls and share Rust backend infrastructure. Low CPU, GPU, and RAM use is a core product requirement.

## Target capabilities

- Lyrics styles: Ship, Fisheye, Visual, Fisheye Visual, Wall, Butter, Slot Machine, Silk, Codestyle, Codestyle Visual, Branches, Web, Constellation, Record, Magnetic Rose, Native Design, Native Design Money, Native Design Map, Native Design Notifications.
- Artwork styles: Original, Microdots, Codestyle, Headliner, Stitch, Pixel Art, Halftone, Point Cloud, Liquid, Mosaic.
- Visual effects: screen-edge lighting, album color extraction, gradients, orbit ring, border glow, ambient wave, and equalizer.
- Media: Windows GSMTC for media detection and playback controls. Capture system audio via WASAPI loopback without microphone access.
- Lyrics sources: LRCLIB first, extensible fallback providers, and local lyrics import. Use word-level synchronization where the source genuinely supports it, with line-level fallback.
- Desktop integration: transparent click-through overlays, multi-monitor support, live previews, customization, system tray, and Windows installer.

Phase 0 covers tooling, the development scaffold, a desktop smoke check, and project documentation.

## Track-driven visuals

- Develop for Spotify, Apple Music, and other Windows players that expose compatible GSMTC sessions. Basic detection and playback controls require no provider credentials.
- Derive dynamic screen-edge gradients from the current album artwork. Transition colors smoothly when tracks change and let users opt in to beat-reactive intensity.
- Offer album artwork as an optional desktop background with blur, dimming, saturation, opacity, and scaling controls. Track-associated video backgrounds are optional and require legitimate, technically supported access. Fall back to animated album artwork when video is unavailable.
- Give backgrounds, lyrics, and lighting independent controls and allow all three to operate simultaneously.
- Spotify Canvas availability is unverified. GSMTC artwork is a still image and provides no Canvas retrieval contract. Use no undocumented access or protected-media extraction.

## Presentation modes

- **Control Centre** provides the six configuration pages.
- **Minimal Player** centers album artwork with a subtle matching glow, track metadata, and compact playback controls.
- **Immersive Artwork** presents large or fullscreen artwork or a supported track-associated video with unobtrusive controls.
- **Immersive Lyrics** places animated lyrics near the center over black, artwork, or supported video, with optional clock, date, and track information.
- **Ambient Desktop** displays independent screen-edge lighting and optional floating lyrics while ordinary Windows applications remain usable.

Use predominantly black surfaces, thin uneven album-derived edge gradients with soft inward falloff, smooth track transitions, and minimal controls. Lighting is independently configurable in all modes. Artwork backgrounds and lyrics can run together. Phase 3 supplies the window infrastructure and diagnostic previews for these modes.

## Emoji-enhanced lyrics

Phase 5A will add local, deterministic emoji matching based on Unicode CLDR annotations or an appropriately licensed equivalent. Match keywords and phrases, allow multiple keywords per emoji and multiple candidates per keyword, and rank by context. Suppress repetition and omit irrelevant, inappropriate, or visually disruptive matches. This feature requires no LLM or network inference.

| Setting | Display preference                                                             |
| ------- | ------------------------------------------------------------------------------ |
| Off     | No emojis                                                                      |
| Low     | Occasional high-confidence matches, approximately one every 2–4 eligible lines |
| Medium  | Approximately one per eligible line                                            |
| High    | Up to 2–3 per eligible line                                                    |

The frequencies are preferences or limits. Render emojis alongside associated words without changing the original text, timestamps, or playback cadence. Keep selections stable through seeks and playback. Recompute when lyrics or relevant settings change, support compatible styles, and respect reduced motion.

## Phase 5E visual presentation

Lyrics Studio opens on the original 24-second Paper Harbour fixture. Select a style to animate that renderer or choose Use live lyrics to return to the current track. The separate demo switch for visual windows defaults to off and supplies sample lines when no active session is available. The demo contains no audio, provider results or database writes.

Keep the 19 persisted names. Show Conversation, Transactions, Map and Notifications for the four Native Design entries. Support a separate custom word accent, vertical position, Adaptive, 30 FPS and 20 FPS limits, system or reduced motion, and the existing style controls. Adaptive is a target based on scene cost and intensity. Do not treat refresh callbacks as delivered frame rate.

The presentation uses the existing artwork controls, crossfade, perimeter lighting, monitor selection and auto-hiding transport. The overlay remains transparent and click-through outside editing. Keep the original word and line times, offsets, fallback modes and independent module controls. No recording, audio capture, video fetch, map service, real transactions or OS notification API is needed.

The release gate requires readable motion on native Windows surfaces and live-session checks. See TEST_REPORT.md for outstanding items. Visual refinement is deferred to Phase 10.

## Phase 6 audio

Audio analysis defaults to disabled. Settings and Diagnostics display live levels, a logarithmic spectrum, beat pulses, estimated tempo, confidence and capture health. Music Sync lighting uses the same analysis service. Select the Windows default or an active playback endpoint. System output includes everything mixed into that endpoint. Player isolation is marked unsupported and never silently switches to system capture.

The native service supplies compact measurements for future lighting, artwork, particles, backgrounds and typography. It never opens an input endpoint, saves recordings, or delivers samples to the UI. Audio timing remains independent of synchronized lyrics. The emergency shortcut is Ctrl+Alt+Shift+H. The Control Centre title bar also offers Hide all visuals.

## Phase 7 perimeter lighting

Lighting Studio previews Ambient Glow, Bass Pulse, Fluid Wave, Spectrum Edge, Orbit, Aurora, Beat Ripple and Minimal Rim. Its desktop switch shows or dismisses a single transparent, passive window on the selected display. Each edge has an independent mask. The preview remains available when the desktop effect is off. Visual windows start closed after restart.

Use Ambient for autonomous motion, Static for stationary illumination, or Music Sync with system audio enabled. Configure paused, silent and missing-session behaviour separately. The default album source crossfades between artwork palettes and uses manual colours when artwork is unavailable. Choose one, two or three stops. Custom colours have independent brightness levels.

Appearance controls include brightness, saturation, glow intensity, rim thickness, inward spread, corner softness, opacity and palette transition time. Motion controls include speed, sensitivity, bass and beat influence, attack, release and intensity. Performance controls include three resolution levels, automatic downscaling, 30 or 60 FPS limits and reduced motion.

## Phase 8A artwork

Artwork Studio uses the current album cover or an original offline landscape. Select Static, Ambient or Music reactive. Music response needs system output analysis enabled in Settings. Use the divider to compare two styles horizontally or vertically. Tune individual styles and shared motion, finish, quality and 30 or 60 FPS limits. Reset restores artwork settings. Artwork enablement stays independent.

Use album backgrounds for immersive lyrics, or display artwork in Minimal Player and Immersive Artwork. Preserve fit, fill, opacity, saturation, dimming, blur, monitor selection, transport and Emergency Hide All. Video playback, Canvas retrieval and wallpaper replacement are outside Phase 8A.

## Phase 8B immersive backgrounds

In Artwork Studio, use Immersive backgrounds to select a solid colour, album gradient, original cover, animated artwork, local image, muted local video, track video or transparent desktop. Automatic applies saved overrides in the chosen order, then the global default, then animated artwork. Profiles remember the source, palette and local references. Appearance and performance controls are shared. Missing media falls back to the artwork layer when enabled.

Use Immersive Lyrics or Immersive Artwork for backgrounds. Minimal Player keeps its compact cover. Transparent uses Ambient Desktop and its floating lyrics and lighting switches. Fullscreen ambient viewing uses the selected presentation monitor. Wallpaper replacement, Explorer parenting, lock-screen modification and Spotify Canvas retrieval are excluded. Video audio stays muted. Use Ctrl+Alt+Shift+H to dismiss visual windows.

## Phase 9 desktop experience

Quick access opens the tray menu, floating player, immersive presentation and editable preset library. Each studio lets users star styles and promote a favourite. The tray offers track information, available media commands, overlays, backgrounds, favourites, presets, Emergency Hide All and explicit Quit. Closing exits unless close-to-tray is enabled.

Settings organize startup, keyboard shortcuts, performance and module configuration. Sign-in launch, automatic overlay activation, automatic fullscreen and Keep Screen Awake are opt-in. Start minimized applies to sign-in launches. Playing, stopped, idle and missing-session rules are independent of manual presentation launch. Emergency Hide All suppresses automatic launches until a deliberate restore. Ctrl+Alt+Shift+H remains a foreground fallback.

The skippable tour explains metadata lookup and local system-output analysis. No account is needed. Portable presets exclude local background references, track assignments, monitor IDs and audio devices. Configuration backups may contain private metadata and should be kept local. Preference resets leave the lyric database and imported references intact.

## Phase 10 release candidate

Lyricz 0.1.0 targets Windows x64 with Evergreen WebView2. The Control Centre puts the player and preset strip first, with a searchable lyric catalogue, a compact lighting picker and keyboard-accessible comparison slider. The four-bar mark represents playback and is independent of the cover. Light, Dark and System share layout and contrast-aware controls. One active preview per studio keeps background work limited. Source-derived word timing and manual offsets remain distinct from choreography. See the [user guide](../USER_GUIDE.md) for setup and the [report](TEST_REPORT.md#phase-10b) for measured limits.
