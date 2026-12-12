# Kiến trúc mã nguồn — Web Voice-over Translator

## 1. Phạm vi và trạng thái

Đây là tài liệu kiến trúc chính của repository: dùng để xác định folder, file, hàm, chủ sở hữu trạng thái và hợp đồng giữa các phần trước khi sửa mã. Quy định duy trì bắt buộc nằm trong [AGENTS.md](../AGENTS.md).

- Ngày đối chiếu: **12/12/2026** (Asia/Saigon).
- Nguồn đã kiểm kê: v0.1.49, dựa trên `5d3bd952434c115e0ce85ece7814360775b709d0` (v0.1.48); cập nhật cùng refactor UI.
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

Danh mục này đối chiếu mã nguồn v0.1.49. Các đường dẫn và tên hàm dưới đây là **đang tồn tại**; cấu trúc đích được mô tả riêng ở phần sau.

“Dùng chung” nghĩa là nằm trong phạm vi IIFE của bundle, không phải `export` của ES modules. “Nội bộ” là hàm nằm trong closure/hàm cha. Danh mục gồm khai báo `function`, arrow function có tên và phương thức của facade; không liệt kê từng callback ẩn danh như `onclick`, `onload`, `map` hoặc `then`.

### 3.1. Build và thứ tự nạp thực tế

`scripts/build.mjs` ghép **53 đầu vào** theo đúng thứ tự dưới đây, phân cách bằng newline, kiểm tra cú pháp với `node:vm.Script`, rồi ghi `dist/web-voiceover-translator-preview.user.js`.

| Thứ tự | File đầu vào |
|---|---|
| 1 | `src/metadata.js` |
| 2 | `src/core/bootstrap.js` |
| 3 | `src/subtitles/language.js` |
| 4 | `src/media/adapters/bilibili.js` |
| 5 | `src/media/adapters/generic.js` |
| 6 | `src/media/adapters/index.js` |
| 7 | `src/core/state.js` |
| 8 | `src/ui/keyboard.js` |
| 9 | `src/services/presets.js` |
| 10 | `src/services/config.js` |
| 11 | `src/services/registry.js` |
| 12 | `src/services/request.js` |
| 13 | `src/services/health.js` |
| 14 | `src/services/queue.js` |
| 15 | `src/services/transport/http.js` |
| 16 | `src/tts/catalog.js` |
| 17 | `src/subtitles/parser.js` |
| 18 | `src/translation/engine.js` |
| 19 | `src/tts/decoder.js` |
| 20 | `src/tts/request.js` |
| 21 | `src/translation/config.js` |
| 22 | `src/translation/custom.js` |
| 23 | `src/core/buffer.js` |
| 24 | `src/translation/provider.js` |
| 25 | `src/translation/text.js` |
| 26 | `src/translation/prefetch.js` |
| 27 | `src/tts/voices.js` |
| 28 | `src/tts/engine.js` |
| 29 | `src/services/transport/websocket.js` |
| 30 | `src/ui/voices.js` |
| 31 | `src/playback/timeline.js` |
| 32 | `src/playback/speed.js` |
| 33 | `src/playback/ducking.js` |
| 34 | `src/playback/sync.js` |
| 35 | `src/ui/playback-controls.js` |
| 36 | `src/tts/cache.js` |
| 37 | `src/tts/player.js` |
| 38 | `src/ui/diagnostics.js` |
| 39 | `src/subtitles/cues.js` |
| 40 | `src/core/session.js` |
| 41 | `src/subtitles/external.js` |
| 42 | `src/subtitles/tracks.js` |
| 43 | `src/subtitles/discovery.js` |
| 44 | `src/ui/captions.js` |
| 45 | `src/core/background.js` |
| 46 | `src/core/scheduler.js` |
| 47 | `src/ui/service-manager.js` |
| 48 | `src/ui/navigation.js` |
| 49 | `src/ui/buffer.js` |
| 50 | `src/media/video.js` |
| 51 | `src/ui/panel.js` |
| 52 | `src/ui/controls.js` |
| 53 | `src/ui/interface.js` |

`src/core/bootstrap.js` mở IIFE; cuối `src/ui/interface.js` gọi/đăng ký `init()` và đóng IIFE. Vì vậy chưa thể coi từng file là một module JavaScript độc lập. Các tên dùng chung phải duy nhất; các tên như `status`, `make`, `finish`, `refresh` được lặp lại chỉ khi thuộc closure riêng.

### 3.2. Metadata, bootstrap và trạng thái

| File | Trách nhiệm hiện tại | Hàm và dữ liệu cần biết |
|---|---|---|
| `src/metadata.js` | Metadata userscript, match, grant, dependency, phiên bản. | Không có hàm. |
| `src/core/bootstrap.js` | Mở IIFE, hằng số phiên bản/page window. | `VERSION`, `pageWindow`. |
| `src/subtitles/language.js` | Registry ngôn ngữ, chuẩn hóa, suy luận và chính sách dịch. | `languageName`, `normalizeLanguage`, `languageFromLabel`, `inferSubtitleLanguage`, `targetLanguage`, `sourceLanguage`, `sameLanguage`, `translationNeeded`, `translationIdleLabel`, `allowStv`. |
| `src/core/state.js` | Khai báo trạng thái dùng chung cho DOM, video, session, phụ đề và lời đọc. | Không có hàm. Khai báo `root`, `$`, `segments`, `tracks`, `voices`, `video`, `overlay`, `generation`, `enabled`, `last`, `utterance`, `route`, `busy`, `verified`, `mediaInfo`, `autoTimer`, `synth`, `sentences`, `cursor`, `active`, `hold`, `buffering`, `speedByVoice`. `$` được gán hàm trong `init()` tại `ui/interface.js`. |

### 3.3. Adapter và nhận diện media

| File / phạm vi | Trách nhiệm | Hàm |
|---|---|---|
| `src/media/adapters/bilibili.js` — nhận diện, capture | Nhận diện BV/part và xác minh dữ liệu phụ đề thuộc media hiện tại. | `bilibiliKey`, `extractFromPlayerJson`, `subKey`, `mergeSubs`, `currentBvid`, `matchesIdentity`, `rememberPlayerJson`, `getVideoInfo`, `verifiedApiSubs`. |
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
| `src/services/request.js` | Request, auth/redaction, response path và dữ liệu API. | `serviceKeys`, `serviceSensitiveKey`, `serviceRedact`, `serviceUrl`, `serviceTemplate`, `serviceJson`, `serviceEndpoint`, `serviceProxyUrl`, `serviceLanguage`, `isGemini38Tts`, `isGemini38Tts`, `serviceBuildRequest`, `serviceRequestPreview`, `servicePath`, `serviceParseJson`, `requestServiceData`, `serviceInteractionParts` |
| `src/services/health.js` | Cooldown, credential, probe và cursor xoay key. | `serviceHealthScope`, `serviceHealthEntry`, `serviceHealthView`, `serviceHealthStatus`, `serviceProviderStatus`, `serviceHealthEpoch`, `resetServiceHealth`, `serviceUnavailableError`, `serviceHealthTake`, `serviceHealthOpen`, `serviceHealthFinish` |
| `src/services/queue.js` | Concurrency/RPM/TPM và hủy tác vụ. | `serviceAbortError`, `serviceWithSlot`, `serviceDrain` |
| `src/services/transport/http.js` | HTTP, timeout, lỗi và response cơ bản. | `serviceArrayBuffer`, `serviceResponseText`, `serviceContentType`, `serviceFailure`, `serviceHttp` |
| `src/tts/catalog.js` | Lấy catalog giọng Android qua HTTP. | `androidBridgeVoices` |
| `src/subtitles/parser.js` | Parse và kiểm tra cue từ API hoặc capture VTT/SRT. | `serviceSubtitleCues`, `parseTimedText` (helper `stamp` trong từng parser). |
| `src/translation/engine.js` | Thực thi request dịch và callback; điều phối batch vẫn ở provider.js. | `requestServiceText`, `requestServiceTextCallback` |
| `src/tts/decoder.js` | Base64, nhận diện audio, PCM/WAV; giới hạn dữ liệu audio. | `serviceBase64`, `serviceAudioSignature`, `servicePcmWav`, `serviceAudioBlob` |
| `src/tts/request.js` | Thực thi request HTTP audio, độc lập lựa chọn giọng/DOM. | `requestServiceAudio` |

Helper nội bộ: `saveServiceRecords → routeVersions`; `serviceConfigObject → json`; `serviceConfigDraft → object, fields, stringFields, range, connection`; `serviceConfigShareText → clean, walk`; `serviceRedact → collect, clean, walk`; `serviceHealthFinish → current`; `serviceHttp → finish, abort, expire`; `serviceSubtitleCues → stamp`; `serviceAudioSignature → ascii`; `servicePcmWav → write`. Các handle hủy vẫn giữ nguyên. Các file được ghép IIFE theo manifest, không phải ES modules. `presets.js`, `config.js` đứng trước registry load; khai báo ID/revision và state registry được khởi tạo trước khi đọc/migrate storage. `isGemini38Tts` thuộc request do chỉ nhận diện request đặc thù; không phụ thuộc preset registry trong fixture transport độc lập. `tests/helpers/service-sources.mjs` ghép các nhóm thực tế cho unit tests.

### 3.5. Dịch thuật và prefetch

