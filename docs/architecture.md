# Kiến trúc Web Voice-over Translator

Userscript chạy trong một IIFE. [Manifest build](../scripts/build.mjs) xác định thứ tự ghép từng file trong src đúng một lần. Metadata đứng đầu, bootstrap mở phạm vi chung và ui/interface.js hoàn tất khởi tạo. Các file dùng chung tên trong phạm vi này. Khi chuyển khai báo, kiểm tra cả thời điểm đọc biến và các tác dụng phụ lúc document-start.

## Luồng xử lý

1. Adapter nhận diện video và nguồn track; subtitles tải/chuẩn hóa thành cue `{id, start, end, text}` với thời gian tính bằng giây.
2. Session xác nhận đúng video/track và cấp quyền nhận kết quả theo generation/token. Kết quả async cũ phải bị loại trước khi sửa state, cache hoặc UI.
3. Translation nhận cue, cấu hình và ngữ cảnh; dùng đúng model được chọn và trả bản dịch theo ID. Giữ câu hợp lệ khi phản hồi thiếu một phần; phần thiếu/sai schema báo lỗi để thử lại hoặc đổi model, không gửi sang model khác. Không gán nhầm câu khi response đảo thứ tự hoặc trùng ID.
4. TTS nhận văn bản đã được giải quyết bằng một quy tắc chung; cache tải audio theo cửa sổ; player chỉ phát cue vẫn còn hợp lệ.
5. Playback lấy media clock làm chuẩn, quản lý cursor/seek/rate. UI hiển thị snapshot và phát lệnh thay đổi cấu hình.

## Tìm nơi sửa trong src

| Phần | Trách nhiệm |
|---|---|
| core/state.js, session.js | Trạng thái phiên, reset khi đổi video, dừng phát và vô hiệu hóa callback cũ. |
| core/background.js, scheduler.js | Đánh thức runtime, xử lý vòng đời trang. Mỗi tick xác thực video rồi cập nhật hiển thị, dịch, số liệu và giọng đọc theo thứ tự. |
| core/buffer.js, ui/buffer.js | Tính cửa sổ cần chuẩn bị và trình bày tiến độ. Chỉ cộng khoảng liên tục từ playhead, loại phần đã xong sau lỗ trống. |
| media/video.js, media/adapters/ | Gắn player và chọn adapter Bilibili hoặc HTML5. |
| subtitles/ | discovery tìm nguồn, tracks quản lý lựa chọn, external gọi API, parser và cues chuẩn hóa dữ liệu, language quyết định ngôn ngữ. |
| asr/ | source và dash lấy audio, engine xử lý PCM/VAD, controller điều phối công việc, cache lưu tiến độ. |
| services/ | config và presets quản lý cấu hình, registry ánh xạ model sang tác vụ, request tạo và đọc payload, transport thực hiện I/O, queue và health điều tiết tải. |
| translation/ | prefetch chọn câu, provider xử lý ngữ cảnh và kết quả theo ID, text cung cấp getTranslatedText và getSpeechText. |
| tts/ | voices và catalog chọn giọng, request và decoder lấy audio, cache chuẩn bị audio, player quản lý phát và nghe thử. Web Speech dùng văn bản trực tiếp. |
| playback/ | timeline tính hạn của cue, sync điều phối lời đọc, speed quản lý tốc độ nền và điều chỉnh tạm. |
| ui/ | panel dựng DOM, controls và navigation gắn sự kiện, service-manager sửa model, captions hiển thị phụ đề, voices nghe thử. |
| core/performance.js, core/telemetry.js, ui/logs.js | Đo hiệu năng phiên, lưu sự kiện có giới hạn và hiển thị Waterfall/Log. |

## Adapter và phụ đề

Trên www.bilibili.com và m.bilibili.com, runtime chọn adapter Bilibili. Các trang còn lại dùng generic. Hợp đồng gồm `key`, `getMedia`, `getTracks`, `getCues`, `selectVideo`, `capture` và `resetCapture`. Adapter có thể dùng `subscribe` và `poll` để báo nguồn đến muộn. Track có uid ổn định, định danh media và revision. Giữ TextTrack gốc khi tải ở chế độ hidden. Chỉ nhận VTT/SRT bắt được cho video và phiên điều hướng hiện tại.

