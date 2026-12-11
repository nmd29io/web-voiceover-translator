# Web Voice-over Translator architecture

`scripts/build.mjs` concatenates modules into one userscript IIFE. Module-level names are shared: helpers must have unique names. The registry/transport integration test catches the JSON-helper collision that would otherwise survive a syntax-only build.

- **Adapters:** Bilibili metadata/API capture and generic HTML5 TextTrack/VTT/SRT capture. Each source has a media identity, stable track ID and revision. Discovery notifications update the available sources without resetting an unchanged selection.
- **Core:** normalized `{id,start,end,text}` cues (seconds), verified media identity, merged speech cues, translation cache, independent translation/audio windows and scheduler. The `enabled` flag controls only narration. Caption display and translation have their own controls.
- **Native captions:** preserve showing TextTrack modes and known caption renderer visibility while the verified script renderer is active. Restore only values still owned by the script. Subtitle collection stays enabled.
- **Services:** GM-backed Service → Models registry. Service connection/key settings are shared; model prompts, limits, voice and parsers are separate. Legacy IDs stay stable. Explicitly saved empty registries do not reseed defaults.
- **Transport:** protocol request builders, cancelable rate/concurrency queues, redacted diagnostics and text/audio response parsers. Audio URL retrieval does not forward service credentials. PCM16 receives a WAV container; WAV responses are kept intact.
- **UI:** one floating launcher, a settings page stack, one shared service manager and an early input keyboard guard. Existing setting IDs and persisted values are retained.

No ASR/OCR or extraction of subtitles burned into the video image is implemented. Generic discovery cannot fetch a proprietary source that the site never exposes; manual CC activation can still be required on such sites.

