# Tài liệu dự án

Đây là mục lục tài liệu hiện hành để tìm đúng phần cần đọc trước khi sửa mã. Luôn đối chiếu với source mới nhất trên `main`; phân biệt hiện trạng và cấu trúc đích trong tài liệu kiến trúc.

## Bắt đầu một thay đổi

1. Đọc [quy định làm việc trong AGENTS.md](../AGENTS.md) và [kiến trúc mã nguồn](architecture.md) để xác định file/hàm sở hữu phần cần sửa.
2. Đọc thêm tài liệu chuyên biệt phù hợp với tác vụ trong bảng dưới, rồi kiểm tra mã và bài kiểm thử liên quan. Không cần đọc lại mọi bản review lịch sử cho một thay đổi thông thường.
3. Cập nhật tài liệu hiện hành cùng mã. Mỗi commit sửa mã phải cập nhật `architecture.md`; nếu cấu trúc không đổi, ghi phần đã đối chiếu trong lịch sử kiến trúc. Các bản review theo phiên bản tiếp tục giữ nội dung của thời điểm cũ.

## Tài liệu hiện hành

| Cần làm | Tài liệu cần đọc | Phạm vi |
|---|---|---|
| Xác định quy trình và phạm vi thay đổi | [AGENTS.md](../AGENTS.md) | Quy định sửa mã, duy trì kiến trúc, kiểm tra và phát hành. |
| Tìm file/hàm, tách hoặc chuyển trách nhiệm | [architecture.md](architecture.md) | Danh mục nguồn hiện tại, cấu trúc đích, chủ sở hữu trạng thái, hợp đồng và tiến độ chuyển đổi. |
| Sửa nhận diện video, thu thập hoặc tải phụ đề | [adapter-contract.md](adapter-contract.md) | Interface adapter, media identity, track revision và định dạng cue. |
| Build, kiểm thử, preview hoặc phát hành userscript | [build-release.md](build-release.md) | Lệnh và quy trình hiện hành; phân biệt kiểm tra mặc định với kiểm thử trình duyệt thủ công. |
| Sửa ứng dụng hoặc giao thức Android TTS Bridge | [Android bridge README](../android-tts-bridge/README.md) | Thiết lập, API localhost, build Android và giới hạn kiểm thử thiết bị. |
| Tìm cách cài đặt và sử dụng | [README của dự án](../README.md) | Cài userscript, một model cho mỗi tác vụ, Buffer, Log dịch vụ V3 và cấu hình API. |
| Điều tra độ trễ, retry và ASR job | [Kiến trúc](architecture.md#313-log-dịch-vụ-hiệu-năng-và-báo-lỗi-v3) và [hướng dẫn sử dụng](../README.md#buffer-và-log-dịch-vụ-v3) | Phase queue/request/polling, giới hạn phép đo, lỗi cần thao tác và checkpoint job đã nhận. |

`architecture.md` có một bản chính được cập nhật theo source; phiên bản cũ nằm trong lịch sử Git. Khi tài liệu hiện hành lệch với mã, kiểm tra nguyên nhân và cập nhật phần liên quan cùng lần sửa, không lấy một bản review cũ để thay cho quy trình đang áp dụng.

## Review lịch sử

Các file trong `archive/reviews/` lưu mô tả hành vi, checklist và phạm vi xác minh của từng phiên bản. Chỉ đọc khi tra cứu lịch sử hoặc điều tra lỗi hồi quy. Những mô tả kiểm thử cũ không xác nhận kết quả kiểm thử hay tình trạng phát hành của phiên bản hiện tại.

| Phiên bản | Tài liệu lưu trữ |
|---|---|
| v0.1.27 | [Review triển khai](archive/reviews/review-v0.1.27.md) |
| v0.1.28 | [Checklist triển khai](archive/reviews/review-v0.1.28.md) |
| v0.1.29 | [Review giao diện và buffer](archive/reviews/review-v0.1.29.md) |

Giữ nội dung review theo phiên bản; không viết lại cho giống code mới. Khi cần sửa chú thích lịch sử hoặc liên kết, ghi rõ phần bổ sung và giữ nguyên bối cảnh phiên bản. Hướng dẫn hiện hành nằm ở các tài liệu trong bảng phía trên.