| File / nhóm | Trách nhiệm | Hàm |
|---|---|---|
| `src/translation/config.js` | Lấy lựa chọn dịch vụ/model và khai báo cache đang dùng. | Arrow function `provider`, `isIndex`, `modelFor`; `translations` và `pending` là `Map`. |
| `src/translation/custom.js` | Facade tương thích sang registry, transport và service editor. | Arrow function `customFor`, `usesChat`; `installCustomProviderEditor`, `requestCustomChat`. |
| `src/translation/provider.js` — cache và điều khiển | Lưu/vô hiệu hóa bản dịch; đọc giới hạn tốc độ đang còn đặt tại đây. | `remember`, `invalidateTranslation`, `minRate`, `maxRate`. |
| Cùng file — chẩn đoán | Bật thu thập, lịch sử request và inspector. | `debugCaptureEnabled`, `setDebugCapture`, `inspect`, `inspectorVisible`, `renderInspector`, `showInspection`, `sample`. |
| Cùng file — parser và context | Phân tích bản dịch batch, context và khóa cache. | `cleanTranslation`, `parseBatch`, `plainContext`, `contextData`, `translationKey`, `translatedContext`, `applyContext`. |
| Cùng file — route và xử lý dịch | Chọn primary/fallback, sức khỏe, prompt và thực thi batch. | `routeProviders`, `translationHealth`, `translationProviderStatus`, `retryTranslationProviders`, `activeTranslationPrompt`, `requestProvider`, `providerBatch`, `translate`. |
| `src/translation/text.js` | Facade văn bản dùng chung, không gọi mạng hoặc ghi cache. | `getSpeechText`, `getTranslatedText`. |
| `src/translation/prefetch.js` | Xác định vị trí cue và nạp trước bản dịch trong cửa sổ buffer. | `cueStart`, `prefetch`. |

Helper nội bộ của `provider.js`: `inspect → bound`; `showInspection → add`; `parseBatch → put, accept, flush`; `providerBatch → validate`; `translate → eligible, valid, release, run`. `requestProvider` trả handle có `abort`; job của `translate` cũng có hook `abort`.

### 3.6. Buffer, cue, session và runtime

| File / nhóm | Trách nhiệm | Hàm |
|---|---|---|
| `src/core/buffer.js` | Cấu hình, cửa sổ buffer dùng chung và giới hạn RAM audio. | `normalizeBuffer`, `refillThreshold` (arrow), `bufferWindow`, `sharedEnd`, `cacheLimit` (arrow). |
| `src/subtitles/cues.js` | Bỏ cue nhạc, gộp cue đọc, dựng lại lời đọc và định vị cursor. | `isMusicCue`, `buildSentences`, `rebuildSpeech`, `reposition`, `units`. |
| `src/core/session.js` — session/trạng thái | Trạng thái UI, dừng/reset và bật tắt thuyết minh. | `status`, `updateStatusByCapture`, `stop`, `reset`, `setTtsEnabled`. State `analysisSequence`, `subtitleLoadToken`, `selectedTrackId`, `loadedTrackRevision` tiếp tục ở session. |
| `src/subtitles/external.js` | Hủy/ngữ cảnh/yêu cầu Subtitle API. | `cancelSubtitleApi`, `subtitleApiContext`, `externalSubtitleTrack`; helper `current`. |
| `src/subtitles/tracks.js` | Ngôn ngữ/ID/revision, chọn và tải track, xác minh timeline. | `trackLanguage`, `trackLabel`, `subtitleTrackKey`, `subtitleTrackRevision`, `preferredSubtitleIndex`, `loadTrack`. |
| `src/subtitles/discovery.js` | Phân tích media và discovery, giữ track khi quét lại. | `analyze` (helper `valid`), `scheduleSubtitleDiscovery`, `refreshSubtitleDiscovery`, `onSubtitleVideoChanged`, `installSubtitleDiscovery`, `pauseSubtitleDiscovery`, `resumeSubtitleDiscovery`. |
| `src/ui/captions.js` | Lựa chọn nguồn, style caption và ẩn/khôi phục caption gốc. | `refreshSubtitleApiOptions`, `refreshTrackUI`, `applyOverlayStyle`, `nativeCaptionScope`, `restoreNativeCaptions`, `suspendCaptionPresentation`, `syncNativeCaptions`. |
| `src/core/session.js` — metrics, đánh thức runtime | Số liệu và yêu cầu chạy chu kỳ tiếp. | `renderMetrics`, `bufferCapacity` (arrow), `wake`. |
| `src/core/background.js` | Một watchdog, lifecycle tab/media và giới hạn công việc UI nền. | `uiVisible`, `uiPageVisible`, `runtimeDelay`, `scheduleRuntime`, `runtimeGeometryChanged`, `observeRuntimeVideo`, `runRuntimeCycle`, `suspendRuntime`, `resumeRuntime`, `runtimeMediaSeeked`, `runtimeVisibilityChanged`, `installBackgroundRuntime`. |
| `src/core/scheduler.js` | Chu kỳ caption/dịch/TTS, chọn đường phát và sự kiện video. | `tick`; gọi `playSystemSpeech` từ player. Đối tượng `events` nối các sự kiện video với runtime/playback. |

Helper `loadVoices → matches` đã chuyển cùng UI giọng. `tests/helpers/subtitle-sources.mjs` ghép source thật cho fixture session/adapter.

Các khóa của `scheduler.js/events`: `volumechange` (tham chiếu `onVideoVolumeChange`), `ratechange` (tham chiếu `onVideoRateChange`), `timeupdate`, `durationchange`, `loadedmetadata`, `play`, `pause`, `playing`, `waiting`, `seeking`, `seeked`, `ended`. Đây là bảng đăng ký sự kiện, không phải các hàm global độc lập.

### 3.7. Đồng bộ phát và ducking

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/playback/timeline.js` | Timeline, seek, cửa sổ cue. | `syncOffsetSeconds`, `syncEnsureTimeline`, `syncObserveTimeline`, `syncStartSeek`, `syncRepositionCursor`, `syncEndSeek`, `syncCueIndex`, `syncCueWindow`. |
| `src/playback/speed.js` | Tốc độ nền và ghi/khôi phục rate. | `preferredSpeechRate`, `videoFloor`, `baseVideoRate`, `syncWriteVideoRate`, `applyAdaptiveVideoRate`, `adaptVideo`, `restoreVideoRate`, `saveVideoRate`, `onUserVideoRate`, `onVideoRateChange`. |
| `src/playback/sync.js` | Chính sách adaptive sync, vòng đời lời đọc, recovery và khởi tạo cấu hình rate/volume sau khi các state owner đã nạp. | `syncControl`, `syncCachedDuration`, `syncPlan`, `syncBeginSpeech`, `syncPauseSpeech`, `syncResumeSpeech`, `syncRemainingSpeech`, `syncUpdateActive`, `syncFinishSpeech`, `syncIdle`, `syncAwaitCue`, `syncClearRecovery`, `resetSyncPlayback`, `onSyncSettingsChange`. |
| `src/playback/ducking.js` | Âm lượng nền, fade và timer. | `duckConfig`, `syncWriteVideoVolume`, `duckCancelTimers`, `duckFadeTo`, `beginSpeechDucking`, `finishSpeechDucking`, `restoreDucking`, `refreshDucking`, `setVideoBaselineVolume`, `onVideoVolumeChange`. Helper `step` nằm trong `duckFadeTo`. |
| `src/ui/playback-controls.js` | Render điều khiển playback. | `renderVolumes`, `formatVideoTime`, `renderVideoControls`. |

Các file vẫn dùng chung IIFE; `reposition` còn ở cues.js, `releaseHold` còn ở tts/player.js. Không thay đổi thuật toán hoặc timer.

### 3.8. TTS, audio cache và nghe thử

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/tts/engine.js` | Chọn provider và route tạo audio. | `ttsEffectiveProvider`, `ttsProvider`, `ttsPrimary`, `ttsFallback`, `ttsIsAudio`, `currentTts`, `ttsProviderAudio`, `ttsEndpoint`, `ttsTemplate`, `customTtsAudio`. |
| `src/tts/voices.js` | Preference, giọng, catalog Edge và ngôn ngữ đọc. | `ttsPreferenceKey`, `ttsPreference`, `setTtsPreference`, `ttsLanguageMatch`, `ttsVoiceId`, `speechLocale`, `ttsSystemVoice`, `voiceLanguage`, `voiceBase`, `ttsVoiceLabel`. State `ttsPreferences`, `speechWorkingVoices`, `edgeVoiceCatalog`. |
| `src/tts/cache.js` | Cache, tạo trước audio, quản lý RAM, hủy và Edge cooldown. | `edgeEnabled`, `audioKey`, `cancelAudioJobs`, `cachedAudioForCue`, `requestAudio`, `audioPrefetch`. |
| `src/tts/player.js` | Quyền phát audio/Web Speech, preview hệ thống và cleanup. | `clearAudioPlayer`, `playCached`, `playSystemSpeech`, `systemSpeechAvailable`, `stopSystemVoicePreview`, `prepareTtsPreview`, `stopVoicePreviews`, `startSystemVoicePreview`, `releaseHold`. State `audioPlayer`, `audioUrl` và preview ownership. |
| `src/services/transport/websocket.js` | Thực thi EdgeTTS qua thư viện hiện có. | `executeEdgeTts`. |
| `src/ui/voices.js` | Dựng danh sách giọng, cấu hình và preview audio của editor. | `refreshEdgeVoices`, `refreshTtsVoiceUI`, `ttsTestText`, `previewStatus`, `speechEngineLabel`, `loadVoices`, `installCustomTtsEditor`. |
| `src/ui/diagnostics.js` | Trạng thái đồng bộ hiển thị. | `updateSync`; state `lastSyncRate`. |

`requestServiceAudio` và `androidBridgeVoices` nằm riêng trong request/catalog (mục 3.4) để fixture transport không cần khởi tạo DOM hay thay mock ngôn ngữ. Helper trong player: `startSystemVoicePreview → add, describe, attempt` (trong attempt có `finish, fail`); `playCached → finish`; `playSystemSpeech → finish`. Helper UI: `loadVoices → matches`; `installCustomTtsEditor → make, stopTest, options, persist, routingChanged, previewModel, catalogKey, loadCatalog, updateSettings, applyPreference`. Các callback audio preview editor còn giữ closure, không tạo player thuyết minh thứ hai. `stop` và `speechDeadline` vẫn ở session, `ttsCueFallbacks` ở scheduler. Không thay đổi giới hạn RAM, cue deadline hay fallback.

### 3.9. Giao diện

