import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const layout=readFileSync(new URL('../src/ui/control-layout.js',import.meta.url),'utf8');
const voices=readFileSync(new URL('../src/tts/voices.js',import.meta.url),'utf8');
const tts=readFileSync(new URL('../src/tts/player.js',import.meta.url),'utf8');
const registry=readFileSync(new URL('../src/services/registry.js',import.meta.url),'utf8');
const line=(s,needle)=>s.split('\n').find(l=>l.includes(needle));
test('home summary displays voice, single-model providers use provider name in model picker',()=>{
    let p={type:'android',voice:'vi-vn-x-vid-local',modelName:'gg'};
    const ctx=vm.createContext({ttsPrimary:()=>p});
    const f=voices.slice(voices.indexOf('    function ttsVoiceLabel('));
    vm.runInContext(f+'\n'+line(layout,'function ttsMenuVoiceLabel')+'\n'+line(registry,'function serviceModelLabel'),ctx);
    assert.equal(vm.runInContext('ttsMenuVoiceLabel()',ctx),'vi-vn-x-vid-local');
    p={type:'edge',voice:'vi-VN-NamMinhNeural'};assert.equal(vm.runInContext('ttsMenuVoiceLabel()',ctx),'NamMinh');
    p=null;assert.equal(vm.runInContext('ttsMenuVoiceLabel()',ctx),'Chưa chọn giọng');
    assert.equal(vm.runInContext('serviceModelLabel({name:"Google",models:[{}]},{name:"gg"})',ctx),'Google');
    assert.equal(vm.runInContext('serviceModelLabel({name:"Google",models:[{},{}]},{name:"gg"})',ctx),'gg');
});
test('preview pauses playback, keeps enabled flag, and requeues interrupted cue',()=>{
    const cue={},video={paused:false,currentTime:2,pause(){this.paused=true;}};
    const ctx=vm.createContext({video,active:cue,utterance:{},audioPlayer:null,sentences:[cue],cursor:1,enabled:true,syncCueWindow:()=>({deadline:3})});
    ctx.stop=()=>{ctx.active=null;ctx.utterance=null;};
    vm.runInContext(tts.slice(tts.indexOf('    function prepareTtsPreview('),tts.indexOf('    function stopVoicePreviews(')),ctx);
    vm.runInContext('prepareTtsPreview()',ctx);
    assert.equal(video.paused,true);assert.equal(ctx.enabled,true);assert.equal(ctx.cursor,0);
});