- `enabled` chỉ bật/tắt thuyết minh. Dịch thuật, thu thập subtitle và hiển thị caption có điều khiển riêng; tắt TTS không mặc nhiên tắt dịch/tải trước.
- Source không xác định (`und`) không được coi là “trùng ngôn ngữ”. Dùng cùng một hàm chuẩn hóa ngôn ngữ để quyết định.
- Tắt dịch hoặc trùng source/target đã biết: đọc phụ đề gốc; không chờ translation cache và không tạo request dịch chỉ để có cache. Tránh lặp lại phép kiểm tra khác nhau trong scheduler, audio prefetch, thống kê và preview.
- Trạng thái native caption và thu thập TextTrack tách biệt. Chỉ ẩn renderer đã nhận diện và thuộc video hiện tại; khôi phục giá trị vẫn do script sở hữu. Không xóa nguồn track khi ẩn caption.
- OCR và đọc phụ đề cháy trong ảnh chưa được triển khai. Website chưa công khai nguồn trước khi bật CC có thể vẫn cần người dùng bật CC một lần.

## ASR

Chọn nguồn chỉ cập nhật lựa chọn. Người dùng chủ động bắt đầu xử lý. Với DASH AAC tương thích, đọc SIDX, tải Range quanh vị trí phát và quy đổi thời gian về timeline video. Khi tua, hủy phần chuẩn bị ngoài cửa sổ và giữ job đã gửi. Đường giải mã toàn tệp giới hạn 600 giây và 64 MiB. VAD chỉ chọn điểm cắt, giữ nguyên thời gian kể cả khoảng lặng. Gửi WAV PCM16.

Checkpoint một video chứa `plan`, phần thành công kể cả khoảng lặng, job đã nhận và lỗi theo phần. Signature vẫn tương thích checkpoint một model cùng revision; checkpoint nhiều model cũ thiếu provenance không được dùng lại. `asrRestoreJobs` phục hồi ID job đã nhận; `requestAsrResult(..., job)` cập nhật handle nhỏ và gọi `job.onChange` để controller lưu. Polling lỗi hoặc dừng/tiếp tục phiên không tự POST lại audio khi đã có job ID. POST timeout/network đã gửi mà chưa rõ server nhận hay chưa yêu cầu thao tác; POST biết chắc chưa gửi (`requestSent:false`) không bị coi là job trùng. Job ID chỉ nằm trong checkpoint, không đưa vào log/export.

- `serviceDrain` dùng cùng giới hạn slot, RPM và TPM. Trong hàng chờ chung, tối đa hai GET trạng thái liên tiếp được ưu tiên khi còn POST. Request đang chạy không bị ngắt. Lần GET đầu tính phần interval đã trôi qua sau khi nhận job. Hết cooldown không cộng thêm một interval. Deadline job bao gồm chờ slot và polling, timeout HTTP bắt đầu ở transport. POST đã gửi gặp 408, 5xx hoặc phản hồi không đọc được có trạng thái chưa xác định.

## Dịch vụ và cache