| File / phạm vi | Trách nhiệm | Hàm / facade |
|---|---|---|
| `src/ui/keyboard.js` | Chặn phím nhập liệu của settings lọt xuống player. | `settingsKeyboardTarget`, `isolateSettingsKeyboard`; `editable` là helper arrow trong `settingsKeyboardTarget`. |
| `src/ui/service-manager.js` — dùng chung | Cập nhật lựa chọn dịch vụ dịch và cài editor dùng chung. | `refreshTranslationServiceOptions`, `installServiceManager`. |
| Cùng file — nội bộ `installServiceManager` | Dựng form, CRUD config, kiểm tra request và áp dụng thay đổi. | `make`, `label`, `currentService`, `readKeys`, `draft`, `notifyForms`, `stopTests`, `closeForms`, `keyVisibility`, `openService`, `render`, `dirtyDraft`, `testRoutes`, `readTestConfig`, `testDraft`, `applyChanges`. |
| Cùng file — facade trên `wrap` | Nối editor với navigation/layout. | `stopTests` (tham chiếu helper), `closeActiveForm`, `getFormControls`, `viewTitle`, `resetView`. |
| `src/ui/navigation.js` — dùng chung | Navigation và menu. | `installControlLayout`. |
| `src/ui/buffer.js` — dùng chung | Snapshot và preview cache. | `stopBufferPreview`, `cacheCueState`, `bufferSnapshot`, `bufferReadyLabel`, `installBufferPreview`. |
| `navigation.js` — nội bộ `installControlLayout` | Dựng trang, điều khiển menu/choice, bố trí, cuộn và trạng thái. | `pane`, `label`, `make`, `svg`, `content`, `advanced`, `detachDetails`, `speedSlider`, `row`, `ttsMenuVoiceLabel`, `status`, `menuViewport`, `place`, `syncFormActions`, `notifyView`, `rememberScroll`, `searchText`, `drawChoices`, `show`, `showChoice`, `close`, `open`, `refresh`, `navigateBack`. |
| Cùng file — facade layout trả về | Điều khiển menu từ runtime. | `open`, `close`, `refresh` (tham chiếu helper); `busy`, `currentPage` là phương thức arrow trên object trả về. |
| `buffer.js` — nội bộ `installBufferPreview` | Thanh nhiều màu, chọn phạm vi/thời điểm preview, danh sách cue và phát cache. | `write`, `fmt`, `bar`, `stopPreview`, `playPreview`, `updateBar`, `selectTime`, `bounds`, `renderPosition`, `drawTimeline`, `drawPreview`, `signature`. `finish` nằm trong `playPreview`. Facade trả về có `openPreview`, `refresh`. |
| `src/media/video.js` | Bind video, event attachment và dựng caption overlay. | `bind`. |
| `src/ui/interface.js` — dùng chung | Đợi video và khởi tạo ứng dụng. | `waitForInitialVideo`, `init`. |
| Cùng file — nội bộ `waitForInitialVideo` | Quan sát/chờ video đầu tiên và dọn listener/timer. | `cleanup`, `probe`, `queue`, `onVisible` (arrow function có tên). |
| `src/ui/panel.js` — dùng chung | Khung Shadow DOM và controller vị trí. | `createOverlayHost` (gán `# Kiến trúc mã nguồn — Web Voice-over Translator

## 1. Phạm vi và trạng thái

Đây là tài liệu kiến trúc chính của repository: dùng để xác định folder, file, hàm, chủ sở hữu trạng thái và hợp đồng giữa các phần trước khi sửa mã. Quy định duy trì bắt buộc nằm trong [AGENTS.md](../AGENTS.md).

- Ngày đối chiếu: **12/12/2026** (Asia/Saigon).
- Nguồn đã kiểm kê: v0.1.49, dựa trên `5d3bd952434c115e0ce85ece7814360775b709d0` (v0.1.48); cập nhật cùng refactor UI.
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

Danh mục này đối chiếu mã nguồn v0.1.49. Các đường dẫn và tên hàm dưới đây là **đang tồn tại**; cấu trúc đích được mô tả riêng ở phần sau.

“Dùng chung” nghĩa là nằm trong phạm vi IIFE của bundle, không phải `export` của ES modules. “Nội bộ” là hàm nằm trong closure/hàm cha. Danh mục gồm khai báo `function`, arrow function có tên và phương thức của facade; không liệt kê từng callback ẩn danh như `onclick`, `onload`, `map` hoặc `then`.

### 3.1. Build và thứ tự nạp thực tế

`scripts/build.mjs` ghép **53 đầu vào** theo đúng thứ tự dưới đây, phân cách bằng newline, kiểm tra cú pháp với `node:vm.Script`, rồi ghi `dist/web-voiceover-translator-preview.user.js`.

| Thứ tự | File đầu vào |
|---|---|
| 1 | `src/metadata.js` |
| 2 | `src/core/bootstrap.js` |
| 3 | `src/subtitles/language.js` |
| 4 | `src/media/adapters/bilibili.js` |
| 5 | `src/media/adapters/generic.js` |
| 6 | `src/media/adapters/index.js` |
| 7 | `src/core/state.js` |
| 8 | `src/ui/keyboard.js` |
| 9 | `src/services/presets.js` |
| 10 | `src/services/config.js` |
| 11 | `src/services/registry.js` |
| 12 | `src/services/request.js` |
| 13 | `src/services/health.js` |
| 14 | `src/services/queue.js` |
| 15 | `src/services/transport/http.js` |
| 16 | `src/tts/catalog.js` |
| 17 | `src/subtitles/parser.js` |
| 18 | `src/translation/engine.js` |
| 19 | `src/tts/decoder.js` |
| 20 | `src/tts/request.js` |
| 21 | `src/translation/config.js` |
| 22 | `src/translation/custom.js` |
| 23 | `src/core/buffer.js` |
| 24 | `src/translation/provider.js` |
| 25 | `src/translation/text.js` |
| 26 | `src/translation/prefetch.js` |
| 27 | `src/tts/voices.js` |
| 28 | `src/tts/engine.js` |
| 29 | `src/services/transport/websocket.js` |
| 30 | `src/ui/voices.js` |
| 31 | `src/playback/timeline.js` |
| 32 | `src/playback/speed.js` |
| 33 | `src/playback/ducking.js` |
| 34 | `src/playback/sync.js` |
| 35 | `src/ui/playback-controls.js` |
| 36 | `src/tts/cache.js` |
| 37 | `src/tts/player.js` |
| 38 | `src/ui/diagnostics.js` |
| 39 | `src/subtitles/cues.js` |
| 40 | `src/core/session.js` |
| 41 | `src/subtitles/external.js` |
| 42 | `src/subtitles/tracks.js` |
| 43 | `src/subtitles/discovery.js` |
| 44 | `src/ui/captions.js` |
| 45 | `src/core/background.js` |
| 46 | `src/core/scheduler.js` |
| 47 | `src/ui/service-manager.js` |
| 48 | `src/ui/navigation.js` |
| 49 | `src/ui/buffer.js` |
| 50 | `src/media/video.js` |
| 51 | `src/ui/panel.js` |
| 52 | `src/ui/controls.js` |
| 53 | `src/ui/interface.js` |

`src/core/bootstrap.js` mở IIFE; cuối `src/ui/interface.js` gọi/đăng ký `init()` và đóng IIFE. Vì vậy chưa thể coi từng file là một module JavaScript độc lập. Các tên dùng chung phải duy nhất; các tên như `status`, `make`, `finish`, `refresh` được lặp lại chỉ khi thuộc closure riêng.

### 3.2. Metadata, bootstrap và trạng thái

| File | Trách nhiệm hiện tại | Hàm và dữ liệu cần biết |
|---|---|---|
| `src/metadata.js` | Metadata userscript, match, grant, dependency, phiên bản. | Không có hàm. |
| `src/core/bootstrap.js` | Mở IIFE, hằng số phiên bản/page window. | `VERSION`, `pageWindow`. |
| `src/subtitles/language.js` | Registry ngôn ngữ, chuẩn hóa, suy luận và chính sách dịch. | `languageName`, `normalizeLanguage`, `languageFromLabel`, `inferSubtitleLanguage`, `targetLanguage`, `sourceLanguage`, `sameLanguage`, `translationNeeded`, `translationIdleLabel`, `allowStv`. |
| `src/core/state.js` | Khai báo trạng thái dùng chung cho DOM, video, session, phụ đề và lời đọc. | Không có hàm. Khai báo `root`, `$`, `segments`, `tracks`, `voices`, `video`, `overlay`, `generation`, `enabled`, `last`, `utterance`, `route`, `busy`, `verified`, `mediaInfo`, `autoTimer`, `synth`, `sentences`, `cursor`, `active`, `hold`, `buffering`, `speedByVoice`. `$` được gán hàm trong `init()` tại `ui/interface.js`. |

### 3.3. Adapter và nhận diện media

| File / phạm vi | Trách nhiệm | Hàm |
|---|---|---|
| `src/media/adapters/bilibili.js` — nhận diện, capture | Nhận diện BV/part và xác minh dữ liệu phụ đề thuộc media hiện tại. | `bilibiliKey`, `extractFromPlayerJson`, `subKey`, `mergeSubs`, `currentBvid`, `matchesIdentity`, `rememberPlayerJson`, `getVideoInfo`, `verifiedApiSubs`. |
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
| `src/services/request.js` | Request, auth/redaction, response path và dữ liệu API. | `serviceKeys`, `serviceSensitiveKey`, `serviceRedact`, `serviceUrl`, `serviceTemplate`, `serviceJson`, `serviceEndpoint`, `serviceProxyUrl`, `serviceLanguage`, `isGemini38Tts`, `isGemini38Tts`, `serviceBuildRequest`, `serviceRequestPreview`, `servicePath`, `serviceParseJson`, `requestServiceData`, `serviceInteractionParts` |
| `src/services/health.js` | Cooldown, credential, probe và cursor xoay key. | `serviceHealthScope`, `serviceHealthEntry`, `serviceHealthView`, `serviceHealthStatus`, `serviceProviderStatus`, `serviceHealthEpoch`, `resetServiceHealth`, `serviceUnavailableError`, `serviceHealthTake`, `serviceHealthOpen`, `serviceHealthFinish` |
| `src/services/queue.js` | Concurrency/RPM/TPM và hủy tác vụ. | `serviceAbortError`, `serviceWithSlot`, `serviceDrain` |
| `src/services/transport/http.js` | HTTP, timeout, lỗi và response cơ bản. | `serviceArrayBuffer`, `serviceResponseText`, `serviceContentType`, `serviceFailure`, `serviceHttp` |
| `src/tts/catalog.js` | Lấy catalog giọng Android qua HTTP. | `androidBridgeVoices` |
| `src/subtitles/parser.js` | Parse và kiểm tra cue từ API hoặc capture VTT/SRT. | `serviceSubtitleCues`, `parseTimedText` (helper `stamp` trong từng parser). |
| `src/translation/engine.js` | Thực thi request dịch và callback; điều phối batch vẫn ở provider.js. | `requestServiceText`, `requestServiceTextCallback` |
| `src/tts/decoder.js` | Base64, nhận diện audio, PCM/WAV; giới hạn dữ liệu audio. | `serviceBase64`, `serviceAudioSignature`, `servicePcmWav`, `serviceAudioBlob` |
| `src/tts/request.js` | Thực thi request HTTP audio, độc lập lựa chọn giọng/DOM. | `requestServiceAudio` |

Helper nội bộ: `saveServiceRecords → routeVersions`; `serviceConfigObject → json`; `serviceConfigDraft → object, fields, stringFields, range, connection`; `serviceConfigShareText → clean, walk`; `serviceRedact → collect, clean, walk`; `serviceHealthFinish → current`; `serviceHttp → finish, abort, expire`; `serviceSubtitleCues → stamp`; `serviceAudioSignature → ascii`; `servicePcmWav → write`. Các handle hủy vẫn giữ nguyên. Các file được ghép IIFE theo manifest, không phải ES modules. `presets.js`, `config.js` đứng trước registry load; khai báo ID/revision và state registry được khởi tạo trước khi đọc/migrate storage. `isGemini38Tts` thuộc request do chỉ nhận diện request đặc thù; không phụ thuộc preset registry trong fixture transport độc lập. `tests/helpers/service-sources.mjs` ghép các nhóm thực tế cho unit tests.

### 3.5. Dịch thuật và prefetch

| File / nhóm | Trách nhiệm | Hàm |
|---|---|---|
| `src/translation/config.js` | Lấy lựa chọn dịch vụ/model và khai báo cache đang dùng. | Arrow function `provider`, `isIndex`, `modelFor`; `translations` và `pending` là `Map`. |
| `src/translation/custom.js` | Facade tương thích sang registry, transport và service editor. | Arrow function `customFor`, `usesChat`; `installCustomProviderEditor`, `requestCustomChat`. |
| `src/translation/provider.js` — cache và điều khiển | Lưu/vô hiệu hóa bản dịch; đọc giới hạn tốc độ đang còn đặt tại đây. | `remember`, `invalidateTranslation`, `minRate`, `maxRate`. |
| Cùng file — chẩn đoán | Bật thu thập, lịch sử request và inspector. | `debugCaptureEnabled`, `setDebugCapture`, `inspect`, `inspectorVisible`, `renderInspector`, `showInspection`, `sample`. |
| Cùng file — parser và context | Phân tích bản dịch batch, context và khóa cache. | `cleanTranslation`, `parseBatch`, `plainContext`, `contextData`, `translationKey`, `translatedContext`, `applyContext`. |
| Cùng file — route và xử lý dịch | Chọn primary/fallback, sức khỏe, prompt và thực thi batch. | `routeProviders`, `translationHealth`, `translationProviderStatus`, `retryTranslationProviders`, `activeTranslationPrompt`, `requestProvider`, `providerBatch`, `translate`. |
| `src/translation/text.js` | Facade văn bản dùng chung, không gọi mạng hoặc ghi cache. | `getSpeechText`, `getTranslatedText`. |
| `src/translation/prefetch.js` | Xác định vị trí cue và nạp trước bản dịch trong cửa sổ buffer. | `cueStart`, `prefetch`. |

Helper nội bộ của `provider.js`: `inspect → bound`; `showInspection → add`; `parseBatch → put, accept, flush`; `providerBatch → validate`; `translate → eligible, valid, release, run`. `requestProvider` trả handle có `abort`; job của `translate` cũng có hook `abort`.

### 3.6. Buffer, cue, session và runtime

| File / nhóm | Trách nhiệm | Hàm |
|---|---|---|
| `src/core/buffer.js` | Cấu hình, cửa sổ buffer dùng chung và giới hạn RAM audio. | `normalizeBuffer`, `refillThreshold` (arrow), `bufferWindow`, `sharedEnd`, `cacheLimit` (arrow). |
| `src/subtitles/cues.js` | Bỏ cue nhạc, gộp cue đọc, dựng lại lời đọc và định vị cursor. | `isMusicCue`, `buildSentences`, `rebuildSpeech`, `reposition`, `units`. |
| `src/core/session.js` — session/trạng thái | Trạng thái UI, dừng/reset và bật tắt thuyết minh. | `status`, `updateStatusByCapture`, `stop`, `reset`, `setTtsEnabled`. State `analysisSequence`, `subtitleLoadToken`, `selectedTrackId`, `loadedTrackRevision` tiếp tục ở session. |
| `src/subtitles/external.js` | Hủy/ngữ cảnh/yêu cầu Subtitle API. | `cancelSubtitleApi`, `subtitleApiContext`, `externalSubtitleTrack`; helper `current`. |
| `src/subtitles/tracks.js` | Ngôn ngữ/ID/revision, chọn và tải track, xác minh timeline. | `trackLanguage`, `trackLabel`, `subtitleTrackKey`, `subtitleTrackRevision`, `preferredSubtitleIndex`, `loadTrack`. |
| `src/subtitles/discovery.js` | Phân tích media và discovery, giữ track khi quét lại. | `analyze` (helper `valid`), `scheduleSubtitleDiscovery`, `refreshSubtitleDiscovery`, `onSubtitleVideoChanged`, `installSubtitleDiscovery`, `pauseSubtitleDiscovery`, `resumeSubtitleDiscovery`. |
| `src/ui/captions.js` | Lựa chọn nguồn, style caption và ẩn/khôi phục caption gốc. | `refreshSubtitleApiOptions`, `refreshTrackUI`, `applyOverlayStyle`, `nativeCaptionScope`, `restoreNativeCaptions`, `suspendCaptionPresentation`, `syncNativeCaptions`. |
| `src/core/session.js` — metrics, đánh thức runtime | Số liệu và yêu cầu chạy chu kỳ tiếp. | `renderMetrics`, `bufferCapacity` (arrow), `wake`. |
| `src/core/background.js` | Một watchdog, lifecycle tab/media và giới hạn công việc UI nền. | `uiVisible`, `uiPageVisible`, `runtimeDelay`, `scheduleRuntime`, `runtimeGeometryChanged`, `observeRuntimeVideo`, `runRuntimeCycle`, `suspendRuntime`, `resumeRuntime`, `runtimeMediaSeeked`, `runtimeVisibilityChanged`, `installBackgroundRuntime`. |
| `src/core/scheduler.js` | Chu kỳ caption/dịch/TTS, chọn đường phát và sự kiện video. | `tick`; gọi `playSystemSpeech` từ player. Đối tượng `events` nối các sự kiện video với runtime/playback. |

Helper `loadVoices → matches` đã chuyển cùng UI giọng. `tests/helpers/subtitle-sources.mjs` ghép source thật cho fixture session/adapter.

Các khóa của `scheduler.js/events`: `volumechange` (tham chiếu `onVideoVolumeChange`), `ratechange` (tham chiếu `onVideoRateChange`), `timeupdate`, `durationchange`, `loadedmetadata`, `play`, `pause`, `playing`, `waiting`, `seeking`, `seeked`, `ended`. Đây là bảng đăng ký sự kiện, không phải các hàm global độc lập.

### 3.7. Đồng bộ phát và ducking

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/playback/timeline.js` | Timeline, seek, cửa sổ cue. | `syncOffsetSeconds`, `syncEnsureTimeline`, `syncObserveTimeline`, `syncStartSeek`, `syncRepositionCursor`, `syncEndSeek`, `syncCueIndex`, `syncCueWindow`. |
| `src/playback/speed.js` | Tốc độ nền và ghi/khôi phục rate. | `preferredSpeechRate`, `videoFloor`, `baseVideoRate`, `syncWriteVideoRate`, `applyAdaptiveVideoRate`, `adaptVideo`, `restoreVideoRate`, `saveVideoRate`, `onUserVideoRate`, `onVideoRateChange`. |
| `src/playback/sync.js` | Chính sách adaptive sync, vòng đời lời đọc, recovery và khởi tạo cấu hình rate/volume sau khi các state owner đã nạp. | `syncControl`, `syncCachedDuration`, `syncPlan`, `syncBeginSpeech`, `syncPauseSpeech`, `syncResumeSpeech`, `syncRemainingSpeech`, `syncUpdateActive`, `syncFinishSpeech`, `syncIdle`, `syncAwaitCue`, `syncClearRecovery`, `resetSyncPlayback`, `onSyncSettingsChange`. |
| `src/playback/ducking.js` | Âm lượng nền, fade và timer. | `duckConfig`, `syncWriteVideoVolume`, `duckCancelTimers`, `duckFadeTo`, `beginSpeechDucking`, `finishSpeechDucking`, `restoreDucking`, `refreshDucking`, `setVideoBaselineVolume`, `onVideoVolumeChange`. Helper `step` nằm trong `duckFadeTo`. |
| `src/ui/playback-controls.js` | Render điều khiển playback. | `renderVolumes`, `formatVideoTime`, `renderVideoControls`. |

Các file vẫn dùng chung IIFE; `reposition` còn ở cues.js, `releaseHold` còn ở tts/player.js. Không thay đổi thuật toán hoặc timer.

### 3.8. TTS, audio cache và nghe thử

| File | Trách nhiệm | Hàm dùng chung |
|---|---|---|
| `src/tts/engine.js` | Chọn provider và route tạo audio. | `ttsEffectiveProvider`, `ttsProvider`, `ttsPrimary`, `ttsFallback`, `ttsIsAudio`, `currentTts`, `ttsProviderAudio`, `ttsEndpoint`, `ttsTemplate`, `customTtsAudio`. |
| `src/tts/voices.js` | Preference, giọng, catalog Edge và ngôn ngữ đọc. | `ttsPreferenceKey`, `ttsPreference`, `setTtsPreference`, `ttsLanguageMatch`, `ttsVoiceId`, `speechLocale`, `ttsSystemVoice`, `voiceLanguage`, `voiceBase`, `ttsVoiceLabel`. State `ttsPreferences`, `speechWorkingVoices`, `edgeVoiceCatalog`. |
| `src/tts/cache.js` | Cache, tạo trước audio, quản lý RAM, hủy và Edge cooldown. | `edgeEnabled`, `audioKey`, `cancelAudioJobs`, `cachedAudioForCue`, `requestAudio`, `audioPrefetch`. |
| `src/tts/player.js` | Quyền phát audio/Web Speech, preview hệ thống và cleanup. | `clearAudioPlayer`, `playCached`, `playSystemSpeech`, `systemSpeechAvailable`, `stopSystemVoicePreview`, `prepareTtsPreview`, `stopVoicePreviews`, `startSystemVoicePreview`, `releaseHold`. State `audioPlayer`, `audioUrl` và preview ownership. |
| `src/services/transport/websocket.js` | Thực thi EdgeTTS qua thư viện hiện có. | `executeEdgeTts`. |
| `src/ui/voices.js` | Dựng danh sách giọng, cấu hình và preview audio của editor. | `refreshEdgeVoices`, `refreshTtsVoiceUI`, `ttsTestText`, `previewStatus`, `speechEngineLabel`, `loadVoices`, `installCustomTtsEditor`. |
| `src/ui/diagnostics.js` | Trạng thái đồng bộ hiển thị. | `updateSync`; state `lastSyncRate`. |

`requestServiceAudio` và `androidBridgeVoices` nằm riêng trong request/catalog (mục 3.4) để fixture transport không cần khởi tạo DOM hay thay mock ngôn ngữ. Helper trong player: `startSystemVoicePreview → add, describe, attempt` (trong attempt có `finish, fail`); `playCached → finish`; `playSystemSpeech → finish`. Helper UI: `loadVoices → matches`; `installCustomTtsEditor → make, stopTest, options, persist, routingChanged, previewModel, catalogKey, loadCatalog, updateSettings, applyPreference`. Các callback audio preview editor còn giữ closure, không tạo player thuyết minh thứ hai. `stop` và `speechDeadline` vẫn ở session, `ttsCueFallbacks` ở scheduler. Không thay đổi giới hạn RAM, cue deadline hay fallback.

### 3.9. Giao diện

| File / phạm vi | Trách nhiệm | Hàm / facade |
|---|---|---|
| `src/ui/keyboard.js` | Chặn phím nhập liệu của settings lọt xuống player. | `settingsKeyboardTarget`, `isolateSettingsKeyboard`; `editable` là helper arrow trong `settingsKeyboardTarget`. |
| `src/ui/service-manager.js` — dùng chung | Cập nhật lựa chọn dịch vụ dịch và cài editor dùng chung. | `refreshTranslationServiceOptions`, `installServiceManager`. |
| Cùng file — nội bộ `installServiceManager` | Dựng form, CRUD config, kiểm tra request và áp dụng thay đổi. | `make`, `label`, `currentService`, `readKeys`, `draft`, `notifyForms`, `stopTests`, `closeForms`, `keyVisibility`, `openService`, `render`, `dirtyDraft`, `testRoutes`, `readTestConfig`, `testDraft`, `applyChanges`. |
| Cùng file — facade trên `wrap` | Nối editor với navigation/layout. | `stopTests` (tham chiếu helper), `closeActiveForm`, `getFormControls`, `viewTitle`, `resetView`. |
| `src/ui/navigation.js` — dùng chung | Navigation và menu. | `installControlLayout`. |
| `src/ui/buffer.js` — dùng chung | Snapshot và preview cache. | `stopBufferPreview`, `cacheCueState`, `bufferSnapshot`, `bufferReadyLabel`, `installBufferPreview`. |
| `navigation.js` — nội bộ `installControlLayout` | Dựng trang, điều khiển menu/choice, bố trí, cuộn và trạng thái. | `pane`, `label`, `make`, `svg`, `content`, `advanced`, `detachDetails`, `speedSlider`, `row`, `ttsMenuVoiceLabel`, `status`, `menuViewport`, `place`, `syncFormActions`, `notifyView`, `rememberScroll`, `searchText`, `drawChoices`, `show`, `showChoice`, `close`, `open`, `refresh`, `navigateBack`. |
| Cùng file — facade layout trả về | Điều khiển menu từ runtime. | `open`, `close`, `refresh` (tham chiếu helper); `busy`, `currentPage` là phương thức arrow trên object trả về. |
| `buffer.js` — nội bộ `installBufferPreview` | Thanh nhiều màu, chọn phạm vi/thời điểm preview, danh sách cue và phát cache. | `write`, `fmt`, `bar`, `stopPreview`, `playPreview`, `updateBar`, `selectTime`, `bounds`, `renderPosition`, `drawTimeline`, `drawPreview`, `signature`. `finish` nằm trong `playPreview`. Facade trả về có `openPreview`, `refresh`. |
| `src/media/video.js` | Bind video, event attachment và dựng caption overlay. | `bind`. |
| `src/ui/interface.js` — dùng chung | Đợi video và khởi tạo ứng dụng. | `waitForInitialVideo`, `init`. |
| Cùng file — nội bộ `waitForInitialVideo` | Quan sát/chờ video đầu tiên và dọn listener/timer. | `cleanup`, `probe`, `queue`, `onVisible` (arrow function có tên). |
), `installPanelMarkup`, `createPanelController`. |
| `panel.js` — nội bộ controller | Kéo, viewport, mount, listener. | `touchDevice`, `panelViewport`, `limits`, `placePanel`, `rememberPosition`, `followVideo`, `beginDrag`, `moveDrag`, `finishDrag`, `activity`, `mountOverlayUI`, `connectLayout`. Facade: `viewport`, `mount`, `connectLayout`. |
| `src/ui/controls.js` — dùng chung | Dựng control, nạp/lưu cấu hình. | `installSettingsControls`; trả `voiceTest`. Helper nội bộ: `languageChanged`, `pane`, `group`, `labelOf`, `saveBuffer`, `selectTab`, `saveCaption`, `updateDuckFields`, `fillPrompts`, `savePrompts`. |

