# Softsub 0.2.3 Lab

Stop the earlier bridge before starting Voice Bridge Overlay. This debug build has a distinct application ID. Install softsub.user.js, disable earlier scripts and save the new token as bridgeToken in private userscript storage. Reload the video. Do not expose this token to page scripts.

## Protocol

Use JSON POST to 127.0.0.1 port 8765 with Bearer authentication. One active track per Bridge. Native caption tracks take precedence over Bilibili metadata. The script prefers Vietnamese within each source.

- /track accepts {"source":"zh","cues":[[0,1.2,"你好"],[2,3,"谢谢"]]} and returns a random id. Timestamps are seconds. Max 8 MiB and 50,000 sorted cues. A new track replaces the session.
- /sync accepts {"id":"…","seq":1,"time":0,"rate":1,"playing":true,"visible":true}. Send seek=true after seeking. Close with id, seq and close=true. Stale sequence numbers are ignored. Send events immediately and refresh every 3 seconds during playback. A 6.5 second silence pauses narration. Browser background timer throttling can trigger this pause.
- Replies may include error or waiting with a cue index and optional etaMs. Only when a sync finds the current cue still rendering, the script may pause once and check every 350 ms for up to 5 seconds. ETA is an exponentially weighted estimate from completed renders. A late cue that ends between updates can be missed.
- Bridge prepares the next 15 seconds with a 16 MiB audio threshold. It uses the next start as the deadline, caps speech speed at 1.5x and discards stale synthesis on seek. No audio or translated text is returned to the userscript. Legacy /tts, /natural and /translate remain for direct lab tests.

## Settings

Start once to generate the private file. Stop Bridge before editing and start again after saving. Use these commands from a POSIX shell with ADB connected to the debug build.

    adb exec-out run-as io.nmd29.wvttsbridge.overlay cat files/settings.json > settings.json
    adb shell -T run-as io.nmd29.wvttsbridge.overlay sh -c "'cat > files/settings.json'" < settings.json

Defaults are Android, an empty voice for automatic language selection, translate=true, Index-Translate-35B-A3B, a Vietnamese translation prompt and batch=8 (range 1–8). Vietnamese is read directly. Disabling translation reads Chinese in zh-CN. Keep voice empty for automatic Android language selection or specify a compatible engine voice ID. For Microsoft set engine to microsoft and voice to vi-VN-NamMinhNeural or vi-VN-HoaiMyNeural. These voices require Vietnamese and send text to Microsoft. HTTP 403 remains possible. No automatic engine switch. The two test buttons preview voices independently of settings.

Index receives Chinese lines only when translation is enabled for softsubs. The session cache holds up to 1024 translated batches and is cleared on service restart.

## Tests

Run CHROMIUM_PATH=/path/to/chromium node v2/softsub-test.cjs /tmp/video.webm with the fixture in internal.md. GM and Bilibili responses are simulated. Run PlaybackTest, NaturalTest and SoftsubTest with org.json, OkHttp and Okio on the JVM. These tests do not exercise Android MediaPlayer on a phone.

## Android overlay

Use the 0.2.3 userscript. Select Lớp phủ in Voice Bridge Overlay and grant display over other apps. The preference is off by default. Select Phụ đề for one cue, Song ngữ for translated and original text, or Bản chép lời for a rolling three-cue view. Pending translations show source text. Android renders the non-interactive window above other apps only while playback is running and the script reports a visible tab. The layer hides in gaps, on pause, when sync expires and on close. Translation reaches captions before synthesis, so voice failures do not suppress the text.
