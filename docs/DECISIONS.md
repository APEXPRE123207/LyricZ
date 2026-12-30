# Decisions

- Use a single project root with npm at the root and one Rust binary crate in `src-tauri`. Keep the IPC adapter separate from the React shell.
- Use the Windows MSVC Rust target with the system WebView2 runtime. Use `npm.cmd` when running npm directly from Windows PowerShell.
- Keep the development host on loopback with a strict port. Limit the WebView content policy to local resources and Tauri IPC, with local Vite HMR enabled during development.
- Defer packaging and runtime integrations to their roadmap phases. Use a static shell and an on-demand IPC check to validate Phase 0.

## Phase 1

- Use WebView local storage for small Windows desktop preferences. Repair invalid fields independently and recover corrupt documents with defaults. Preserve unknown newer schemas and run session-only until the user explicitly restores defaults. Development and packaged builds use different origins.
- Keep playback and previews static in this phase. Use a CSS cover placeholder, no animation loop, and only a short switch transition that respects reduced motion.
- Use Node's built-in test runner for the settings and catalogues. The installed Node runtime supports TypeScript stripping, so no test dependency was added.

## Phase 2

- Prefer the configured available player inside the whitelist. Otherwise prefer a playing session, then Windows' current session, then the previous selection, with Spotify and Apple Music taking remaining ties. An empty whitelist allows all players.
- Use only documented Windows Media Control and Storage Streams APIs. Treat capability flags and command responses as authoritative. No account integration or Spotify Canvas access is provided.
- Bound artwork input to 8 MiB and 4096 pixels per axis, restrict supported formats to JPEG, PNG, WebP and BMP, and re-encode previews to JPEG at up to 384 pixels. Extract a palette from a 40-pixel downsample. Use a deterministic fallback when artwork is missing or invalid.

## Phase 3

- Use one desktop-wide recovery key combination, Ctrl+Alt+Shift+H, registered in Rust through the Tauri global-shortcut plugin. WebViews have no shortcut registration permissions. If registration fails, use the Control Centre title-bar **Hide all visuals** button. In presentation, Escape exits fullscreen first and closes a windowed presentation on the next press. The lyrics editor accepts Escape to cancel editing.
- Use native click-through and non-activating flags for passive overlays. Put the ordinary presentation at normal Z-order so independent topmost visuals can coexist without making the presentation a desktop-wide blocker.
- Keep background sources extensible. The renderer supports black and album artwork in Phase 3. Local image and video sources are reserved. No Explorer parenting, wallpaper replacement, or secure-desktop rendering is included. The documented Windows wallpaper API changes a system setting and does not provide a live behind-app render surface.

## Phase 4

- LRCLIB read-only lookup is opt-in and requires a project homepage or contact email for client identification. Exact normalized title and artist, compatible duration, and no conflicting album are required for automatic display. Broader matches are metadata-only candidates for explicit selection. There is no Spotify lyrics integration. [LRCLIB API documentation](https://lrclib.net/docs.txt)
- Anonymous API access provides transport access. The site terms explicitly distinguish third-party lyric rights. Keep fetched lyric text in a bounded session cache and persist only local imports, manual record selections, offsets, and expiring negative results. Confirm rights and current API terms before distributing or persisting provider content. [LRCLIB terms](https://lrclib.net/terms) · [Privacy policy](https://lrclib.net/privacy)
- The lyrics worker uses one bundled SQLite database outside the WebView storage, with a versioned schema, bounded rows, and a page cap. App-wide preferences use the existing settings store. Import reads exactly the file selected in the WebView file picker and sends bounded text to Rust. No recursive file or directory permissions are exposed.

## Phase 5A

- The English emoji index uses CLDR 48.2 annotations from tag `release-48-2` and fully qualified sequences and categories from Unicode Emoji 17.0. The generator selects 170 safe, lyric-relevant entries and 275 keyword associations. Some approved aliases are authored for Lyricz and are identified separately from CLDR terms in the index. The checked-in data contains UTF-8 sequences and metadata. Windows supplies the emoji glyphs through its installed fonts. [CLDR release](https://cldr.unicode.org/downloads/cldr-48) · [Unicode Emoji data](https://www.unicode.org/Public/17.0.0/emoji/emoji-test.txt)
- Redistribution of the data carries the Unicode License v3 copyright and permission text at `src-tauri/licenses/Unicode-3.0.txt`. Tauri includes the notice as a bundle resource. Regenerate with `node scripts/build-emoji-index.mjs SOURCE_DIR src-tauri/data/emoji-en.json` using the pinned `en.xml` and `emoji-test.txt`. The generated index records their SHA-256 values. [Unicode license](https://www.unicode.org/license.txt)
- Match whole Unicode words, prefer the longest approved phrase, and use conservative English plural normalization and nearby context for ambiguous terms. Score and break ties deterministically. Low considers the strongest cue on roughly every third eligible line. Medium allows one. High allows up to three based on line length. Repeat suppression and confidence checks can produce fewer. Off skips matching and adds no glyphs.
- Unicode segmentation protects mixed-script and mixed-emoji text. Semantic matching is currently English. Renderer-specific timing, animation styles, and new GPU backends belong to Phases 5B–5D. New renderers should use the shared frame sampler and explicitly declare emoji placement and reduced-motion behavior.
