import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {Script} from 'node:vm';
const paths=["src/metadata.js","src/core/bootstrap.js","src/adapters/bilibili.js","src/adapters/generic.js","src/adapters/select.js","src/core/state.js","src/ui/keyboard.js","src/services/presets.js","src/services/config.js","src/services/registry.js","src/services/request.js","src/services/health.js","src/services/queue.js","src/services/transport/http.js","src/tts/voices.js","src/subtitles/parser.js","src/translation/engine.js","src/tts/decoder.js","src/tts/engine.js","src/translation/config.js","src/translation/custom.js","src/core/buffer.js","src/translation/provider.js","src/translation/text.js","src/core/prefetch.js","src/tts/custom.js","src/core/sync.js","src/tts/audio.js","src/core/cues.js","src/core/session.js","src/core/subtitles.js","src/core/background.js","src/core/scheduler.js","src/ui/service-manager.js","src/ui/control-layout.js","src/ui/interface.js"];
const source=(await Promise.all(paths.map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')))).join('\n')+'\n';
new Script(source);
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/web-voiceover-translator-preview.user.js',import.meta.url),source);