- Track có ID ổn định và revision; media identity đổi thì dữ liệu cũ không được nhập vào session mới. Discovery không reset lựa chọn chưa thay đổi.
- Khóa cache phải phản ánh đầu vào ảnh hưởng kết quả: media/track hoặc nội dung cue, ngôn ngữ, model/revision, prompt/ngữ cảnh, giọng và nội dung đọc theo từng loại cache. Không dùng chỉ số cue đơn lẻ làm định danh giữa nhiều video.
- Khi đổi video/track/ngôn ngữ/provider hoặc cấu hình liên quan, hủy/vô hiệu hóa đúng job và cache. Epoch/token phải chặn kết quả trả muộn ngay cả khi request không hủy vật lý được.
- Health phân biệt model và credential; lỗi tạm thời mở cooldown, lỗi xác thực cô lập credential, tôn trọng `Retry-After`, chỉ giữ một probe phục hồi. Hủy chủ động không bị tính thành lỗi dịch vụ.
- Mỗi tác vụ chỉ dùng một model được chọn; không có fallback ASR/dịch/TTS hoặc tự chuyển sang Web Speech. Lỗi transient dùng retry có giới hạn; lỗi config/schema/model/quyền hoặc hết ba lần cần **Thử lại / Đổi model**. Key khác đã cấu hình trong cùng model vẫn có thể được chọn nếu còn hợp lệ. Đổi CDN cho cùng audio nguồn không phải đổi model.
- Retry cùng model giữ phần thành công. Đổi model/voice vẫn giữ dữ liệu cache còn trong ngân sách nhưng chỉ dùng mục có khóa tương thích; không phát audio voice cũ hoặc tái dùng bản dịch của cue/ngữ cảnh đã đổi. ASR giữ audio nguồn nhưng checkpoint model khác không mặc nhiên tương thích.
- `serviceErrorKind` trả abort/cooldown/transient/permanent; `serviceProblem` sở hữu lỗi có thể hành động theo model/route. `resetServiceHealth` reset cả route phụ `::status`; controller sở hữu số lần thử từng công việc, UI chỉ gọi API retry tương ứng. Abort/cooldown không tiêu retry budget.
- Audio URL bên thứ ba không nhận credentials của dịch vụ gốc. Request preview/lỗi được che bí mật. PCM16 được bọc WAV; WAV đã hợp lệ giữ nguyên.

## Đồng bộ và vòng đời

- Một thuật toán adaptive sync: ưu tiên tốc độ nói tự nhiên, dùng khoảng lặng có giới hạn, chỉ giảm tốc độ video khi cần trong giới hạn tương đối với tốc độ nền người dùng.
- Mốc hiện tại trong `playback/timeline.js` và `playback/sync.js`: `SYNC_LOOKAHEAD = 6`, `SYNC_MAX_GAP = 2` giây, `SYNC_RECOVERY_MS = 1500` ms. Giữ nguyên các tham số/hành vi trong bước tách file; thay chính sách cần ghi lý do và kiểm thử riêng.
- Seek tiến giữ quyền sở hữu cue đã tiêu thụ; seek lùi có thể cho phép đọc lại theo chính sách hiện tại. Pause, stop, đổi track, thaw và kết thúc audio không được vô tình đọc lặp hoặc giữ tốc độ nội bộ.
- Tách thay đổi tốc độ của người dùng khỏi thay đổi tốc độ tự động. Không ghi video.volume hoặc đọc mức âm lượng video cũ.
- Runtime sở hữu một watchdog; callback media/request đánh thức nó. Lỗi một chu kỳ được log giới hạn và watchdog vẫn được đặt lại trong finally. Khi trang ẩn, giữ tác vụ cần cho video đang phát và dừng render/scan thừa. Khi paused/hidden, dùng nhịp kiểm tra thưa theo logic hiện tại.
- Freeze/BFCache hủy công việc tạm và khôi phục tốc độ; cache thành công có thể giữ lại khi thaw. Không tự phát lại video chỉ do visibility thay đổi.
- Scheduler không phụ thuộc `requestAnimationFrame`, không tạo âm thanh im lặng hoặc wake lock để cố vượt việc browser/OS tạm ngưng trang. Lịch sử log chung có giới hạn, ghi metadata đã che bí mật; tạm dừng/xóa log không ảnh hưởng đo runtime hoặc quyết định scheduler.

## Cấu hình và quyền riêng tư

- Credentials tiếp tục trong GM storage; các preference khác theo storage key hiện có. Giữ form nhập/sửa khóa; không thêm việc hiển thị hoặc sao chép bí mật vào DOM chẩn đoán/log hoặc một nguồn lưu mới trong refactor cấu trúc.
- Giữ model ID, service ID, schema và migration dữ liệu cũ. Registry đã lưu rỗng không tự thêm lại preset. Migration từ cấu hình v1 bỏ qua từng mục lỗi, giữ các mục hợp lệ và giữ dữ liệu v1 để khôi phục; loader v2 hiện kiểm tra toàn mảng, không có cơ chế tự cứu từng mục lỗi.
- Thay đổi revision phải vô hiệu hóa đúng kết quả phụ thuộc; không reset toàn bộ cấu hình chỉ để đổi tên file.
- Android bridge là đường tạo WAV riêng với Web Speech của trình duyệt. Giữ loopback/token, quyền dừng service và giao thức hiện tại; build APK thành công không tương đương kiểm thử trên máy thật.

