# Softsub 0.2.7 Lab

Install APK 0.2.7-lab over APK 0.2.6-lab using the same application ID and signing certificate. Do not uninstall the previous version; the connection token and preferences are preserved. If running a separate older lab package, stop it to free port 8765. Install softsub.user.js, disable earlier scripts and copy the token from the Bridge app, open a Bilibili video, select Kết nối Bridge in the Violentmonkey menu, and paste the token. The script verifies it against localhost, saves it privately and reloads the video. Kiểm tra Bridge reports the connection status. Do not expose this token to page scripts.

## Protocol

Use JSON POST to 127.0.0.1 port 8765 with Bearer authentication. One active track per Bridge. Native caption tracks take precedence over Bilibili metadata. The script prefers Vietnamese within each source.

- /track accepts {"source":"zh","cues":[[0,1.2,"你好"],[2,3,"谢谢"]]} and returns a random id. Timestamps are seconds. Max 8 MiB and 50,000 sorted cues. A new track replaces the session.
- /sync accepts {"id":"…","seq":1,"time":0,"rate":1,"playing":true,"visible":true}. Send seek=true after seeking. Close with id, seq and close=true. Stale sequence numbers are ignored. Send events immediately and refresh every 3 seconds during playback. A 6.5 second silence pauses narration. Browser background timer throttling can trigger this pause.
- Replies may include error or waiting with a cue index and optional etaMs. Only when a sync finds the current cue still rendering, the script may pause once and check every 350 ms for up to 5 seconds. ETA is an exponentially weighted estimate from completed renders. A late cue that ends between updates can be missed.
- Bridge prepares the next 15 seconds with a 16 MiB audio threshold as soon as the initial playback position arrives, including while paused. No audio plays while paused. It uses the next start as the deadline, caps speech speed at 1.5x and discards stale synthesis on seek. No audio or translated text is returned to the userscript. Legacy /tts, /natural and /translate remain for direct lab tests.

## Settings

Choose Bộ dịch in the app: Index 35B, Index 9B, Sáng Tác Việt or Tắt dịch. Reload the video to apply the selection without restarting Bridge. Manual settings edits remain available. Use these commands from a POSIX shell with ADB connected to the debug build.

    adb exec-out run-as io.nmd29.wvttsbridge.overlaylog cat files/settings.json > settings.json
    adb shell -T run-as io.nmd29.wvttsbridge.overlaylog sh -c "'cat > files/settings.json'" < settings.json

Defaults are Android, an empty voice for automatic language selection, translate=true, Index-Translate-35B-A3B, a Vietnamese translation prompt and batch=8 (range 1–8). Vietnamese is read directly. Disabling translation reads Chinese in zh-CN. Keep voice empty for automatic Android language selection or specify a compatible engine voice ID. For Microsoft set engine to microsoft and voice to vi-VN-NamMinhNeural or vi-VN-HoaiMyNeural. These voices require Vietnamese and send text to Microsoft. HTTP 403 remains possible. No automatic engine switch. The two test buttons preview voices independently of settings.

Only the selected translation provider receives Chinese softsubs when translation is enabled; Vietnamese passes through. The optional provider field defaults to index for older configuration files. Sáng Tác Việt (stv) sends form-urlencoded ajax=trans and content to its public Chinese-to-Vietnamese text endpoint, once per cue. Empty or invalid responses are errors, never a fallback to Index. The in-memory cache holds up to 1024 translated batches (Index) or cues (STV); changes to settings reset it when the next track loads.

## Tests

Run CHROMIUM_PATH=/path/to/chromium node v2/softsub-test.cjs /tmp/video.webm with the fixture in internal.md. GM and Bilibili responses are simulated. Run PlaybackTest, NaturalTest and SoftsubTest with org.json, OkHttp and Okio on the JVM. These tests do not exercise Android MediaPlayer on a phone.

## Android overlay

Use userscript 0.2.6 with APK 0.2.7-lab (unchanged protocol). Select Lớp phủ in Voice Bridge Overlay and grant display over other apps. The preference is off by default. Select Phụ đề for one cue, Song ngữ for translated and original text, or Bản chép lời for a rolling three-cue view. Pending translations show source text. Android renders the non-interactive window above other apps only while playback is running and the script reports a visible tab. Subtitle and bilingual modes hide in gaps and on pause. Transcript mode stays visible across gaps and pause while the video tab is visible. All modes hide on tab hide, sync expiry, or close. Userscript 0.2.6 refreshes the session every 3 seconds while the tab is visible, even while paused. Translation reaches captions before synthesis, so voice failures do not suppress the text.

## Distribution

Install from [public Softsub userscript](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/softsub.user.js). The script version 0.2.6 retains the connection menu and refreshes paused playback state; it works with the 0.2.3 and 0.2.6 Overlay APKs. Tampermonkey checks this same public URL for updates. Do not include a bridge token in the source.

On pushes to v2/tts-latency that change the script or publication workflow, Publish Softsub Lab validates the JS and runs the v2 unit tests. It publishes only softsub.user.js to the existing public release repository with RELEASE_TOKEN, rejects changed source at the same version, skips downgrades and creates a versioned softsub-vX.Y.Z GitHub prerelease with the userscript asset. It leaves the stable script and latest stable release unchanged. Bump @version for each script change.

## Bridge log and volume

The app keeps the last 80 log lines in memory with stage timings, cue numbers, ready buffer count, and errors. Copy log or clear log in the app. The persistent voice-volume slider affects only Bridge audio (0–100%), independently of video and system volume.
