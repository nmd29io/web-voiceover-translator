# Build, kiểm thử và phát hành

## Kiểm tra userscript

CI dùng Node.js 22. Từ thư mục gốc chạy các lệnh sau.

```sh
node scripts/build.mjs
node --check dist/web-voiceover-translator-preview.user.js
node scripts/check.mjs
node --test tests/*.mjs
git diff --exit-code -- dist/web-voiceover-translator-preview.user.js
```

[Build](../scripts/build.mjs) ghép source, kiểm tra manifest và cú pháp. Commit bundle preview cùng source. Sau khi stage bản mới, build lại và chạy lệnh diff cuối để phát hiện chênh lệch so với index. [CI](../.github/workflows/build.yml) kiểm tra cùng chuỗi trên bản checkout sạch và tải artifact preview.

Push chỉ đổi README gốc, AGENTS hoặc docs không chạy build userscript. Push trong android-tts-bridge trên main có [workflow APK riêng](../.github/workflows/android-tts-bridge.yml), kể cả khi chỉ sửa README của bridge.

## Phát hành

1. Kiểm tra version trong src/metadata.js, src/core/bootstrap.js và [file public](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/web-voiceover-translator.user.js). Áp dụng [quy tắc version](../AGENTS.md) trước khi build.
2. Hoàn tất kiểm tra và push lên main. Sau build thành công từ push, [Publish](../.github/workflows/publish.yml) checkout đúng SHA, build lại và kiểm tra bundle.
3. [Script publish](../scripts/publish.mjs) thêm updateURL và downloadURL rồi ghi userscript sang repo nmd29io/web-voiceover-translator-release. Secret RELEASE_TOKEN cần quyền Contents read/write giới hạn ở repo đích. Giữ token trong Actions secrets.
4. Đọc log khi lỗi. Nếu thiếu token hoặc version chưa cao hơn, script có thể thoát thành công mà không ghi file. Luôn đối chiếu version public và hai URL cập nhật trước khi báo phát hành.

Khi chạy Publish thủ công trên main, xác minh unit tests đã đạt cho đúng revision vì workflow này không tự chạy lại chúng.

## Kiểm tra thủ công

Playwright nằm ngoài CI và quy trình phát hành mặc định. Khi cần kiểm thử trình duyệt riêng, dùng các lệnh sau.

```sh
npm ci
npm run build
npx playwright install --with-deps chromium --only-shell
npm run test:browser
```

scripts/browser-check.mjs phục vụ tests/review-fixture.html với GM và API mô phỏng. Tránh inject userscript lần hai. Xem ảnh và báo cáo trong test-results/. Để kiểm tra qua trình quản lý userscript, phục vụ tests/fixture.html qua HTTP local, cấp quyền localhost và cài preview.

Fixture không xác minh dịch vụ thật, quota, khóa màn hình hay giọng hệ thống. Kiểm tra trên trang và thiết bị đích khi cần. Xem [Android TTS Bridge](../android-tts-bridge/README.md) để build APK và kiểm tra giao thức.
