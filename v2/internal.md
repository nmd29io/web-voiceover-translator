# Đo độ lệch khi phát WAV nội bộ

Chạy từ thư mục gốc với Node, Playwright và Chromium. Bộ đo tải userscript vào trang trống, dùng video HTML5 cục bộ và đọc các cue từ TextTrack. Mọi request tới Bridge được thay bằng WAV 440 Hz dài 500 ms. Trình phát WAV, bộ đệm và scheduler lấy trực tiếp từ latency.user.js. Tệp video và phụ đề mẫu thuộc bộ tài liệu MDN Learning Area. Phụ đề là ba câu ví dụ, không phải bản chép lời.

```sh
base=https://raw.githubusercontent.com/mdn/learning-area/21973263ba859ff3477919087b488157f9d618a6/html/multimedia-and-embedding/tasks/audio-video
curl -fLsS "$base/video.webm" -o /tmp/video.webm
curl -fLsS "$base/subtitles_en.vtt" -o /tmp/subtitles_en.vtt
node --test v2/test.mjs
CHROMIUM_PATH=/path/to/chromium node v2/internal.cjs /tmp/video.webm /tmp/subtitles_en.vtt > result.json
```

Video dài 7,8 giây chạy ở 1×. Mỗi kịch bản chạy 4 lần, đảo thứ tự sau mỗi vòng. Khóa trong stats có dạng tickMs-delayMs. Thời gian chuẩn bị 0 ms nghĩa là WAV đã có sẵn. Mức 2600 ms mô phỏng việc tạo từng WAV tuần tự. Thời gian bắt đầu được đo bằng sự kiện playing của audio so với mốc cue trên đồng hồ video. Không đo loa, mạng TTS, dịch hay chất lượng giọng. Chỉ tính phân vị trên các cue có sự kiện bắt đầu, kể cả cue sau đó bị cắt. Tách riêng các trạng thái trong outcomes. Với 12 mẫu, p95 theo nearest rank bằng mẫu lớn nhất. Trường valid luôn false vì đây là test nội bộ.

Bản chạy kèm theo dùng dữ liệu có SHA-256 sau.

- video.webm `074b046f0832c1c262a7a3e015b042092fa226b1550b83a7d14cca9025d34e1e`
- subtitles_en.vtt `8bf698de5a249fdfe960d976939e679649c8e2284c63b884ceca2eacab5b4d01`
