# Web Voice-over Translator

Userscript dịch phụ đề và thuyết minh đồng bộ cho video HTML5 và Bilibili. Giao diện dùng một nút nổi có thể kéo; menu trên mobile tận dụng vùng màn hình đang nhìn thấy, kể cả khi video nhỏ.

**Cài đặt/cập nhật:** [web-voiceover-translator.user.js](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/web-voiceover-translator.user.js).

## Đồng bộ, âm lượng và chạy nền

- **Một chế độ đồng bộ tự động:** dùng thời lượng audio đã tải và khoảng lặng trước câu kế, làm mượt tốc độ đọc/video, hỗ trợ độ lệch TTS ±2 giây. Dữ liệu đến chậm được chờ tối đa 1,5 giây trong lúc video tiếp tục chạy; nếu không thể đọc kịp thì bỏ cue đã quá hạn. Chưa có chế độ tự pause video chờ đầy buffer.
- **Mỗi tác vụ dùng một model:** ASR, dịch và TTS dùng đúng lựa chọn hiện tại. Lỗi không tự đổi dịch vụ hoặc chuyển sang Web Speech. Thẻ lỗi có **Thử lại / Đổi model / Xem log** ngay ở menu hoặc chức năng liên quan.
- **Phục hồi cùng model có giới hạn:** phần việc còn thiếu dừng tự thử sau ba lỗi thực sự; cooldown và hủy chủ động không tiêu lượt thử. Hai lỗi transient liên tiếp có thể cho model nghỉ 30 giây rồi tăng dần, tối đa 5 phút; tôn trọng `Retry-After` và chỉ có một probe phục hồi. Key lỗi 401/403 bị cô lập; một key hợp lệ khác đã cấu hình cho cùng model vẫn có thể được chọn. Lỗi cấu hình/định dạng phản hồi hoặc hết lượt yêu cầu thao tác của bạn.
- **Giọng đọc** có một thanh âm lượng TTS. Âm lượng video do player điều khiển. Web Speech áp dụng mức mới từ câu tiếp theo.
- **Tốc độ và đồng bộ** mở trực tiếp từ trang chủ. **Caption** nằm trong **Cài đặt nâng cao**. Dùng nút **CC** để bật hoặc tắt nhanh.
- **Menu mobile cuộn độc lập:** header/nút lưu luôn truy cập được, giữ vị trí cuộn khi quay lại, cập nhật theo vùng nhìn khi bàn phím hoặc hướng màn hình thay đổi.
- **Xử lý nền tách khỏi UI:** video còn chạy thì dịch/TTS/đồng bộ tiếp tục. Khi trang ẩn, dừng cập nhật caption, giao diện và các vòng dò không cần thiết; khi video pause, giảm tần suất kiểm tra. Log dịch vụ lưu metadata trong bộ nhớ có giới hạn; chỉ render Waterfall/Log khi đang mở trang đó.

Browser/hệ điều hành vẫn có thể tạm ngưng toàn bộ trang khi khóa màn hình; userscript không ép tiếp tục chạy hoặc tự phát lại video đã bị pause.

## Phụ đề, dịch thuật và API

- Dịch thuật, hiển thị phụ đề và TTS hoạt động độc lập. Có thể dịch và tải trước khi TTS tắt.
- Tự phát hiện native TextTrack và phụ đề VTT/SRT đến muộn, giữ nguồn đang chọn khi danh sách cập nhật và bỏ dữ liệu từ video trước.
- Khi phụ đề script được xác minh và bật, ẩn phần hiển thị caption của player đã nhận diện; tắt phụ đề script sẽ khôi phục trạng thái trước đó.
- Trang **Dịch vụ và model** dùng chung cho ASR, Subtitle API, dịch thuật và TTS. Index 35B, Index 9B và Sáng Tác Việt có thể sửa/xóa như các model khác.
- Hỗ trợ OpenAI-compatible, Gemini Native và Custom HTTP, cùng parser binary, JSON Base64, audio URL và PCM 16-bit.
- Cô lập phím nhập trong cài đặt khỏi phím tắt của player; lựa chọn ngôn ngữ/giọng có tìm kiếm.

