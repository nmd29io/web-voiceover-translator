import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=['tts/voices','ui/voices','tts/player'].map(p=>readFileSync(new URL('../src/'+p+'.js',import.meta.url),'utf8')).join('\n');
function previewHarness(){
    const nodes={voices:{value:'fixture-voice'},voiceStatus:{textContent:''},ttsTestStatus:{textContent:''}};
    const spoken=[],calls={cancel:0,resume:0},timers=new Map();let serial=0;
    const ctx=vm.createContext({
        setTimeout:fn=>{timers.set(++serial,fn);return serial;},clearTimeout:id=>timers.delete(id),
        $:id=>nodes[id],enabled:false,active:null,utterance:null,ttsVolume:.65,
        voices:[{voiceURI:'fixture-voice',name:'Fixture voice',lang:'vi-VN'}],voiceLanguage:()=> 'vi',systemSpeechAvailable:()=>true,
        pageWindow:{SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}},
        synth:{cancel(){calls.cancel++;},resume(){calls.resume++;},speak(value){spoken.push(value);}},
    });
    vm.runInContext(source,ctx);ctx.voiceLanguage=()=> 'vi';ctx.systemSpeechAvailable=()=>true;
    return {ctx,nodes,spoken,calls,timers,advance:()=>{const pending=[...timers.values()];timers.clear();pending.forEach(fn=>fn());},run:code=>vm.runInContext(code,ctx)};
}

test('system voice preview is owned, can be canceled, and ignores delayed callbacks',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview()');
    const preview=app.spoken[0];assert.equal(preview.voice.name,'Fixture voice');assert.equal(preview.volume,.65);
    preview.onstart();assert.match(app.nodes.ttsTestStatus.textContent,/Đang đọc thử/);
    const lateEnd=preview.onend,lateError=preview.onerror;
    app.run('stopSystemVoicePreview()');
    assert.equal(app.calls.cancel,1);assert.equal(preview.onstart,null);assert.equal(preview.onend,null);assert.equal(preview.onerror,null);
    const status=app.nodes.ttsTestStatus.textContent;lateEnd();lateError({error:'interrupted'});
    assert.equal(app.nodes.ttsTestStatus.textContent,status);
    app.run('stopSystemVoicePreview()');assert.equal(app.calls.cancel,1,'duplicate cleanup canceled an unrelated speech queue');
});

test('finished preview cleanup never cancels active narration',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview()');app.spoken[0].onend();
    assert.equal(app.nodes.ttsTestStatus.textContent,'Nghe thử hoàn tất');
    app.run('enabled=true; active={text:"narration"}; utterance={text:"narration"}; stopVoicePreviews()');
    assert.equal(app.calls.cancel,0);
    app.run('startSystemVoicePreview()');assert.equal(app.spoken.length,1,'preview started while narration was active');
});

test('replacing a preview cancels only the previous owned utterance',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview()');const staleStart=app.spoken[0].onstart;
    app.run('startSystemVoicePreview()');assert.equal(app.spoken.length,2);assert.equal(app.calls.cancel,1);
    const current=app.spoken[1];current.onstart();const status=app.nodes.voiceStatus.textContent;
    staleStart();assert.equal(app.nodes.voiceStatus.textContent,status);
    app.run('stopVoicePreviews()');assert.equal(app.calls.cancel,2);
});

test('cleanup protects narration even if a stale preview ownership record remains',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview(); utterance={text:"narration"}; active={text:"narration"}; enabled=true; stopSystemVoicePreview()');
    assert.equal(app.calls.cancel,0,'SpeechSynthesis.cancel would stop all narration');
    assert.equal(app.run('systemVoicePreview'),null);
});

test('preview errors and unavailable speech leave no owned utterance behind',()=>{
    const app=previewHarness();app.ctx.synth.speak=()=>{throw Error('audio denied');};
    app.run('startSystemVoicePreview()');assert.equal(app.nodes.ttsTestStatus.textContent,'audio denied');assert.equal(app.run('systemVoicePreview'),null);
    app.run('stopSystemVoicePreview()');assert.equal(app.calls.cancel,0);
    app.ctx.systemSpeechAvailable=()=>false;app.run('startSystemVoicePreview()');assert.match(app.nodes.voiceStatus.textContent,/không khả dụng/);assert.equal(app.run('systemVoicePreview'),null);
});

test('unified preview cleanup also aborts an API or Edge preview owner',()=>{
    const app=previewHarness();let audioStops=0;app.ctx.stopAudio=()=>audioStops++;
    app.run('voicePreviewStopper=stopAudio; startSystemVoicePreview(); stopVoicePreviews()');
    assert.equal(audioStops,1);assert.equal(app.calls.cancel,1);assert.equal(app.run('systemVoicePreview'),null);
});

test('a failed preview keeps the chosen voice and language until the user retries',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview({type:"speech",voice:"default"})');
    assert.equal(app.spoken[0].lang,'vi-VN');assert.equal(app.spoken[0].voice,undefined);
    app.spoken[0].onerror({error:'synthesis-failed'});app.advance();
    assert.equal(app.spoken.length,1);assert.equal(app.timers.size,0);assert.equal(app.run('systemVoicePreview'),null);
    assert.match(app.nodes.voiceStatus.textContent,/Chọn giọng khác hoặc thử lại/);
    app.run('startSystemVoicePreview({type:"speech",voice:"default"})');
    assert.equal(app.spoken.length,2);assert.equal(app.spoken[1].lang,'vi-VN');
});
test('stopping a failed preview never schedules an alternate voice',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview()');const delayed=app.spoken[0].onerror;
    delayed({error:'synthesis-failed'});assert.equal(app.timers.size,0);app.run('stopSystemVoicePreview()');app.advance();delayed({error:'network'});
    assert.equal(app.spoken.length,1);assert.equal(app.run('systemVoicePreview'),null);
});
test('preview does not repeat speech after it has started',()=>{
    const app=previewHarness();app.run('startSystemVoicePreview()');app.spoken[0].onstart();app.spoken[0].onerror({error:'synthesis-failed'});
    assert.equal(app.timers.size,0);assert.match(app.nodes.voiceStatus.textContent,/Fixture voice.*synthesis-failed/);
});

test('preview synthesis errors do not disable the narration model',()=>{
    const app=previewHarness();app.ctx.serviceProblem=()=>assert.fail('preview blocked narration');
    app.run("startSystemVoicePreview({id:'system',type:'speech',voice:'fixture-voice'})");
    app.spoken[0].onerror({error:'synthesis-failed'});
    assert.match(app.nodes.voiceStatus.textContent,/synthesis-failed/);
});

test('system voice follows the selected URI and never reuses an unavailable voice',()=>{
    const app=previewHarness();
    const select=voice=>app.ctx.ttsSystemVoice({type:'speech',voice});
    assert.equal(select('').voiceURI,'fixture-voice');
    app.nodes.voices.value='other';
    assert.equal(select(''),undefined);
    assert.equal(select('fixture-voice').name,'Fixture voice');
    assert.equal(select('default'),undefined);
    app.ctx.synth.getVoices=()=>[{voiceURI:'other',name:'Other'}];
    assert.equal(select('').name,'Other');
    assert.equal(select('fixture-voice'),undefined);
});
