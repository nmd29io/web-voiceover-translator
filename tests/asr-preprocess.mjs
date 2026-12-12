import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../src/asr/engine.js',import.meta.url),'utf8');
const ctx=vm.createContext({});vm.runInContext(source,ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
test('VAD keeps original offsets, rejects short noise, and bounds Whisper windows',()=>{
    ctx.probs=Array(1500).fill(0);ctx.probs.fill(.9,3,5);ctx.probs.fill(.9,20,1400);
    const windows=plain(vm.runInContext('asrSpeechWindows(probs,1500*512)',ctx));
    assert.ok(windows.length>=2);assert.ok(windows[0][0]>0);
    assert.ok(windows.every(([a,b])=>b>a&&b-a<=25*16000&&b<=1500*512));
    assert.ok(windows.slice(1).every(([a],i)=>a>=windows[i][1]));
});
test('ASR timestamps retain original video time, clamp final chunk and drop invalid cues',()=>{
    ctx.result={chunks:[{text:' first ',timestamp:[1,2]},{text:'last',timestamp:[4,null]},{text:'invalid',timestamp:[6,7]},{text:'',timestamp:[0,1]}]};
    assert.deepEqual(plain(vm.runInContext('asrTimestampCues(result,160000,240000)',ctx)),[{start:11,end:12,text:'first'},{start:14,end:15,text:'last'}]);
});
