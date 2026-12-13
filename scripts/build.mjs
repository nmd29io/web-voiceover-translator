import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const paths=["src/metadata.js","src/core/bootstrap.js","src/subtitles/language.js","src/media/adapters/bilibili.js","src/media/adapters/generic.js","src/media/adapters/index.js","src/core/state.js","src/core/performance.js","src/core/telemetry.js","src/ui/keyboard.js","src/services/presets.js","src/services/config.js","src/services/registry.js","src/services/request.js","src/services/health.js","src/services/queue.js","src/services/transport/http.js","src/tts/catalog.js","src/subtitles/parser.js","src/translation/engine.js","src/tts/decoder.js","src/tts/request.js","src/translation/config.js","src/translation/custom.js","src/core/buffer.js","src/translation/provider.js","src/translation/text.js","src/translation/prefetch.js","src/tts/voices.js","src/tts/engine.js","src/services/transport/websocket.js","src/ui/voices.js","src/playback/timeline.js","src/playback/speed.js","src/playback/ducking.js","src/playback/sync.js","src/ui/playback-controls.js","src/tts/cache.js","src/tts/player.js","src/ui/diagnostics.js","src/subtitles/cues.js","src/core/session.js","src/subtitles/external.js","src/asr/source.js","src/asr/dash.js","src/asr/cache.js","src/asr/engine.js","src/asr/controller.js","src/subtitles/tracks.js","src/subtitles/discovery.js","src/ui/captions.js","src/core/background.js","src/core/scheduler.js","src/ui/service-manager.js","src/ui/logs.js","src/ui/navigation.js","src/ui/buffer.js","src/media/video.js","src/ui/panel.js","src/ui/controls.js","src/ui/interface.js"];
const walk=async (dir,prefix)=>{
    const entries=await readdir(dir,{withFileTypes:true});
    const nested=await Promise.all(entries.map(entry=>entry.isDirectory()?walk(new URL(entry.name+'/',dir),prefix+entry.name+'/'):entry.isFile()&&entry.name.endsWith('.js')?[prefix+entry.name]:[]));
    return nested.flat();
};
const actual=await walk(new URL('../src/',import.meta.url),'src/');
assert.equal(new Set(paths).size,paths.length,'Duplicate build input');
assert.deepEqual([...paths].sort(),actual.sort(),'Build manifest must contain every src JavaScript file exactly once');
const source=(await Promise.all(paths.map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')))).join('\n')+'\n';
new Script(source);
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/web-voiceover-translator-preview.user.js',import.meta.url),source);

