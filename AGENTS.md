# Web Voice-over Translator

## Trước khi sửa

- Kiểm tra main mới nhất trên GitHub. Đọc [kiến trúc](docs/architecture.md), source và test của phần liên quan.
- Giữ đúng phạm vi yêu cầu. Tái sử dụng registry, cache, scheduler và UI hiện có. Kiểm tra cả tham chiếu động, fixture và migration trước khi xóa code.
- Mỗi tác vụ dùng một model đã chọn. Giữ tương thích dữ liệu cũ và bảo vệ thông tin xác thực.

## Khi thay đổi

- Sửa trong src và build lại preview. Không vá dist bằng tay. Khi di chuyển file, cập nhật manifest, thứ tự khởi tạo IIFE và fixture liên quan.
- Cập nhật kiến trúc cùng commit khi quyền sở hữu, luồng dữ liệu, interface hoặc ràng buộc thay đổi. Cập nhật hướng dẫn khi cách sử dụng hoặc quy trình thay đổi. Git lưu lịch sử.
- Chạy build, kiểm tra cú pháp, metadata, Node tests và đối chiếu bundle theo [quy trình phát hành](docs/build-release.md). Playwright chỉ dùng khi có yêu cầu kiểm thử riêng.

## Phát hành

- Mặc định phát hành thay đổi code hoàn chỉnh. Bỏ qua khi chỉ review, lập kế hoạch, demo, thử nghiệm hoặc người dùng yêu cầu chưa phát hành. Tài liệu đơn thuần không tăng version.
- Tăng patch từ version lớn nhất giữa source và bản public. Đồng bộ metadata và bootstrap. Ưu tiên main khi phù hợp, không force-push.
- Theo dõi build và publish tự động, đọc log khi lỗi. Xác minh file public trước khi báo thành công. Báo commit, version, kết quả kiểm tra, giới hạn và link cài đặt.