## Buffer và log dịch vụ V3

Trang chủ hiển thị số giây timeline video sẵn sàng liên tục từ vị trí đang phát, cùng tiến độ theo cue. Mở **Buffer** để xem số tác vụ ASR/dịch/TTS đang chạy, bản đồ cache và nghe thử audio đã có. Một đoạn ASR hoàn thành ở phía sau lỗ trống chưa xử lý chỉ tăng tổng đã xử lý, không được cộng thành buffer liên tục.

Khi dùng HTTP/Edge/Android TTS, số giây audio sẵn sàng chỉ đi qua các cue đã có đúng audio trong cache. Khi dùng Web Speech, giao diện ghi **Văn bản sẵn sàng** vì trình duyệt không cung cấp file audio để tải trước. Con số này không phải tổng thời lượng các file TTS và không bảo đảm sẽ theo kịp mọi tốc độ video.

Web Speech đọc hết câu đang nói khi đến mốc câu tiếp theo. Nếu lời đọc quá dài, những câu sau đã hết thời gian sẽ được bỏ qua. Tua, tắt TTS hoặc đổi nguồn vẫn dừng lời đọc.

**Log dịch vụ** thay cho Debug monitor, inspector dịch thuật và log ASR riêng:

- **Waterfall:** nhóm job/request, phần đang chạy, thời gian hàng đợi, request, chờ polling, xử lý local và WebSocket; mở một dòng để xem chi tiết.
- **Log:** sự kiện và lỗi chung, lọc theo loại dịch vụ, trạng thái hoặc tìm tên model/tác vụ.
- **Độ trễ API:** p50/p95 tách POST, GET, đoạn ASR mới, tiếp tục polling và các mốc đầu tiên. Phụ đề đo từ khi bắt đầu chuẩn bị audio tới cue đầu tiên, tách trường hợp lấy từ cache. Audio TTS đo từ lúc yêu cầu tạo đến bản đầu tiên vào cache trong đợt đó. Lỗi được đếm riêng. Request đo từ lúc gửi đến khi nhận xong phản hồi, chưa tách upload, TTFB hoặc inference của server.
- **Xuất JSON / Chrome Trace**, vừa khung hoặc chọn khoảng thời gian, theo dõi và tạm dừng ghi.

Bản xuất dùng mã model, bỏ đường dẫn và nội dung thông báo tự do. Hãy xem nguyên nhân lỗi trong tab Log trước khi xóa. Log không ghi audio, phụ đề, prompt hoặc body request/response; khóa và các tham số nhạy cảm được che. Xóa lịch sử hoặc tạm dừng ghi không hủy job, xóa cache, reset retry hoặc thay đổi việc đo hiệu năng trong phiên. Tác vụ đã chạy trước khi tạm dừng ghi vẫn có thể cập nhật trạng thái đến khi kết thúc.

## ASR API

Trong **Nguồn phụ đề**, chọn **ASR API**, chọn model rồi nhấn **Bắt đầu ASR**. Chọn nguồn có hiệu lực ngay. Chỉ khi bắt đầu, tiếp tục hoặc chủ động thử lại, audio mới có thể được gửi tới model đã chọn và phát sinh phí. Khi đang chạy, nhấn **Dừng ASR** để giữ tiến độ. Với **DASH AAC có chỉ mục tương thích trên Bilibili**, ASR tải và giải mã từng khoảng quanh vị trí phát, hỗ trợ video dài hơn 10 phút. Tìm dòng **ASR theo timeline DASH** trong Log. Khi tua, phần đang chuẩn bị ngoài cửa sổ mới sẽ bị hủy, job đã gửi vẫn được giữ. Không cần bật thêm tùy chọn.

