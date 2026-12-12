# Android TTS Bridge

Companion Android app for Web Voice-over Translator (Android 8+). Uses the Android system's selected TTS engine, including individual local/network voices exposed through Android TextToSpeech, not Web Speech.

## Install and use

1. Download the APK artifact from the Android TTS Bridge GitHub Actions workflow (signed with a debug key for testing; later debug builds may require reinstalling).
2. Install on Android. Open the app, tap **Bật Bridge**, then **Sao chép token**. Allow notifications to see the persistent stop control.
3. In the userscript, open **Dịch vụ và model → Thêm dịch vụ**. Choose **Android Native TTS (Bridge)**, paste the token, save.
4. Add a TTS model, tap **Tải giọng từ Android**, pick a voice, and test. Select the model as the main or fallback TTS provider in the voice settings.
5. Stop the bridge when not in use. To change the Android engine, stop it, change the system TTS engine, then start the bridge again.

It binds only to 127.0.0.1:8765, accepts a per-install random bearer token, returns WAV audio, and has no CORS headers or remote proxy. Browser/extension localhost restrictions may prevent connections on some Android browsers. A successful build is not a device integration test. The native engine can require additional voice downloads or network access; offline support depends on the selected voice. No tokens or audio are uploaded by the bridge itself. APKs from Actions are debug builds, not production-signed releases.

## API

- GET /voices: Authorization: Bearer TOKEN; returns {engine, voices:[{id, lang, network, quality}]}.
- POST /tts: same authorization plus application/json; body {text, voice, language}. Empty voice selects by language; "default" selects engine default. Returns audio/wav.
- Requests are serialized. Maximum text length follows Android's native limit; synthesis timeout 20 seconds.

## Build

JDK 17, Android SDK platform 34, Gradle 8.7: `gradle -p android-tts-bridge :app:assembleDebug`.
