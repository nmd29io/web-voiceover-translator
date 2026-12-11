# Adapter contract

Bilibili is selected on its supported desktop/mobile hosts; other matched HTTPS pages and localhost use the generic HTML5 adapter. The runtime uses adapter `key`, `getMedia`, `getTracks`, `getCues`, `selectVideo`, `capture`, and `resetCapture` methods. Optional `subscribe` and `poll` report sources arriving after the initial scan.

Tracks carry a stable `uid`, media identity and `revision`; native tracks retain the TextTrack handle. Cues normalize to `{id,start,end,text}`, with seconds as the time unit. Adapters must reject stale media and validate subtitle identity. Generic native tracks load via hidden mode; captured network VTT/SRT is scoped to the active video and navigation epoch.

Caption visibility control is separate from collection. The core can suppress recognized renderer containers without deleting subtitle data. No ASR/OCR or burned-in subtitle extraction is implemented, and a site that exposes no source before CC activation can still require that action.
