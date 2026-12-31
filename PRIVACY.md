# Lyricz privacy

Lyricz reads Windows media-session metadata, artwork, timeline and playback capabilities. Player controls target a session and track generation. No streaming-service credentials are required.

Audio analysis is off by default. When enabled, WASAPI loopback reads the selected system output locally. Other apps may be audible in that mix. The app derives levels, spectrum and beat estimates in memory. It does not open a microphone, save audio recordings or stream raw audio to React.

Online lyrics are enabled by default. Upgrading from the old blank lookup setup also enables them once. LRCLIB lookup can send track, artist, album, duration, search queries or recording IDs over HTTPS. The public Lyricz project URL goes in the client identifier unless you supply your own contact. Disable online lookup under Lyrics Studio → Lyrics sources to stop new requests. The Windows installer can contact Microsoft to obtain WebView2. No analytics service was identified in the app.

WebView2 local storage holds preferences, favourites, appearance and presets. SQLite databases under the local app data directory app.lyricz.desktop keep lyric choices, timing offsets, cached results and selected background paths. Media remains on your computer. Lyricz serves registered sources through its local protocol. Full configuration backups can disclose personal metadata. Keep them private. Portable preset export removes local source references, monitor assignments and track profiles.

Optional sign-in launch adds a per-user Lyricz Run value. Disable startup in Settings before uninstalling. Resetting preferences does not erase imported lyrics or selected file records. No cloud synchronization is supplied.
