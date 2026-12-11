# Adapter contract

`key()` identifies media; `getMedia(valid)` returns metadata; `getTracks(info,{key,valid,allowApi})` returns tracks; `getCues(track,info)` returns normalized cues in seconds. Bilibili remains selected. HTML5 adapter is experimental and not wired into session identity/UI or metadata matches. No ASR/OCR. Browser testing and build execution pending.
