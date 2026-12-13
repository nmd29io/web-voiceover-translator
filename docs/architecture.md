# Kiến trúc mã nguồn — Web Voice-over Translator

## 1. Phạm vi và trạng thái

Đây là tài liệu kiến trúc chính của repository: dùng để xác định folder, file, hàm, chủ sở hữu trạng thái và hợp đồng giữa các phần trước khi sửa mã. Quy định duy trì bắt buộc nằm trong [AGENTS.md](../AGENTS.md).

- Ngày đối chiếu: **13/12/2026** (Asia/Saigon).
- Nguồn đã kiểm kê: **v0.1.69**, dựa trên `1aa8adb1405eeb3095511b32c282708454257919` (v0.1.68); giao diện V3, một model được chọn, log dịch vụ và ASR có thể tiếp tục job đã nhận.
- **Mục 3 là hiện trạng đã kiểm tra. Mục 4 là cấu trúc đích, chuyển đổi từng phần theo mục 6.** Các mục chưa chuyển vẫn là đề xuất.
- Phạm vi: userscript, adapter, dịch thuật, TTS, giao diện, Android TTS Bridge và quy trình build/kiểm thử liên quan. Dự án Android tiếp tục là ứng dụng riêng.
- Trạng thái phát hành phải kiểm tra theo [build-release.md](build-release.md); source version trong tài liệu không phải xác nhận đã phát hành bản public.

## 2. Quy tắc sử dụng và cập nhật

1. Trước mỗi lần sửa mã, đọc tài liệu này và source mới nhất; xác định module sở hữu phần việc cần thay đổi.
2. **Mỗi commit sửa mã nguồn phải cập nhật tài liệu này trong cùng commit.** Áp dụng cho mã ứng dụng, Android bridge, build và kiểm thử liên quan.
3. Khi thêm, xóa, đổi tên, di chuyển hoặc tách file/hàm, cập nhật danh mục hiện trạng, bảng ánh xạ đích, trách nhiệm, phụ thuộc và trạng thái chuyển đổi bị ảnh hưởng. Tên hàm mới chỉ được ghi là đã triển khai sau khi có trong nguồn thực tế.
4. Khi chỉ sửa hành vi và giữ nguyên cách chia module, cập nhật hợp đồng bị ảnh hưởng nếu có; đồng thời thêm một dòng vào lịch sử đối chiếu ở mục 8, nêu phần đã kiểm tra và xác nhận cấu trúc không đổi. Không chỉ đổi ngày để thay cho đối chiếu.
5. Ghi rõ hàm cấp module, phương thức adapter và helper cục bộ. Không biến helper lồng hoặc callback thành API công khai chỉ để khớp bảng. Trong giai đoạn ghép IIFE, tên dùng chung phải duy nhất.
6. Một trách nhiệm có một chủ sở hữu. Không tạo registry, cache, cấu hình, đường phát TTS hoặc vòng lặp nền thứ hai để tránh sửa phần hiện có.
7. Nếu nhu cầu thực tế đòi hỏi điều chỉnh thiết kế, cập nhật kiến trúc và lý do trong cùng lần sửa. Cấu trúc đích là định hướng để duy trì nhất quán, không phải lệnh refactor toàn bộ trong mọi tác vụ.
8. Chỉ đánh dấu đã chuyển đổi sau khi cập nhật mã, thứ tự build/tham chiếu, kiểm thử tương ứng và tài liệu liên quan. Không sửa `dist` thủ công.
9. Danh mục hiện trạng luôn theo bản mới nhất đã đối chiếu. Mốc commit trong lịch sử là mốc tham chiếu, không yêu cầu nhúng SHA của chính commit đang viết vào nội dung commit đó.

Đây là quy định làm việc dành cho người sửa và agent. Hiện chưa có CI tự động buộc thay đổi `docs/architecture.md`; không coi việc lưu quy định là đã bổ sung một kiểm tra CI.

### 2.1. Tài liệu hiện hành và lịch sử

[Mục lục tài liệu](README.md) hướng dẫn chọn tài liệu theo tác vụ. `AGENTS.md` quy định cách làm việc; file kiến trúc này mô tả hiện trạng và cấu trúc đích; [adapter-contract.md](adapter-contract.md), [build-release.md](build-release.md) và [README Android](../android-tts-bridge/README.md) mô tả hợp đồng/quy trình chuyên biệt.

Các review theo phiên bản nằm trong `docs/archive/reviews/`, giữ nguyên nội dung lịch sử và có banner phân biệt. Chỉ đọc khi tra cứu thay đổi cũ hoặc điều tra lỗi; không dùng checklist cũ làm bằng chứng source hiện tại đã qua kiểm thử. Khi sửa mã, cập nhật tài liệu hiện hành và lịch sử đối chiếu ở đây, không viết lại các review đã lưu. Kiến trúc cũ được lưu qua Git, không tạo nhiều bản kiến trúc hiện hành theo số phiên bản.

## 3. Danh mục nguồn hiện tại

Danh mục này đối chiếu mã nguồn v0.1.69. Các đường dẫn và tên hàm dưới đây là **đang tồn tại**; cấu trúc đích được mô tả riêng ở phần sau.

“Dùng chung” nghĩa là nằm trong phạm vi IIFE của bundle, không phải `export` của ES modules. “Nội bộ” là hàm nằm trong closure/hàm cha. Danh mục gồm khai báo `function`, arrow function có tên và phương thức của facade; không liệt kê từng callback ẩn danh như `onclick`, `onload`, `map` hoặc `then`.

### 3.1. Build và thứ tự nạp thực tế

`scripts/build.mjs` ghép **60 đầu vào** theo đúng thứ tự dưới đây, phân cách bằng newline, kiểm tra cú pháp với `node:vm.Script`, rồi ghi `dist/web-voiceover-translator-preview.user.js`.

| Thứ tự | File đầu vào |
|---|---|
| 1 | `src/metadata.js` |
| 2 | `src/core/bootstrap.js` |
| 3 | `src/subtitles/language.js` |
| 4 | `src/media/adapters/bilibili.js` |
| 5 | `src/media/adapters/generic.js` |
| 6 | `src/media/adapters/index.js` |
| 7 | `src/core/state.js` |
| 8 | `src/core/performance.js` |
| 9 | `src/core/telemetry.js` |
| 10 | `src/ui/keyboard.js` |
| 11 | `src/services/presets.js` |
| 12 | `src/services/config.js` |
| 13 | `src/services/registry.js` |
| 14 | `src/services/request.js` |
| 15 | `src/services/health.js` |
| 16 | `src/services/queue.js` |
| 17 | `src/services/transport/http.js` |
| 18 | `src/tts/catalog.js` |
| 19 | `src/subtitles/parser.js` |
| 20 | `src/translation/engine.js` |
| 21 | `src/tts/decoder.js` |
| 22 | `src/tts/request.js` |
| 23 | `src/translation/config.js` |
| 24 | `src/translation/custom.js` |
| 25 | `src/core/buffer.js` |
| 26 | `src/translation/provider.js` |
| 27 | `src/translation/text.js` |
| 28 | `src/translation/prefetch.js` |
| 29 | `src/tts/voices.js` |
| 30 | `src/tts/engine.js` |
| 31 | `src/services/transport/websocket.js` |
| 32 | `src/ui/voices.js` |
| 33 | `src/playback/timeline.js` |
| 34 | `src/playback/speed.js` |
| 35 | `src/playback/sync.js` |
| 36 | `src/ui/playback-controls.js` |
| 37 | `src/tts/cache.js` |
| 38 | `src/tts/player.js` |
| 39 | `src/ui/diagnostics.js` |
| 40 | `src/subtitles/cues.js` |
| 41 | `src/core/session.js` |
| 42 | `src/subtitles/external.js` |
| 43 | `src/asr/source.js` |
| 44 | `src/asr/dash.js` |
| 45 | `src/asr/cache.js` |
| 46 | `src/asr/engine.js` |
| 47 | `src/asr/controller.js` |
| 48 | `src/subtitles/tracks.js` |
| 49 | `src/subtitles/discovery.js` |
| 50 | `src/ui/captions.js` |
| 51 | `src/core/background.js` |
| 52 | `src/core/scheduler.js` |
| 53 | `src/ui/service-manager.js` |
| 54 | `src/ui/logs.js` |
| 55 | `src/ui/navigation.js` |
| 56 | `src/ui/buffer.js` |
| 57 | `src/media/video.js` |
| 58 | `src/ui/panel.js` |
| 59 | `src/ui/controls.js` |
| 60 | `src/ui/interface.js` |

`src/core/bootstrap.js` mở IIFE; cuối `src/ui/interface.js` gọi/đăng ký `init()` và đóng IIFE. Vì vậy chưa thể coi từng file là một module JavaScript độc lập. Các tên dùng chung phải duy nhất; các tên như `status`, `make`, `finish`, `refresh` được lặp lại chỉ khi thuộc closure riêng.

### 3.2. Metadata, bootstrap và trạng thái

| File | Trách nhiệm hiện tại | Hàm và dữ liệu cần biết |
|---|---|---|
| `src/metadata.js` | Metadata userscript, match, grant, dependency, phiên bản. | Không có hàm. |
| `src/core/bootstrap.js` | Mở IIFE, hằng số phiên bản/page window. | `VERSION`, `pageWindow`. |
| `src/subtitles/language.js` | Registry ngôn ngữ, chuẩn hóa, suy luận và chính sách dịch. | `languageName`, `normalizeLanguage`, `languageFromLabel`, `inferSubtitleLanguage`, `targetLanguage`, `sourceLanguage`, `sameLanguage`, `translationNeeded`, `translationIdleLabel`, `allowStv`. |
| `src/core/state.js` | Khai báo trạng thái dùng chung cho DOM, video, session, phụ đề và lời đọc. | Không có hàm. Khai báo `root`, `$`, `segments`, `tracks`, `voices`, `video`, `overlay`, `generation`, `enabled`, `last`, `utterance`, `route`, `busy`, `verified`, `mediaInfo`, `synth`, `sentences`, `cursor`, `active`, `hold`, `buffering`, `speedByVoice`. `$` được gán trong `createOverlayHost()` tại `ui/panel.js`. |

### 3.3. Adapter và nhận diện media

| File / phạm vi | Trách nhiệm | Hàm |
|---|---|---|
| `src/media/adapters/bilibili.js` — nhận diện, capture | Nhận diện BV/part và xác minh dữ liệu phụ đề thuộc media hiện tại. | `bilibiliKey`, `extractFromPlayerJson`, `subKey`, `mergeSubs`, `currentBvid`, `matchesIdentity`, `rememberPlayerJson`, `verifiedApiSubs`. |
| Cùng file — hook và truy cập dữ liệu | Cài hook sớm, lấy metadata/track/cue và chuẩn hóa URL. | `hookFetch`, `hookXHR` là IIFE có tên; `normalizeUrl`, `queryPlayerApi`, `gmGet`, `fetchSubtitleJson`, `pickBody`, `isAiSub`. |
| Cùng file — helper dùng chung đang đặt ở adapter | Giới hạn số và xuất file tải về. | `clamp`, `download`. Vị trí hiện tại chưa phản ánh trách nhiệm dùng chung. |
| Cùng file — facade `bilibiliAdapter` | Hợp đồng với runtime. | `subscribe`, `key` (tham chiếu `bilibiliKey`), `selectVideo`, `describe`, `capture`, `resetCapture`, `getMedia`, `getTracks`, `getCues`. Helper `same` chỉ nằm trong `getTracks`. |
| `src/media/adapters/generic.js` — nội bộ closure `genericAdapter` | Theo dõi video HTML5/open shadow roots và chọn video theo tương tác. | `notify`, `fingerprint`, `observeVideoRoot`, `videos`, `chooseFromGesture`, `selectVideo`, `identity`, `syncScope`. Helper `score` nằm trong `selectVideo`. |
| Cùng file — nội bộ capture/track | Lấy native TextTrack và phản hồi phụ đề từ mạng, quản lý ID/revision. | `candidate`, `accept`, `trackList`, `clean`, `nativeId`, `nativeRevision`, `nativeSignature`, `poll`. Helper `on` nằm trong `poll`; `parseTimedText` nằm trong parser chung. |
| Cùng file — facade `genericAdapter` | Hợp đồng HTML5 với runtime. | `selectVideo`, `subscribe`, `poll`, `describe`, `capture`, `resetCapture`, `key`, `getMedia`, `getTracks`, `getCues`. `selectVideo` và `poll` dùng các hàm nội bộ đã liệt kê, không phải bản sao khác. |
| `src/media/adapters/index.js` | Chọn adapter theo host và cung cấp khóa media. | `videoKey`; `siteAdapter` là đối tượng được chọn, không phải hàm. |

