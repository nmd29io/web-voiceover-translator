> **Tài liệu lịch sử — v0.1.29.** Nội dung bên dưới được giữ theo phiên bản cũ để tra cứu; không phải hướng dẫn hiện hành hoặc xác nhận kiểm thử cho phiên bản mới.
> Khi sửa mã, đọc [mục lục tài liệu hiện hành](../../README.md), [kiến trúc mã nguồn](../../architecture.md) và [quy trình build/phát hành](../../build-release.md).

# v0.1.29 review

- Main menu: quick TTS and CC, grouped advanced settings, services shared.
- Launcher stays in visible player; touch and mouse paths, no touch auto-hide.
- HTML5 user-initiated video binding; keep current playing video across background.
- Buffer: contiguous cache summary, current-config timeline and read-only cue/audio preview; cache preview requires paused video or TTS disabled. No API requests from preview.
- Test: browser fixture, CDP touch, cache preview, existing core tests. Physical Android remains unverified.
