# Build, kiểm thử và phát hành

Đây là hướng dẫn hiện hành cho userscript. Xem [mục lục tài liệu](README.md), [AGENTS.md](../AGENTS.md) và [kiến trúc mã nguồn](architecture.md) trước khi sửa. Build ứng dụng Android được mô tả riêng trong [Android TTS Bridge README](../android-tts-bridge/README.md).

## 1. Nguồn và sản phẩm build

| Đường dẫn | Vai trò |
|---|---|
| `src/` | Mã userscript đang phát triển; danh sách file và hàm nằm trong tài liệu kiến trúc. |
| `scripts/build.mjs` | Ghép các file theo manifest, kiểm tra cú pháp bằng `node:vm.Script` và ghi preview bundle. |
| `dist/web-voiceover-translator-preview.user.js` | Sản phẩm build hiện tại; sửa nguồn rồi build lại, không vá trực tiếp file này. |
| `legacy/` (gồm `legacy/runtime-pre-refactor.js`), `dist/web-voiceover-translator.user.js` | Các bản nền lịch sử không thuộc manifest build hiện tại. |

Phiên bản source nằm trong `src/metadata.js` và `src/core/bootstrap.js`. Bản public ở repository phát hành riêng; phiên bản source và bản public phải được kiểm tra độc lập.

## 2. Build và kiểm thử mặc định

CI hiện dùng Node.js 22. Tại thư mục gốc repository, quy trình local:

```sh
npm ci
npm run build
node --check dist/web-voiceover-translator-preview.user.js
npm run check
npm test
```

`npm run check` kiểm tra metadata, version và các mốc runtime/UI. `npm test` chạy bộ Node tests trong `tests/*.mjs`, gồm core, registry, translation, transport, sync/ducking và lifecycle. Các fixture API dùng phản hồi kiểm soát, không yêu cầu API key thật hoặc gọi dịch vụ có phí.

Khi sửa nguồn, đưa bundle được build lại vào cùng thay đổi. Trên một commit đã chuẩn bị đầy đủ, build lại phải cho cùng nội dung; CI kiểm tra bằng:

```sh
git diff --exit-code -- dist/web-voiceover-translator-preview.user.js
```

Nếu chạy local sau khi vừa sửa source, chênh lệch bundle có thể là kết quả cần commit. Không che chênh lệch bằng cách vá file build hoặc bỏ kiểm tra tính đồng nhất.

### CI hiện tại

[Build userscript](../.github/workflows/build.yml) thực hiện build, kiểm tra cú pháp, metadata, unit tests, tính đồng nhất của bundle, rồi tải artifact `web-voiceover-translator-preview` lên GitHub Actions. Workflow hỗ trợ push theo bộ lọc đường dẫn, pull request và chạy thủ công.

**Playwright và browser tests không thuộc CI hoặc quy trình release mặc định.** CI này không tạo/tải artifact báo cáo browser test. Với bộ lọc push hiện tại, commit chỉ sửa `README.md`, `AGENTS.md` hoặc `docs/**` không kích hoạt build userscript; không cần tăng version userscript cho thay đổi tài liệu đơn thuần.

## 3. Kiểm thử trình duyệt thủ công, tùy chọn

Chỉ chạy phần này trong tác vụ kiểm thử trình duyệt có phạm vi riêng. Đây không phải bước bắt buộc của build/release và không tự thêm lại vào workflow mặc định.

### Fixture Playwright

Sau khi cài dependency bằng `npm ci`, build preview và cài browser cho môi trường kiểm thử:

```sh
npm run build
npx playwright install --with-deps chromium --only-shell
npm run test:browser
```

`scripts/browser-check.mjs` tự chạy server local và mở `tests/review-fixture.html`, dùng bundle cùng mock userscript/GM/API. Script có các kịch bản nhập liệu, nguồn phụ đề đến muộn, form dịch vụ/giọng, layout hẹp, cache preview và lifecycle. Kết quả cục bộ được ghi vào `test-results/`, gồm ảnh chụp và `browser-report.json`; chúng không được CI mặc định tải lên.

