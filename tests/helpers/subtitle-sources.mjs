import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
export const sessionSource=(await Promise.all(["src/core/session.js","src/ui/diagnostics.js","src/tts/voices.js","src/ui/voices.js","src/tts/player.js","src/subtitles/external.js","src/subtitles/tracks.js","src/subtitles/discovery.js","src/ui/captions.js"].map(read))).join('\n');
export const adapterSource=(await Promise.all(["src/subtitles/parser.js","src/media/adapters/generic.js"].map(read))).join('\n');