- `traceExport` dùng helper nội bộ `alias` và `phaseName`, bỏ text tự do, lỗi thô, path và tên người dùng đặt, gán mã model trong từng lần xuất. UI giữ chi tiết tại chỗ. `logMetricNames` trong `ui/logs.js` ánh xạ metric sang nhãn thống kê. Chi tiết chỉ hiện cho dòng thuộc danh sách đang xem.

## Kiểm tra

Các test trong tests dùng Node và fixture mô phỏng. Khi sửa module dùng chung, kiểm tra cả test ghép source theo nhóm và bundle đầy đủ. Xem [build và phát hành](build-release.md), [Android TTS Bridge](../android-tts-bridge/README.md) và [quy tắc làm việc](../AGENTS.md).

## Softsub Lab 0.2.3

[Softsub](../v2/softsub.md) gửi phụ đề gốc một lần qua `/track` và cập nhật đồng hồ video qua `/sync`. Bridge giữ thiết đặt, dịch, tổng hợp và phát âm thanh. Playback dùng đồng hồ đơn điệu, bỏ kết quả cũ sau khi tua và tạm dừng nếu mất đồng bộ quá 6,5 giây.

CaptionOverlay nhận bản dịch trước khi tổng hợp tiếng, giữ mốc kết thúc phụ đề gốc và chỉ hiện khi tab báo đang hiển thị qua `visible` trong `/sync`. Người dùng chọn chế độ trong Bridge và cấp quyền lớp phủ Android.

Bridge Lab 0.2.6 chuẩn bị audio trong cửa sổ 15 giây kể cả khi pause sau khi đồng bộ vị trí. Bản chép lời giữ ngữ cảnh giữa các cue và khi pause; các mode phụ đề vẫn theo mốc gốc. Heartbeat khi tab hiển thị duy trì lease; mất lease ẩn lớp phủ. Log tối đa 80 dòng trong RAM. Âm lượng giọng đọc thuộc Bridge (SharedPreferences, MediaPlayer), độc lập với âm lượng video.

Bridge Lab 0.2.7 giữ application ID và chữ ký của 0.2.6; chọn Index 35B, Index 9B, Sáng Tác Việt hoặc tắt dịch qua ứng dụng. Khi nhận track mới, Bridge đọc cấu hình và thay translator/cache nếu cấu hình đổi; userscript không đổi giao thức. STV dịch từng cue với cache riêng, không fallback. Hướng dẫn cài đặt chỉ ở tài liệu/chat.

Bridge Lab 0.2.8 báo trạng thái nguồn kể cả khi không tìm thấy phụ đề. `/source` quản lý vòng đời và cấp session trước khi `/track` gửi metadata/cue. Nguồn Bilibili dùng dm/view gắn CID, kiểm tra chính xác tiền tố aid+cid trong URL AI khi có và đối chiếu thời lượng; track chỉ khớp truy vấn được ghi rõ mức xác minh. Transcript overlay dùng ListView tái sử dụng cue trong Playback, chỉ mode transcript nhận chạm. Lệnh tua/phát nằm trong phản hồi `/sync`, có command ID và ack chống lặp; session và lease giới hạn lệnh. STV dùng batch theo ID, tùy chọn DNS Google thử nghiệm độc lập và không mặc định. Lỗi kết nối dịch dừng chuẩn bị track hiện tại. Giữ app ID, chữ ký, token và cài đặt.\n
Bridge Lab 0.2.9 bỏ thử nghiệm DNS Google cho STV sau khi cả hai chế độ trên thiết bị đều lỗi TLS. STV dùng tên miền thay thế chính thức `sangtacviet.app`, DNS Android và xác thực HTTPS mặc định. Cấu hình stvDoh cũ không còn được sử dụng, được xóa khi lưu lựa chọn. Log nêu host và lỗi TLS. Giao thức và userscript 0.2.8 giữ nguyên.
