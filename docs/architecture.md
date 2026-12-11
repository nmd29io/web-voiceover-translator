# Web Voice-over Translator

Architecture scaffold; not yet a working userscript.

- adapters: generic HTML5, Bilibili, YouTube.
- core: video lifecycle, normalized cues, captions, cache, scheduler and buffers.
- providers: translation and TTS.
- ASR and OCR deferred.

Cue contract: {id,start,end,text}, times in seconds.

Build separate source modules into one installable userscript with stable update and download URLs. Test Android compatibility before release. Never commit API keys.

Import the latest existing Bilibili AI source before migrating its translation, TTS and scheduler behavior.
