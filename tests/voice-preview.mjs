import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/tts/custom.js',import.meta.url),'utf8');
function previewHarness(){
    const nodes={voices:{value:'fixture-voice'},voiceStatus:{textContent:''},ttsTestStatus:{textContent:''}};
    const spoken=[],calls={cancel:0,resume:0};
    const ctx=vm.createContext({
        $:id=>nodes[id],enabled:false,active:null,utterance:null,ttsVolume:.65,
        voices:[{voiceURI:'fixture-voice',name:'Fixture voice',lang:'vi-VN'}],voiceLanguage:()=> 'vi',systemSpeechAvailable:()=>true,
        pageWindow:{SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}},
        synth:{cancel(){calls.cancel++;},resume(){calls.resume++;},speak(value){spoken.push(value);}},
    });
    vm.runInContext(source,ctx);
    return {ctx,nodes,spoken,calls,run:code=>vm.runInContext(code,ctx)};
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