CSS/HTML hiện còn nằm trong `panel.js`, `controls.js`, `navigation.js`, `buffer.js`, `service-manager.js` và editor TTS. Các helper có tên giống nhau ở những closure khác nhau không phải cùng một API; không đưa ra phạm vi IIFE dùng chung khi chưa đổi tên hoặc cô lập phạm vi.

### 3.10. Android TTS Bridge

Android là dự án đồng hành riêng, không tham gia 53 đầu vào userscript. Package Java hiện tại: `android-tts-bridge/app/src/main/java/io/nmd29/wvttsbridge/`.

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
| `scripts/build.mjs` | Script top-level, không khai báo hàm có tên. Đọc manifest 53 file, ghép, kiểm tra cú pháp và ghi preview bundle. |
| `scripts/check.mjs` | Script top-level, không khai báo hàm có tên. Kiểm tra metadata/phiên bản, các mốc runtime/UI và credential không bị nhúng vào bundle. |
| `scripts/publish.mjs` | Arrow function có tên `version`, `compare`; phần top-level đọc preview, so phiên bản và xuất userscript sang repo phát hành khi đủ điều kiện. |
| `scripts/browser-check.mjs`, browser fixtures | Kiểm tra trình duyệt thủ công; không thuộc CI/phát hành mặc định theo `docs/build-release.md`. Không đưa trở lại luồng mặc định khi chỉ sắp xếp mã. |
| `tests/*.mjs` | Bộ kiểm thử Node hiện dùng glob cấp thư mục này; nếu sau này chia thư mục test phải cập nhật lệnh discovery tương ứng. |
| `legacy/`, `src/core/runtime.js`, `dist/web-voiceover-translator.user.js` | README xác nhận đây là các bản nền lịch sử, không nằm trong bản build hiện tại. `src/core/runtime.js` hiện hữu không phải file `core/runtime.js` trong cấu trúc đích đã triển khai. |
| `dist/web-voiceover-translator-preview.user.js` | Sản phẩm build của nguồn đang phát triển; không phải nơi sửa logic trực tiếp. |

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
| `src/core/session.js` | Vòng đời phiên và quyền ghi kết quả async. | `reset`, `stop`, `setTtsEnabled`; sở hữu generation/token, gọi các phần con để hủy/khôi phục. `analyze`/`loadTrack` đã chuyển sang discovery/tracks; các hàm này vẫn gọi API session và dùng token/DOM hiện hữu. Việc tách sâu quyền ghi session để làm sau khi có facade state/config. |
| `src/core/runtime.js` | Lập lịch chạy nền và lifecycle. | `wake`, `runtimeDelay`, `scheduleRuntime`, `runtimeGeometryChanged`, `observeRuntimeVideo`, `runRuntimeCycle`, `suspendRuntime`, `resumeRuntime`, `runtimeMediaSeeked`, `runtimeVisibilityChanged`, `installBackgroundRuntime`. Đây là **đích mới thay vai trò file lịch sử cùng tên**; phải xử lý file cũ có chủ đích và cập nhật manifest trước khi dùng. |
| `src/core/scheduler.js` | Phối hợp caption, dịch và TTS theo đồng hồ video. | `tick`; **mới khi cần tách:** `processTranslation`, `processSpeech`, `processPresentation`. Gọi engine/cache/playback; không chứa HTTP, parser, tạo HTML hay một thuật toán đồng bộ khác. |
| `src/core/buffer.js` | Chính sách cửa sổ và ngân sách buffer dùng chung. | `normalizeBuffer`, `refillThreshold`, `bufferWindow`, `sharedEnd`, `bufferCapacity`, `cacheLimit`; `bufferDefaults`, `bufferConfig`, `bufferEnd`. Không sở hữu request dịch hoặc request TTS. |

