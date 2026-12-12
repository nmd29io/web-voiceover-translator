import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
export const registryPaths=["src/services/presets.js","src/services/config.js","src/services/registry.js"];
export const transportPaths=["src/services/request.js","src/services/health.js","src/services/queue.js","src/services/transport/http.js","src/tts/catalog.js","src/subtitles/parser.js","src/translation/engine.js","src/tts/decoder.js","src/tts/request.js"];
export const registrySource=(await Promise.all(registryPaths.map(read))).join('\n');
export const transportSource=(await Promise.all(transportPaths.map(read))).join('\n');
