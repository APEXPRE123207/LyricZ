# Lyricz 0.1.0 · Windows guide

## Install and start

Use the x64 setup program on Windows with Evergreen WebView2. Windows 10 and 11 x64 are the intended platforms. Only the Windows host listed in the test report was exercised. The installer targets your user account and can download Microsoft's WebView2 bootstrapper if needed. This build is unsigned. Verify its SHA-256 against the supplied inventory and follow your organization's Windows policies. No online account or automatic startup is required.

Open Lyricz from Start. Complete or skip the tour. Return to Settings → General for the tour, close behavior and tray click actions. Start with Overview and select a preset. The eight initial looks are editable. Manage presets lets you save, update, duplicate, rename, import and export. Star a style in its studio for quicker access.

## Playback and lyrics

Start a track in a player exposing Windows media controls. Use Settings → Media players for preference and allowed players. Media Player was tested with synthetic fixtures. Spotify exposed a session and artwork during testing. Playback controls, seeking and artwork depend on the player. Apple Music was not verified. If a paused seek does not move the clock, resume and seek while playing.

Lyrics Studio starts with a timed example. Choose Use live lyrics for playback. Enable the separate demo option to use sample lines in visual windows without a track. Import a UTF-8 TXT or LRC file up to 256 KiB for the current track. Enhanced timestamps support word highlighting. Line timing keeps the line clock and plain text stays untimed. Calibration adjusts display time without editing the imported file. A positive offset advances the displayed cue.

Online lyrics use LRCLIB automatically when a compatible player reports a track. Lyricz supplies its public project URL and sends track metadata to the provider. Turn off lookup under Lyrics Studio → Lyrics sources to use local files only. Check ambiguous results before selecting a match. Use material you are authorized to display.

### Type collection

- Ship stacks short phrases and lifts each word as it arrives. Adjust Perspective to change the tilt.
- Constellation draws a line to each new word. A star sparkles when the line arrives.
- Fisheye, Visual, Fisheye Visual, Wall, Butter, Slot Machine and Silk use lens distortion, ribbons, poster type and phrase motion.
- Codestyle, Codestyle Visual, Branches and Web trace cues through text or connected structures.
- Record and Magnetic Rose form words from particles.
- Conversation, Transactions, Map and Notifications place cues in moving message or route scenes.

Search by name or filter categories. Emoji frequency is Off, Low, Medium or High. Matching uses English terms and suppresses repetition. Reduced motion limits transitions.

Constellation adds a starry sky in the studio and immersive lyrics. Star density adjusts background stars and the strength of each arrival sparkle. Turn artwork off for the largest lyric area. Custom images and videos can cover the sky. Album gradient fades out around the cover to keep the edges dark.

If one song is consistently late, go to Lyrics Studio → Timing calibration and apply a positive track offset. Try +200 ms first. Line-timed lyrics estimate movement between words. For more accurate word timing use an enhanced LRC for that recording.

## Lighting, artwork and backgrounds

Lighting Studio offers Ambient Glow, Bass Pulse, Fluid Wave, Spectrum Edge, Orbit, Aurora, Beat Ripple and Minimal Rim. Select edges, monitor, palette and intensity. Ambient runs independently. Music Sync requires Settings → Audio analysis → system output. This includes other system sounds. It cannot isolate one player.

Artwork Studio offers Original, Microdots, Codestyle, Headliner, Stitch, Pixel Art, Halftone, Point Cloud, Liquid and Mosaic. Use the offline example, or play a track with cover art. Enable Compare styles, choose a second style and drag the divider. Double-click to recentre.

For the current album, turn on **Enable artwork** and leave **Use offline artwork** off. Immersive Artwork centers the cover. Immersive Lyrics places it above the words with Automatic's default artwork, album, solid or gradient backgrounds. A selected local image or video takes the stage in lyrics mode. If the player supplies no usable thumbnail, the illustrated landscape is a fallback. Timed breaks leave the lyric area clear.

Choose immersive lyrics or artwork, a presentation monitor and your preferred background. Options include an album gradient, local image or muted local video. If a file moves, select it again. Transparent desktop mode uses separate floating windows. Use edit mode to move lyrics. Drag the Minimal Player by its header. The app leaves the wallpaper and lock screen unchanged.

## Keyboard and recovery

Hold **Ctrl + Alt + Shift** with a letter. Reassign or disable global shortcuts in Settings → Shortcuts.

| Key       | Action                            |
| --------- | --------------------------------- |
| H         | Emergency Hide All                |
| O         | Open Control Centre               |
| L         | Floating lyrics                   |
| G         | Edge lighting                     |
| B         | Background                        |
| I         | Immersive presentation            |
| M         | Minimal Player                    |
| J / K / A | Cycle lyrics / lighting / artwork |
| P         | Play or pause                     |

Esc leaves fullscreen, then closes presentation. If a shortcut conflicts, use the tray menu or focus Lyricz and press the default emergency chord. Automatic activation stays suspended until manual restore. Explicit Quit closes the app even when close-to-tray is enabled.

## Performance and maintenance

Balanced targets 30 frames/s. Performance requests 60. Power Saver reduces quality, audio updates and parallax. Custom keeps individual settings. These are requested rates. Check Diagnostics for sessions, displays and analysis. Disable unseen surfaces or reduce blur and animation on battery.

Startup is off by default. Settings → Startup controls sign-in, minimized launch and restore. Disable it before moving or uninstalling the executable. Use Installed apps to uninstall. Export configuration locally before upgrading. Keep any option to remove application data unchecked to retain local settings. Preference resets leave lyric records intact. If startup fails, verify WebView2 and start a second time to restore the existing window. If there is no sound response, check the active output device and ensure a reactive surface is visible.
