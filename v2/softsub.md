# Softsub 0.2.9 Lab

Install APK 0.2.9-lab over APK 0.2.8-lab using the same application ID and signing certificate. Do not uninstall the previous version; the connection token and preferences are preserved. If running a separate older lab package, stop it to free port 8765. Install softsub.user.js, disable earlier scripts and copy the token from the Bridge app, open a Bilibili video, select Kết nối Bridge in the Violentmonkey menu, and paste the token. The script verifies it against localhost, saves it privately and reloads the video. Kiểm tra Bridge reports the connection status. Do not expose this token to page scripts.

## Protocol

Use JSON POST to 127.0.0.1 port 8765 with Bearer authentication. One active track per Bridge. Native caption tracks take precedence over Bilibili metadata. Native tracks are bound to the attached player. Otherwise use the CID-bound Bilibili dm/view metadata endpoint. AI subtitle URLs with an encoded aid+cid are checked exactly before download; query-only URLs are labeled as such. Prefer verified ownership, then Vietnamese within each confidence level. Compare the player duration to the current page metadata (3s tolerance) and cue ends to the player duration (2s). This cannot prove semantic or AI transcription accuracy.

- /source accepts {"state":"searching","route":"/video/BV…/?p=1"} and returns a session id. Further {"id":"…","state":"no-track|mismatch|error|close","message":"…"} requests report discovery results or close only their own session. A new search clears the old track.
- /track accepts an id from /source and metadata (bvid, aid, cid, part, duration, expected, title, track, method, verification, objectPath for dm). Legacy payload {"source":"zh","cues":[[0,1.2,"你好"],[2,3,"谢谢"]]} is also accepted with unverified ownership. Returns the session id. Timestamps are seconds. Max 8 MiB and 50,000 sorted cues. A new track replaces the session.
- /sync accepts {"id":"…","seq":1,"time":0,"rate":1,"playing":true,"visible":true}. Send seek=true after seeking. Close with id, seq and close=true. Stale sequence numbers are ignored. Send events immediately and refresh every 1 second while visible (every 3 seconds in hidden playback). The response may carry {command,seekTo}; apply once, report ack and seek, request playback. If autoplay is denied report playBlocked for logging. A 6.5 second silence pauses narration. Browser background timer throttling can trigger this pause.
- Replies may include error or waiting with a cue index and optional etaMs. Only when a sync finds the current cue still rendering, the script may pause once and check every 350 ms for up to 5 seconds. ETA is an exponentially weighted estimate from completed renders. A late cue that ends between updates can be missed.
- Bridge prepares the next 15 seconds with a 16 MiB audio threshold as soon as the initial playback position arrives, including while paused. No audio plays while paused. It uses the next start as the deadline, caps speech speed at 1.5x and discards stale synthesis on seek. No audio or translated text is returned to the userscript. Legacy /tts, /natural and /translate remain for direct lab tests.

## Settings

Choose Bộ dịch in the app: Index 35B, Index 9B, Sáng Tác Việt, or Tắt dịch. Thử bộ dịch sends only two fixed Chinese test phrases. Reload the video to apply the selection without restarting Bridge. Manual settings edits remain available. Use these commands from a POSIX shell with ADB connected to the debug build.

    adb exec-out run-as io.nmd29.wvttsbridge.overlaylog cat files/settings.json > settings.json
    adb shell -T run-as io.nmd29.wvttsbridge.overlaylog sh -c "'cat > files/settings.json'" < settings.json

Defaults are Android, an empty voice for automatic language selection, translate=true, Index-Translate-35B-A3B, a Vietnamese translation prompt and batch=8 (range 1–8). Vietnamese is read directly. Disabling translation reads Chinese in zh-CN. Keep voice empty for automatic Android language selection or specify a compatible engine voice ID. For Microsoft set engine to microsoft and voice to vi-VN-NamMinhNeural or vi-VN-HoaiMyNeural. These voices require Vietnamese and send text to Microsoft. HTTP 403 remains possible. No automatic engine switch. The two test buttons preview voices independently of settings.

Only the selected translation provider receives Chinese softsubs when translation is enabled; Vietnamese passes through. The optional provider field defaults to index for older configuration files. Sáng Tác Việt (stv) sends form-urlencoded ajax=trans and content to its public Chinese-to-Vietnamese text endpoint, using one ID-tagged batch per request. Empty or invalid responses are errors, never a fallback to Index. Connection/HTTP failures stop further preparation for the current track. STV uses the official alternate domain `sangtacviet.app` and Android system DNS and TLS. The failed DNS experiment was removed; old stvDoh settings are ignored and removed when saving. No custom trust managers or TLS exceptions are used. The in-memory cache holds up to 1024 translated batches; changes to settings reset it when the next track loads.

## Tests

Run node --test v2/test.mjs v2/softsub-connect-test.mjs v2/softsub-protocol-test.mjs. GM and Bilibili responses are simulated. The optional browser fixture in internal.md is not a release gate. Run PlaybackTest, NaturalTest and SoftsubTest with org.json, OkHttp and Okio on the JVM. These tests do not exercise Android MediaPlayer on a phone.

## Android overlay

Use userscript 0.2.8 with APK 0.2.9-lab. Source status appears in the app even when discovery fails. Select Lớp phủ and grant display over other apps. Phụ đề and Song ngữ are non-interactive and hide outside a current cue or on pause. Bản chép lời is a scrollable, touch-enabled Android ListView with one row per cue, timestamps, current cue highlight and auto-follow. Pending translations show source text; tapping a row sends a session-bound command via the next sync. Tap the list header to resume auto-follow after manual scrolling. All overlays hide on tab hide, sync expiry or close. Only the current track can be controlled. Android cannot guarantee browser autoplay permission; the Bridge logs a denied play attempt. The list is virtualized and uses existing in-memory cues rather than an additional full copy.

## Distribution

Install from [public Softsub userscript](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/softsub.user.js). Userscript 0.2.8 requires the matching APK for discovery and interactive transcript. The APK still accepts legacy /track requests with ownership unverified. Violentmonkey checks the same public URL for updates. Do not include a bridge token in the source.

On pushes to v2/tts-latency that change the script or publication workflow, Publish Softsub Lab validates the JS and runs the v2 unit tests. It publishes only softsub.user.js to the existing public release repository with RELEASE_TOKEN, rejects changed source at the same version, skips downgrades and creates a versioned softsub-vX.Y.Z GitHub prerelease with the userscript asset. It leaves the stable script and latest stable release unchanged. Bump @version for each script change.

## Bridge log and volume

The app keeps the last 80 log lines in memory with stage timings, cue numbers, ready buffer count, and errors. Copy log or clear log in the app. The persistent voice-volume slider affects only Bridge audio (0–100%), independently of video and system volume.

## References

Approaches compared: [transcript-player](https://github.com/jasonford/transcript-player) (timestamp seek, auto-follow), [bili-subtitle protocol](https://github.com/ymt200120/bili-subtitle/blob/main/docs/PROTOCOL.md) (CID-bound metadata and exact AI URL ownership), [bilibili-video-transcriber](https://github.com/adolescen-he/bilibili-video-transcriber) (legacy unsigned metadata can return incorrect tracks). The Bridge implementation uses its existing scheduler and Android views; no external UI package was imported.
