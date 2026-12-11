import {readFile,writeFile,mkdir} from 'node:fs/promises';
const paths=['src/metadata.js','src/core/bootstrap.js','src/adapters/bilibili.js','src/core/runtime.js'];
const source=(await Promise.all(paths.map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')))).map(s=>s.replace(/\r?\n$/,'')).join('\n')+'\n';
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/web-voiceover-translator.user.js',import.meta.url),source);
