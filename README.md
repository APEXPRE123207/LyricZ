<div align="center">
  <img src="docs/readme/lyricz-wordmark.png" width="480" alt="Lyricz">
  <h1>Lyricz</h1>
  <p><strong>I wanted lyrics on my desktop. Apparently that was a whole software project.</strong></p>
  <p>Synced lyrics, animated album covers and music-reactive lighting for Windows.<br>19 lyric styles · 10 artwork effects · 8 lighting effects · 0 subscription tiers</p>
  <p><strong><a href="https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/Lyricz_0.1.0_x64-setup.exe">↓ Download the Windows installer</a></strong></p>
  <p><a href="https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/lyricz.exe">Standalone EXE</a> · <a href="https://github.com/APEXPRE123207/LyricZ/releases/tag/v0.1.0-rc.2">Release notes</a> · <a href="https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/SHA256SUMS.txt">SHA-256 checksums</a></p>
  <p><sub>Windows x64 · RC 2 · Unsigned pre-release · Requires Microsoft Edge WebView2</sub></p>
  <p><a href="#installation">Installation</a> · <a href="#quick-start">First song</a> · <a href="#settings-map">Settings</a> · <a href="#the-three-studios">Studios</a> · <a href="#shortcuts">Shortcuts</a> · <a href="#troubleshooting">Help</a></p>
  <img src="docs/readme/immersive.png" width="920" alt="Immersive Lyrics playing the original Paper Harbour demo over a sunset landscape">
</div>

## Installation

**Download one of these.** Installing both will not give you stereo.

