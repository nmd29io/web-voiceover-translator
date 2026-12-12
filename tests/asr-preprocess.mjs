import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=(await Promise.all(['subtitles/parser','asr/engine'].map(p=>readFile(new URL('../src/'+p+'.js',import.meta.url),'utf8')))).join('\n');
const ctx=vm.createContext({Blob,ArrayBuffer,DataView,Uint8Array});vm.runInContext(source,ctx);
test('ASR WAV uses mono 16 kHz PCM16',async()=>{
 const blob=vm.runInContext('asrWav(new Float32Array([-1,0,1]))',ctx),b=Buffer.from(await blob.arrayBuffer());
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(24),16000);assert.equal(b.readUInt16LE(22),1);assert.equal(b.readInt16LE(44),-32768);assert.equal(b.readInt16LE(48),32767);
});
test('API cue offsets and millisecond timestamps remain absolute',()=>{
 ctx.data=[{start:1000,end:2000,text:'Hello'},{start:4000,end:9000,text:'Last'}];
 const cues=JSON.parse(JSON.stringify(vm.runInContext('asrTimestampCues(data,160000,240000,"ms")',ctx)));
 assert.deepEqual(cues,[{id:0,start:11,end:12,text:'Hello'},{id:1,start:14,end:15,text:'Last'}]);
});