### 4.2. Video và adapter

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/media/video.js` | Bind/unbind video do adapter chọn; nối sự kiện vào runtime/playback. | `bind`, phần đăng ký/hủy đăng ký của `events`; **mới:** `unbindVideo` nếu cần tách cleanup. Không tự chọn lại player bằng một bộ selector khác. |
| `src/media/adapters/index.js` | Chọn adapter và nhận diện video qua interface chung. | `videoKey`; **mới:** `selectAdapter` để bao phần khởi tạo `siteAdapter` hiện tại. |
| `src/media/adapters/bilibili.js` | Nhận diện Bilibili, capture/API và kiểm tra đúng video. | `bilibiliKey`, `normalizeUrl`, `extractFromPlayerJson`, `subKey`, `mergeSubs`, `currentBvid`, `matchesIdentity`, `rememberPlayerJson`, `hookFetch`, `hookXHR`, `getVideoInfo`, `verifiedApiSubs`, `queryPlayerApi`, `gmGet`, `fetchSubtitleJson`, `pickBody`, `isAiSub`; các phương thức adapter `subscribe`, `key`, `selectVideo`, `describe`, `capture`, `resetCapture`, `getMedia`, `getTracks`, `getCues`. |
| `src/media/adapters/generic.js` | Tìm/chọn video HTML5 và thu thập nguồn phụ đề đúng phạm vi video. | `observeVideoRoot`, `videos`, `chooseFromGesture`, `selectVideo`, `identity`, `syncScope`, `candidate`, `accept`, `nativeId`, `nativeRevision`, `nativeSignature`, `poll`; helper `notify`, `fingerprint`, `trackList`, `clean` và phương thức adapter. `parseTimedText` đã chuyển sang parser phụ đề. |

`selectVideo` của từng adapter giữ quy tắc chọn video theo trang, bao gồm lựa chọn bằng thao tác người dùng và giữ player đang phát. Các callback capture được cài sớm tại document-start; không đẩy toàn bộ hook sang cuối `init`.

`clamp` và `download` đang nằm trong file Bilibili nhưng có tính chất dùng chung. Trong bước tách cơ học đầu tiên giữ một định nghĩa tương thích, kiểm tra đầy đủ caller trước khi chọn chủ sở hữu mới; không sao chép chúng sang nhiều file hoặc mặc định xóa cùng adapter. Cập nhật bảng này khi chốt bước tách helper.

### 4.3. Phụ đề

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/subtitles/discovery.js` | Phát hiện nguồn đến muộn và điều phối quét lại. | `analyze`; `scheduleSubtitleDiscovery`, `refreshSubtitleDiscovery`, `onSubtitleVideoChanged`, `installSubtitleDiscovery`, `pauseSubtitleDiscovery`, `resumeSubtitleDiscovery`. |
| `src/subtitles/tracks.js` | Nhận diện, chọn, tải track và kiểm tra dữ liệu thuộc session. | `loadTrack`; `trackLanguage`, `trackLabel`, `subtitleTrackKey`, `subtitleTrackRevision`, `preferredSubtitleIndex`. Render danh sách thuộc UI. |
| `src/subtitles/parser.js` | Parse/chuẩn hóa cue, kiểm tra timeline. | `parseTimedText`, `serviceSubtitleCues` đã chuyển; **mới:** `normalizeCues`, `validateCueTimeline` tách từ xử lý hiện có. Không gọi API, đọc DOM hoặc thay video trong parser. |
| `src/subtitles/language.js` | Chuẩn hóa và xác định ngôn ngữ. | `languageName`, `normalizeLanguage`, `languageFromLabel`, `inferSubtitleLanguage`, `targetLanguage`, `sourceLanguage`, `sameLanguage`. Đã chuyển từ bootstrap sang language.js; hai getter source/target hiện còn đọc DOM. `translationNeeded`, `translationIdleLabel`, `allowStv` vẫn ở đây trong giai đoạn này. |
| `src/subtitles/cues.js` | Tạo câu đọc từ phụ đề và tra cứu cue. | `isMusicCue`, `buildSentences`, `rebuildSpeech`, `cueStart`, `units`. Phần reset/reposition phụ thuộc session gọi qua playback/session. |
| `src/subtitles/external.js` | Phụ đề qua dịch vụ ngoài khi nguồn nội bộ không có và người dùng bật. | `cancelSubtitleApi`, `subtitleApiContext`, `externalSubtitleTrack`; nhận dữ liệu từ services rồi gọi parser, kiểm tra token trước khi ghi track. |