| What you want                                    | What to download                                                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A regular Windows app with a Start menu shortcut | **[Lyricz_0.1.0_x64-setup.exe](https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/Lyricz_0.1.0_x64-setup.exe)** · Recommended                                           |
| Just the app, without an installer               | **[lyricz.exe](https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/lyricz.exe)** · Requires [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) |
| A new hobby involving Rust compiler output       | The source code archives on the [release page](https://github.com/APEXPRE123207/LyricZ/releases/tag/v0.1.0-rc.2). Everyone else can skip those.                                            |

### Install or update

1. If Lyricz is already running, right-click its tray icon and choose **Quit Lyricz**. Closing the window can leave it lurking by the clock.
2. Download the **setup** file above. Both builds are unsigned, so Windows may show an unknown publisher warning. Check the file before opening it. Stop if the checksum differs.
3. Run the installer and follow the prompts. It installs for your Windows account and can download WebView2 if needed. Allow internet access for that step.
4. Open **Lyricz** from Start. Updating from RC 1? The filename still says `0.1.0`. Use the **RC 2** link above and check the hash to tell the builds apart.

<details>
<summary><strong>How do I check the download?</strong></summary>

Open the folder containing the download in File Explorer. Type `powershell` in the address bar and press Enter. Run the command for your file.

```powershell
Get-FileHash .\Lyricz_0.1.0_x64-setup.exe -Algorithm SHA256
# Or, for the standalone app
Get-FileHash .\lyricz.exe -Algorithm SHA256
```

Compare the entire hash with the matching filename in [SHA256SUMS.txt](https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/SHA256SUMS.txt). Uppercase and lowercase are equivalent. A match confirms the file matches the release checksum. It does not sign the app.

</details>

<details>
<summary><strong>Using the standalone EXE?</strong></summary>

Save `lyricz.exe` somewhere permanent, then double-click it. It still saves preferences in your Windows profile, so carrying it on a USB stick will not magically transport your settings. Keep the [third-party notices](https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/THIRD_PARTY_NOTICES.txt) and [Unicode license](https://github.com/APEXPRE123207/LyricZ/releases/download/v0.1.0-rc.2/Unicode-3.0.txt) alongside it. To update, quit from the tray and replace the old EXE.

</details>

## Quick start

1. **Make sure it works.** Open **Lyrics Studio** and try the offline **Paper Harbour** demo. If you see a sunset, congratulations. You now have more production value than most of my meetings.
2. **Play your own music.** Start a song in a player that supports Windows media controls. Check **Overview → Now playing**. If a browser tab has hijacked the show, choose your player under **Settings → Media players**.
3. **Get the words.** In **Lyrics Studio**, click **Use live lyrics** if shown. Lyricz looks up the track through [LRCLIB](https://lrclib.net/docs.txt). No Spotify developer account, API key or ritual sacrifice required. For offline use, turn off online lookup in **Lyrics sources** and import an LRC file.
4. **Give the song a screen.** Choose a preset in **Overview**, then open **Immersive Lyrics**. Try **Map** with Artwork enabled to follow a lyric pin beside the cover on wide screens. Turn Artwork off for more map space.
5. **Make the edges dance.** Enable **Settings → Audio analysis → Entire system output**, then **Lighting Studio → Desktop lighting → Music Sync**. For moving cover art choose **Music reactive** in Artwork Studio. Yes, the Windows notification sound is technically part of the mix.

> [!TIP]
> **Your boss just walked in.** Press **Ctrl + Alt + Shift + H** to hide all visuals. In a fullscreen presentation, **Esc** leaves fullscreen and a second press closes the window. Explaining the spider is entirely up to you.

## Settings map

Eleven categories, because apparently I had some free time. Start with **Media players** for the wrong song, **Lyrics** for the wrong words, and **Performance** if your laptop has started taxiing down the runway.

| Category                    | What you can change                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **General**                 | Close to tray, assign single- and double-click tray actions, reopen the welcome tour, or quit. Playback rules can show or restore overlays on play, hide them on stop, pause animation with playback, dim lighting in silence, set an idle timeout or handle a missing session. Set the Minimal Player layout, auto-hide, seeking, pinning, size and position. |
| **Media players**           | Pick a preferred Windows media session and restrict which players Lyricz can use. Start here if the wrong player gets the spotlight.                                                                                                                                                                                                                           |
| **Appearance**              | Choose Dark, Light or System, change the accent and interface scale, follow system motion preferences or reduce motion, and enable or disable individual visual modules.                                                                                                                                                                                       |
| **Lyrics**                  | Open Lyrics Studio for text, styles, lyric sources and calibration.                                                                                                                                                                                                                                                                                            |
| **Lighting**                | Open Lighting Studio for display edges, colours and audio response.                                                                                                                                                                                                                                                                                            |
| **Artwork and backgrounds** | Open Artwork Studio for cover effects and immersive scenes. Presentation controls also let you choose the monitor and on-screen information.                                                                                                                                                                                                                   |
| **Audio analysis**          | Enable system-output analysis, choose an output device, and adjust beat sensitivity, smoothing, attack, release, update rate and spectrum bands. The signal comes from the Windows output mix. A notification sound can get a cameo. Capture runs locally and uses system output without the microphone.                                                       |
| **Shortcuts**               | Reassign or disable global shortcuts and see registration conflicts. Keep the emergency combo handy while experimenting with fullscreen.                                                                                                                                                                                                                       |
| **Startup**                 | Opt in to launching at Windows sign-in. Start in the tray, restore overlays, open the saved presentation, allow saved fullscreen or wait until playback starts.                                                                                                                                                                                                |
| **Performance**             | **Balanced** targets 30 FPS, **Performance** targets 60, **Power Saver** lowers render quality and analysis work, and **Custom** follows the studios. Enable Power Saver on battery or keep the screen awake during playback.                                                                                                                                  |
| **Diagnostics**             | Inspect backend status, media sessions, displays, visual modules and the audio spectrum. The spectrum is considerably more honest than “it should be working.”                                                                                                                                                                                                 |

**Backups and do-overs.** In **Settings → General → Configuration**, export or import your configuration or reset all preferences. Most categories also offer their own reset. Full backups can contain local metadata. Use a portable preset for sharing a look. Preference resets leave imported lyrics and media records in place.

## The three studios

### Lyrics Studio

For anyone who has spent ten years singing the wrong line with extraordinary confidence.

<p align="center"><img src="docs/readme/lyrics-studio.png" width="920" alt="Lyrics Studio showing Fisheye Visual, the original Paper Harbour lyrics and text controls"></p>

Search or filter styles, favourite the ones you’ll actually use, then tune each style’s main effect. Set font, size, weight, letter and line spacing, alignment, opacity, lyric and active-word colours, vertical placement, animation speed and frame limit. Visual, Fisheye Visual, Butter and Slot Machine share **Icons for matched words**. Leave it on to show repeated matches. Other styles offer emoji frequency in **Off**, **Low**, **Medium** and **High**, for every level of enthusiasm about putting a small moon next to the word “moon.”

- **Kinetic Type** includes Ship, Fisheye, Visual, Fisheye Visual, Wall, Butter, Slot Machine and Silk. In **Silk**, adjust **Focus depth** to change how softly each word comes into focus.
- **Motion Scenes** gives words a path to follow.
  - **Codestyle** types in sync in a numbered editor. The active row lights up under a blinking red cursor. Adjust **Type glow** for the late-night coding look. **Codestyle Visual** adds an icon beside each matching word when style icons are enabled.
  - **Branches** grows a winding line with a glowing node for each word. **Twigs** controls the smaller offshoots.
  - **Web** spins a strand per word around a moving spider. **Connections** adjusts the cross threads.
  - **Constellation** links words across a night sky. **Star density** changes the background stars.
- **Magnetic** sends vinyl dots and petals spiraling into the words, then back to the record or rose. Use **Adaptive** for display-paced animation. Move the pointer across either shape to part the dots. Tune **Grooves** for Record or **Particle density** for Magnetic Rose. Reduced motion gives you static lyrics.
- **Native Design** gives every lyric line a place in the story.
  - **Conversation** reveals words in blue and charcoal chat bubbles.
  - **Transactions** turns each line into a simulated payment on Windows. One pretend dollar per word. Finally, a chorus that pays rent.
  - **Map** follows a blue trail along an illustrated waterfront inspired by San Francisco. The route turns at intersections and the current lyric rides above the red pin. The compass and framing stay in place as you travel. Adjust **Camera travel** for a closer view and **Animation speed** for faster arrivals. Works offline without a map key.
  - **Notifications** stacks lyrics under a clock and playback ring. Everything stays inside Lyricz, so your actual inbox gets a break.

**Fisheye**, **Visual** and **Fisheye Visual** keep the previous, current and next lines in view and highlight the sung word. Fisheye bends the outer lines. **Wall** puts you inside a rotating cube of lyrics. Use **Cube depth** to bring more of the side walls into view. **Butter** builds a phrase one word at a time, and **Slot Machine** drops three words at a time. For the closest sync, use enhanced LRC. With line timestamps alone, these six styles estimate the timing of each word.

Live lyrics use **LRCLIB** automatically. Lyricz sends its public project URL and track metadata. To work offline, disable lookup in **Lyrics sources** and import a UTF-8 **LRC** or **TXT** file up to 256 KiB. Enhanced LRC supplies word timing, standard LRC supplies line timing, and plain text stays untimed. Use **Timing calibration** to fix early or late cues globally or for the current track. A positive offset moves lyrics earlier. There’s also a demo option for visual windows when no track is playing.

### Lighting Studio

Give your monitor the glow of an expensive LED strip without crawling behind the desk and meeting the dust colony.

<p align="center"><img src="docs/readme/lighting-studio.png" width="920" alt="Lighting Studio previewing Aurora with controls for palette, brightness and glow"></p>

Choose **Ambient Glow**, **Bass Pulse**, **Fluid Wave**, **Spectrum Edge**, **Orbit**, **Aurora**, **Beat Ripple** or **Minimal Rim**. Turn on **Desktop lighting** and choose the monitor and edges that should glow.

- **Motion** offers Static for a steady rim, Ambient for movement without an audio source, and Music Sync for playback response.
- **Appearance** offers album colours or custom stops, plus brightness, saturation, glow intensity, rim thickness, inward spread, opacity, corner softness and colour transition time.
- **Response** includes speed, motion and audio sensitivity, bass and beat influence, attack and release, and separate behavior on pause, silence or loss of the media session. Quality, frame limit, automatic quality and reduced motion control the workload.

### Artwork Studio

You paid for all those pixels. Put them on the payroll.

<p align="center"><img src="docs/readme/artwork-studio.png" width="920" alt="Artwork Studio with the original offline Solstice landscape, Liquid effect and playback controls"></p>

Use the current cover or the built-in **Solstice** landscape. Try **Original**, **Microdots**, **Codestyle**, **Headliner**, **Stitch**, **Pixel Art**, **Halftone**, **Point Cloud**, **Liquid** or **Mosaic**. **Compare styles** gives you a draggable divider, a second style and an optional top-and-bottom split. Double-click the divider to centre it.

Choose Static, Ambient or Music reactive, then tune quality, frame limit and reduced motion. Style-specific controls include density, element size, spacing, depth, distortion, quantization, palette and pointer interaction. Motion controls cover speed, intensity, sensitivity, bass and beat. Finish controls cover brightness, contrast, saturation, glow, scale, opacity and corner radius.

## Desktop modes and presets

Choose your level of commitment, from _I still need to see Excel_ to _Excel can wait._

- **Minimal Player** puts playback in a small draggable window. Use **Settings → General → Minimal Player** for pinning, compact layout and sizing.
- **Immersive Lyrics** and **Immersive Artwork** can open fullscreen on the selected monitor. Set whether to show the clock, date, track details or transport.
- **Ambient Desktop** combines floating lyrics and edge lighting. Pick their displays separately. Use the floating lyrics controls to change opacity and edit position.
- **Immersive backgrounds** can use solid colour, album gradients, still or animated cover art, local images, muted local or track video, or transparency. Use **Automatic** for track, album or artist assignments and configure their priority. Tune scaling, zoom, placement, dimming, blur, colour, transitions, motion, maximum video height and playback speed. Composition controls place the lyrics, set a safe margin and toggle a small cover or playback progress.

Pick **Minimal**, **Cinematic**, **Retro Terminal**, **Cosmic**, **Midnight**, **Particle Dream**, **Desktop Ambient** or **Focus** in **Overview**. In **Manage presets**, you can save, apply, rename, duplicate, update, delete, import or export. A portable preset leaves behind local file references, track assignments and monitor selections, so your friend gets the look without inheriting your filing system.

## Shortcuts

Hold **Ctrl + Alt + Shift** and press the letter. Change the defaults in **Settings → Shortcuts**.

| Key                   | Action                                              |
| --------------------- | --------------------------------------------------- |
| **H**                 | Emergency Hide All                                  |
| **O**                 | Open Control Centre                                 |
| **L** / **G** / **B** | Toggle floating lyrics / lighting / background      |
| **I** / **M**         | Toggle immersive presentation / open Minimal Player |
| **J** / **K** / **A** | Cycle lyrics / lighting / artwork styles            |
| **P**                 | Play or pause                                       |

## Troubleshooting

Before you reinstall Windows, give these a shot.

| Symptom                                          | What to try                                                                                                                                                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Now playing is empty**                         | Start playback, check the Windows media controls, then check the preferred player and allowed sessions. Windows Media Player transport passed with test fixtures. Spotify session discovery and cover art were observed. Live Spotify transport and Apple Music are still unverified. |
| **The lyrics are late or missing**               | Check the matched track and timing source. Import an LRC for that recording or adjust calibration. For online lookup, check the LRCLIB toggle and network connection.                                                                                                                 |
| **The lights are doing absolutely nothing**      | Enable Desktop lighting, check the chosen monitor and edges, then check **Diagnostics** for analysis. For **Music Sync**, select the actual Windows output device. Use **Ambient** to test the lighting without audio.                                                                |
| **The laptop fan has entered the mix**           | Try Power Saver, lower render quality or frame limits, and reduce video size or effects. The RC’s frame rates depend on hardware and scene complexity.                                                                                                                                |
| **I closed the window and Lyricz is still here** | Check the Windows tray. Use **Quit Lyricz** to exit, or turn off **Close to system tray** under General.                                                                                                                                                                              |

## Project details

[User guide](USER_GUIDE.md) · [Privacy](PRIVACY.md) · [Release notes](RELEASE_NOTES.md) · [Test report and RC limitations](docs/TEST_REPORT.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Architecture](docs/ARCHITECTURE.md)

<details>
<summary>Build from source</summary>

Install Node.js and npm, Rust with the MSVC toolchain, Windows SDK, C++ Build Tools and WebView2. Run these commands from the project root.

```powershell
npm ci
npm run tauri -- dev
npm run check
npm test
npm run rust:check
npm run tauri -- build --bundles nsis --ci
```

Find the installer under `src-tauri/target/release/bundle/nsis`. Use the Windows desktop build to validate media sessions, loopback analysis and the tray.

</details>

---

<p align="center">
  <strong>Made with the unwavering determination of someone who would rather build an entire desktop app than pay another monthly subscription.</strong><br>
  <sub>Money saved so far? Unclear. Hours spent? Please stop asking.</sub>
</p>
