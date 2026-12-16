# Web Voice-over Translator

Userscript dịch phụ đề và thuyết minh đồng bộ cho video HTML5 và Bilibili. Giao diện dùng một nút nổi có thể kéo; menu trên mobile tận dụng vùng màn hình đang nhìn thấy, kể cả khi video nhỏ.

**Cài đặt/cập nhật:** [web-voiceover-translator.user.js](https://raw.githubusercontent.com/nmd29io/web-voiceover-translator-release/main/web-voiceover-translator.user.js).

## Bắt đầu

1. Mở liên kết cài đặt trong trình duyệt có trình quản lý userscript, xác nhận cài và tải lại trang video.
2. Mở nút nổi, chọn **Nguồn phụ đề**. Nếu chưa thấy track, bật CC của player một lần rồi nhấn **Quét lại phụ đề**. Có thể chọn Subtitle API hoặc ASR khi trang thiếu phụ đề. Chưa hỗ trợ OCR phụ đề ghi trong hình.
3. Chọn ngôn ngữ đích và model dịch. Dùng **CC** để bật phụ đề, mở **Cài đặt nâng cao → Caption** để chỉnh cách hiển thị.
4. Chọn giọng, nghe thử rồi bật thuyết minh. Có thể dịch và tải trước khi tắt TTS. Khi tắt dịch hoặc hai ngôn ngữ đã xác định trùng nhau, TTS đọc văn bản gốc.

## Giọng đọc và đồng bộ

- **Một chế độ đồng bộ tự động:** dùng thời lượng audio đã tải và khoảng lặng trước câu kế, làm mượt tốc độ đọc/video, hỗ trợ độ lệch TTS ±2 giây. Dữ liệu đến chậm được chờ tối đa 1,5 giây trong lúc video tiếp tục chạy; nếu không thể đọc kịp thì bỏ cue đã quá hạn. Chưa có chế độ tự pause video chờ đầy buffer.
- **Giọng đọc** có một thanh âm lượng TTS. Âm lượng video do player điều khiển. Web Speech áp dụng mức mới từ câu tiếp theo.
- **Tốc độ và đồng bộ** mở trực tiếp từ trang chủ. **Caption** nằm trong **Cài đặt nâng cao**. Dùng nút **CC** để bật hoặc tắt nhanh.

Web Speech đọc hết câu đang nói khi đến mốc câu tiếp theo. Nếu lời đọc quá dài, những câu sau đã hết thời gian sẽ được bỏ qua. Tua, tắt TTS hoặc đổi nguồn vẫn dừng lời đọc.

Khi trang ẩn và video vẫn phát, script tiếp tục xử lý và giảm cập nhật giao diện. Browser/hệ điều hành vẫn có thể tạm ngưng toàn bộ trang khi khóa màn hình; userscript không ép tiếp tục chạy hoặc tự phát lại video đã bị pause.

## Dịch vụ và model

Mở **Dịch thuật → Dịch vụ và model**, hoặc **Giọng đọc → Dịch vụ và model**. Mỗi dịch vụ có endpoint, giao thức và API keys dùng chung. Thêm một hoặc nhiều model trong cấu hình JSON, chọn chức năng phù hợp, nhập Model ID và Voice ID đúng theo nhà cung cấp. Mỗi tác vụ chọn một model từ registry này; việc lưu nhiều model không tạo danh sách tự động dự phòng. Dùng **Test API / nghe thử** để thử cấu hình trước khi lưu model.

**Gemini Native:** dùng endpoint gốc `https://generativelanguage.googleapis.com/v1beta` hoặc endpoint đầy đủ `:generateContent`/`/interactions`, chọn model TTS và giọng được tài khoản hỗ trợ. Parser và audio format **Tự động** nhận JSON Base64/WAV/PCM. **OpenAI-compatible** dùng endpoint gốc `/v1` hoặc URL đầy đủ của API; server phải thực sự hỗ trợ API speech, không chỉ chat.

Có thể cấu hình headers, body, response path, proxy, prompt, timeout, concurrency và giới hạn RPM/TPM. Khóa API lưu trong GM storage của userscript.

Mỗi tác vụ dùng một model đã chọn. Lỗi tạm thời được thử lại có giới hạn. Khi có lỗi cấu hình hoặc hết lượt, chọn **Thử lại / Đổi model / Xem log**. Script có thể luân phiên khóa cùng model nhưng không tự chuyển model. Nếu dùng giọng của hệ điều hành Android, xem [Android TTS Bridge](android-tts-bridge/README.md).

## Nhận dạng lời nói

Trong **Nguồn phụ đề**, chọn **ASR API**, chọn model rồi nhấn **Bắt đầu ASR**. Chọn nguồn có hiệu lực ngay. Chỉ khi bắt đầu, tiếp tục hoặc chủ động thử lại, audio mới có thể được gửi tới model đã chọn và phát sinh phí. Nhấn **Dừng ASR** để giữ tiến độ. Với DASH AAC có chỉ mục tương thích trên Bilibili, script tải theo vị trí phát và hỗ trợ video dài hơn 10 phút. Khi tua, job đã gửi vẫn được giữ.

Nguồn trực tiếp, nguồn thiếu chỉ mục và checkpoint cũ dùng đường giải mã toàn tệp, giới hạn **10 phút / 64 MiB**. DASH cần CDN trả đúng Range và trình duyệt đọc được M4A. Chỉ mục hoặc cấu trúc fragment không hỗ trợ sẽ báo lỗi. Model async phải có cấu hình `requests.status` và `polling` đúng theo API.

VAD Tắt, RMS hoặc Silero chỉ điều chỉnh điểm chia đoạn. ASR giữ nguyên khoảng lặng và gửi WAV PCM16. Khi còn job đã gửi, thay đổi VAD hoặc độ dài đoạn có thể chưa áp dụng cho kế hoạch hiện tại.

Mỗi origin giữ một checkpoint. Khi có job ID, tiếp tục phiên sẽ lấy lại kết quả. Nếu chưa rõ máy chủ đã nhận audio sau lỗi gửi, script dừng tự gửi lại. **Thử lại có thể tạo job trùng và phát sinh phí.** Khi lưu tiến độ lỗi, hãy giữ tab mở.

## Buffer và log dịch vụ

Trang chủ hiển thị số giây timeline video sẵn sàng liên tục từ vị trí đang phát, cùng tiến độ theo cue. Mở **Buffer** để xem số tác vụ ASR/dịch/TTS đang chạy, bản đồ cache và nghe thử audio đã có. Khoảng trống làm ngắt buffer liên tục.

Khi dùng HTTP/Edge/Android TTS, số giây audio sẵn sàng chỉ đi qua các cue đã có đúng audio trong cache. Khi dùng Web Speech, giao diện ghi **Văn bản sẵn sàng** vì trình duyệt không cung cấp file audio để tải trước. Con số này không phải tổng thời lượng các file TTS và không bảo đảm sẽ theo kịp mọi tốc độ video.

Mở **Log dịch vụ → Waterfall** để phân biệt thời gian chờ hàng đợi, request, polling và xử lý trên máy. Độ trễ request đo từ lúc gửi đến khi nhận xong phản hồi. Mở **Log** để lọc lỗi theo model. Có thể xuất JSON hoặc Chrome Trace. Bản xuất lược bỏ nội dung tự do và đường dẫn. Xóa log không hủy job, xóa cache hay đặt lại lượt thử.

## Phát triển

- [Quy tắc cho agent](AGENTS.md)
- [Kiến trúc, hợp đồng adapter và luồng dữ liệu](docs/architecture.md)
- [Build, kiểm thử và phát hành](docs/build-release.md)