Giữ hợp đồng chi tiết trong [adapter-contract.md](adapter-contract.md). Khi sửa hợp đồng adapter, cập nhật cả tài liệu đó và phần liên quan ở đây.

### 4.4. Dịch vụ, request, queue và trạng thái lỗi

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/services/registry.js` | Dịch vụ/model, ID, revision, lưu trữ và listener. | `serviceId`, `nextServiceRevision`, `serviceRouteId`, `serviceRecords`, `serviceModelLabel`, `flattenServiceModel`, `serviceProviders`, `serviceProviderFor`, `onServiceRegistryChange`, `saveServiceRecords`. |
| `src/services/config.js` | Chuẩn hóa, kiểm tra, migration, nhập/xuất cấu hình. | `serviceClone`, `serviceNumber`, `serviceRegistryJson`, `serviceRegistryUrl`, `normalizeServiceRequests`, `normalizeServiceModel`, `normalizeServiceRecord`, `serviceMigrationNotice`, `migrateServiceRecords`, `validateServiceRecords`, `serviceConfigObject`, `serviceConfigText`, `serviceConfigDraft`, `serviceConfigShareText`, `serviceConfigTemplate`; helper lồng giữ cục bộ. |
| `src/services/presets.js` | Mẫu mặc định và năng lực hỗ trợ của giao thức/preset. | `serviceAllowedCapabilities`, `gemini38TtsTemplate`, `nativeTtsRecords`, `defaultServiceRecords`. |
| `src/services/request.js` | Tạo request, lấy đường dữ liệu response và che bí mật. | `serviceKeys`, `serviceSensitiveKey`, `serviceRedact`, `serviceUrl`, `serviceTemplate`, `serviceJson`, `serviceEndpoint`, `serviceProxyUrl`, `serviceLanguage`, `serviceBuildRequest`, `serviceRequestPreview`, `servicePath`, `serviceParseJson`, `requestServiceData`, `serviceInteractionParts`. Request không render UI hoặc ghi cache của miền sử dụng. |
| `src/services/health.js` | Trạng thái model/credential, cooldown và một probe phục hồi. | `serviceHealthScope`, `serviceHealthEntry`, `serviceHealthView`, `serviceHealthStatus`, `serviceProviderStatus`, `serviceHealthEpoch`, `resetServiceHealth`, `serviceUnavailableError`, `serviceHealthTake`, `serviceHealthOpen`, `serviceHealthFinish`. |
| `src/services/queue.js` | Hàng đợi hủy được, concurrency, RPM/TPM. | `serviceWithSlot`, `serviceDrain`, `serviceAbortError`; timer/counter của queue ở đây. |
| `src/services/transport/http.js` | Thực thi HTTP và chuẩn hóa lỗi/response cơ bản. | `serviceArrayBuffer`, `serviceResponseText`, `serviceContentType`, `serviceFailure`, `serviceHttp`. Không tự chọn provider fallback hoặc sửa lựa chọn của người dùng. |
| `src/services/transport/websocket.js` | Thực thi Edge TTS qua thư viện hiện có. | `executeEdgeTts` đã tách lời gọi `EdgeTTS.generate` từ `ttsProviderAudio`. Không tự thêm thư viện hoặc đường mạng mới. |
| `src/services/transport/local.js` | Điểm mở rộng dự phòng cho local executor nếu có nhu cầu thực tế. | **Chưa tạo; chưa cần hàm.** Web Speech hiện phát trực tiếp qua player; không tạo một đường phát Web Speech thứ hai chỉ để đủ cây thư mục. |

Registry tiếp tục theo quan hệ **Service → Models**. Không tách thành registry dịch thuật và registry TTS riêng. Capability trong cấu hình không đồng nghĩa đã có runtime tương ứng; ASR/OCR vẫn chưa triển khai.

### 4.5. Dịch thuật

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/translation/engine.js` | Chọn route, chính sách cần dịch, batch/fallback và văn bản sử dụng. | `provider`, `isIndex`, `modelFor`, `customFor`, `usesChat`, `allowStv`, `translationNeeded`, `routeProviders`, `translationHealth`, `retryTranslationProviders`, `requestProvider`, `providerBatch`, `translate`, `requestServiceText`, `requestServiceTextCallback`, `requestCustomChat`, `prefetch`; `getSpeechText` và `getTranslatedText` hiện ở `translation/text.js`, giữ file chuyên trách này. Các wrapper chỉ bỏ sau khi kiểm tra caller. |
| `src/translation/context.js` | Dữ liệu ngữ cảnh và prompt đầu vào. | `plainContext`, `contextData`, `translatedContext`, `activeTranslationPrompt`. `applyContext` có thao tác DOM nên ở UI. |
| `src/translation/parser.js` | Làm sạch và ghép kết quả theo ID. | `cleanTranslation`, `parseBatch`; giữ helper parse/validate cục bộ. |
| `src/translation/cache.js` | Cache bản dịch, job đang chạy và invalidation. | `translationKey`, `remember`, `invalidateTranslation`; `translations`, `pending`, epoch/key memo. Hủy audio liên quan qua API của TTS/session, không sở hữu trực tiếp state của audio cache. |

`getSpeechText(cue)` đã triển khai trong `src/translation/text.js`; `getTranslatedText(cue)` chỉ trả bản dịch khi cần dịch và có cue. Hợp đồng: trả văn bản gốc khi tắt dịch hoặc khi source/target đã biết và trùng ngôn ngữ; trả bản dịch sẵn có khi cần dịch; biểu thị “chưa sẵn sàng” khi cần bản dịch nhưng chưa có. Không tự gọi mạng hoặc chép văn bản gốc vào translation cache. Scheduler, tạo audio, tra cache và preview dùng cùng quy tắc; hiển thị caption vẫn tôn trọng lựa chọn caption riêng.

