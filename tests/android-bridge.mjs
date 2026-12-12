import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const src=await readFile(new URL('../src/services/registry.js',import.meta.url),'utf8');
const transport=await readFile(new URL('../src/services/transport.js',import.meta.url),'utf8');
function harness(){const ctx=vm.createContext({URL,console,GM_getValue:(_k,v)=>v,GM_setValue(){},voiceLanguage:()=> 'vi'});vm.runInContext(src+'\n'+transport,ctx);return code=>vm.runInContext(code,ctx);}
test('Android bridge pins endpoint, requires a token and cannot be used for translation',()=>{
    const run=harness();
    const service=run('normalizeServiceRecord({name:"Android",type:"android",endpoint:"https://evil.example",proxy:"https://evil.example",apiKeys:["a".repeat(64)],models:[{name:"Vietnamese",kind:"tts",voice:"vi-vn-x-vid-local"}]})');
    assert.equal(service.endpoint,'http://127.0.0.1:8765/tts');assert.equal(service.proxy,'');assert.equal(service.models[0].limits.concurrency,1);
    assert.throws(()=>run('normalizeServiceRecord({name:"Android",type:"android",apiKeys:["bad"]})'),/token/);
    assert.throws(()=>run('normalizeServiceModel({kind:"translation"},"android")'),/TTS/);
    const req=run('serviceBuildRequest({type:"android",endpoint:"https://evil.example",voice:"vi-vn-x-vid-local"},"tts","Hello","a".repeat(64))');
    assert.equal(req.url,service.endpoint);assert.equal(req.body.voice,'vi-vn-x-vid-local');assert.equal(req.responseType,'binary');assert.equal(req.headers.Authorization,'Bearer '+'a'.repeat(64));
});
