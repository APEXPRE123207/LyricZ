# Phase 8A design references

Reviewed the local Record PNG and sampled the Aurora recording. Use dark negative space, a stable focal point and travelling colour. Online research used public descriptions and technical material. Instagram, Pinterest and Shadertoy yielded no usable direct visual reference. No third-party media or code was imported.

- [Lumn](https://www.trylumn.xyz/) describes switching cover treatments and dragging across the same song. Share one texture and timeline.
- [Codrops interactive particles](https://tympanus.net/codrops/2013/07/03/interactive-particles-slideshow/) describes stable particle targets with interactive displacement. Anchor each point to a sampled cell.
- [Three.js instanced points](https://threejs.org/examples/webgpu_instance_points.html) illustrates sprite instancing. Use procedural quad instances with vertex texture sampling and perspective.
- [Fluid Particles](https://github.com/dli/fluid) describes GPU PIC/FLIP. Use bounded analytic flow and travelling rings here. A simulated dye field is a Phase 10A candidate.
- [Dribbble cover animation](https://dribbble.com/shots/26258163--Animated-Album-Cover) describes restrained parallax. [Behance kinetic type](https://www.behance.net/gallery/227382057/Alfie-Templeman-Lyric-Videos) describes rhythmic deformation. Use local rotation and weight tied to image contours.
- [CodePen Spark](https://codepen.io/spark/264) describes music-driven WebGL experiments. Keep the autonomous time source usable without capture.

Three.js with React Three Fiber and PixiJS add scene management beyond this fixed pipeline. OGL, regl and TWGL would wrap a small number of WebGL calls. GSAP and Motion introduce extra timing machinery. WebView2 already supports the required shader operations on the test host. Direct WebGL adds zero library bytes, no extra scene graph or package maintenance and no new redistribution terms. No library was adopted or benchmarked. Licensing and maintenance would need rechecking before any future adoption.

## Phase 8B

Reviewed public descriptions and technical guidance. No proprietary artwork or code was copied.

- The earlier Verci and Lumn studies informed centered lyrics, quiet controls and separate edges. [Behance](https://www.behance.net/gallery/247614621/Music-App-UI-Design) and [Pinterest’s gradient guide](https://guide.pinterest.com/design/abstract-abstract-gradient/) suggested reserving negative space and limiting sharp boundaries around text. [Codrops](https://tympanus.net/codrops/2025/06/18/coding-a-3d-audio-visualizer-with-three-js-gsap-web-audio-api/) informed restrained grain and smoothed audio movement. Instagram required login and Shadertoy returned no useful results. No direct inspection of those animations is claimed.
- [Wallpaper Engine](https://docs.wallpaperengine.io/en/web/performance/fps.html) and [Lively](https://github.com/lively-community/lively/wiki/Performance) informed time-based animation, hidden suspension and using native video decoding. Retain the previous layer until its replacement loads. Allow a hard cut for reduced motion. Native WebView2 decoded our H.264 fixture, so there is no new graphics or media framework.
- [Microsoft IDesktopWallpaper](https://learn.microsoft.com/windows/win32/api/shobjidl_core/nf-shobjidl_core-idesktopwallpaper-setwallpaper) sets an image file by monitor. No supported live behind-icons surface was established. Avoid undocumented Explorer hosting. Existing transparent nonactivating overlays retain independent monitor selection.
- [Spotify Get Track](https://developer.spotify.com/documentation/web-api/reference/get-track) has no documented Canvas field. [Developer Policy](https://developer.spotify.com/policy) restricts synchronization of recordings with visuals. No authorized Canvas route was established. No Spotify credentials or network calls are added. Local selection is for authorized media only. Provider approval and rights review are required before a future service integration.

## Phase 9 Windows desktop

- [Tauri tray](https://v2.tauri.app/learn/system-tray/) and [global shortcuts](https://v2.tauri.app/plugin/global-shortcut/) support the native menu and key dispatch. Use nested favourites and playback groups, a shared menu in Quick access and explicit Quit. Keep emergency handling native.
- Reviewed [single instance](https://v2.tauri.app/plugin/single-instance/) and [autostart](https://v2.tauri.app/plugin/autostart/). This Windows-only phase uses one session event for both instance ownership and Control Centre activation, plus the documented [per-user Run key](https://learn.microsoft.com/windows/win32/setupapi/run-and-runonce-registry-keys). No service or elevated helper.
- [SetThreadExecutionState](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate) is thread-scoped. Keep the display request and release on the same worker. No changes to system-wide sleep preferences.
- Tauri and its global shortcut plugin are MIT or Apache-2.0. The Windows bindings are MIT or Apache-2.0. The Tauri tray feature uses the existing tray-icon and muda dependency family. No new frontend framework.

## Phase 10 audit and direction

Baseline at src-tauri/target/phase10/baseline.tar. Inspected the release, earlier sample folders and both silent examples. In example.mp4 the large cover competes with the floating palette. Keep the settings rail outside the stage. In example1.mp4 message stacking and route motion carry the reading order. Use a moving waypoint and a short pivot for each incoming card. No reference assets are bundled.

Priorities in order — put playback before utilities, widen the cramped stage, remove stale placeholder diagnostics, protect text over bright covers, give each family its own motion, then measure frame scheduling and hidden work. Retain the indexed glyph atlas, instancing, native SVG, CSS and WebGL2. Another scene graph (Three/R3F, OGL, Pixi) or GSAP/Motion would duplicate clocks, context ownership or layout work without solving the measured issues. No added runtime or font licensing burden.

- [Motion Type posters](https://www.behance.net/gallery/177220473/MOTION-TYPE-Typographic-posters) — study strong poster hierarchy and negative space.
- [Kinetic type](https://tympanus.net/codrops/2020/06/02/kinetic-typography-with-three-js/) and [motion trails](https://tympanus.net/codrops/2021/07/21/creating-a-typography-motion-trail-effect-with-three-js/) — spatial type, phase offsets and perspective. Preserve DOM text and the playback clock.
- [Spectrum](https://github.com/tadmn/spectrum) — separate spectral analysis from visual interpolation. Keep the WASAPI path.
- Verci and Lumn failed to load. Search results and technical descriptions were reviewed, not remote video playback. No claims of inspecting restricted social posts.

## Phase 10 distribution

Used the [Tauri Windows installer guide](https://v2.tauri.app/distribute/windows-installer/) and the local generated NSIS script to check per-user scope, shortcut creation and data removal flags. WebView binding license from the [upstream project](https://github.com/wravery/webview2-rs). Cargo metadata and the Windows normal dependency tree supplied versions for the included notices.

## Playback polish

Reviewed silent frame samples of the three local recordings. The opening of example.mp4 informed the square cover entrance and halo. The map and conversation sequence in example1.mp4 informed route travel, grouped replies, the fading outline and the 400 ms bubble pivot. The December 27 recording informed the short directional word trail and emphasis. References stay local. Conversation sides are a visual grouping, not speaker identification.

Read the [Codrops typography](https://tympanus.net/codrops/2026/11/10/kinetic-typography-gsap/), [particle](https://tympanus.net/codrops/2019/01/17/interactive-particles-with-three-js/) and [pixel distortion](https://tympanus.net/codrops/2022/01/12/pixel-distortion-effect-with-three-js/) discussions. Applied staggered entrances, curved particle paths and restrained displacement using the existing playback clock and WebGL2 renderer. No third-party animation code, assets or dependencies were added. Instagram video playback was unavailable.

## Ship and Constellation

Sampled broken-lyrics-showcase.mp4, including 3.65-4.45 seconds. Ship used an overshooting perspective stack. The [Instagram reference](https://www.instagram.com/reel/Df_IgoNvtPX/) exposed a thumbnail with a small stacked text block. Playback was inaccessible. Ship now balances a short phrase in place and lifts each word on the playback clock. Constellation uses seeded distant points, a traveling light and a starburst at arrival. Real timestamps take priority. For line-only lyrics, word lengths guide the animation within each cue. No new libraries.
