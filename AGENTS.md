# AGENTS.md — Web Voice-over Translator

## Tài liệu hiện hành và lịch sử

- Bắt đầu từ `AGENTS.md`, mục lục `docs/README.md`, `docs/architecture.md` và source mới nhất của phần cần sửa. Đọc thêm `docs/adapter-contract.md`, `docs/build-release.md` hoặc `android-tts-bridge/README.md` theo phạm vi công việc.
- Chỉ có một tài liệu kiến trúc hiện hành: `docs/architecture.md`. Phiên bản trước được giữ trong lịch sử Git; không tạo các bản `architecture-v*.md` song song.
- `docs/archive/` chứa review/checklist theo phiên bản, chỉ dùng khi tra cứu lịch sử hoặc điều tra lỗi. Không dùng nội dung archive để ghi đè hướng dẫn hiện hành hoặc kết luận bản hiện tại đã qua kiểm thử.
- Khi sửa mã, cập nhật tài liệu hiện hành liên quan; giữ nguyên nội dung lịch sử của các review đã lưu. Chỉ sửa banner/liên kết lưu trữ khi cần, không viết lại kết quả cũ cho giống code mới.
- Nếu tài liệu và source/workflow không khớp, kiểm tra mã đang thực thi, phân biệt hiện trạng với thiết kế đích và cập nhật phần liên quan theo phạm vi yêu cầu. Khi gộp hoặc chuyển tài liệu, sửa các liên kết đến đường dẫn cũ trước khi xóa bản trùng.

## Kiến trúc mã nguồn — bắt buộc duy trì

- Trước khi sửa mã, đọc `docs/architecture.md` cùng source mới nhất trên `main`. Đây là tài liệu chính về folder, file, hàm, trách nhiệm và hợp đồng giữa các module.
- Phân biệt cấu trúc đang triển khai với cấu trúc đích. Chỉ đánh dấu đã chuyển đổi sau khi mã nguồn, build và kiểm thử tương ứng đã được cập nhật; không tự refactor toàn bộ ngoài phạm vi yêu cầu.
- **Mỗi commit sửa mã nguồn phải cập nhật `docs/architecture.md` trong cùng commit.** Áp dụng cho userscript, Android bridge, mã build và kiểm thử liên quan.
- Khi thêm/xóa/đổi tên/di chuyển/tách file hoặc hàm, cập nhật danh mục hiện trạng, bảng ánh xạ đích, trách nhiệm, phụ thuộc và trạng thái chuyển đổi bị ảnh hưởng. Không để một hàm đã chuyển còn được mô tả như thuộc hai file; phân biệt helper cục bộ với API dùng chung.
- Khi chỉ sửa hành vi bên trong và cấu trúc không đổi, vẫn cập nhật mục lịch sử đối chiếu kiến trúc: ghi phần đã kiểm tra, hợp đồng bị ảnh hưởng và xác nhận không đổi cách chia module. Không chỉ thay ngày đối chiếu.
- Giữ mỗi trách nhiệm và trạng thái dùng chung có một chủ sở hữu. Không tạo registry, cache, nguồn cấu hình, đường phát TTS hoặc vòng lặp nền song song.
- Nếu yêu cầu thực tế cần thay đổi kiến trúc, cập nhật thiết kế và lý do trong tài liệu cùng lần sửa; không giữ tài liệu sai với mã hoặc coi mọi hàm đề xuất là đã tồn tại.
- Khi di chuyển mã, cập nhật build manifest, tham chiếu/import, fixture/test và tài liệu liên quan. Giữ đúng thứ tự khởi tạo và phạm vi tên trong IIFE; không vá `dist` để thay việc sửa nguồn và build.
- Trước khi hoàn tất, đối chiếu lại bảng file/hàm với mã thực tế và báo rõ phần kiến trúc đã cập nhật. Cập nhật tài liệu không thay thế kiểm tra build/test hoặc xác minh release bên dưới.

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