### 3.4. Registry, cấu hình dịch vụ và transport

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/services/presets.js` | Preset, capability và giá trị mặc định. | `serviceAllowedCapabilities`, `gemini38TtsTemplate`, `nativeTtsRecords`, `defaultServiceRecords` |
| `src/services/config.js` | Chuẩn hóa, migration, kiểm tra và JSON cấu hình. | `serviceClone`, `serviceNumber`, `serviceRegistryJson`, `serviceRegistryUrl`, `normalizeServiceRequests`, `normalizeServiceModel`, `normalizeServiceRecord`, `serviceMigrationNotice`, `migrateServiceRecords`, `validateServiceRecords`, `serviceConfigObject`, `serviceConfigText`, `serviceConfigDraft`, `serviceConfigShareText`, `serviceConfigTemplate` |
| `src/services/registry.js` | ID/revision, state registry, lưu và listener. | `serviceId`, `nextServiceRevision`, `serviceRouteId`, `serviceRecords`, `serviceModelLabel`, `flattenServiceModel`, `serviceProviders`, `serviceProviderFor`, `onServiceRegistryChange`, `saveServiceRecords` |
| `src/services/request.js` | Request, auth/redaction, response path và dữ liệu API. | `serviceKeys`, `serviceSensitiveKey`, `serviceRedact`, `serviceUrl`, `serviceTemplate`, `serviceJson`, `serviceEndpoint`, `serviceProxyUrl`, `serviceLanguage`, `isGemini38Tts`, `serviceAudioFilename`, `serviceBuildRequest`, `serviceRequestPreview`, `servicePath`, `serviceParseJson`, `requestServiceData`, `serviceJobDelay`, `servicePollWait`, `requestAsrResult`, `serviceInteractionParts` |
| `src/services/health.js` | Phân loại lỗi, lỗi cần thao tác theo dịch vụ/model, cooldown, credential, probe và cursor xoay key. | `serviceErrorKind`, `serviceProblem`, `serviceProblemClear`, `serviceProblemSnapshot`, `serviceHealthScope`, `serviceHealthEntry`, `serviceHealthView`, `serviceHealthStatus`, `serviceProviderStatus`, `serviceHealthEpoch`, `resetServiceHealth`, `serviceUnavailableError`, `serviceHealthTake`, `serviceHealthOpen`, `serviceHealthFinish` |
| `src/services/queue.js` | Concurrency/RPM/TPM, hủy tác vụ và trace thời gian chờ trước request. | `serviceAbortError`, `serviceWithSlot`, `serviceQueueTraceEnd`, `serviceDrain` |
| `src/services/transport/http.js` | HTTP, timeout, lỗi và response cơ bản. | `serviceArrayBuffer`, `serviceResponseText`, `serviceContentType`, `serviceBodyBytes`, `serviceFailure`, `serviceHttp` |
| `src/tts/catalog.js` | Lấy catalog giọng Android qua HTTP. | `androidBridgeVoices` |
| `src/subtitles/parser.js` | Parse và kiểm tra cue từ API hoặc capture VTT/SRT; cueFields ánh xạ trường JSON tùy chỉnh. | `serviceSubtitleCues`, `parseTimedText` (helper `stamp` trong từng parser). |
| `src/translation/engine.js` | Thực thi request dịch và callback; điều phối batch vẫn ở provider.js. | `requestServiceText`, `requestServiceTextCallback` |
| `src/tts/decoder.js` | Base64, nhận diện audio, PCM/WAV; giới hạn dữ liệu audio. | `serviceBase64`, `serviceAudioSignature`, `servicePcmWav`, `serviceAudioBlob` |
| `src/tts/request.js` | Thực thi request HTTP audio, độc lập lựa chọn giọng/DOM. | `requestServiceAudio` |

Helper nội bộ: `requestAsrResult → problem, remember, abort`; `serviceProblem → clean`; `saveServiceRecords → routeVersions`; `serviceConfigObject → json`; `serviceConfigDraft → object, fields, stringFields, range, connection`; `serviceConfigShareText → clean, walk`; `serviceRedact → collect, clean, walk`; `serviceHealthFinish → current`; `serviceHttp → finish, abort, expire`; `serviceSubtitleCues → stamp`; `serviceAudioSignature → ascii`; `servicePcmWav → write`. Các handle hủy vẫn giữ nguyên. Các file được ghép IIFE theo manifest, không phải ES modules. `presets.js`, `config.js` đứng trước registry load; khai báo ID/revision và state registry được khởi tạo trước khi đọc/migrate storage. `isGemini38Tts` thuộc request do chỉ nhận diện request đặc thù; không phụ thuộc preset registry trong fixture transport độc lập. `tests/helpers/service-sources.mjs` ghép các nhóm thực tế cho unit tests.

### 3.5. Dịch thuật và prefetch

| File / nhóm | Trách nhiệm | Hàm |
|---|---|---|
| `src/translation/config.js` | Lấy lựa chọn dịch vụ/model và khai báo cache đang dùng. | Arrow function `provider`; `translations` và `pending` là `Map`. |
| `src/translation/custom.js` | Facade tương thích sang registry, transport và service editor. | Arrow function `customFor`, `usesChat`; `requestCustomChat`. |
| `src/translation/provider.js` — cache và điều khiển | Lưu/vô hiệu hóa bản dịch; đọc giới hạn tốc độ đang còn đặt tại đây. | `remember`, `invalidateTranslation`, `minRate`, `maxRate`. |
| Cùng file — parser và context | Phân tích bản dịch batch, context và khóa cache. | `cleanTranslation`, `parseBatch`, `plainContext`, `contextData`, `translationKey`, `translatedContext`, `applyContext`. |
| Cùng file — route và xử lý dịch | Một model đã chọn, sức khỏe, retry có giới hạn, prompt và thực thi batch. | `translationHealth`, `translationProviderStatus`, `retryTranslation`, `activeTranslationPrompt`, `requestProvider`, `providerBatch`, `translate`. |
| `src/translation/text.js` | Facade văn bản dùng chung, không gọi mạng hoặc ghi cache. | `getSpeechText`, `getTranslatedText`. |
| `src/translation/prefetch.js` | Xác định vị trí cue và nạp trước bản dịch trong cửa sổ buffer. | `cueStart`, `prefetch`. |

Helper nội bộ của `provider.js`: `parseBatch → put, accept, flush`; `providerBatch → validate`; `translate → eligible, valid`. Lịch sử/payload inspector đã được bỏ; `retryCues` thuộc bộ điều khiển dịch, `translationCacheRevision` thay đổi khi lưu bản dịch để view cache nhận biết dữ liệu mới. `requestProvider` trả handle có `abort`; job của `translate` cũng có hook `abort`.

### 3.6. Buffer, cue, session và runtime

| File / nhóm | Trách nhiệm | Hàm |
|---|---|---|
| `src/core/buffer.js` | Cấu hình, cửa sổ buffer, giới hạn RAM audio và đo số giây liên tục sẵn sàng từ playhead. | `normalizeBuffer`, `bufferWindow`, `sharedEnd`, `cacheLimit` (arrow), `bufferCapacity` (arrow), `continuousReadySeconds`, `readyAheadSnapshot`. |
| `src/subtitles/cues.js` | Bỏ cue nhạc, gộp cue đọc, dựng lại lời đọc và định vị cursor. | `isMusicCue`, `buildSentences`, `rebuildSpeech`, `reposition`, `units`. |
| `src/core/session.js` | Dừng/reset, bật tắt narration; sở hữu token tải phụ đề và deadline/throttle dùng chung hiện tại. | `stop`, `reset`, `setTtsEnabled`. State `analysisSequence`, `subtitleLoadToken`, `selectedTrackId`, `loadedTrackRevision`, `speechDeadline`, `nextTranslation`, `nextAudio`, `nextMetrics`, `nextCaption`. |
| `src/subtitles/external.js` | Hủy/ngữ cảnh/yêu cầu Subtitle API. | `cancelSubtitleApi`, `subtitleApiContext`, `externalSubtitleTrack`; helper `current`. |
| `src/subtitles/tracks.js` | Ngôn ngữ/ID/revision, chọn và tải track, xác minh timeline. | `trackLanguage`, `trackLabel`, `subtitleTrackKey`, `subtitleTrackRevision`, `preferredSubtitleIndex`, `asrAppendTrack`, `loadTrack`. |
| `src/subtitles/discovery.js` | Phân tích media và discovery, giữ track khi quét lại. | `analyze` (helper `valid`), `scheduleSubtitleDiscovery`, `refreshSubtitleDiscovery`, `onSubtitleVideoChanged`, `installSubtitleDiscovery`, `pauseSubtitleDiscovery`, `resumeSubtitleDiscovery`. |
| `src/ui/captions.js` | Lựa chọn nguồn, style caption và ẩn/khôi phục caption gốc. | `refreshSubtitleApiOptions`, `refreshTrackUI`, `applyOverlayStyle`, `nativeCaptionScope`, `restoreNativeCaptions`, `suspendCaptionPresentation`, `syncNativeCaptions`. |
| `src/core/background.js` | Một watchdog, lifecycle tab/media và giới hạn công việc UI nền. | `wake`, `uiVisible`, `uiPageVisible`, `runtimeDelay`, `scheduleRuntime`, `runtimeGeometryChanged`, `observeRuntimeVideo`, `runRuntimeCycle`, `suspendRuntime`, `resumeRuntime`, `runtimeMediaSeeked`, `runtimeVisibilityChanged`, `installBackgroundRuntime`. |
| `src/core/scheduler.js` | Chu kỳ caption/dịch/TTS, chọn đường phát và sự kiện video. | `tick`, `processPresentation`, `processTranslation`, `processMetrics`, `processSpeech`; gọi `playSystemSpeech` từ player. Đối tượng `events` nối các sự kiện video với runtime/playback. |

Helper `loadVoices → matches` đã chuyển cùng UI giọng. `tests/helpers/subtitle-sources.mjs` ghép source thật cho fixture session/adapter.

Các khóa của `scheduler.js/events`: `ratechange` (tham chiếu `onVideoRateChange`), `timeupdate`, `durationchange`, `loadedmetadata`, `play`, `pause`, `playing`, `waiting`, `seeking`, `seeked`, `ended`. Đây là bảng đăng ký sự kiện, không phải các hàm global độc lập.

`continuousReadySeconds` đi từ playhead đến ranh giới nguồn đã biết, dừng ở cue chưa sẵn sàng hoặc giới hạn buffer; chỉ cộng khoảng lặng nằm trong vùng nguồn đã được xác minh. `readyAheadSnapshot` trả `source`, `translation`, `audio`, `playable`, `mode`. Với ASR, ranh giới dựa vào coverage không có lỗ; với subtitle thường, không suy rộng vượt cue cuối đã biết. Khi TTS là Web Speech, `audio` là `null` và UI ghi **Văn bản sẵn sàng**, không gọi đó là audio đã cache. Con số là giây timeline video, không phải tổng thời lượng các file TTS hoặc cam kết không bị underrun ở tốc độ bất kỳ. Buffer vẫn hiển thị số cue, bản đồ cache và số tác vụ ASR/dịch/TTS đang chạy.

### 3.7. Đồng bộ phát

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/playback/timeline.js` | Timeline, seek, cửa sổ cue. | `syncOffsetSeconds`, `syncEnsureTimeline`, `syncObserveTimeline`, `syncStartSeek`, `syncRepositionCursor`, `syncEndSeek`, `syncCueIndex`, `syncCueWindow`. |
| `src/playback/speed.js` | Tốc độ nền và ghi/khôi phục rate. | `preferredSpeechRate`, `videoFloor`, `baseVideoRate`, `syncWriteVideoRate`, `applyAdaptiveVideoRate`, `adaptVideo`, `restoreVideoRate`, `saveVideoRate`, `onUserVideoRate`, `onVideoRateChange`. |
| `src/playback/sync.js` | Chính sách adaptive sync, vòng đời lời đọc, recovery và khởi tạo tốc độ và giữ `ttsVolume`. | `syncControl`, `syncCachedDuration`, `syncPlan`, `syncBeginSpeech`, `syncPauseSpeech`, `syncResumeSpeech`, `syncRemainingSpeech`, `syncUpdateActive`, `syncFinishSpeech`, `syncIdle`, `syncAwaitCue`, `syncClearRecovery`, `resetSyncPlayback`, `onSyncSettingsChange`. |
| `src/ui/playback-controls.js` | Render điều khiển playback. | `installTtsVolume`, `formatVideoTime`, `renderVideoControls`. |

Các file vẫn dùng chung IIFE; `reposition` còn ở cues.js, `releaseHold` còn ở tts/player.js. Web Speech giữ câu đang đọc đến onend/onerror kể cả khi chạm mốc câu kế hoặc kết thúc video tự nhiên. Watchdog được gia hạn theo onboundary. Sau khi đọc xong, processSpeech bỏ qua câu quá hạn. Seek hoặc tắt TTS vẫn hủy lời đọc. Audio cache vẫn dùng deadline cũ.

