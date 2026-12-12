# Web Voice-over Translator

Userscript dịch phụ đề và thuyết minh đồng bộ cho video HTML5 và Bilibili. Giao diện dùng một nút nổi có thể kéo; menu trên mobile tận dụng vùng màn hình đang nhìn thấy, kể cả khi video nhỏ.

**Cài đặt/cập nhật:** [web-voiceover-translator.user.js](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/web-voiceover-translator.user.js).

## Đồng bộ, âm lượng và chạy nền

- **Một chế độ đồng bộ tự động:** dùng thời lượng audio đã tải và khoảng lặng trước câu kế, làm mượt tốc độ đọc/video, hỗ trợ độ lệch TTS ±2 giây. Dữ liệu đến chậm được chờ tối đa 1,5 giây trong lúc video tiếp tục chạy; nếu không thể đọc kịp thì fallback/bỏ cue theo cấu hình.
- **Fallback có thời gian nghỉ:** hai lỗi tạm thời liên tiếp cho model nghỉ 30 giây; mỗi lần thử lại thất bại tăng thời gian nghỉ, tối đa 5 phút. Tôn trọng `Retry-After`; khóa key bị 401/403 đến khi sửa cấu hình hoặc bấm thử lại. Mỗi model chỉ có một lần thử phục hồi tại một thời điểm.
- **Một trang Âm lượng:** video, TTS và ducking cùng chỗ. Ducking có mức âm lượng, thời gian giảm, giữ và khôi phục; không ghi đè âm lượng nền người dùng. Mặc định ducking tắt.
- **Menu mobile cuộn độc lập:** header/nút lưu luôn truy cập được, giữ vị trí cuộn khi quay lại, cập nhật theo vùng nhìn khi bàn phím hoặc hướng màn hình thay đổi.
- **Xử lý nền tách khỏi UI:** video còn chạy thì dịch/TTS/đồng bộ tiếp tục. Khi trang ẩn, dừng cập nhật caption, giao diện và các vòng dò không cần thiết; khi video pause, giảm tần suất kiểm tra. Debug chi tiết tắt mặc định và có giới hạn bộ nhớ khi bật.

Browser/hệ điều hành vẫn có thể tạm ngưng toàn bộ trang khi khóa màn hình; userscript không ép tiếp tục chạy hoặc tự phát lại video đã bị pause.

## Phụ đề, dịch thuật và API

- Dịch thuật, hiển thị phụ đề và TTS hoạt động độc lập. Có thể dịch và tải trước khi TTS tắt.
- Tự phát hiện native TextTrack và phụ đề VTT/SRT đến muộn, giữ nguồn đang chọn khi danh sách cập nhật và bỏ dữ liệu từ video trước.
- Khi phụ đề script được xác minh và bật, ẩn phần hiển thị caption của player đã nhận diện; tắt phụ đề script sẽ khôi phục trạng thái trước đó.
- Trang **Dịch vụ và model** dùng chung cho dịch thuật và TTS. Index 35B, Index 9B và Sáng Tác Việt có thể sửa/xóa như các model khác.
- Hỗ trợ OpenAI-compatible, Gemini Native và Custom HTTP, cùng parser binary, JSON Base64, audio URL và PCM 16-bit.
- Cô lập phím nhập trong cài đặt khỏi phím tắt của player; lựa chọn ngôn ngữ/giọng có tìm kiếm.

## Cấu hình API

Mở **Dịch thuật → Dịch vụ và model**, hoặc **Giọng đọc → Dịch vụ và model**. Mỗi dịch vụ có endpoint, giao thức và API keys dùng chung. Thêm một hoặc nhiều model, chọn chức năng Dịch thuật/TTS, nhập Model ID và Voice ID đúng theo nhà cung cấp. Dùng **Test API / nghe thử** để thử cấu hình trước khi lưu model.