Nguồn trực tiếp, nguồn thiếu chỉ mục và checkpoint cũ dùng đường giải mã toàn tệp, giới hạn **10 phút / 64 MiB**. DASH cần CDN trả đúng Range và trình duyệt đọc được M4A. Chỉ mục hoặc cấu trúc fragment không hỗ trợ sẽ báo lỗi. Model async phải có cấu hình `requests.status` và `polling` đúng theo API.

Kế hoạch mới ưu tiên đoạn tối đa 6 giây ở vị trí đang phát, kể cả giữa video. Đoạn sau dùng kích thước mục tiêu trong Buffer. Số job tăng dần sau các kết quả thành công và giảm khi lỗi tạm thời, luôn bị chặn bởi concurrency của model và giá trị người dùng chọn. Đây là cách ưu tiên kết quả đầu; độ trễ thực tế vẫn phải kiểm tra bằng log API.

Khi còn job đã gửi, đổi VAD hoặc độ dài đoạn vẫn giữ kế hoạch cũ cho cùng nguồn và phiên bản model. Chỉ một checkpoint được giữ theo origin. Nếu ghi đĩa lỗi, hãy giữ tab mở. Khi đã nhận job ID, lỗi polling hoặc dừng/tiếp tục phiên sẽ lấy lại kết quả của job đó. **Thử lại** giữ phần ASR đã hoàn thành. Nếu POST timeout, gặp HTTP 408/5xx hoặc phản hồi không đọc được và chưa rõ server đã nhận audio hay chưa, ứng dụng báo rõ, dừng tự gửi lại; thao tác thử lại có thể tạo job trùng phía server. Đổi model có thể dùng lại audio nguồn nhưng không mặc định tái sử dụng phụ đề/dịch/audio của model cũ khi đầu vào không tương thích.

VAD có **Tắt / RMS / Silero** và chỉ chọn điểm cắt gần khoảng lặng, không xóa khoảng lặng khỏi timeline. Audio gửi hiện là WAV PCM16; chưa có encoder MP3/Opus, demux video dài hoặc chia đoạn thích ứng đầy đủ theo tốc độ API.

## Cấu hình API

Mở **Dịch thuật → Dịch vụ và model**, hoặc **Giọng đọc → Dịch vụ và model**. Mỗi dịch vụ có endpoint, giao thức và API keys dùng chung. Thêm một hoặc nhiều model trong cấu hình JSON, chọn chức năng phù hợp, nhập Model ID và Voice ID đúng theo nhà cung cấp. Mỗi tác vụ chọn một model từ registry này; việc lưu nhiều model không tạo danh sách tự động dự phòng. Dùng **Test API / nghe thử** để thử cấu hình trước khi lưu model.

**Gemini Native:** dùng endpoint gốc `https://generativelanguage.googleapis.com/v1beta` hoặc endpoint đầy đủ `:generateContent`/`/interactions`, chọn model TTS và giọng được tài khoản hỗ trợ. Parser và audio format **Tự động** nhận JSON Base64/WAV/PCM. **OpenAI-compatible** dùng endpoint gốc `/v1` hoặc URL đầy đủ của API; server phải thực sự hỗ trợ API speech, không chỉ chat.

Các tùy chọn nâng cao gồm headers/body JSON, response path, proxy `{{url}}`, prompt riêng theo model, timeout, concurrency, RPM và TPM. TPM đầu vào được ước tính; usage do dịch vụ trả về được dùng khi có. Các API keys được chọn luân phiên. Credentials lưu trong GM storage của userscript; request preview và lỗi được che các trường khóa đã nhận diện.

Cấu hình provider cũ được chuyển sang registry mới và giữ ID, lựa chọn model, keys, voice và template. Các lựa chọn dự phòng cũ không còn được dùng để tự đổi model. Dữ liệu cũ vẫn được giữ. Bản ghi cũ không hợp lệ được báo riêng để các bản ghi hợp lệ vẫn dùng được. Provider đã xóa không tự xuất hiện lại khi tải lại trang.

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
