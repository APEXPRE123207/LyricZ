# Lyricz 0.1.0 RC

**RELEASE CANDIDATE — VERIFICATION LIMITATIONS**

This is a local Windows x64 candidate. The executable and NSIS installer are unsigned. The setup program installs for the current user. Use the supplied SHA256SUMS.txt before installation. The separate executable uses Windows profile storage and requires WebView2. It is not a self-contained portable distribution.

## What's included

- A playback-first Control Centre, illustrated preset strip, original four-bar icon, theme-aware controls, studio search, comparison and revised onboarding.
- 19 lyric designs, four emoji frequencies, eight lighting effects and ten artwork treatments. Local still and muted video sources, timed demo, transparent overlays, immersive scenes and Minimal Player.
- Windows media transport, optional LRCLIB, local lyrics and offsets, system-output analysis, tray, global shortcuts, startup options, favourites, eight starter looks and power profiles.
- New lighting scheduler, slower diagnostic label updates, accepted-seek clock correction, contrast-aware lyric shading, updated SQLite and a replacement YAML reader.

## Verification and limits

67 frontend and 50 Rust tests passed. Per-user installation, shortcut creation, launch, settings retention on same-version replacement, silent fixture controls, visual dismissal, exit and uninstall were exercised. The 27-minute combined run ended with exit code zero before the requested 30 minutes. Cause undetermined. It predates the last dependency, theme and seek fixes. A final short Performance run reached 50.6 grouped canvas submissions/s and Power Saver 30.0/s. Physical display rate and end-to-end latency were not measured.

Spotify session discovery and artwork were observed. Actual Spotify transport, Apple Music, multiple simultaneous players, hardware changes, sleep/wake, actual sign-in, physical notification-area clicks, cross-version upgrade, new-machine installation and missing-runtime bootstrap remain unverified. Review lyric usage rights before any public distribution. See the test report for the full scope.
