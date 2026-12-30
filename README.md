# Lyricz

Lyricz is a Windows desktop app for synchronized lyrics, animated album art and ambient edge lighting. It reads playback from compatible Windows media sessions. Try the original Paper Harbour demo in Lyrics Studio without signing in.

**0.1.0 release candidate** · Windows x64 · Evergreen WebView2 required. Tested on the development Windows host. Other builds and architectures are unverified.

- [User guide](USER_GUIDE.md) and [privacy](PRIVACY.md)
- [Release notes](RELEASE_NOTES.md) and [third-party notices](THIRD_PARTY_NOTICES.md)
- [Test report](docs/TEST_REPORT.md)
- [Specification](docs/PROJECT_SPEC.md) and [architecture](docs/ARCHITECTURE.md)

## Development

Use Node.js and npm, Rust with the MSVC toolchain, Windows SDK, C++ Build Tools and WebView2. Run from the repository root.

```powershell
npm ci
npm run tauri -- dev
npm run check
npm test
npm run rust:check
npm run tauri -- build --bundles nsis --ci
```

The installer is built under src-tauri/target/release/bundle/nsis. Check the bundled notices against the lockfiles after dependency changes. A browser-only preview cannot verify the Windows integrations. Use the foreground emergency chord Ctrl+Alt+Shift+H or tray Hide All to dismiss visual windows.
