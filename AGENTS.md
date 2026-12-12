# AGENTS.md — Web Voice-over Translator

## Quy trình mặc định
- Luôn dùng GitHub, đọc source mới nhất trên main trước khi sửa.
- Tận dụng kiến trúc, giao diện và registry hiện có; không tạo hệ thống song song hay sửa ngoài phạm vi yêu cầu. Giữ tương thích cấu hình cũ.
- Mặc định release mọi thay đổi code hoàn chỉnh, không cần hỏi lại, trừ khi người dùng chỉ yêu cầu review, demo, phân tích, thử nghiệm hoặc chưa phát hành.
- Tăng version patch dựa trên source và bản public mới nhất; đồng bộ src/metadata.js và src/core/bootstrap.js.
- Build lại bằng node scripts/build.mjs (hoặc ghép nguyên văn đúng thứ tự của script build nếu không thể chạy). Không vá dist thủ công.
- Kiểm tra cú pháp, metadata, unit test và tính đồng nhất của dist. Không chạy browser test/Playwright trong CI hoặc quy trình release mặc định; không tự ý thêm lại. Giữ build, kiểm tra cú pháp, metadata, unit test và kiểm tra dist.
- Ưu tiên commit trực tiếp lên main khi phù hợp, không tạo nhánh hoặc PR không cần thiết, không force-push.
- Dùng workflow tự động publish hiện có. Nếu build hoặc publish fail, đọc log và sửa nguyên nhân.
- Xác minh phiên bản thực tế tại nmd29io/web-voiceover-translator-release/main/web-voiceover-translator.user.js trước khi báo release thành công.
- Báo ngắn gọn thay đổi, version, commit, trạng thái kiểm tra và release, link cài đặt. Nêu rõ nếu chưa xác minh hoặc chưa kiểm thử thực tế.
- Thay đổi tài liệu hướng dẫn đơn thuần không cần tăng version userscript.