**Gemini Native:** dùng endpoint gốc `https://generativelanguage.googleapis.com/v1beta` hoặc endpoint đầy đủ `:generateContent`/`/interactions`, chọn model TTS và giọng được tài khoản hỗ trợ. Parser và audio format **Tự động** nhận JSON Base64/WAV/PCM. **OpenAI-compatible** dùng endpoint gốc `/v1` hoặc URL đầy đủ của API; server phải thực sự hỗ trợ API speech, không chỉ chat.

Các tùy chọn nâng cao gồm headers/body JSON, response path, proxy `{{url}}`, prompt riêng theo model, timeout, concurrency, RPM và TPM. TPM đầu vào được ước tính; usage do dịch vụ trả về được dùng khi có. Các API keys được chọn luân phiên. Credentials lưu trong GM storage của userscript; request preview và lỗi được che các trường khóa đã nhận diện.

Cấu hình provider cũ được chuyển sang registry mới và giữ ID, lựa chọn, keys, voice và template. Dữ liệu cũ vẫn được giữ. Bản ghi cũ không hợp lệ được báo riêng để các bản ghi hợp lệ vẫn dùng được. Provider đã xóa không tự xuất hiện lại khi tải lại trang.

## Phạm vi phụ đề

Native TextTrack có thể được tải ở chế độ ẩn mà không bật CC. Với trang chỉ gửi nguồn phụ đề sau khi chọn CC, vẫn có thể cần bật CC một lần. Nút **Quét lại phụ đề** là thao tác dự phòng. Caption tùy biến chưa được nhận diện và phụ đề đã ghi trực tiếp trong hình ảnh không được tự ẩn.

## Phát triển và kiểm thử

Bắt đầu từ [AGENTS.md](AGENTS.md) và [mục lục tài liệu hiện hành](docs/README.md). [Kiến trúc mã nguồn](docs/architecture.md) liệt kê folder/file/hàm hiện tại, cấu trúc đích, hợp đồng giữa các module và tiến độ chuyển đổi. Mỗi commit sửa mã phải cập nhật tài liệu kiến trúc cùng commit; nếu cấu trúc không đổi, ghi nhận đã đối chiếu trong lịch sử của tài liệu.

### Build và unit test mặc định

```sh
npm ci
npm run build
node --check dist/web-voiceover-translator-preview.user.js
npm run check
npm test
```

Các bài kiểm tra API dùng phản hồi giả lập, không cần key thật hoặc gọi dịch vụ có phí. CI kiểm tra build, cú pháp, metadata, unit test và tính đồng nhất của bundle; luồng publish tự động chạy sau build thành công trên `main`. Xem [quy trình build, kiểm thử và phát hành](docs/build-release.md) để chuẩn bị bundle, kiểm tra version và xác minh bản public.

### Kiểm thử trình duyệt thủ công

Browser fixture là công cụ tùy chọn cho tác vụ kiểm thử riêng, không thuộc CI hoặc quy trình release mặc định. Hướng dẫn Playwright, kiểm tra bằng userscript manager và giới hạn của fixture nằm trong [build-release.md](docs/build-release.md).

`src/` là mã đang phát triển; build tạo `dist/web-voiceover-translator-preview.user.js`. `legacy/` (bao gồm `legacy/runtime-pre-refactor.js`) và `dist/web-voiceover-translator.user.js` là các bản nền lịch sử, không nằm trong bản build hiện tại. Mọi file JavaScript trong `src/` phải xuất hiện đúng một lần trong build manifest.

## Tài liệu và lịch sử

[Mục lục tài liệu](docs/README.md) chỉ rõ tài liệu cần đọc theo từng tác vụ và liên kết tới các review v0.1.27–v0.1.29 trong `docs/archive/reviews/`. Các review ghi nhận hành vi và giới hạn kiểm thử của phiên bản cũ; không dùng làm hướng dẫn hiện hành hoặc bằng chứng kiểm thử cho source mới.
