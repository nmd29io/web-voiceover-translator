import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/ui/control-layout.js',import.meta.url),'utf8');
const fn=source.slice(source.indexOf('        function ttsMenuVoiceLabel(){'),source.indexOf('        function status(id){'));
test('home TTS summary uses model name only',()=>{
    let provider={type:'android',name:'Android TTS Bridge · gg',modelName:'gg',voice:'vi-vn-x-vid-local'};
    const ctx=vm.createContext({ttsPrimary:()=>provider});vm.runInContext(fn,ctx);
    assert.equal(vm.runInContext('ttsMenuVoiceLabel()',ctx),'gg');provider=null;assert.equal(vm.runInContext('ttsMenuVoiceLabel()',ctx),'Chưa chọn model TTS');
});
