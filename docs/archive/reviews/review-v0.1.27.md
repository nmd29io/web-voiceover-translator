> **Tài liệu lịch sử — v0.1.27.** Nội dung bên dưới được giữ theo phiên bản cũ để tra cứu; không phải hướng dẫn hiện hành hoặc xác nhận kiểm thử cho phiên bản mới.
> Khi sửa mã, đọc [mục lục tài liệu hiện hành](../../README.md), [kiến trúc mã nguồn](../../architecture.md) và [quy trình build/phát hành](../../build-release.md).

# Review implementation v0.1.27

| Review item | Implemented behavior | Verification |
| --- | --- | --- |
| Translation needs TTS on | Translation and caption render precede the audio gate; TTS off cancels audio only | Core regression and browser fixture |
| Sources require a manual scan | Adapter notifications and polling trigger discovery; source identity/revision prevent reload loops | Native/network arrival and stale-media regressions |
| Duplicate player/script subtitles | Hide native display while verified script captions are active; restore prior state | Mode/DOM restore tests and browser fixture |
| Defaults cannot be edited/deleted | Shared service/model registry includes Index and STV defaults | CRUD, migration and reload tests |
| Configuration is repeated | Both Translation and Voice open the same manager; runtime stats live in Buffer | Browser navigation checks |
| Typing triggers player shortcuts | Document-start window capture isolates editable settings without preventing native editing defaults | Trusted keyboard input in browser fixture |
| TTS API compatibility | Protocol presets, exact endpoints and automatic/explicit response parsers; PCM16 to WAV | Request/response fixtures and browser audio preview |
| Source names/languages and target choice | Track labels retain name/language/source; choices have search; target persists | Browser source/target checks |

## Limits of verification

Automated API tests use controlled responses, including errors, cancellation, key rotation, Gemini Base64/PCM/WAV and custom paths. They do not verify the user's API key, account quota, model availability or paid service uptime. Browser tests use the real built bundle and a local fixture, not the userscript extension sandbox on every supported website.

Generic capture does not force website CC menus. Unknown caption renderers and burned-in subtitles can remain visible. Browser/player handlers installed before the userscript's window capture listener can run first; the guard is registered as early as the userscript allows.
