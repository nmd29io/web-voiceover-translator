import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/core/buffer.js',import.meta.url),'utf8');
function runtime(patch={}){
    const context=vm.createContext({localStorage:{getItem:()=>null},clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),video:{currentTime:0,duration:86},verified:{key:'video'},videoKey:()=> 'video',sentences:[],subtitleSourceMode:'soft',enabled:true,translationNeeded:()=>true,ttsPrimary:()=>({type:'http'}),ttsIsAudio:p=>p?.type==='http',getSpeechText:c=>c.translated||null,cachedAudioForCue:c=>c.audio?{key:'cache',audio:c.audio}:null,asrBufferSnapshot:()=>({ahead:0}),...patch});
    vm.runInContext(source+'\nglobalThis.api={continuousReadySeconds,readyAheadSnapshot};',context);return {context,api:context.api};
}
test('later completed ASR parts cannot make a missing first range ready',()=>{
    const {api}=runtime({subtitleSourceMode:'asr',sentences:[{start:30,end:45,translated:'done',audio:{}}],asrBufferSnapshot:()=>({ahead:0})});
    assert.equal(api.readyAheadSnapshot().source,0);assert.equal(api.readyAheadSnapshot().playable,0);
});
test('ready seconds stop at first missing dependency, including already-started cue',()=>{
    const cues=[{start:0,end:5,translated:'a',audio:{}},{start:8,end:12,translated:'b'},{start:15,end:20,translated:'c',audio:{}}];
    const r=runtime({sentences:cues});const s=r.api.readyAheadSnapshot();assert.equal(s.source,20);assert.equal(s.translation,20);assert.equal(s.audio,8);
    r.context.video.currentTime=9;assert.equal(r.api.readyAheadSnapshot().audio,0);
});
test('known ASR silence is ready, unprocessed ranges remain unknown',()=>{
    const {api}=runtime({subtitleSourceMode:'asr',asrBufferSnapshot:()=>({ahead:15})});
    const s=api.readyAheadSnapshot();assert.equal(s.source,15);assert.equal(s.audio,15);
    assert.equal(api.continuousReadySeconds([{start:10,end:20}],0,5,()=>true),5);
});
test('Web Speech reports prepared text, never buffered audio',()=>{
    const {api}=runtime({sentences:[{start:0,end:5,translated:'a',audio:{}}],ttsPrimary:()=>({type:'speech'})});
    const s=api.readyAheadSnapshot();assert.equal(s.mode,'speech');assert.equal(s.audio,null);assert.equal(s.playable,5);
});
test('unselected TTS and unverified source never report playable speech',()=>{
    const r=runtime({sentences:[{start:0,end:10,translated:'a'}],ttsPrimary:()=>null});assert.equal(r.api.readyAheadSnapshot().playable,0);
    r.context.verified={key:'other'};assert.equal(r.api.readyAheadSnapshot().source,0);
});

test('known silence before the first ASR cue does not require a loaded subtitle track',()=>{
    const r=runtime({verified:null,subtitleSourceMode:'asr',asrBufferSnapshot:()=>({cues:0,ahead:6})});
    assert.equal(r.api.readyAheadSnapshot().playable,6);
    r.context.asrBufferSnapshot=()=>({cues:1,ahead:6});
    assert.equal(r.api.readyAheadSnapshot().playable,0);
});
