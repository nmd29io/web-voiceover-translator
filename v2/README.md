# WVT v2 · Bilibili latency lab

Goal status: **OPEN**. Require a real playing Bilibili video, a completed Android Bridge run and a completed Vietnamese Microsoft Natural run. No product UI or translation API. Only use fixed Vietnamese phrases for timing. No Edge package, substitute voices or remote TTS endpoint in the script.

## Roadmap

1. Foundation. Implemented for the benchmark: provider registry, per-run state, abort, policy, event cleanup, outcome report. Pending for the product: typed public contracts, external plugin lifecycle, configuration persistence and migration.
2. MVP. Implemented Bilibili HTML video selection, fixed cue feed, local Bridge WAV and Microsoft Natural via browser speech synthesis. Pending: live confirmation on compatible hardware, real subtitle ingestion and optional local translation integration. Browser voice availability varies. A Natural voice can use network synthesis. No claim of offline operation or parity with VOT.
3. Realtime. Implemented lookahead, serial WAV prefetch, byte-limited per-run buffer, one retry on unavailable transport, next-cue deadline and audio rate cap. Final sample ends at the test boundary. Interrupted runs are invalidated. Pending: hardware latency measurements, adaptive recovery, persistent cache, seek/resume outside benchmark mode, long-run tests.

Policies at the top of latency.user.js are experimental. Schedule six cues six media seconds apart after a two-second warmup. Keep 40 seconds remaining. Delay metrics use the playing event or speech onstart, not a microphone. WAV time includes local transport and synthesis. Drift uses video time in ms. Dispatch latency uses monotonic wall time. Compare at 1x from the same starting position. Six points give a descriptive p95 equal to the maximum. Keep failed runs in the report.

## Reproduce

Install only latency.user.js in a userscript manager with GM menu and storage support. Disable duplicate narration scripts. On Android start Bridge and set the private script storage key bridgeToken to the 64-character string in the manager storage editor. Never paste the token into a page, report or repository. The bridge runs on the same device. On a browser exposing a Microsoft Natural vi-VN voice, the Natural run needs no token.

Play https://www.bilibili.com/video/BV1o1rHBxEbe/ or another accessible Bilibili video. Invoke WVT test android or WVT test natural from the manager menu. Wait until completion without seeking or changing speed. Collect the JSON from the console marker [WVT latency] or storage last:android and last:natural. Record device, voice, speed and video. A valid flag checks run completeness and path only. Verify the real playback environment separately.

## Verification

From the repository root run node --test v2/test.mjs. With Playwright installed and Chromium available run CHROMIUM_PATH=/path/to/chromium node v2/smoke.cjs. The browser smoke uses canvas video and a silent synthetic WAV, never a real engine measurement.

Remote lab: BV1o1rHBxEbe was shuffled from ten public astronomy search results. Metadata and player info were readable, zero public subtitle tracks returned. Browser playback page returned 412. Media requests returned HTML. Loopback bridge was unavailable. Chromium exposed no matching Natural voice. Seven unit tests and synthetic browser playback passed. No live latency figures obtained. Keep this branch experimental until both real runs succeed.