### 3.8. TTS, audio cache và nghe thử

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/tts/engine.js` | Chọn provider và route tạo audio. | `ttsEffectiveProvider`, `ttsProvider`, `ttsPrimary`, `ttsIsAudio`, `currentTts`, `ttsProviderAudio`, `customTtsAudio`. |
| `src/tts/voices.js` | Preference, giọng, catalog Edge và ngôn ngữ đọc. | `ttsPreferenceKey`, `ttsPreference`, `setTtsPreference`, `ttsLanguageMatch`, `ttsVoiceId`, `speechLocale`, `ttsSystemVoice`, `voiceLanguage`, `ttsVoiceLabel`. State `ttsPreferences`, `speechWorkingVoices`, `edgeVoiceCatalog`. |
| `src/tts/cache.js` | Cache, tạo trước audio, quản lý RAM, hủy và Edge cooldown. | `edgeEnabled`, `audioKey`, `cancelAudioJobs`, `cachedAudioForCue`, `retryAudio`, `recordAudioFailure`, `audioRouteUnavailable`, `requestAudio`, `audioPrefetch`. |
| `src/tts/player.js` | Quyền phát audio/Web Speech, preview hệ thống và cleanup. | `clearAudioPlayer`, `playCached`, `playSystemSpeech`, `systemSpeechAvailable`, `stopSystemVoicePreview`, `prepareTtsPreview`, `stopVoicePreviews`, `startSystemVoicePreview`, `releaseHold`. State `audioPlayer`, `audioUrl` và preview ownership. |
| `src/services/transport/websocket.js` | Thực thi EdgeTTS qua thư viện hiện có. | `executeEdgeTts`. |
| `src/ui/voices.js` | Dựng danh sách giọng, cấu hình và preview audio của editor. | `refreshEdgeVoices`, `refreshTtsVoiceUI`, `ttsTestText`, `previewStatus`, `speechEngineLabel`, `loadVoices`, `installCustomTtsEditor`. |
| `src/ui/diagnostics.js` | Trạng thái, bridge sang log chung và render metric/sync hiện có. | `status`, `updateStatusByCapture`, `renderMetrics`, `updateSync`; state `lastStatusLog`, `lastStatusLogAt`, `lastSyncRate`. |

`requestServiceAudio` và `androidBridgeVoices` nằm riêng trong request/catalog (mục 3.4) để fixture transport không cần khởi tạo DOM hay thay mock ngôn ngữ. Helper trong player: `startSystemVoicePreview → finish`; `describe` là chuỗi mô tả giọng, không phải hàm; `playCached → finish`; `playSystemSpeech → finish`. Helper UI: `loadVoices → matches`; `installCustomTtsEditor → make, stopTest, options, persist, routingChanged, previewModel, catalogKey, loadCatalog, updateSettings, applyPreference`. Các callback audio preview editor còn giữ closure, không tạo player thuyết minh thứ hai. `stop` và `speechDeadline` vẫn ở session. `ttsCueFallbacks` và đường tự đổi sang TTS dự phòng đã được bỏ. Preview Web Speech thử đúng lựa chọn hiện tại; lỗi yêu cầu người dùng thử lại hoặc đổi giọng. Giới hạn RAM và cue deadline giữ nguyên.

### 3.9. Giao diện

Từ v0.1.69, trang chủ mở trực tiếp Tốc độ và đồng bộ. Caption nằm trong Cài đặt nâng cao, nút CC vẫn bật/tắt nhanh. `installTtsVolume` gắn một slider trong Giọng đọc, cập nhật Audio đang phát, preview và lưu `bili-ai-tts-volume`. Web Speech lấy mức này khi tạo utterance.

`sourceFields` chỉ hiển thị thao tác phù hợp với loại nguồn, model và tiến độ ASR. Thông tin media nằm trong Thông tin nguồn. `applySubtitleSource` hủy session cũ, giữ metadata nếu identity trùng và giao việc quét cho `scheduleSubtitleDiscovery`. Khi đổi video, background dùng cùng scheduler đó. Chỉ softsub nhận sự kiện dò track và các lượt quét lại tự động. Subtitle API giữ cache theo cấu hình. Không reset ASR đang xác định media cùng key.


| File / phạm vi | Trách nhiệm | Hàm / facade |
|---|---|---|
| `src/ui/keyboard.js` | Chặn phím nhập liệu của settings lọt xuống player. | `settingsKeyboardTarget`, `isolateSettingsKeyboard`; `editable` là helper arrow trong `settingsKeyboardTarget`. |
| `src/ui/service-manager.js` — dùng chung | Cập nhật lựa chọn dịch vụ dịch và cài editor dùng chung; kiểm thử ASR URL/file và status raw. | `refreshTranslationServiceOptions`, `installServiceManager`; helper cục bộ `testRoutes`, `readTestConfig`, `updateTestInput`, `testDraft`, `stopTests`. |
| Cùng file — nội bộ `installServiceManager` | Dựng form, CRUD config, kiểm tra request và áp dụng thay đổi. | `make`, `label`, `currentService`, `readKeys`, `draft`, `notifyForms`, `stopTests`, `closeForms`, `keyVisibility`, `openService`, `render`, `dirtyDraft`, `testRoutes`, `readTestConfig`, `testDraft`, `applyChanges`. |
| Cùng file — facade trên `wrap` | Nối editor với navigation/layout. | `stopTests` (tham chiếu helper), `closeActiveForm`, `getFormControls`, `viewTitle`, `resetView`. |
| `src/ui/navigation.js` — dùng chung | Navigation và menu. | `installControlLayout`. |
| `src/ui/buffer.js` — dùng chung | Snapshot và preview cache. | `stopBufferPreview`, `cacheCueState`, `bufferSnapshot`, `bufferReadyLabel`, `installBufferPreview`. |
| `navigation.js` — nội bộ `installControlLayout` | Dựng trang, điều khiển menu/choice, bố trí, cuộn và trạng thái. | `pane`, `label`, `make`, `svg`, `content`, `advanced`, `detachDetails`, `speedSlider`, `row`, `ttsMenuVoiceLabel`, `sourceFields`, `status`, `menuViewport`, `place`, `syncFormActions`, `notifyView`, `rememberScroll`, `searchText`, `drawChoices`, `show`, `showChoice`, `close`, `open`, `refresh`, `navigateBack`. |
| Cùng file — facade layout trả về | Điều khiển menu từ runtime. | `open`, `close`, `refresh` (tham chiếu helper); `busy`, `currentPage` là phương thức arrow trên object trả về. |
| `buffer.js` — nội bộ `installBufferPreview` | Thanh nhiều màu, chọn phạm vi/thời điểm preview, danh sách cue và phát cache. | `write`, `fmt`, `bar`, `stopPreview`, `playPreview`, `updateBar`, `selectTime`, `bounds`, `renderPosition`, `drawTimeline`, `drawPreview`, `signature`. `finish` nằm trong `playPreview`. Facade trả về có `openPreview`, `refresh`. |
| `src/media/video.js` | Bind video, event attachment và dựng caption overlay. | `bind`. |
| `src/ui/interface.js` — dùng chung | Đợi video và khởi tạo ứng dụng. | `waitForInitialVideo`, `init`. |
| Cùng file — nội bộ `waitForInitialVideo` | Quan sát/chờ video đầu tiên và dọn listener/timer. | `cleanup`, `probe`, `queue`, `onVisible` (arrow function có tên). |
| `src/ui/panel.js` — dùng chung | Khung Shadow DOM và controller vị trí. | `createOverlayHost` (gán `$`), `installPanelMarkup`, `createPanelController`. |
| `panel.js` — nội bộ controller | Kéo, viewport, mount, listener. | `touchDevice`, `panelViewport`, `limits`, `placePanel`, `rememberPosition`, `followVideo`, `beginDrag`, `moveDrag`, `finishDrag`, `activity`, `mountOverlayUI`, `connectLayout`. Facade: `viewport`, `mount`, `connectLayout`. |
| `src/ui/controls.js` — dùng chung | Dựng control, nạp/lưu cấu hình. | `installSettingsControls`; trả `voiceTest`. Helper nội bộ: `languageChanged`, `pane`, `group`, `labelOf`, `saveBuffer`, `selectTab`, `saveCaption`, `fillPrompts`, `savePrompts`. |

CSS/HTML hiện còn nằm trong `panel.js`, `controls.js`, `navigation.js`, `buffer.js`, `logs.js`, `service-manager.js` và editor TTS. Các helper có tên giống nhau ở những closure khác nhau không phải cùng một API; không đưa ra phạm vi IIFE dùng chung khi chưa đổi tên hoặc cô lập phạm vi.

### 3.10. Android TTS Bridge

Android là dự án đồng hành riêng, không tham gia 60 đầu vào userscript. Package Java hiện tại: `android-tts-bridge/app/src/main/java/io/nmd29/wvttsbridge/`.

| File / lớp | Trách nhiệm | Phương thức hiện có |
|---|---|---|
| `MainActivity.java` / `MainActivity` | Màn hình bật/dừng bridge, token, cài đặt TTS và cập nhật trạng thái. | `token(Context)`, `onCreate(Bundle)`, `button(LinearLayout, String, View.OnClickListener)`, `onResume()`, `onPause()`. `run()` thuộc `Runnable refresh` nội bộ. |
| `BridgeService.java` / `BridgeService` — lifecycle | Foreground service, khởi tạo TTS, dừng và giải phóng tài nguyên. | `onBind(Intent)`, `onCreate()`, `onStartCommand(Intent, int, int)`, `onDestroy()`. |
| Cùng lớp — HTTP/TTS | Server localhost, kiểm tra request, liệt kê giọng, tổng hợp WAV và phản hồi. | `complete(String, boolean)`, `serve()`, `line(InputStream, int)`, `readBody(InputStream, int)`, `handle(Socket)`, `voices()`, `synthesize(String, String, String)`, `error(OutputStream, int, String)`, `respond(OutputStream, int, String, byte[])`. |
| Cùng file — listener và trạng thái nội bộ | Theo dõi tiến trình utterance và yêu cầu đang chờ. | Listener trong `onCreate()` có `onStart(String)`, `onDone(String)`, hai overload `onError(String)` / `onError(String, int)`. Lớp `Pending` chỉ giữ dữ liệu, không khai báo phương thức riêng. |

Manifest, cấu hình Gradle và README Android nằm trong `android-tts-bridge/`. Hợp đồng hiện tại dùng `GET /voices`, `POST /tts` tại loopback port 8765; frontend tương ứng nằm trong registry/transport/TTS nói trên.

### 3.11. Script hỗ trợ và nguồn lịch sử

| Đường dẫn | Vai trò và hàm |
|---|---|
| `scripts/build.mjs` | Script top-level với helper arrow đệ quy `walk`. Đọc manifest 60 file, kiểm tra mỗi file JS trong src xuất hiện đúng một lần và không có đường dẫn thừa, ghép, kiểm tra cú pháp và ghi preview bundle. |
| `scripts/check.mjs` | Script top-level, không khai báo hàm có tên. Kiểm tra metadata/phiên bản, các mốc runtime/UI và credential không bị nhúng vào bundle. |
| `scripts/publish.mjs` | Arrow function có tên `version`, `compare`; phần top-level đọc preview, so phiên bản và xuất userscript sang repo phát hành khi đủ điều kiện. |
| `scripts/browser-check.mjs`, browser fixtures | Kiểm tra trình duyệt thủ công; không thuộc CI/phát hành mặc định theo `docs/build-release.md`. Không đưa trở lại luồng mặc định khi chỉ sắp xếp mã. |
| `tests/*.mjs` | Bộ kiểm thử Node hiện dùng glob cấp thư mục này; nếu sau này chia thư mục test phải cập nhật lệnh discovery tương ứng. |
| `legacy/`, `dist/web-voiceover-translator.user.js` | Bản nền lịch sử ngoài manifest. `legacy/runtime-pre-refactor.js` là bản runtime cũ chuyển nguyên blob từ `src/core/runtime.js`; đường dẫn dist cũ giữ lại để không làm hỏng liên kết lịch sử. |
| `dist/web-voiceover-translator-preview.user.js` | Sản phẩm build của nguồn đang phát triển; không phải nơi sửa logic trực tiếp. |

### 3.12. ASR API (thử nghiệm)

| File | Trách nhiệm | Hàm |
|---|---|---|
| `src/asr/source.js` | Nguồn audio DASH Bilibili hoặc file HTTP(S) trực tiếp, giới hạn tải, PCM mono 16 kHz. | `asrCheck`, `asrDirectUrl`, `asrSourceKey`, `asrGmGet`, `asrResolveAudio`, `asrDownloadRanges`, `asrDownloadAudio`, `asrDecodeAudio`, `asrTestAudioInfo`, `asrTestAudio`. |
| `src/asr/dash.js` | Phân tích DASH AAC, kiểm tra Range, đóng gói M4A trong bộ nhớ, trả PCM cho một cửa sổ. | `asrBoxes`, `asrDashIndex` (helper read), `asrDashM4a` (fail, one, children, scale, words, box, timed), `asrDashRange`, `asrDashOpen`, `asrDashWindow`. |
| `src/asr/cache.js` | IndexedDB theo origin, hai slot audio/checkpoint, không giữ nhiều video. | `asrCacheAccess`, `asrVolatileProgress` giữ snapshot đang ghi hoặc ghi lỗi trong tab. |
| `src/asr/engine.js` | WAV PCM16, một model ASR, timestamp tuyệt đối, kế hoạch đoạn và khôi phục job/checkpoint. | `asrWav`, `asrTimestampCues`, `asrAudioContext`, `asrRequestSegment`, `asrLoadOrt`, `asrRmsScores`, `asrSileroScores`, `asrQuietCut`, `asrPlanChunks`, `asrVadPlan`, `asrWindowIndices`, `asrRestoreParts`, `asrCoverage`, `asrPartCues`, `asrRestoreJobs`, `asrFailureState`, `asrProcessPart`, `asrDispatch`. |
| `src/asr/controller.js` | Job chủ động duy nhất, cancel và track theo identity. | `asrBufferSnapshot`, `asrTrackFor`, `cancelAsr`, `asrReport`, `asrChunkSeconds`, `asrAheadSeconds`, `asrParallel`, `asrVadMode`, `refreshAsrOptions`, `retryAsr`, `startAsr`; helper `check`, `valid`, `report`, `validPlan`, `runPart`, `publish`, `save`, `finish`, `onAbort` và callback `job.pump`/`job.retry` nằm trong `startAsr`. |

Nguồn chọn thủ công qua `applySubtitleSource`; discovery chỉ dùng loại đã chọn. Nguồn được áp dụng ngay khi chọn. Chuyển sang ASR hoặc chọn model không gửi audio. Nút bắt đầu hoặc tiếp tục nằm ngay dưới cảnh báo về việc gửi audio và chi phí. Thử lại vẫn do người dùng chủ động. Một model dùng chung `serviceWithSlot`, `requestServiceData`, bodyType multipart/binary/json và timestamp parser. Hỗ trợ ASR đồng bộ hoặc polling qua `requests.status` cùng host; đường trạng thái/kết quả được cấu hình, không đoán endpoint. Lựa chọn cũ `wvAsrPrimary`/`wv-asr-primary` được giữ để tương thích; lựa chọn model dự phòng không còn được đọc.

Từ v0.1.68, khi Bilibili có SegmentBase và SIDX v0/v1, `startAsr` đọc phần đầu (tối đa 1 MiB) rồi lập plan theo mẫu 16 kHz. Mỗi lần `runPart` chỉ tải Range 206 của các fragment giao với phần cần nhận dạng. `asrDashM4a` đọc một track mp4a, một traf/trun mỗi moof, kiểm tra tfdt và kích thước mẫu, ghép lại bảng mẫu M4A rồi gọi `asrDecodeAudio` trên đoạn ngắn. PCM được cắt theo mốc tuyệt đối. Không chuyển mã AAC trước decode. Trình đọc giữ fragment cuối để dùng lại khi hai cửa sổ giao nhau. Range lỗi, audio mã hóa, chỉ mục phân cấp hay timeline không tương thích đều báo lỗi. Không tải toàn file để thử lại khi đã chọn DASH có chỉ mục.

Chỉ một lượt chuẩn bị local chạy mỗi lúc. Khi tua ra ngoài cửa sổ, pump hủy lượt local đó, không hủy POST đã gửi. VAD chạy trên đoạn hiện tại, dùng 80% độ dài mục tiêu làm khoảng ban đầu và chỉ dời ranh giới chưa chốt giữa hai đoạn chưa gửi. Checkpoint lưu `dash` và `fixed`, không lưu URL CDN hay PCM từng cửa sổ. Khi có job ID, phần đó tiếp tục polling độc lập với CDN. Số liệu request Range và decode xem ở Media, VAD ở Local, thời lượng job ASR bắt đầu khi đã có PCM. Kiểm thử Node ở `tests/asr-dash.mjs` dùng mẫu MP4 mô phỏng và decoder giả.

Với URL trực tiếp, nguồn thiếu chỉ mục hoặc checkpoint cũ, đường giải mã toàn tệp giới hạn 600 giây/64 MiB. Cả hai đường gửi WAV PCM16 mono 16 kHz. Cấu hình đoạn 5–120 giây, cửa sổ trước playhead 30–600 giây. Kế hoạch mới dành đoạn tối đa 6 giây cho vị trí phát lúc chia đoạn, lấy trước một giây nếu vị trí từ giây 2. Các đoạn khác theo kích thước mục tiêu; checkpoint hợp lệ giữ kế hoạch cũ để không dịch lại phần thành công. Bắt đầu một job, tăng lên tối đa hai sau kết quả đầu và tăng một sau mỗi ba kết quả thành công; lỗi tạm thời giảm concurrency. Giới hạn thực tế luôn là giá trị nhỏ nhất giữa thích ứng, cấu hình người dùng và giới hạn model. Không coi thay đổi này là số đo tăng tốc API.

Khi đổi chunk/VAD mà còn job đã gửi cùng nguồn, model, revision và thời lượng, controller dùng lại signature và ranh giới cũ. Sai số mẫu hoặc plan hỏng khi còn job sẽ chặn gửi mới. Khi hủy, controller chờ các promise đang chạy lưu xong handle rồi mới cho mở phiên tiếp theo. Cache chỉ có một slot tiến độ theo origin. Khi ghi đĩa thất bại, slot tạm trong tab không tồn tại sau reload.

Checkpoint một video chứa `plan`, phần thành công kể cả khoảng lặng, job đã nhận và lỗi theo phần. Signature vẫn tương thích checkpoint một model cùng revision; checkpoint nhiều model cũ thiếu provenance không được dùng lại. `asrRestoreJobs` phục hồi ID job đã nhận; `requestAsrResult(..., job)` cập nhật handle nhỏ và gọi `job.onChange` để controller lưu. Polling lỗi hoặc dừng/tiếp tục phiên không tự POST lại audio khi đã có job ID. POST timeout/network đã gửi mà chưa rõ server nhận hay chưa yêu cầu thao tác; POST biết chắc chưa gửi (`requestSent:false`) không bị coi là job trùng. Job ID chỉ nằm trong checkpoint, không đưa vào log/export.

`asrFailureState` giới hạn ba lỗi thực sự, không tiêu lượt cho cooldown/abort. Lỗi vĩnh viễn, kết quả sai schema, job thất bại hoặc hết lượt sẽ ngăn POST mới; job đã nhận vẫn được phép hoàn thành. `retryAsr` reset lỗi/health của model và status route, giữ phần thành công, tiếp tục lấy kết quả job hiện có; với job terminal hoặc POST chưa rõ kết quả, thao tác thử lại cho phép gửi lại và thông báo khả năng trùng. Không tự đổi model. `asrCoverage` tính số giây liên tục từ playhead; phần xử lý sau một lỗ trống chỉ tăng tổng đã xử lý, không tăng buffer trước playhead.

VAD off/RMS/Silero v5 ONNX Runtime Web 1.20.1 WASM một luồng được tải khi dùng, không microphone, chỉ chọn điểm cắt gần khoảng lặng và không loại audio khỏi timeline. Lỗi Silero yêu cầu chọn lại VAD. Tải CDN, decode/VAD và từng phần ASR có trace; `asrReport` cập nhật status và log chung, không sở hữu lịch sử riêng. ASR chưa có demux tổng quát cho mọi website, local Whisper hoặc encoder MP3/Opus. v0.1.67 chỉ đo đóng gói trên tín hiệu tổng hợp. WAV 20 giây do `asrWav` tạo có 640.044 byte. FFmpeg CLI libopus 24 kbit/s cho Ogg 63.027 byte, trung vị 653,09 ms so với 192,58 ms khi copy WAV qua CLI (7 lần mỗi nhánh, gồm khởi động process). Không suy luận độ trễ API, chất lượng ASR hoặc hiệu năng trình duyệt từ số đo này.

### 3.13. Log dịch vụ, hiệu năng và báo lỗi V3

- `serviceDrain` dùng cùng giới hạn slot, RPM và TPM. Trong hàng chờ chung, tối đa hai GET trạng thái liên tiếp được ưu tiên khi còn POST. Request đang chạy không bị ngắt. Lần GET đầu tính phần interval đã trôi qua sau khi nhận job. Hết cooldown không cộng thêm một interval. Deadline job bao gồm chờ slot và polling, timeout HTTP bắt đầu ở transport. POST đã gửi gặp 408, 5xx hoặc phản hồi không đọc được có trạng thái chưa xác định.
- `startAsr` đo chuẩn bị, tìm/tải nguồn (request con), decode, VAD và thời gian từ khi bắt đầu chuẩn bị audio đến lúc công bố cue đầu tiên. Phân biệt `firstCue`, `cachedCue`, `segment` (kể cả đóng gói WAV và queue) và `resume` (không tạo lại WAV/base64, không tính RTF). `requestAudio` trong `tts/cache.js` sở hữu `firstAudioTrace` và `firstAudioReady` cho mỗi audio epoch. `firstAudio` đo từ yêu cầu tạo audio đầu của đợt đến khi bản đầu tiên giải mã và vào cache. Một đợt lỗi toàn bộ kết thúc phép đo. Thời gian này không bao gồm dịch, cache hit hay thời điểm loa phát.
- `traceExport` dùng helper nội bộ `alias` và `phaseName`, bỏ text tự do, lỗi thô, path và tên người dùng đặt, gán mã model trong từng lần xuất. UI giữ chi tiết tại chỗ. `logMetricNames` trong `ui/logs.js` ánh xạ metric sang nhãn thống kê. Chi tiết chỉ hiện cho dòng thuộc danh sách đang xem.
- Khóa dịch và TTS thêm identity track và model. Khóa audio gồm cả ngôn ngữ nguồn và câu gốc. Thay style làm mới trạng thái lỗi. Lỗi preview Web Speech chỉ báo tại preview và log. Khoảng lặng ASR đã biết trước cue đầu tiên được tính nếu track chưa có lời.


| File | Trách nhiệm | Hàm và trạng thái |
|---|---|---|
| `src/core/performance.js` | Số liệu trong phiên, không phụ thuộc việc lưu/xóa lịch sử hiển thị. | `perfClock`, `perfGroupKey`, `perfBegin`, `perfObserve`, `perfSnapshot`; `perfGroups`, `perfActive`. |
| `src/core/telemetry.js` | Trace có quan hệ cha/con, phase và sự kiện an toàn; snapshot/export. | `traceClock`, `traceSafePath`, `traceSafeText`, `traceKind`, `traceMeta`, `traceBegin`, `tracePhase`, `traceEnd`, `traceEvent`, `traceSnapshot`, `traceClear`, `traceSetRecording`, `traceExport`; `traceActive`, `traceSpans`, `traceEvents`, giới hạn lịch sử. |
| `src/ui/logs.js` | Waterfall/Log, bộ lọc, chi tiết, thống kê, export và thẻ lỗi cạnh chức năng. | `logDuration`, `logMatches`, `selectedServiceForLog`, `retrySelectedService`, `installServiceProblems`, `installLogUI`. Helper trong `installServiceProblems`: `write`, `refresh`, `action`; trong `installLogUI`: `make`, `write`, `showView`, `renderStats`, `renderDetail`, `renderSpans`, `renderEvents`, `refresh`; facade `{refresh, filter}`. |

`traceBegin` nhận metadata đã giới hạn, trả ID; `tracePhase` ghi chuyển phase và `traceEnd` kết thúc một lần với success/error/abort/deferred. Queue nối trace qua đối số thứ năm của `serviceWithSlot`, callback nhận `charge.traceId`; `serviceHttp` tạo request con từ `request.traceId`. `requestServiceData` nối `context.traceId`, vì vậy POST và GET được nhóm dưới phần ASR. Phần ASR có scope `job`; parent dùng phase `execute` trong lúc chờ POST/GET, child mới phân biệt queue và request thực tế. Transport Edge dùng phase WebSocket riêng. Màu biểu thị phase: hàng đợi, request, chờ polling, local và WebSocket.

Lịch sử giữ tối đa 500 span đã xong và 500 sự kiện, active trace tối đa 256, không có timer hoặc ghi storage riêng. Log mặc định ghi metadata; không ghi audio, phụ đề, prompt, body request/response hay khóa. Path bỏ query và làm mờ biến job/credential; thông báo lỗi được che bí mật. `traceClear` xóa lịch sử đã hoàn tất, không hủy công việc; `traceSetRecording` chỉ dừng ghi mục mới. Cả hai không reset health, retry budget, buffer hoặc số đo trong `performance.js`.

`perfSnapshot` phân nhóm theo loại dịch vụ/model/scope, HTTP method và metric, đếm riêng request thành công/lỗi/hủy/hoãn. p50/p95 dùng tối đa 128 request thành công gần nhất mỗi nhóm; cửa sổ mẫu có giới hạn, không dùng thời gian của request đang chạy để suy luận độ trễ hoàn tất. Thời gian HTTP là từ lúc gửi đến khi nhận xong phản hồi; queue và polling xem riêng. Chưa tách được upload, TTFB hay thời gian xử lý phía server. RTF chỉ được ghi cho phần ASR thành công bắt đầu từ upload mới: thời gian đầu-cuối chia số giây audio, không phải RTF inference thuần. Phần chỉ tiếp tục polling job đã nhận không ghi RTF để tránh gọi thời gian polling còn lại là xử lý đầu-cuối.

`installLogUI` được gắn vào navigation và chỉ refresh khi trang Log hiện; dùng watchdog/UI refresh hiện có, không thêm vòng lặp nền. Waterfall có nhóm job/request, vừa khung hoặc cửa sổ thời gian, theo dõi/dừng theo dõi, chi tiết và bộ lọc loại/trạng thái/tìm kiếm. View Log dùng cùng nguồn sự kiện; export JSON hoặc Chrome Trace. Trang chủ, Buffer, Nguồn, Dịch và TTS dùng `installServiceProblems` để báo lỗi với **Thử lại / Đổi model / Xem log**. Debug monitor, translation inspector và log ASR riêng đã được thay thế; `ui/diagnostics.js` vẫn giữ trạng thái và số liệu đồng bộ cần cho runtime.

## 4. Cấu trúc đích và vị trí các hàm

**Toàn bộ bảng dưới đây là kế hoạch chuyển đổi, trừ các file đã tồn tại đúng đường dẫn nhưng vẫn cần tách trách nhiệm.** Tên không ghi “mới” là hàm đang có, sẽ được chuyển hoặc tách phần việc. Hàm có chữ **mới** chưa được triển khai. Helper nhỏ tiếp tục ở trong hàm/module sử dụng; không cần xuất mọi tên thành API.

Giữ JavaScript và cách build ghép file thành một userscript ở giai đoạn đầu. Chưa chuyển sang ES modules/bundler. Đổi folder không tự tạo ra ranh giới module: các biến còn dùng chung và thứ tự khởi tạo vẫn phải được ghi rõ, kiểm tra khi di chuyển.

### 4.1. Khởi tạo, trạng thái và điều phối

| File đích | Trách nhiệm | Hàm và dữ liệu dự kiến |
|---|---|---|
| `src/metadata.js` | Metadata userscript. | Không có hàm; giữ metadata một lần ở đầu bundle. |
| `src/core/bootstrap.js` | Vỏ kỹ thuật trong giai đoạn concat. | Mở IIFE, `VERSION`, `pageWindow`; chuyển các hàm ngôn ngữ ra khỏi file. Chỉ bỏ vỏ này khi đã thay cơ chế build có chủ đích. |
| `src/main.js` | Khởi tạo và kết nối các phần sau khi đã định nghĩa. | `init`, `waitForInitialVideo`; đóng IIFE theo manifest mới. `init` chỉ điều phối, phần DOM và handler chuyển về UI tương ứng. |
| `src/core/state.js` | Trạng thái session/video đang hoạt động, generation và trạng thái narration. | Các biến session hiện có; **mới:** `createSessionState`. Cache bản dịch/audio và state của registry vẫn do từng miền sở hữu. |
| `src/core/config.js` | Nạp/lưu tùy chọn ứng dụng và facade đọc cấu hình. | `syncControl`; **mới:** `loadConfig`, `saveConfig`. Giữ storage key và hành vi cũ; chuyển dần phần đọc DOM, không tạo nguồn cấu hình song song. |
| `src/core/session.js` | Vòng đời phiên và quyền ghi kết quả async. | `reset`, `stop`, `setTtsEnabled`; sở hữu generation/token, gọi các phần con để hủy/khôi phục. `analyze`/`asrAppendTrack`, `loadTrack` đã chuyển sang discovery/tracks; các hàm này vẫn gọi API session và dùng token/DOM hiện hữu. Việc tách sâu quyền ghi session để làm sau khi có facade state/config. |
| `src/core/background.js` (đích giữ tên hiện tại) | Lập lịch chạy nền và lifecycle. | `wake`, `runtimeDelay`, `scheduleRuntime`, `runtimeGeometryChanged`, `observeRuntimeVideo`, `runRuntimeCycle`, `suspendRuntime`, `resumeRuntime`, `runtimeMediaSeeked`, `runtimeVisibilityChanged`, `installBackgroundRuntime`. Đã tập trung wake cùng watchdog; runtime cũ đã chuyển sang legacy/, không tạo runtime thứ hai. |
| `src/core/scheduler.js` | Phối hợp caption, dịch và TTS theo đồng hồ video. | `tick`, `processTranslation`, `processSpeech`, `processPresentation`, `processMetrics` (đã tách). Gọi engine/cache/playback; không chứa HTTP, parser, tạo HTML hay một thuật toán đồng bộ khác. |
| `src/core/buffer.js` | Chính sách cửa sổ và ngân sách buffer dùng chung. | `normalizeBuffer`, `bufferWindow`, `sharedEnd`, `bufferCapacity`, `cacheLimit`, `continuousReadySeconds`, `readyAheadSnapshot`; `bufferDefaults`, `bufferConfig`, `bufferEnd`. Không sở hữu request dịch hoặc request TTS. |

`src/core/performance.js` và `src/core/telemetry.js` đã triển khai ở đúng đường dẫn: performance sở hữu số đo giới hạn trong phiên, telemetry sở hữu lịch sử/phase/export theo mục 3.13. Chúng không sở hữu retry, buffer hoặc scheduler và không yêu cầu tách thêm một hệ thống chẩn đoán khác.

### 4.2. Video và adapter

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/media/video.js` | Bind/unbind video do adapter chọn; nối sự kiện vào runtime/playback. | `bind`, phần đăng ký/hủy đăng ký của `events`; **mới:** `unbindVideo` nếu cần tách cleanup. Không tự chọn lại player bằng một bộ selector khác. |
| `src/media/adapters/index.js` | Chọn adapter và nhận diện video qua interface chung. | `videoKey`; **mới:** `selectAdapter` để bao phần khởi tạo `siteAdapter` hiện tại. |
| `src/media/adapters/bilibili.js` | Nhận diện Bilibili, capture/API và kiểm tra đúng video. | `bilibiliKey`, `normalizeUrl`, `extractFromPlayerJson`, `subKey`, `mergeSubs`, `currentBvid`, `matchesIdentity`, `rememberPlayerJson`, `hookFetch`, `hookXHR`, `verifiedApiSubs`, `queryPlayerApi`, `gmGet`, `fetchSubtitleJson`, `pickBody`, `isAiSub`; các phương thức adapter `subscribe`, `key`, `selectVideo`, `describe`, `capture`, `resetCapture`, `getMedia`, `getTracks`, `getCues`. |
| `src/media/adapters/generic.js` | Tìm/chọn video HTML5 và thu thập nguồn phụ đề đúng phạm vi video. | `observeVideoRoot`, `videos`, `chooseFromGesture`, `selectVideo`, `identity`, `syncScope`, `candidate`, `accept`, `nativeId`, `nativeRevision`, `nativeSignature`, `poll`; helper `notify`, `fingerprint`, `trackList`, `clean` và phương thức adapter. `parseTimedText` đã chuyển sang parser phụ đề. |

`selectVideo` của từng adapter giữ quy tắc chọn video theo trang, bao gồm lựa chọn bằng thao tác người dùng và giữ player đang phát. Các callback capture được cài sớm tại document-start; không đẩy toàn bộ hook sang cuối `init`.

`clamp` và `download` đang nằm trong file Bilibili nhưng có tính chất dùng chung. Trong bước tách cơ học đầu tiên giữ một định nghĩa tương thích, kiểm tra đầy đủ caller trước khi chọn chủ sở hữu mới; không sao chép chúng sang nhiều file hoặc mặc định xóa cùng adapter. Cập nhật bảng này khi chốt bước tách helper.

### 4.3. Phụ đề

Giữ `src/asr/dash.js` cạnh `source.js`, dưới quyền điều phối của controller ASR. Không tạo hàng đợi hay scheduler thứ hai.

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/subtitles/discovery.js` | Phát hiện nguồn đến muộn và điều phối quét lại. | `analyze`; `scheduleSubtitleDiscovery`, `refreshSubtitleDiscovery`, `onSubtitleVideoChanged`, `installSubtitleDiscovery`, `pauseSubtitleDiscovery`, `resumeSubtitleDiscovery`. |
| `src/subtitles/tracks.js` | Nhận diện, chọn, tải track và kiểm tra dữ liệu thuộc session. | `asrAppendTrack`, `loadTrack`; `trackLanguage`, `trackLabel`, `subtitleTrackKey`, `subtitleTrackRevision`, `preferredSubtitleIndex`. Render danh sách thuộc UI. |
| `src/subtitles/parser.js` | Parse/chuẩn hóa cue, kiểm tra timeline. | `parseTimedText`, `serviceSubtitleCues` đã chuyển; **mới:** `normalizeCues`, `validateCueTimeline` tách từ xử lý hiện có. Không gọi API, đọc DOM hoặc thay video trong parser. |
| `src/subtitles/language.js` | Chuẩn hóa và xác định ngôn ngữ. | `languageName`, `normalizeLanguage`, `languageFromLabel`, `inferSubtitleLanguage`, `targetLanguage`, `sourceLanguage`, `sameLanguage`. Đã chuyển từ bootstrap sang language.js; hai getter source/target hiện còn đọc DOM. `translationNeeded`, `translationIdleLabel`, `allowStv` vẫn ở đây trong giai đoạn này. |
| `src/subtitles/cues.js` | Tạo câu đọc từ phụ đề và tra cứu cue. | `isMusicCue`, `buildSentences`, `rebuildSpeech`, `cueStart`, `units`. Phần reset/reposition phụ thuộc session gọi qua playback/session. |
| `src/subtitles/external.js` | Phụ đề qua model API khi người dùng chọn nguồn Subtitle API. | `cancelSubtitleApi`, `subtitleApiContext`, `externalSubtitleTrack`; nhận dữ liệu từ services rồi gọi parser, kiểm tra token trước khi ghi track. |

Giữ hợp đồng chi tiết trong [adapter-contract.md](adapter-contract.md). Khi sửa hợp đồng adapter, cập nhật cả tài liệu đó và phần liên quan ở đây.

### 4.4. Dịch vụ, request, queue và trạng thái lỗi

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/services/registry.js` | Dịch vụ/model, ID, revision, lưu trữ và listener. | `serviceId`, `nextServiceRevision`, `serviceRouteId`, `serviceRecords`, `serviceModelLabel`, `flattenServiceModel`, `serviceProviders`, `serviceProviderFor`, `onServiceRegistryChange`, `saveServiceRecords`. |
| `src/services/config.js` | Chuẩn hóa, kiểm tra, migration, nhập/xuất cấu hình. | `serviceClone`, `serviceNumber`, `serviceRegistryJson`, `serviceRegistryUrl`, `normalizeServiceRequests`, `normalizeServiceModel`, `normalizeServiceRecord`, `serviceMigrationNotice`, `migrateServiceRecords`, `validateServiceRecords`, `serviceConfigObject`, `serviceConfigText`, `serviceConfigDraft`, `serviceConfigShareText`, `serviceConfigTemplate`; helper lồng giữ cục bộ. |
| `src/services/presets.js` | Mẫu mặc định và năng lực hỗ trợ của giao thức/preset. | `serviceAllowedCapabilities`, `gemini38TtsTemplate`, `nativeTtsRecords`, `defaultServiceRecords`. |
| `src/services/request.js` | Tạo request, lấy đường dữ liệu response và che bí mật. | `serviceKeys`, `serviceSensitiveKey`, `serviceRedact`, `serviceUrl`, `serviceTemplate`, `serviceJson`, `serviceEndpoint`, `serviceProxyUrl`, `serviceLanguage`, `serviceAudioFilename`, `serviceBuildRequest`, `serviceRequestPreview`, `servicePath`, `serviceParseJson`, `requestServiceData`, `serviceJobDelay`, `servicePollWait`, `requestAsrResult`, `serviceInteractionParts`. Request không render UI hoặc ghi cache của miền sử dụng. |
| `src/services/health.js` | Trạng thái model/credential, cooldown và một probe phục hồi. | `serviceErrorKind`, `serviceProblem`, `serviceProblemClear`, `serviceProblemSnapshot`, `serviceHealthScope`, `serviceHealthEntry`, `serviceHealthView`, `serviceHealthStatus`, `serviceProviderStatus`, `serviceHealthEpoch`, `resetServiceHealth`, `serviceUnavailableError`, `serviceHealthTake`, `serviceHealthOpen`, `serviceHealthFinish`. |
| `src/services/queue.js` | Hàng đợi hủy được, concurrency, RPM/TPM. | `serviceWithSlot`, `serviceQueueTraceEnd`, `serviceDrain`, `serviceAbortError`; timer/counter của queue ở đây. |
| `src/services/transport/http.js` | Thực thi HTTP và chuẩn hóa lỗi/response cơ bản. | `serviceArrayBuffer`, `serviceResponseText`, `serviceContentType`, `serviceBodyBytes`, `serviceFailure`, `serviceHttp`. Không tự đổi model hoặc sửa lựa chọn của người dùng. |
| `src/services/transport/websocket.js` | Thực thi Edge TTS qua thư viện hiện có. | `executeEdgeTts` đã tách lời gọi `EdgeTTS.generate` từ `ttsProviderAudio`. Không tự thêm thư viện hoặc đường mạng mới. |
| `src/services/transport/local.js` | Điểm mở rộng dự phòng cho local executor nếu có nhu cầu thực tế. | **Chưa tạo; chưa cần hàm.** Web Speech hiện phát trực tiếp qua player; không tạo một đường phát Web Speech thứ hai chỉ để đủ cây thư mục. |

Registry tiếp tục theo quan hệ **Service → Models**. Không tách thành registry dịch thuật và registry TTS riêng. Capability trong cấu hình không đồng nghĩa đã có runtime tương ứng; ASR API có runtime thử nghiệm; OCR chưa triển khai.

### 4.5. Dịch thuật

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/translation/engine.js` | Một model được chọn, chính sách cần dịch, batch và thử lại có giới hạn. | `provider`, `customFor`, `usesChat`, `allowStv`, `translationNeeded`, `translationHealth`, `retryTranslation`, `requestProvider`, `providerBatch`, `translate`, `requestServiceText`, `requestServiceTextCallback`, `requestCustomChat`, `prefetch`; `getSpeechText` và `getTranslatedText` hiện ở `translation/text.js`, giữ file chuyên trách này. Các wrapper chỉ bỏ sau khi kiểm tra caller. |
| `src/translation/context.js` | Dữ liệu ngữ cảnh và prompt đầu vào. | `plainContext`, `contextData`, `translatedContext`, `activeTranslationPrompt`. `applyContext` có thao tác DOM nên ở UI. |
| `src/translation/parser.js` | Làm sạch và ghép kết quả theo ID. | `cleanTranslation`, `parseBatch`; giữ helper parse/validate cục bộ. |
| `src/translation/cache.js` | Cache bản dịch, job đang chạy và invalidation. | `translationKey`, `remember`, `invalidateTranslation`; `translations`, `pending`, epoch/key memo. Hủy audio liên quan qua API của TTS/session, không sở hữu trực tiếp state của audio cache. |

`getSpeechText(cue)` đã triển khai trong `src/translation/text.js`; `getTranslatedText(cue)` chỉ trả bản dịch khi cần dịch và có cue. Hợp đồng: trả văn bản gốc khi tắt dịch hoặc khi source/target đã biết và trùng ngôn ngữ; trả bản dịch sẵn có khi cần dịch; biểu thị “chưa sẵn sàng” khi cần bản dịch nhưng chưa có. Không tự gọi mạng hoặc chép văn bản gốc vào translation cache. Scheduler, tạo audio, tra cache và preview dùng cùng quy tắc; hiển thị caption vẫn tôn trọng lựa chọn caption riêng.

`prefetch` thuộc translation; `audioPrefetch` thuộc TTS. Cả hai dùng cửa sổ của `core/buffer.js`. Buffer không thực thi giao thức/prompt hoặc giải mã audio. `readyAheadSnapshot` đọc trạng thái model đang chọn và cache qua facade để tính số giây liên tục; không tạo request.

### 4.6. TTS, cache và player

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/tts/engine.js` | Lấy model TTS đã chọn và tạo audio; không tự chuyển provider. | `ttsEffectiveProvider`, `ttsProvider`, `ttsPrimary`, `ttsIsAudio`, `currentTts`, `ttsProviderAudio`, `customTtsAudio`; `requestServiceAudio` ở `tts/request.js` để độc lập fixture transport. `edgeEnabled` là tên tương thích hiện có cho mọi audio TTS; đổi tên rõ nghĩa khi cập nhật toàn bộ caller/test. |
| `src/tts/voices.js` | Preference, chọn giọng và dữ liệu catalog. | `ttsPreferenceKey`, `ttsPreference`, `setTtsPreference`, `ttsLanguageMatch`, `ttsVoiceId`, `speechLocale`, `ttsSystemVoice`, `voiceLanguage`, `ttsVoiceLabel`; `androidBridgeVoices` ở `tts/catalog.js`; dữ liệu `edgeVoiceCatalog`. `ttsVoiceLabel` cũng cung cấp metadata cho audio cache; phần tạo option/render thuộc `ui/voices.js`. |
| `src/tts/decoder.js` | Giải mã dữ liệu audio và PCM/WAV. | `serviceBase64`, `serviceAudioSignature`, `servicePcmWav`, `serviceAudioBlob`; tách phần đo thời lượng từ `requestAudio` khi phù hợp. Không phát audio trong decoder. |
| `src/tts/cache.js` | Chống request trùng, cache audio/thời lượng, quản lý bộ nhớ và hủy. | `audioKey`, `cachedAudioForCue`, `retryAudio`, `recordAudioFailure`, `audioRouteUnavailable`, `requestAudio`, `cancelAudioJobs`, `audioPrefetch`; `audioCache`, `audioJobs`, `audioFailures`, epoch và số byte. Lấy ngân sách từ buffer; gọi engine để tạo audio, decoder để đo rồi lưu thời lượng; loại kết quả lỗi thời trước khi ghi. Hủy job phải kết thúc deadline kể cả provider không phản hồi abort; lỗi được phân loại, cooldown/probe không đổi model; tối đa ba lỗi thực sự trước khi yêu cầu thao tác. Hiện phần đo vẫn ở `requestAudio`. |
| `src/tts/player.js` | Quyền phát thuyết minh/nghe thử và cleanup tài nguyên. | `playCached`, `clearAudioPlayer`, `prepareTtsPreview`, `stopSystemVoicePreview`, `stopVoicePreviews`, `startSystemVoicePreview`, `systemSpeechAvailable`; `playSystemSpeech` đã tách từ `tick`; `stopPlayback` và `playPreviewAudio` chỉ bổ sung nếu cần hợp nhất sâu hơn. |

Web Speech phát trực tiếp qua `speechSynthesis`, không giả định có audio để cache hoặc biết trước thời lượng. HTTP/Edge/Android bridge tạo audio rồi đi qua cache/player. `requestAudio` sở hữu vòng đời job cache; `ttsProviderAudio` sở hữu việc tạo audio; không để cả hai tự tạo cùng một request. Preview và thuyết minh dùng chung quyền phát; các wrapper UI không giữ một engine phát độc lập.

Backoff transient riêng của Edge vẫn nằm trong `tts/cache.js`; lỗi cần thao tác được đưa về health/problem dùng chung. Web Speech chỉ được gọi khi chính người dùng chọn model đó, không là đường dự phòng cho HTTP/Edge/Android. Đây là thay đổi hành vi V3 có chủ đích, cùng thay đổi UI, retry và kiểm thử.

### 4.7. Playback: timeline, đồng bộ, tốc độ và âm lượng TTS

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/playback/timeline.js` | Đồng hồ, seek, cursor và cửa sổ cue. | `syncEnsureTimeline`, `syncObserveTimeline`, `syncStartSeek`, `syncRepositionCursor`, `syncEndSeek`, `syncCueIndex`, `syncCueWindow`, `syncOffsetSeconds`, `reposition`. |
| `src/playback/sync.js` | Một chính sách adaptive sync và trạng thái câu đang đọc. | `syncCachedDuration`, `syncPlan`, `syncBeginSpeech`, `syncPauseSpeech`, `syncResumeSpeech`, `syncRemainingSpeech`, `syncUpdateActive`, `syncFinishSpeech`, `syncIdle`, `syncAwaitCue`, `syncClearRecovery`, `resetSyncPlayback`, `onSyncSettingsChange`, `releaseHold`. |
| `src/playback/speed.js` | Giới hạn speech rate và thay/khôi phục video rate. | `minRate`, `maxRate`, `preferredSpeechRate`, `videoFloor`, `baseVideoRate`, `syncWriteVideoRate`, `applyAdaptiveVideoRate`, `adaptVideo`, `restoreVideoRate`, `saveVideoRate`, `onUserVideoRate`, `onVideoRateChange`. |

Giữ một chế độ đồng bộ. Người dùng điều chỉnh âm lượng video trực tiếp trên player. Chỉ âm lượng TTS được đọc và lưu trong userscript.

### 4.8. Giao diện

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/ui/panel.js` | DOM khung, nút nổi, vị trí, kéo và viewport. | `mountOverlayUI`, `panelViewport`, `limits`, `placePanel`, `rememberPosition`, `followVideo`, `beginDrag`, `moveDrag`, `finishDrag`, `activity`, `uiVisible`, `uiPageVisible`; phần markup/style khung tách từ `init`. Helper kéo và cleanup giữ cục bộ. |
| `src/ui/navigation.js` | Trang cài đặt, stack, tìm lựa chọn, nhớ cuộn và quay lại. | `installControlLayout`, các helper `content`, `advanced`, `detachDetails`, `menuViewport`, `place`, `syncFormActions`, `notifyView`, `rememberScroll`, `drawChoices`, `show`, `showChoice`, `close`, `open`, `refresh`, `navigateBack`, `selectTab`. Tên `status` lồng của menu giữ cục bộ. |
| `src/ui/controls.js` | Điều khiển giá trị và render các tùy chọn chung. | `installTtsVolume`, `formatVideoTime`, `renderVideoControls`, `speedSlider`, `row`, `languageChanged`, `applyContext`, `saveBuffer`; phần lưu/hiển thị prompt (`fillPrompts`, `savePrompts`). |
| `src/ui/services.js` | Form dịch vụ/model, CRUD, import/export, test cấu hình. | `installServiceManager`, `refreshTranslationServiceOptions`, helper form `draft`, `notifyForms`, `stopTests`, `closeForms`, `keyVisibility`, `openService`, `render`, `dirtyDraft`, `testRoutes`, `readTestConfig`, `testDraft`, `applyChanges` và các callback nhỏ. |
| `src/ui/voices.js` | Menu giọng, tùy chọn model và thao tác nghe thử. | `installCustomTtsEditor`, `refreshTtsVoiceUI`, `refreshEdgeVoices`, `loadVoices`, `ttsTestText`, `ttsMenuVoiceLabel`, `speechEngineLabel`, `previewStatus`; helper `stopTest`, `options`, `persist`, `routingChanged`, `previewModel`, `catalogKey`, `loadCatalog`, `updateSettings`, `applyPreference`. Hàm render gọi dữ liệu voices và API player. |
| `src/ui/captions.js` | Hiển thị caption script, danh sách nguồn và khôi phục native caption. | `applyOverlayStyle`, `saveCaption`, `refreshTrackUI`, `refreshSubtitleApiOptions`, `nativeCaptionScope`, `restoreNativeCaptions`, `suspendCaptionPresentation`, `syncNativeCaptions`. Không dừng thu thập subtitle khi chỉ ẩn phần hiển thị. |
| `src/ui/buffer.js` | Snapshot, thanh tiến độ, timeline cache và preview. | `cacheCueState`, `bufferSnapshot`, `bufferReadyLabel`, `installBufferPreview`, `stopBufferPreview`; helper `bar`, `stopPreview`, `playPreview`, `updateBar`, `selectTime`, `bounds`, `renderPosition`, `drawTimeline`, `drawPreview`, `signature`. Preview gọi player; chỉ xem dữ liệu cache sẵn có. |
| `src/ui/diagnostics.js` | Trạng thái, số liệu hiện có và đồng bộ; bridge sang log chung. | `status`, `updateStatusByCapture`, `renderMetrics`, `updateSync`. `translationIdleLabel` vẫn thuộc subtitles/language, `translationProviderStatus` thuộc translation/provider. Không nhận ownership của health, retry hoặc lịch sử log. |
| `src/ui/logs.js` | Đã triển khai ở đúng đường dẫn; một view log và thẻ lỗi dùng chung. | `logDuration`, `logMatches`, `selectedServiceForLog`, `retrySelectedService`, `installServiceProblems`, `installLogUI`; helpers/facade xem mục 3.13. |
| `src/ui/keyboard.js` | Cô lập phím nhập trong form khỏi shortcut player. | `settingsKeyboardTarget`, `isolateSettingsKeyboard`; cài sớm như hiện tại. |

Các hàm đang lồng trong `init`, `installControlLayout`, `installServiceManager` hoặc `installCustomTtsEditor` thường bắt biến qua closure. Khi tách, liệt kê và truyền dependency/state cần dùng; không biến toàn bộ biến cục bộ thành biến chung. Giữ ID điều khiển, lựa chọn đã lưu và hành vi mobile trong bước refactor cấu trúc.

### 4.9. Android, build và tests

Android giữ nguyên vị trí dự án và hai lớp hiện tại. Request `/tts` và `/voices` là ranh giới giữa userscript và app, dùng chung registry/HTTP phía userscript. Không chuyển code Android vào cây `src/` của userscript.

Giữ `scripts/build.mjs`, `scripts/check.mjs`, `scripts/publish.mjs` và workflow hiện có. Nếu sau này nhóm tests thành các folder theo miền (`tests/core/`, `tests/services/`, `tests/translation/`, `tests/tts/`, `tests/playback/`, `tests/ui/`), phải sửa lệnh discovery ở cả `package.json` và workflow; `node --test tests/*.mjs` hiện chỉ tìm ở cấp hiện tại. Việc nhóm lại tests cũng là kế hoạch, chưa thực hiện trong tài liệu này.

## 5. Hợp đồng xuyên module phải giữ

### 5.1. Luồng dữ liệu và quyền sở hữu

1. Adapter nhận diện video và nguồn track; subtitles tải/chuẩn hóa thành cue `{id, start, end, text}` với thời gian tính bằng giây.
2. Session xác nhận đúng video/track và cấp quyền nhận kết quả theo generation/token. Kết quả async cũ phải bị loại trước khi sửa state, cache hoặc UI.
3. Translation nhận cue, cấu hình và ngữ cảnh; dùng đúng model được chọn và trả bản dịch theo ID. Giữ câu hợp lệ khi phản hồi thiếu một phần; phần thiếu/sai schema báo lỗi để thử lại hoặc đổi model, không gửi sang model khác. Không gán nhầm câu khi response đảo thứ tự hoặc trùng ID.
4. TTS nhận văn bản đã được giải quyết bằng một quy tắc chung; cache tải audio theo cửa sổ; player chỉ phát cue vẫn còn hợp lệ.
5. Playback lấy media clock làm chuẩn, quản lý cursor/seek/rate. UI hiển thị snapshot và phát lệnh thay đổi cấu hình.

Trong source hiện tại nhiều phần vẫn trao đổi qua phạm vi IIFE và đọc DOM trực tiếp. Đây là nợ kiến trúc đã biết, không được mô tả như đã tách sạch state khỏi UI. Chuyển dần qua facade trong các bước riêng, giữ tương thích.

### 5.2. Ngôn ngữ, dịch thuật và caption

- `enabled` chỉ bật/tắt thuyết minh. Dịch thuật, thu thập subtitle và hiển thị caption có điều khiển riêng; tắt TTS không mặc nhiên tắt dịch/tải trước.
- Source không xác định (`und`) không được coi là “trùng ngôn ngữ”. Dùng cùng một hàm chuẩn hóa ngôn ngữ để quyết định.
- Tắt dịch hoặc trùng source/target đã biết: đọc phụ đề gốc; không chờ translation cache và không tạo request dịch chỉ để có cache. Tránh lặp lại phép kiểm tra khác nhau trong scheduler, audio prefetch, thống kê và preview.
- Trạng thái native caption và thu thập TextTrack tách biệt. Chỉ ẩn renderer đã nhận diện và thuộc video hiện tại; khôi phục giá trị vẫn do script sở hữu. Không xóa nguồn track khi ẩn caption.
- OCR và đọc phụ đề cháy trong ảnh chưa được triển khai. Website chưa công khai nguồn trước khi bật CC có thể vẫn cần người dùng bật CC một lần.

### 5.3. Cache, hủy và phục hồi cùng model

- Track có ID ổn định và revision; media identity đổi thì dữ liệu cũ không được nhập vào session mới. Discovery không reset lựa chọn chưa thay đổi.
- Khóa cache phải phản ánh đầu vào ảnh hưởng kết quả: media/track hoặc nội dung cue, ngôn ngữ, model/revision, prompt/ngữ cảnh, giọng và nội dung đọc theo từng loại cache. Không dùng chỉ số cue đơn lẻ làm định danh giữa nhiều video.
- Khi đổi video/track/ngôn ngữ/provider hoặc cấu hình liên quan, hủy/vô hiệu hóa đúng job và cache. Epoch/token phải chặn kết quả trả muộn ngay cả khi request không hủy vật lý được.
- Health phân biệt model và credential; lỗi tạm thời mở cooldown, lỗi xác thực cô lập credential, tôn trọng `Retry-After`, chỉ giữ một probe phục hồi. Hủy chủ động không bị tính thành lỗi dịch vụ.
- Mỗi tác vụ chỉ dùng một model được chọn; không có fallback ASR/dịch/TTS hoặc tự chuyển sang Web Speech. Lỗi transient dùng retry có giới hạn; lỗi config/schema/model/quyền hoặc hết ba lần cần **Thử lại / Đổi model**. Key khác đã cấu hình trong cùng model vẫn có thể được chọn nếu còn hợp lệ. Đổi CDN cho cùng audio nguồn không phải đổi model.
- Retry cùng model giữ phần thành công. Đổi model/voice vẫn giữ dữ liệu cache còn trong ngân sách nhưng chỉ dùng mục có khóa tương thích; không phát audio voice cũ hoặc tái dùng bản dịch của cue/ngữ cảnh đã đổi. ASR giữ audio nguồn nhưng checkpoint model khác không mặc nhiên tương thích.
- `serviceErrorKind` trả abort/cooldown/transient/permanent; `serviceProblem` sở hữu lỗi có thể hành động theo model/route. `resetServiceHealth` reset cả route phụ `::status`; controller sở hữu số lần thử từng công việc, UI chỉ gọi API retry tương ứng. Abort/cooldown không tiêu retry budget.
- Audio URL bên thứ ba không nhận credentials của dịch vụ gốc. Request preview/lỗi được che bí mật. PCM16 được bọc WAV; WAV đã hợp lệ giữ nguyên.

### 5.4. Đồng bộ và lifecycle

- Một thuật toán adaptive sync: ưu tiên tốc độ nói tự nhiên, dùng khoảng lặng có giới hạn, chỉ giảm tốc độ video khi cần trong giới hạn tương đối với tốc độ nền người dùng.
- Mốc hiện tại trong `playback/timeline.js` và `playback/sync.js`: `SYNC_LOOKAHEAD = 6`, `SYNC_MAX_GAP = 2` giây, `SYNC_RECOVERY_MS = 1500` ms. Giữ nguyên các tham số/hành vi trong bước tách file; thay chính sách cần ghi lý do và kiểm thử riêng.
- Seek tiến giữ quyền sở hữu cue đã tiêu thụ; seek lùi có thể cho phép đọc lại theo chính sách hiện tại. Pause, stop, đổi track, thaw và kết thúc audio không được vô tình đọc lặp hoặc giữ tốc độ nội bộ.
- Tách thay đổi tốc độ của người dùng khỏi thay đổi tốc độ tự động. Không ghi video.volume hoặc đọc mức âm lượng video cũ.
- Runtime sở hữu một watchdog; callback media/request đánh thức nó. Lỗi một chu kỳ được log giới hạn và watchdog vẫn được đặt lại trong finally. Khi trang ẩn, giữ tác vụ cần cho video đang phát và dừng render/scan thừa. Khi paused/hidden, dùng nhịp kiểm tra thưa theo logic hiện tại.
- Freeze/BFCache hủy công việc tạm và khôi phục tốc độ; cache thành công có thể giữ lại khi thaw. Không tự phát lại video chỉ do visibility thay đổi.
- Scheduler không phụ thuộc `requestAnimationFrame`, không tạo âm thanh im lặng hoặc wake lock để cố vượt việc browser/OS tạm ngưng trang. Lịch sử log chung có giới hạn, ghi metadata đã che bí mật; tạm dừng/xóa log không ảnh hưởng đo runtime hoặc quyết định scheduler.

### 5.5. Cấu hình và tương thích

- Credentials tiếp tục trong GM storage; các preference khác theo storage key hiện có. Giữ form nhập/sửa khóa; không thêm việc hiển thị hoặc sao chép bí mật vào DOM chẩn đoán/log hoặc một nguồn lưu mới trong refactor cấu trúc.
- Giữ model ID, service ID, schema và migration dữ liệu cũ. Registry đã lưu rỗng không tự thêm lại preset. Migration từ cấu hình v1 bỏ qua từng mục lỗi, giữ các mục hợp lệ và giữ dữ liệu v1 để khôi phục; loader v2 hiện kiểm tra toàn mảng, không có cơ chế tự cứu từng mục lỗi.
- Thay đổi revision phải vô hiệu hóa đúng kết quả phụ thuộc; không reset toàn bộ cấu hình chỉ để đổi tên file.
- Android bridge là đường tạo WAV riêng với Web Speech của trình duyệt. Giữ loopback/token, quyền dừng service và giao thức hiện tại; build APK thành công không tương đương kiểm thử trên máy thật.

## 6. Kế hoạch chuyển đổi

Các mốc tách module giữ bối cảnh của lần triển khai; các dòng V3 phản ánh mã từ v0.1.66. Baseline public v0.1.66 đã xác minh. Kết quả publish được kiểm tra riêng.

| Ưu tiên | Công việc | Trạng thái | Điều kiện hoàn tất |
|---|---|---|---|
| P0 | Có baseline build/check/unit tests xác minh được; xử lý lỗi tồn đọng trước khi chuyển nhiều file. | Đã xác minh CI v0.1.43 thành công, public v0.1.43. | Đọc lỗi thật nếu có, sửa trong công việc mã nguồn riêng, chạy lại kiểm tra liên quan. |
| P1 | Thống nhất quy tắc lấy văn bản cho caption/TTS/cache/preview. | Đã triển khai facade, CI và public v0.1.44 đã xác minh. | Tắt dịch/trùng ngôn ngữ không chờ bản dịch; đường cần dịch dùng model đã chọn theo chính sách V3. |
| P1 | Tách registry/config/preset/request/health/queue/HTTP. | Đã tách v0.1.45, CI và public đã xác minh. | Không thay schema/ID/credential; queue và cooldown giữ hành vi; kiểm tra integration bắt được xung đột tên trong IIFE. |
| P1 | Tách phụ đề khỏi session và parser khỏi adapter/transport. | Đã chuyển adapter, parser, tracks, discovery, external, language và caption; CI/public v0.1.46 đã xác minh. loadTrack/analyze còn dùng token session/DOM. | Track đến muộn/đổi video/cancel không ghi kết quả cũ; lựa chọn và revision ổn định. |
| P2 | Tách TTS engine/voices/decoder/cache/player. | Đã tách engine, voices, request/catalog, decoder, cache, player, UI giọng và Edge transport v0.1.47. Chờ CI; preview audio editor giữ closure, stop ở session. | Web Speech và audio TTS đúng quyền phát; nghe thử không va chạm narration; cache và abort không rò tài nguyên. |
| P2 | Timeline, sync, speed và điều khiển TTS. | v0.1.69 gỡ ducking và thao tác âm lượng video. | Giữ nguyên tốc độ và mốc cue. |
| P2 | Tách UI theo trang và trách nhiệm. | Đã tách panel, controls, navigation, buffer v0.1.49; service-manager và closure settings giữ nguyên; CI/public v0.1.49 đã xác minh. | Giữ control ID, lưu cấu hình, cuộn/kéo mobile và đóng/mở menu; phần lõi không tăng phụ thuộc vào DOM. |
| P2 | Tập trung wake, tách diagnostics/buffer khỏi session và chia tick. | Đã tách v0.1.50; giữ state IIFE, một watchdog; CI/public v0.1.50 đã xác minh. | Dịch chạy khi TTS tắt; freeze/thaw/seek giữ cursor và cache. |
| P2 | Dọn helper và file lịch sử, kiểm tra manifest. | v0.1.51: bỏ 7 helper không có caller, 1 biến và 1 wrapper UI; chuyển runtime cũ sang legacy; CI/public đã xác minh. | Không bỏ API đang dùng; manifest đủ và không lặp; không đổi cấu hình hay thuật toán. |
| P0 | V3: một model cho mỗi tác vụ, bỏ đổi model tự động; lỗi và retry dùng chung. | Đã triển khai v0.1.66; kiểm thử Node và release được xác minh riêng. | Không gọi model dự phòng, giữ kết quả thành công, phân loại lỗi/cooldown/abort và giới hạn retry. |
| P1 | V3: thay Debug/inspector/log ASR bằng Log dịch vụ. | Đã thêm core/performance, core/telemetry, ui/logs; manifest 60 đầu vào. | Waterfall/Log/chi tiết/bộ lọc/export dùng một nguồn; đóng UI hoặc xóa log không điều khiển runtime. |
| P1 | V3: phục hồi ASR theo job, đoạn khởi đầu ngắn, đo buffer liên tục. | Đã triển khai checkpoint job/failure, đoạn đầu tối đa 6s, concurrency tăng dần, readyAheadSnapshot. | GET retry không POST lại job đã nhận; không lấy tổng xử lý thay cho coverage trước playhead. |
| P2 | Encoder ASR MP3/Opus, chia đoạn thích ứng đầy đủ và tự pause/resume khi thiếu buffer. | Chưa triển khai. | Cần kiểm tra codec API, phép đo thực tế, chính sách playback và test riêng trước khi thêm control. |
| P3 | Tách đầy đủ state/config khỏi DOM; cân nhắc ES modules/bundler. | Chưa quyết định triển khai. | Có nhu cầu và thiết kế build/migration riêng; không gộp tự động vào refactor cơ học. |

Ưu tiên các commit nhỏ có thể kiểm tra. Không cần tạo trước mọi file rỗng trong cấu trúc đích. Chỉ xóa wrapper/file lịch sử sau khi xác minh caller, build và tests không còn dùng; runtime lịch sử đã nằm ngoài src; chỉ source đang build được phép nằm trong src.

## 7. Quy trình kiểm tra và tài liệu liên quan

Trước khi hoàn tất một thay đổi mã:

- Đối chiếu phần hiện trạng với nguồn, cập nhật vị trí các hàm và trạng thái chuyển đổi; helper có cùng tên phải được phân biệt bằng phạm vi.
- Khi đổi đường dẫn, sửa thứ tự build và fixture/test đọc nguồn; chú ý IIFE mở/đóng, side effect document-start, biến `const`/`let` được dùng lúc khởi tạo và xung đột tên.
- Build bằng `node scripts/build.mjs`, kiểm tra cú pháp bundle và `node scripts/check.mjs`, chạy unit tests phù hợp cùng các gate bắt buộc. Giữ `dist` đúng kết quả build; không vá trực tiếp.
- Khi thay đổi code hoàn chỉnh, thực hiện version/release theo `AGENTS.md` và [build-release.md](build-release.md). Tài liệu đơn thuần không cần tăng version userscript.
- Không thêm hoặc chạy browser test/Playwright trong CI/quy trình release mặc định. Fixture browser hiện có chỉ dùng trong tác vụ kiểm thử thủ công có phạm vi riêng.
- Cập nhật [adapter-contract.md](adapter-contract.md), [build-release.md](build-release.md), [Android bridge README](../android-tts-bridge/README.md) hoặc README gốc nếu thay đổi hợp đồng/quy trình tương ứng; tài liệu chính này vẫn cần được cập nhật.
- Nêu rõ phần đã kiểm tra, giới hạn kiểm tra và tình trạng release thực tế; không dùng cập nhật kiến trúc thay cho bằng chứng build/test.

## 8. Lịch sử đối chiếu kiến trúc

Mỗi commit sửa mã thêm một dòng ngắn: phần việc, file/hàm hoặc hợp đồng bị ảnh hưởng, có/không đổi cấu trúc, phạm vi đã đối chiếu. Có thể gộp các dòng lịch sử cũ thành mốc khi bảng dài; giữ lịch sử Git đầy đủ. Không bắt buộc ghi SHA của chính commit chứa dòng đó.

| Ngày | Mốc nguồn đối chiếu | Nội dung và trạng thái |
|---|---|---|
| 12/12/2026 | `7ba416483bd0862a5839b9239c0a358a6b2c8cd1` | v0.1.47: tách TTS engine/voices/cache/player, request/catalog, websocket, UI voices/diagnostics; đưa Web Speech khỏi tick thành playSystemSpeech, giữ callback và logic. Cập nhật manifest 46 file, fixture và kiến trúc. CI/public v0.1.46 đã xác minh; v0.1.47 chờ CI. |
| 12/12/2026 | `4ad06bbb67778fda96fa461fbe2320ff92a8df09` | v0.1.46: di chuyển adapter vào media, bind vào media/video, tách language/cues/parser/tracks/discovery/external và ui/captions, chuyển prefetch sang translation. Đối chiếu toàn bộ dòng mã (bỏ khác biệt khoảng trắng/version), cập nhật manifest 41 file, fixture source và tài liệu. Giữ token session, UI, timeline và logic hiện có; CI v0.1.45 đã pass/public, v0.1.46 chờ kiểm tra. |
| 12/12/2026 | `125fa19c5944ebb6287a5decae7a3641261231b1` | v0.1.45: tách registry/config/presets, request/health/queue/HTTP, request dịch/audio, decoder, parser API và catalog Android. Không sửa thân hàm, schema hay logic; kiểm tra tập dòng nguồn trước/sau, cập nhật manifest 36 file và helper đọc source cho tests. CI v0.1.44 đã pass/public; v0.1.45 chờ xác minh. |
| 12/12/2026 | `532248c128789eb7b7ff143cb7024a30aec0947f` | v0.1.44: thêm `translation/text.js` với `getSpeechText` và `getTranslatedText`; scheduler, sync, audio prefetch và buffer preview dùng facade; giữ nguyên chính sách caption/fallback, cache và cấu hình. Manifest 26 file, fixture dùng source thực và thêm regression văn bản. CI v0.1.43 đã pass/public; v0.1.44 chờ kiểm tra. |
| 12/12/2026 | `08d07dc876693dd56913ac5646cf804d931d8f00` | v0.1.43: sửa fixture `tests/services-resilience.mjs` bổ sung `translationNeeded` và `translationIdleLabel` cho `translationProviderStatus`; giữ nguyên runtime và cấu trúc 25 file, cập nhật version và bundle. CI chưa xác minh tại lúc commit. |
| 12/12/2026 | `198262e5a71abca37adb09632767e3915e032e06` | Dọn tài liệu hiện hành/lịch sử: thêm mục lục `docs/README.md`, chuyển ba review vào `docs/archive/reviews/` và giữ nguyên phần thân; gộp hướng dẫn preview vào `build-release.md`, bỏ file preview trùng, cập nhật README và quy tắc ưu tiên tài liệu trong `AGENTS.md`. Cấu trúc mã, hàm, build và runtime không đổi; chỉ đối chiếu tài liệu, liên kết và workflow hiện có. |
| 12/12/2026 | `3b6d6795dffc0e5490280f5188636d4537f344ff` | Lưu đề xuất kiến trúc và kiểm kê 25 đầu vào build, Android bridge, scripts; phân biệt hiện trạng/đích và chốt chủ sở hữu buffer, adapter, text policy, TTS player. Bổ sung quy định duy trì trong `AGENTS.md` và liên kết README. Chỉ sửa tài liệu; chưa refactor nguồn, chưa triển khai các hàm mới. |
| 12/12/2026 | `e12a99ed778a64660785ac18a885f99b5f08cff7` | v0.1.48: tách timeline, speed, ducking, sync và UI playback-controls; giữ chính sách, cập nhật manifest 50 file và fixture adaptive-sync; chờ CI/public. |
| 12/12/2026 | `5d3bd952434c115e0ce85ece7814360775b709d0` | v0.1.49: tách panel/controller, settings controls, navigation, buffer; giữ ID và handler, cập nhật manifest 53 file và fixture UI. Chờ CI/public. |
| 12/12/2026 | `6c689fc57b59d242df9e758c4b43c03195fc6d1f` | v0.1.50: chuyển status/metrics sang diagnostics, bufferCapacity sang core/buffer, wake sang background; chia tick theo trách nhiệm, không đổi thứ tự xử lý. Sửa đoạn lặp tài liệu v0.1.49. CI và public v0.1.49 đã xác minh; v0.1.50 chờ CI/public. |
| 12/12/2026 | `8d3a47306b9d69cb27fc3068aad239445ace64f9` | v0.1.51: dọn 7 helper, nextBind và wrapper editor; chuyển nguyên blob runtime cũ sang legacy; kiểm tra manifest đủ/duy nhất, giữ 57 đầu vào. CI và public v0.1.50 đã xác minh; v0.1.51 chờ CI/public. |
| 12/12/2026 | `bd42eaf32ba3fe6114ab9925b0ec4d2753bba334` | v0.1.52: review runtime/cache/scheduler; watchdog không mất timer khi chu kỳ lỗi, hủy job audio giải phóng hard timeout, xác minh duration, phân biệt cooldown/lỗi cue hết hạn và prefetch fallback audio. Thêm 4 regression tests; manifest và cấu trúc IIFE không đổi. CI/public v0.1.51 đã xác minh; v0.1.52 chờ CI/public. |
| 12/12/2026 | `ad40a34a45abf619d1cabf817003f3fba07e9607` | v0.1.53: thêm ASR local preprocess thử nghiệm, 4 file, manifest 57 đầu vào, UI chủ động, cue identity/checkpoint và kiểm thử thuần. CI/public v0.1.52 đã xác minh; v0.1.53 chưa kiểm thử WebGPU thực tế. |
| 12/12/2026 | `113a0a0e4235a5ddca05bd7b4a28d9ce0ae3c75f` | v0.1.54: thay ASR local bằng ASR API, nguồn chọn thủ công, menu compact, lọc dịch vụ, WAV/timestamp tests. Giữ 57 file. v0.1.53 CI/public workflow thành công; v0.1.54 chờ kiểm tra. |
| 12/12/2026 | `00aaa19541b8483aafd83e1bc51400f7f1560d96` | v0.1.55: cho phép ASR trong tester, URL HTTPS tải anonymous có giới hạn 64 MiB hoặc file, giữ filename/MIME, preview không upload, raw JSON ASR/status không áp responsePath, kiểm thử transport và UI. Không đổi 57 module; polling tự động chưa triển khai. CI/public v0.1.54 đã xác minh. |
| 12/12/2026 | `40fd495c53ce3bbb8e4ec1e93ad66778921b8bde` | v0.1.56: serviceRequestPreview che cả placeholder và Base64 thực; test kiểm tra payload gửi giữ nguyên Base64. Không đổi module. v0.1.55 build/syntax/check pass, unit test fail ở preview, publish skipped. |
| 12/12/2026 | `a3b5ae49b1ec5caecfcccc03a74415a09b2b7d8f` | v0.1.57: serviceTemplate và serviceEndpoint chấp nhận tên biến có chữ số sau chữ cái; sửa payload audioBase64, giữ redaction preview và thêm test nested/embedded. Không đổi 57 module. v0.1.56 unit test fail ở payload thật, publish skipped. |
| 12/12/2026 | `34c9d3f1ea50654cfe4c1bb06be81a2e8e6f6d23` | v0.1.58: VAD off/RMS/Silero WASM trong Buffer, model tải khi dùng, giữ nguyên offset/chunk coverage, checkpoint plan, thêm test mock inference. 57 module không đổi. v0.1.57 CI/public đã xác minh; WASM/browser chưa kiểm thử thực tế. |
| 12/12/2026 | `2c8fd4a93cf7e2b88766233723bde225510ae753` | v0.1.59: generic ASR polling, schema và round-trip config, timeout/cancel, chuẩn hóa cue ID, test transport. Index Echo endpoint kết quả chưa xác minh. 57 module không đổi; v0.1.58 CI pass. |
| 12/12/2026 | `f39ab047593c56e0964aff52bc082e7077f55217` | v0.1.60: log ASR 120 mục trong RAM, gộp tiến độ lặp, Buffer details + copy/clear và link từ nguồn; log cache/audio/VAD/upload/polling/cue/error, không log body audio hoặc job ID. Khởi tạo mediaInfo sau getMedia để giảm reset khi discovery chạy. 57 module không đổi. v0.1.59 CI pass; chưa test browser. |
| 12/12/2026 | `a2a0df382a584ed946d5e37b5cb1775904a52653` | v0.1.61: DASH audio GET Range 4 MiB, chấp nhận 206 có Content-Range liên tục, ghép đủ file và giới hạn 64 MiB, fallback CDN cùng representation từ playurl, log HTTP và test Range. Không thay đổi ASR API/polling hoặc 57 module. Chưa kiểm thử CDN thực tế. |
| 12/12/2026 | `47a9d6b5d1a5a10316dd55b611ba2947c1b63b5c` | v0.1.62: preset Index Echo 9B từ request/response người dùng xác minh, polling echo.segs, cueFields start/st end/et text/zh, parser dùng chung ASR/subtitle, test config và offset/clamp. Không đổi 57 module. v0.1.61 CI/public đã pass, người dùng xác nhận tải DASH và upload. |
| 12/12/2026 | `2a16cdc7808154ae27e01a01200ee5c92687989b` | v0.1.63: publish ASR từng đoạn/checkpoint, append track cùng signature không invalidate cache hoặc dừng TTS, không merge qua ranh giới append; Buffer hiển thị giây đã nhận dạng và cue, preview signature theo track revision. ASR vẫn tuần tự toàn file tối đa 600s; chưa có scheduler theo playhead. 57 module không đổi. |
| 12/12/2026 | `61781b2f81b6c1d94fb1a5baf037692dccbadb30` | v0.1.64: ASR look-ahead 180s, 4 job mục tiêu giới hạn model; dispatcher dùng watchdog hiện có, checkpoint theo part, migrate checkpoint tuần tự, giữ remote job khi tua, retry giới hạn. Prefix append giữ cache; chèn trước prefix dùng loadTrack hiện có (có thể dừng TTS và thay translation key theo context index). Decode toàn file vẫn giới hạn 600s. 57 module không đổi. v0.1.63 CI/publish pass. |
| 12/12/2026 | `f10b68332486dc3d275f437de34a27f9b37c4215` | v0.1.65: ASR giữ metadata SERVICE_COOLDOWN, không tiêu retry khi circuit đóng, giảm concurrency sau lỗi và tăng sau 3 thành công, polling chờ cooldown nếu đã có job ID, log model ID và thời gian POST/GET/polling. Chưa có Network Waterfall, chưa kiểm thử API thực. |
| 12/12/2026 | `ef65654817f941d6a9518d037fd637525f1dac4b` | v0.1.66 V3: một model được chọn cho ASR/dịch/TTS; bỏ fallback và inspector/log ASR riêng; thêm performance/telemetry/logs, manifest 60 file; phân loại lỗi, retry hữu hạn và thẻ Thử lại/Đổi model; ASR lưu accepted job, giữ phần thành công, chống tự POST trùng khi chưa rõ kết quả, đoạn đầu ≤6s và concurrency tăng dần; buffer đo giây liên tục, Web Speech chỉ tính văn bản. Đối chiếu source, function ownership, UI; build, syntax, metadata và 182/182 Node tests đạt tại workspace. Baseline public v0.1.65 đã xác minh; v0.1.66 chưa xác minh publish hoặc kiểm thử API/browser thực tế tại lúc cập nhật tài liệu. |
| 13/12/2026 | `3f01c70a77e4624ed11defaf3835868cae260d45` | v0.1.67 kiểm tra controller, cache, engine, source ASR, queue, health, request, dịch, TTS, buffer và UI V3. Giữ cách chia module, registry, scheduler và manifest. Bổ sung hợp đồng đo, bảo vệ job, cache và xuất log tại 3.12–3.13. |
| 13/12/2026 | `832e566a9b61725e2a8f18bcba4870d34747129e` | v0.1.68 thêm asr/dash.js vào manifest 61 file, tải giải mã theo timeline SIDX, VAD cục bộ, tiếp tục GET độc lập và bảo toàn câu Web Speech đang đọc. |
| 13/12/2026 | `1aa8adb1405eeb3095511b32c282708454257919` | v0.1.69 bỏ playback/ducking.js và listener volumechange, manifest 60 file, thay renderVolumes bằng installTtsVolume, bỏ autoTimer trùng lặp, chuyển Caption và đồng bộ, áp dụng nguồn ngay khi chọn. |