Fixture review tự nạp userscript và GM mocks. Không đồng thời để userscript manager inject thêm một bản script vào cùng fixture.

### Kiểm tra bằng userscript manager

Phục vụ repository qua một HTTP server local, mở `tests/fixture.html`, cài preview và bật quyền localhost trong userscript manager. Fixture này dùng video từ URL công khai, khác với fixture tự quản lý của Playwright. Kiểm tra trên trang thật vẫn cần thiết khi thay đổi adapter hoặc hành vi phụ thuộc player/userscript sandbox.

### Giới hạn xác minh

API fixtures không xác minh key, quota, model hoặc tình trạng dịch vụ của tài khoản thật. Fake clock, thời gian chạy nền mô phỏng và sự kiện hidden/freeze giả lập không tương đương chạy lâu, khóa màn hình hoặc tiến trình bị hệ điều hành tạm ngưng trên thiết bị thật. Những hành vi đó, giọng TTS hệ thống và giới hạn của từng browser/userscript manager cần kiểm tra riêng trên môi trường sử dụng.

Một bản review cũ ghi “đã kiểm tra” chỉ phản ánh phiên bản và phạm vi tại thời điểm đó; phải chạy lại các kiểm tra phù hợp để kết luận về source mới.

## 4. Phát hành userscript

Theo [AGENTS.md](../AGENTS.md), thay đổi code hoàn chỉnh được phát hành mặc định trừ khi phạm vi yêu cầu chỉ là review/demo/phân tích/thử nghiệm hoặc chưa phát hành. Ưu tiên commit trực tiếp lên `main` khi phù hợp, giữ các kiểm tra hiện có.

1. Đọc phiên bản source và bản public mới nhất; tăng patch và đồng bộ hai vị trí version trong source.
2. Sửa nguồn, cập nhật `docs/architecture.md` cùng các tài liệu bị ảnh hưởng, build lại bundle và hoàn tất các kiểm tra mặc định.
3. Commit source/bundle/tài liệu nhất quán. Luồng tự động [Publish userscript](../.github/workflows/publish.yml) chạy sau một build thành công do push lên `main` và dùng đúng source revision của build đó.
4. Workflow publish build/check lại revision, kiểm tra bundle và chạy `scripts/publish.mjs`. Script chỉ ghi userscript public khi version số mới lớn hơn version đang phát hành.
5. Nếu build/publish lỗi, đọc log và xử lý nguyên nhân. Trước khi báo phát hành thành công, đọc và xác minh version thực tế của [userscript public](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/web-voiceover-translator.user.js).

Workflow publish cũng cho phép chạy thủ công trên `main`; nhánh thủ công không tự chạy lại bộ unit tests trong workflow publish, nên phải bảo đảm revision đã qua các kiểm tra mặc định trước khi dùng. Không coi thao tác chạy workflow hoặc tạo commit là bằng chứng đã phát hành.

Repository nguồn sử dụng Actions secret `RELEASE_TOKEN` với quyền Contents read/write giới hạn ở `nmd29io/web-voiceover-translator-release`. Thiếu secret thì script bỏ qua xuất bản. Không đưa token vào source, tài liệu hoặc chat. Script publish thêm `@updateURL`/`@downloadURL` cho bản public và chỉ ghi file userscript phát hành qua GitHub Contents API.

## 5. Duy trì tài liệu

Hướng dẫn preview đã được gộp vào tài liệu này để có một quy trình build/kiểm thử/phát hành hiện hành. Các review theo phiên bản nằm trong `docs/archive/reviews/` và được liên kết từ [mục lục tài liệu](README.md). Giữ nội dung lịch sử của chúng, cập nhật hướng dẫn hiện hành và tài liệu kiến trúc khi mã hoặc quy trình thay đổi.
