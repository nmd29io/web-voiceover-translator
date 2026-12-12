import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

import {registrySource} from './helpers/service-sources.mjs';
const source=registrySource+'\n'+(await Promise.all(['src/translation/config.js','src/translation/custom.js','src/translation/provider.js'].map(path=>readFile(new URL('../'+path,import.meta.url),'utf8')))).join('\n');

function app({response='Xin chào',fallback=false}={}){
    const calls=[],controls={primaryProvider:{value:'index'},fallbackProvider:{value:'index9'},fallbackEnabled:{checked:fallback}},storage=new Map();
    const context=vm.createContext({console,URL,URLSearchParams,structuredClone,performance,queueMicrotask,GM_getValue:(key,value)=>storage.get(key)??value,GM_setValue:(key,value)=>storage.set(key,structuredClone(value)),localStorage:{getItem:()=>null,setItem:()=>{}},$:id=>controls[id]||null,bufferConfig:{translationParallel:2,batchMax:15},verified:{key:'media'},video:{currentTime:0},videoKey:()=> 'media',mediaInfo:{key:'media'},sourceLanguage:()=> 'en',targetLanguage:()=> 'vi',languageName:id=>({vi:'Vietnamese',en:'English'}[id]||id),sameLanguage:()=>false,sharedEnd:()=>1,cueStart:()=>0,allowStv:()=>false,wake:()=>{},nextTranslation:0,nextAudio:0,sentences:[{contextIndex:0,text:'Hello',start:0,end:1}],requestServiceTextCallback:(provider,input,callback)=>{calls.push({provider,input});queueMicrotask(()=>callback(null,response,response,{latencyMs:12,requestPayload:'[redacted]'}));return {abort(){}};}});
    vm.runInContext(source,context);
    return {context,calls,evaluate:code=>vm.runInContext(code,context)};
}

test('a built-in model uses its edited endpoint, model and single prompt',async()=>{
    const instance=app();
    instance.evaluate('const next=serviceRecords();next[0].endpoint="https://replacement.example/chat";next[0].models[0].model="edited-model";next[0].models[0].prompts.single="Use informal {{targetLanguage}} and retain names.";saveServiceRecords(next);translate(sentences[0],1)');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(instance.calls.length,1);
    assert.equal(instance.calls[0].provider.endpoint,'https://replacement.example/chat');
    assert.equal(instance.calls[0].provider.model,'edited-model');
    assert.match(instance.calls[0].input,/Use informal Vietnamese and retain names/);
    assert.equal(instance.evaluate('translations.get(translationKey(sentences[0]))'),'Xin chào');
    assert.equal(instance.evaluate('pending.size'),0);
});

test('removing all translation models yields a visible error and no hidden fallback request',async()=>{
    const instance=app({fallback:true});
    instance.evaluate('saveServiceRecords([]);translate(sentences[0],1)');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(instance.calls.length,0);assert.equal(instance.evaluate('pending.size'),0);
    assert.match(instance.evaluate('translationError'),/Chưa có model dịch/);
});


test('direct translation call for same language never sends or caches a translation',async()=>{
    const instance=app();
    instance.context.sameLanguage=()=>true;
    instance.evaluate('translate(sentences[0],1)');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(instance.calls.length,0);
    assert.equal(instance.evaluate('translations.size'),0);
});
