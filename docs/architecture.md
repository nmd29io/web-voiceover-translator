# Web Voice-over Translator architecture

`scripts/build.mjs` concatenates modules into one userscript IIFE. Module-level names are shared: helpers must have unique names. The registry/transport integration test catches the JSON-helper collision that would otherwise survive a syntax-only build.

- **Adapters:** Bilibili metadata/API capture and generic HTML5 TextTrack/VTT/SRT capture. Each source has a media identity, stable track ID and revision. Discovery notifications update the available sources without resetting an unchanged selection.
- **Core:** normalized `{id,start,end,text}` cues (seconds), verified media identity, merged speech cues, translation cache, independent translation/audio windows and scheduler. The `enabled` flag controls only narration. Caption display and translation have their own controls.
- **Native captions:** preserve showing TextTrack modes and known caption renderer visibility while the verified script renderer is active. Restore only values still owned by the script. Subtitle collection stays enabled.
- **Services:** GM-backed Service → Models registry. Service connection/key settings are shared; model prompts, limits, voice and parsers are separate. Legacy IDs stay stable. Explicitly saved empty registries do not reseed defaults.
- **Transport:** protocol request builders, cancelable rate/concurrency queues, redacted diagnostics and text/audio response parsers. Audio URL retrieval does not forward service credentials. PCM16 receives a WAV container; WAV responses are kept intact.
- **Health:** transient failures open a per-model circuit; authentication and rate-limit failures isolate the affected credential. Recovery reserves one probe, honors server Retry-After, and preserves configured provider choices and successful translations. Cancellation is neutral.
- **Synchronization:** `core/sync.js` plans one adaptive policy against the media clock. Up to six measured future cues, a capped silent gap, bounded speech rates and a relative video floor constrain scheduling. Ducking tracks user baseline separately from internal volume writes. User seeks and lifecycle restoration preserve consumed-cue ownership.
- **Background lifecycle:** `core/background.js` owns one watchdog, woken by media/request callbacks. Hidden pages retain audio/translation work while presentation is dormant; paused hidden playback uses a sparse five-second fallback. Native/network track events replace continuous discovery polling. Freeze/BFCache cleanup aborts transient work and restores speed/volume, while successful buffers survive thaw.
- **UI:** one floating launcher, a settings page stack, one shared service manager and an early input keyboard guard. Existing setting IDs and persisted values are retained.

The scheduler does not depend on requestAnimationFrame and does not create silent audio, acquire a wake lock, or resume a video merely because visibility changes. Browser/OS suspension cannot be bypassed by a userscript. Detailed request history is opt-in, redacted and bounded; runtime counters needed for scheduling stay lightweight.

No ASR/OCR or extraction of subtitles burned into the video image is implemented. Generic discovery cannot fetch a proprietary source that the site never exposes; manual CC activation can still be required on such sites.