`prefetch` thuộc translation; `audioPrefetch` thuộc TTS. Cả hai dùng cửa sổ của `core/buffer.js`. Buffer không biết giao thức, model, prompt hoặc cách giải mã audio.

### 4.6. TTS, cache và player

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/tts/engine.js` | Chọn provider chính/fallback và tạo audio. | `ttsEffectiveProvider`, `ttsProvider`, `ttsPrimary`, `ttsFallback`, `ttsIsAudio`, `currentTts`, `ttsProviderAudio`, `ttsEndpoint`, `ttsTemplate`, `customTtsAudio`; `requestServiceAudio` ở `tts/request.js` để độc lập fixture transport. `edgeEnabled` là tên tương thích hiện có cho mọi audio TTS; đổi tên rõ nghĩa khi cập nhật toàn bộ caller/test. |
| `src/tts/voices.js` | Preference, chọn giọng và dữ liệu catalog. | `ttsPreferenceKey`, `ttsPreference`, `setTtsPreference`, `ttsLanguageMatch`, `ttsVoiceId`, `speechLocale`, `ttsSystemVoice`, `voiceLanguage`, `voiceBase`, `ttsVoiceLabel`; `androidBridgeVoices` ở `tts/catalog.js`; dữ liệu `edgeVoiceCatalog`. `ttsVoiceLabel` cũng cung cấp metadata cho audio cache; phần tạo option/render thuộc `ui/voices.js`. |
| `src/tts/decoder.js` | Giải mã dữ liệu audio và PCM/WAV. | `serviceBase64`, `serviceAudioSignature`, `servicePcmWav`, `serviceAudioBlob`; tách phần đo thời lượng từ `requestAudio` khi phù hợp. Không phát audio trong decoder. |
| `src/tts/cache.js` | Chống request trùng, cache audio/thời lượng, quản lý bộ nhớ và hủy. | `audioKey`, `cachedAudioForCue`, `requestAudio`, `cancelAudioJobs`, `audioPrefetch`; `audioCache`, `audioJobs`, `audioFailures`, epoch và số byte. Lấy ngân sách từ buffer; gọi engine để tạo audio, decoder để đo rồi lưu thời lượng; loại kết quả lỗi thời trước khi ghi. Hiện phần đo vẫn ở `requestAudio`. |
| `src/tts/player.js` | Quyền phát thuyết minh/nghe thử và cleanup tài nguyên. | `playCached`, `clearAudioPlayer`, `prepareTtsPreview`, `stopSystemVoicePreview`, `stopVoicePreviews`, `startSystemVoicePreview`, `systemSpeechAvailable`; `playSystemSpeech` đã tách từ `tick`; `stopPlayback` và `playPreviewAudio` chỉ bổ sung nếu cần hợp nhất sâu hơn. |

Web Speech phát trực tiếp qua `speechSynthesis`, không giả định có audio để cache hoặc biết trước thời lượng. HTTP/Edge/Android bridge tạo audio rồi đi qua cache/player. `requestAudio` sở hữu vòng đời job cache; `ttsProviderAudio` sở hữu việc tạo audio; không để cả hai tự tạo cùng một request. Preview và thuyết minh dùng chung quyền phát; các wrapper UI không giữ một engine phát độc lập.

Cooldown riêng của Edge hiện nằm trong `tts/cache.js`; giữ nguyên chính sách và chưa chuyển sang health chung. Không âm thầm thay chính sách fallback trong một commit chỉ di chuyển file.

### 4.7. Playback: timeline, đồng bộ, tốc độ và ducking

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/playback/timeline.js` | Đồng hồ, seek, cursor và cửa sổ cue. | `syncEnsureTimeline`, `syncObserveTimeline`, `syncStartSeek`, `syncRepositionCursor`, `syncEndSeek`, `syncCueIndex`, `syncCueWindow`, `syncOffsetSeconds`, `reposition`. |
| `src/playback/sync.js` | Một chính sách adaptive sync và trạng thái câu đang đọc. | `syncCachedDuration`, `syncPlan`, `syncBeginSpeech`, `syncPauseSpeech`, `syncResumeSpeech`, `syncRemainingSpeech`, `syncUpdateActive`, `syncFinishSpeech`, `syncIdle`, `syncAwaitCue`, `syncClearRecovery`, `resetSyncPlayback`, `onSyncSettingsChange`, `releaseHold`. |
| `src/playback/speed.js` | Giới hạn speech rate và thay/khôi phục video rate. | `minRate`, `maxRate`, `preferredSpeechRate`, `videoFloor`, `baseVideoRate`, `syncWriteVideoRate`, `applyAdaptiveVideoRate`, `adaptVideo`, `restoreVideoRate`, `saveVideoRate`, `onUserVideoRate`, `onVideoRateChange`. |
| `src/playback/ducking.js` | Âm lượng nền và vòng giảm/giữ/khôi phục khi nói. | `duckConfig`, `syncWriteVideoVolume`, `duckCancelTimers`, `duckFadeTo`, `beginSpeechDucking`, `finishSpeechDucking`, `restoreDucking`, `refreshDucking`, `setVideoBaselineVolume`, `onVideoVolumeChange`. |

Không thêm chế độ sync thứ hai trong lần tách module. Phần điều khiển volume/rate phân biệt giá trị người dùng với ghi nội bộ; UI gọi các API này thay vì cùng sửa trực tiếp `video.volume`/`playbackRate`.

### 4.8. Giao diện

| File đích | Trách nhiệm | Hàm dự kiến |
|---|---|---|
| `src/ui/panel.js` | DOM khung, nút nổi, vị trí, kéo và viewport. | `mountOverlayUI`, `panelViewport`, `limits`, `placePanel`, `rememberPosition`, `followVideo`, `beginDrag`, `moveDrag`, `finishDrag`, `activity`, `uiVisible`, `uiPageVisible`; phần markup/style khung tách từ `init`. Helper kéo và cleanup giữ cục bộ. |
| `src/ui/navigation.js` | Trang cài đặt, stack, tìm lựa chọn, nhớ cuộn và quay lại. | `installControlLayout`, các helper `content`, `advanced`, `detachDetails`, `menuViewport`, `place`, `syncFormActions`, `notifyView`, `rememberScroll`, `drawChoices`, `show`, `showChoice`, `close`, `open`, `refresh`, `navigateBack`, `selectTab`. Tên `status` lồng của menu giữ cục bộ. |
| `src/ui/controls.js` | Điều khiển giá trị và render các tùy chọn chung. | `renderVolumes`, `formatVideoTime`, `renderVideoControls`, `speedSlider`, `row`, `languageChanged`, `applyContext`, `saveBuffer`, `updateDuckFields`; phần lưu/hiển thị prompt (`fillPrompts`, `savePrompts`). |
| `src/ui/services.js` | Form dịch vụ/model, CRUD, import/export, test cấu hình. | `installServiceManager`, `refreshTranslationServiceOptions`, wrapper `installCustomProviderEditor` nếu còn cần; helper form `draft`, `notifyForms`, `stopTests`, `closeForms`, `keyVisibility`, `openService`, `render`, `dirtyDraft`, `testRoutes`, `readTestConfig`, `testDraft`, `applyChanges` và các callback nhỏ. |
| `src/ui/voices.js` | Menu giọng, tùy chọn model và thao tác nghe thử. | `installCustomTtsEditor`, `refreshTtsVoiceUI`, `refreshEdgeVoices`, `loadVoices`, `ttsTestText`, `ttsMenuVoiceLabel`, `speechEngineLabel`, `previewStatus`; helper `stopTest`, `options`, `persist`, `routingChanged`, `previewModel`, `catalogKey`, `loadCatalog`, `updateSettings`, `applyPreference`. Hàm render gọi dữ liệu voices và API player. |
| `src/ui/captions.js` | Hiển thị caption script, danh sách nguồn và khôi phục native caption. | `applyOverlayStyle`, `saveCaption`, `refreshTrackUI`, `refreshSubtitleApiOptions`, `nativeCaptionScope`, `restoreNativeCaptions`, `suspendCaptionPresentation`, `syncNativeCaptions`. Không dừng thu thập subtitle khi chỉ ẩn phần hiển thị. |
| `src/ui/buffer.js` | Snapshot, thanh tiến độ, timeline cache và preview. | `cacheCueState`, `bufferSnapshot`, `bufferReadyLabel`, `installBufferPreview`, `stopBufferPreview`; helper `bar`, `stopPreview`, `playPreview`, `updateBar`, `selectTime`, `bounds`, `renderPosition`, `drawTimeline`, `drawPreview`, `signature`. Preview gọi player; chỉ xem dữ liệu cache sẵn có. |
| `src/ui/diagnostics.js` | Trạng thái, số liệu và inspector tùy chọn. | `status`, `updateStatusByCapture`, `renderMetrics`, `translationIdleLabel`, `translationProviderStatus`, `debugCaptureEnabled`, `setDebugCapture`, `inspect`, `inspectorVisible`, `renderInspector`, `showInspection`, `sample`, `updateSync`. Giữ counter phục vụ runtime độc lập với việc render chi tiết. |
| `src/ui/keyboard.js` | Cô lập phím nhập trong form khỏi shortcut player. | `settingsKeyboardTarget`, `isolateSettingsKeyboard`; cài sớm như hiện tại. |

Các hàm đang lồng trong `init`, `installControlLayout`, `installServiceManager` hoặc `installCustomTtsEditor` thường bắt biến qua closure. Khi tách, liệt kê và truyền dependency/state cần dùng; không biến toàn bộ biến cục bộ thành biến chung. Giữ ID điều khiển, lựa chọn đã lưu và hành vi mobile trong bước refactor cấu trúc.

### 4.9. Android, build và tests

Android giữ nguyên vị trí dự án và hai lớp hiện tại. Request `/tts` và `/voices` là ranh giới giữa userscript và app, dùng chung registry/HTTP phía userscript. Không chuyển code Android vào cây `src/` của userscript.

