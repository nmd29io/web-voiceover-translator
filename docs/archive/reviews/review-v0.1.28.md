> **Tài liệu lịch sử — v0.1.28.** Nội dung bên dưới được giữ theo phiên bản cũ để tra cứu; không phải hướng dẫn hiện hành hoặc xác nhận kiểm thử cho phiên bản mới.
> Khi sửa mã, đọc [mục lục tài liệu hiện hành](../../README.md), [kiến trúc mã nguồn](../../architecture.md) và [quy trình build/phát hành](../../build-release.md).

# Checklist triển khai v0.1.28

## Dịch vụ và fallback

- [x] Hai lỗi tạm thời liên tiếp: tạm nghỉ model 30 giây.
- [x] Thử phục hồi từng request; lỗi tiếp tăng thời gian nghỉ 60/120/240/300 giây.
- [x] HTTP 429 theo `Retry-After`, thiếu thông tin dùng 60 giây; hỗ trợ cả số giây và HTTP-date.
- [x] HTTP 503 có `Retry-After` cũng tôn trọng thời gian server yêu cầu.
- [x] HTTP 401/403 khóa credential bị lỗi đến khi cấu hình đổi hoặc người dùng thử lại.
- [x] Xoay key bỏ qua key lỗi; lỗi mạng chung không bị nhân lên theo số key.
- [x] Giữ provider đã chọn và phần batch đã dịch; tự trở về provider chính khi phục hồi.
- [x] Translation và API TTS dùng chung cơ chế kiểm soát lỗi; Edge có cooldown riêng.
- [x] Buffer hiển thị dịch vụ thực dùng và có nút thử lại.

## Đồng bộ duy nhất

- [x] Một chính sách tự động, không có bộ chọn nhiều chế độ.
- [x] Xem trước tối đa 6 cue có audio, dùng thời lượng đo được.
- [x] Mượn tối đa 2 giây khoảng lặng, không lấn sang cue tiếp theo.
- [x] Tốc độ audio điều chỉnh được cả tăng và giảm, có làm mượt và giữ pitch.
- [x] Chỉ giảm tốc video khi cần; giới hạn theo tỷ lệ tốc độ nền người dùng.
- [x] Giữ thay đổi tốc độ của người dùng trong khi adaptive đang hoạt động.
- [x] Độ lệch TTS từ −2000 đến +2000 ms; mặc định 0.
- [x] Web Speech học thời lượng theo giọng/ngôn ngữ; không giả định có thể đổi tốc độ giữa một utterance.
- [x] Chờ thiếu bản dịch/audio tối đa 1,5 giây trong khi video vẫn chạy.
- [x] Không tự phát lại video khi người dùng pause; pause/buffering/seek xử lý đúng quyền sở hữu audio.
- [x] Cue quá ngân sách bị dừng/bỏ, tránh chồng audio hoặc kéo lệch mãi về sau.
- [x] Khôi phục sau freeze và tua tiến không đọc lại cue đã xử lý; tua ngược cho phép đọc lại.
- [x] Đo lệch bắt đầu từ thời điểm audio thực phát, hiển thị tốc độ thực và phần trễ dự kiến.

Mặc định mới: TTS 0,9–1,5×, sàn video 80% tốc độ người dùng. Cấu hình đã lưu được giữ. Không thể đồng thời bảo đảm đọc hết mọi từ, không trễ và không thay đổi video trong trường hợp bản dịch quá dài hoặc API quá chậm; chính sách dùng ngân sách hữu hạn để giữ tiến trình ổn định.

## Âm lượng và ducking

- [x] Video và TTS nằm cùng trang **Âm lượng**.
- [x] Ducking bật/tắt riêng; mặc định tắt.
- [x] Mức duck theo tỷ lệ âm lượng nền: video 50% × duck 20% = 10% thực tế.
- [x] Điều chỉnh thời gian giảm/giữ/khôi phục; mặc định 100/300/250 ms.
- [x] Câu kế tiếp hủy việc phục hồi đang chờ, tránh âm lượng bật lên giữa các câu gần nhau.
- [x] Âm lượng do chương trình giảm không ghi đè âm lượng nền đã lưu.
- [x] Người dùng chỉnh âm lượng trong lúc duck vẫn cập nhật đúng âm lượng nền.
- [x] Pause, buffering, seek, stop, đổi video hoặc tắt TTS khôi phục mức nền.

## Mobile và UI

- [x] Một icon nổi độc lập; mobile có vùng kéo theo màn hình.
- [x] Menu được mở rộng ra ngoài khung video nhỏ nhưng luôn trong `visualViewport`.
- [x] Cuộn nội dung dọc độc lập; giữ thao tác cuộn tự nhiên, chặn gesture lan sang player ở pha bubble.
- [x] Header và nút lưu/hủy nằm ngoài phần cuộn; các form dài không mất nút lưu.
- [x] Giữ vị trí cuộn khi Back; cập nhật khi đổi hướng hoặc vùng nhìn bị bàn phím thu hẹp.
- [x] Không có interval layout riêng khi menu đóng.
- [x] Đóng menu là thao tác idempotent; video offscreen/bị tháo khỏi DOM không tạo vòng wake vô hạn.

## Chạy nền và debug

- [x] Media/request completion đánh thức engine; chỉ một watchdog làm dự phòng.
- [x] Video đang chạy thì dịch, prefetch, TTS, đồng bộ và ducking tiếp tục khi trang ẩn.
- [x] Trang ẩn dừng render caption/metrics/UI; giữ nguyên buffer.
- [x] Video pause lâu giảm cadence; không tải vượt cửa sổ buffer cấu hình.
- [x] Native track/network events chủ động kích hoạt discovery; giảm polling với nguồn đã ổn định.
- [x] Không quét toàn bộ DOM hoặc đọc hình học video ở mỗi tick; giữ media đang phát khi offscreen.
- [x] Freeze/pagehide hủy request/audio đang dở, dọn timer và khôi phục volume/rate; giữ cache thành công.
- [x] Debug chi tiết mặc định tắt, không tích lũy prompt/raw response/latency history khi tắt.
- [x] Khi bật debug: che khóa, cắt dữ liệu dài, tối đa 40 bản ghi và giới hạn kích thước; tắt sẽ xóa lịch sử.
- [x] Audio cache giới hạn cả RAM và 1.000 phần tử; lỗi theo cue và tốc độ học theo voice cũng được giới hạn.

Không dùng âm thanh im lặng, vòng lặp bận hoặc wake lock để ép hệ điều hành giữ trang hoạt động. Trang bị OS/browser đóng băng không thể tự thực thi JavaScript. Tham khảo [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) và [Chrome Page Lifecycle API](https://developer.chrome.com/blog/page-lifecycle-api).

## Phạm vi xác minh

Unit regression dùng fake clock và media/network giả lập để kiểm tra cooldown, một probe phục hồi, hủy request, fallback, đồng bộ, seek/pause, ducking và chạy nền. Có mô phỏng ba giờ để kiểm tra timer/discovery không tăng không giới hạn. Browser fixture dùng bundle thật, HTML video/audio thật và API giả lập; kiểm tra nhập liệu, nguồn phụ đề, form mobile, âm lượng, lifecycle và cache.

Các bài kiểm thử không dùng API key thật, không tiêu phí dịch vụ ngoài và không khẳng định đã thử khóa màn hình Android thật. Giới hạn riêng của player, userscript manager, TTS hệ thống và chính sách tiết kiệm pin cần kiểm tra trên thiết bị sử dụng.
