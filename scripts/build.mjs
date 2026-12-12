import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {Script} from 'node:vm';
const paths=["src/metadata.js","src/core/bootstrap.js","src/subtitles/language.js","src/media/adapters/bilibili.js","src/media/adapters/generic.js","src/media/adapters/index.js","src/core/state.js","src/ui/keyboard.js","src/services/presets.js","src/services/config.js","src/services/registry.js","src/services/request.js","src/services/health.js","src/services/queue.js","src/services/transport/http.js","src/tts/catalog.js","src/subtitles/parser.js","src/translation/engine.js","src/tts/decoder.js","src/tts/request.js","src/translation/config.js","src/translation/custom.js","src/core/buffer.js","src/translation/provider.js","src/translation/text.js","src/translation/prefetch.js","src/tts/voices.js","src/tts/engine.js","src/services/transport/websocket.js","src/ui/voices.js","src/core/sync.js","src/tts/cache.js","src/tts/player.js","src/ui/diagnostics.js","src/subtitles/cues.js","src/core/session.js","src/subtitles/external.js","src/subtitles/tracks.js","src/subtitles/discovery.js","src/ui/captions.js","src/core/background.js","src/core/scheduler.js","src/ui/service-manager.js","src/ui/control-layout.js","src/media/video.js","src/ui/interface.js"];
const source=(await Promise.all(paths.map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')))).join('\n')+'\n';
new Script(source);
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/web-voiceover-translator-preview.user.js',import.meta.url),source);