Giữ `scripts/build.mjs`, `scripts/check.mjs`, `scripts/publish.mjs` và workflow hiện có. Nếu sau này nhóm tests thành các folder theo miền (`tests/core/`, `tests/services/`, `tests/translation/`, `tests/tts/`, `tests/playback/`, `tests/ui/`), phải sửa lệnh discovery ở cả `package.json` và workflow; `node --test tests/*.mjs` hiện chỉ tìm ở cấp hiện tại. Việc nhóm lại tests cũng là kế hoạch, chưa thực hiện trong tài liệu này.

## 5. Hợp đồng xuyên module phải giữ

### 5.1. Luồng dữ liệu và quyền sở hữu

1. Adapter nhận diện video và nguồn track; subtitles tải/chuẩn hóa thành cue `{id, start, end, text}` với thời gian tính bằng giây.
2. Session xác nhận đúng video/track và cấp quyền nhận kết quả theo generation/token. Kết quả async cũ phải bị loại trước khi sửa state, cache hoặc UI.
3. Translation nhận cue, cấu hình và ngữ cảnh; trả bản dịch theo ID. Chỉ fallback phần còn thiếu; không gán nhầm câu khi response đảo thứ tự, trùng ID hoặc sai định dạng.
4. TTS nhận văn bản đã được giải quyết bằng một quy tắc chung; cache tải audio theo cửa sổ; player chỉ phát cue vẫn còn hợp lệ.
5. Playback lấy media clock làm chuẩn, quản lý cursor/seek/rate/ducking. UI hiển thị snapshot và phát lệnh thay đổi cấu hình.

Trong source hiện tại nhiều phần vẫn trao đổi qua phạm vi IIFE và đọc DOM trực tiếp. Đây là nợ kiến trúc đã biết, không được mô tả như đã tách sạch state khỏi UI. Chuyển dần qua facade trong các bước riêng, giữ tương thích.

### 5.2. Ngôn ngữ, dịch thuật và caption

- `enabled` chỉ bật/tắt thuyết minh. Dịch thuật, thu thập subtitle và hiển thị caption có điều khiển riêng; tắt TTS không mặc nhiên tắt dịch/tải trước.
- Source không xác định (`und`) không được coi là “trùng ngôn ngữ”. Dùng cùng một hàm chuẩn hóa ngôn ngữ để quyết định.
- Tắt dịch hoặc trùng source/target đã biết: đọc phụ đề gốc; không chờ translation cache và không tạo request dịch chỉ để có cache. Tránh lặp lại phép kiểm tra khác nhau trong scheduler, audio prefetch, thống kê và preview.
- Trạng thái native caption và thu thập TextTrack tách biệt. Chỉ ẩn renderer đã nhận diện và thuộc video hiện tại; khôi phục giá trị vẫn do script sở hữu. Không xóa nguồn track khi ẩn caption.
- ASR/OCR và đọc phụ đề cháy trong ảnh chưa được triển khai. Website chưa công khai nguồn trước khi bật CC có thể vẫn cần người dùng bật CC một lần.

### 5.3. Cache, hủy và fallback

- Track có ID ổn định và revision; media identity đổi thì dữ liệu cũ không được nhập vào session mới. Discovery không reset lựa chọn chưa thay đổi.
- Khóa cache phải phản ánh đầu vào ảnh hưởng kết quả: media/track hoặc nội dung cue, ngôn ngữ, model/revision, prompt/ngữ cảnh, giọng và nội dung đọc theo từng loại cache. Không dùng chỉ số cue đơn lẻ làm định danh giữa nhiều video.
- Khi đổi video/track/ngôn ngữ/provider hoặc cấu hình liên quan, hủy/vô hiệu hóa đúng job và cache. Epoch/token phải chặn kết quả trả muộn ngay cả khi request không hủy vật lý được.
- Health phân biệt model và credential; lỗi tạm thời mở cooldown, lỗi xác thực cô lập credential, tôn trọng `Retry-After`, chỉ giữ một probe phục hồi. Hủy chủ động không bị tính thành lỗi dịch vụ.
- Fallback không tự ghi đè provider người dùng chọn hoặc xóa bản dịch thành công. Giữ cơ chế hiện có khi chỉ di chuyển mã.
- Audio URL bên thứ ba không nhận credentials của dịch vụ gốc. Request preview/lỗi được che bí mật. PCM16 được bọc WAV; WAV đã hợp lệ giữ nguyên.

### 5.4. Đồng bộ và lifecycle

- Một thuật toán adaptive sync: ưu tiên tốc độ nói tự nhiên, dùng khoảng lặng có giới hạn, chỉ giảm tốc độ video khi cần trong giới hạn tương đối với tốc độ nền người dùng.
- Mốc hiện tại trong `playback/timeline.js` và `playback/sync.js`: `SYNC_LOOKAHEAD = 6`, `SYNC_MAX_GAP = 2` giây, `SYNC_RECOVERY_MS = 1500` ms. Giữ nguyên các tham số/hành vi trong bước tách file; thay chính sách cần ghi lý do và kiểm thử riêng.
- Seek tiến giữ quyền sở hữu cue đã tiêu thụ; seek lùi có thể cho phép đọc lại theo chính sách hiện tại. Pause, stop, đổi track, thaw và kết thúc audio không được vô tình đọc lặp hoặc giữ ducking/rate nội bộ.
- Video rate/volume do người dùng thay đổi phải được phân biệt với ghi nội bộ. Khi kết thúc/dừng phải khôi phục nền phù hợp, không lấy mức volume đã duck làm baseline mới.
- Runtime sở hữu một watchdog; callback media/request đánh thức nó. Khi trang ẩn, giữ tác vụ cần cho video đang phát và dừng render/scan thừa. Khi paused/hidden, dùng nhịp kiểm tra thưa theo logic hiện tại.
- Freeze/BFCache hủy công việc tạm và khôi phục rate/volume; cache thành công có thể giữ lại khi thaw. Không tự phát lại video chỉ do visibility thay đổi.
- Scheduler không phụ thuộc `requestAnimationFrame`, không tạo âm thanh im lặng hoặc wake lock để cố vượt việc browser/OS tạm ngưng trang. Debug chi tiết là tùy chọn, được che bí mật và giới hạn bộ nhớ.

### 5.5. Cấu hình và tương thích

- Credentials tiếp tục trong GM storage; các preference khác theo storage key hiện có. Giữ form nhập/sửa khóa; không thêm việc hiển thị hoặc sao chép bí mật vào DOM chẩn đoán/log hoặc một nguồn lưu mới trong refactor cấu trúc.
- Giữ model ID, service ID, schema và migration dữ liệu cũ. Registry đã lưu rỗng không tự thêm lại preset. Migration từ cấu hình v1 bỏ qua từng mục lỗi, giữ các mục hợp lệ và giữ dữ liệu v1 để khôi phục; loader v2 hiện kiểm tra toàn mảng, không có cơ chế tự cứu từng mục lỗi.
- Thay đổi revision phải vô hiệu hóa đúng kết quả phụ thuộc; không reset toàn bộ cấu hình chỉ để đổi tên file.
- Android bridge là đường tạo WAV riêng với Web Speech của trình duyệt. Giữ loopback/token, quyền dừng service và giao thức hiện tại; build APK thành công không tương đương kiểm thử trên máy thật.

## 6. Kế hoạch chuyển đổi

Trạng thái dưới đây ghi tại lần lập tài liệu; cập nhật từng dòng khi có thay đổi thực tế.

| Ưu tiên | Công việc | Trạng thái | Điều kiện hoàn tất |
|---|---|---|---|
| P0 | Có baseline build/check/unit tests xác minh được; xử lý lỗi tồn đọng trước khi chuyển nhiều file. | Đã xác minh CI v0.1.43 thành công, public v0.1.43. | Đọc lỗi thật nếu có, sửa trong công việc mã nguồn riêng, chạy lại kiểm tra liên quan. |
| P1 | Thống nhất quy tắc lấy văn bản cho caption/TTS/cache/preview. | Đã triển khai facade, CI và public v0.1.44 đã xác minh. | Tắt dịch/trùng ngôn ngữ không chờ bản dịch; đường cần dịch và fallback giữ hành vi. |
| P1 | Tách registry/config/preset/request/health/queue/HTTP. | Đã tách v0.1.45, CI và public đã xác minh. | Không thay schema/ID/credential; queue và cooldown giữ hành vi; kiểm tra integration bắt được xung đột tên trong IIFE. |
| P1 | Tách phụ đề khỏi session và parser khỏi adapter/transport. | Đã chuyển adapter, parser, tracks, discovery, external, language và caption; CI/public v0.1.46 đã xác minh. loadTrack/analyze còn dùng token session/DOM. | Track đến muộn/đổi video/cancel không ghi kết quả cũ; lựa chọn và revision ổn định. |
| P2 | Tách TTS engine/voices/decoder/cache/player. | Đã tách engine, voices, request/catalog, decoder, cache, player, UI giọng và Edge transport v0.1.47. Chờ CI; preview audio editor giữ closure, stop ở session. | Web Speech và audio TTS đúng quyền phát; nghe thử không va chạm narration; cache và abort không rò tài nguyên. |
| P2 | Tách timeline/sync/speed/ducking. | Đã tách 4 file playback và UI playback-controls v0.1.48; chờ CI. | Giữ một chính sách sync; seek và baseline rate/volume qua các tình huống dừng/đổi video được kiểm tra. |
| P2 | Tách UI theo trang và trách nhiệm. | Đã tách panel, controls, navigation, buffer v0.1.49; service-manager và closure settings giữ nguyên, chờ CI. | Giữ control ID, lưu cấu hình, cuộn/kéo mobile và đóng/mở menu; phần lõi không tăng phụ thuộc vào DOM. |
| P3 | Tách đầy đủ state/config khỏi DOM; cân nhắc ES modules/bundler. | Chưa quyết định triển khai. | Có nhu cầu và thiết kế build/migration riêng; không gộp tự động vào refactor cơ học. |

Ưu tiên các commit nhỏ có thể kiểm tra. Không cần tạo trước mọi file rỗng trong cấu trúc đích. Chỉ xóa wrapper/file lịch sử sau khi xác minh caller, build và tests không còn dùng; đặc biệt tránh ghi đè `src/core/runtime.js` lịch sử bằng cách đổi tên mà chưa đọc nó.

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
