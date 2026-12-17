# Softsub 0.2.1

Install the Lab APK, start its service and copy the token. Install softsub.user.js instead of the latency lab script. Set bridgeToken as a string in the script manager's private storage. Never put the token in page storage. Reload the Bilibili video. Optional voice storage values are vi-VN-NamMinhNeural or vi-VN-HoaiMyNeural for network synthesis through Microsoft. Empty selects Android vi-VN.

Native subtitle/caption tracks are checked first, then Bilibili player metadata for the BV and part. Vietnamese is preferred within each source. Chinese text goes to Index Translate via the authenticated Bridge. No automatic provider switching. Requires available tracks and network access for translation. Session-only translation cache holds 1024 batches in Bridge memory until eviction or service shutdown. Invalid or incomplete ID sets fail the batch.

Script settings are 8 cues per batch (4000 characters including tags), 15 seconds ahead, 16 MiB soft audio threshold and maximum playback rate 1.5. Deadline is the next start or final cue end. Automatic pause waits up to 5 seconds per cue. ETA uses the last 10 successful timings per stage and is logged in milliseconds. Samples with no estimate log a pending state. Inspect console for WVT softsub.

Run CHROMIUM_PATH=/path/to/chromium node v2/softsub-test.cjs /tmp/video.webm using the fixture from internal.md. This test uses simulated GM responses. SoftsubTest.java tests response ordering and rejects duplicate or missing IDs. Live Android playback is unverified.
