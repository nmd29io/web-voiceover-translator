import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/ui/control-layout.js',import.meta.url),'utf8');
const fn=source.slice(source.indexOf('        function ttsMenuVoiceLabel(){'),source.indexOf('        function status(id){'));
test('home TTS summary uses selected provider, not hidden Edge voice',()=>{
    let provider={type:'android',name:'Android TTS Bridge · gg',voice:''};
    const nodes={edgeVoice:{selectedOptions:[{textContent:'NamMinh · Tiếng Việt'}]},voices:{selectedOptions:[{textContent:'Google Local'}]},engine:{selectedOptions:[{textContent:'Android TTS Bridge · gg'}]}};
    const ctx=vm.createContext({ttsPrimary:()=>provider,$:id=>nodes[id]});
    vm.runInContext(fn,ctx);
    const label=()=>vm.runInContext('ttsMenuVoiceLabel()',ctx);
    assert.equal(label(),'Android TTS Bridge · gg');
    provider={...provider,voice:'vi-vn-x-vid-local'};assert.match(label(),/vi-vn-x-vid-local/);
    provider={type:'edge',name:'Edge',voice:''};assert.equal(label(),'Edge · NamMinh · Tiếng Việt');
    provider={type:'speech',name:'Web Speech',voice:''};assert.equal(label(),'Web Speech · Google Local');
    provider=null;assert.equal(label(),'Chưa chọn provider TTS');
});
