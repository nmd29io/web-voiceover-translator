import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const transport=await readFile(new URL('../src/services/transport.js',import.meta.url),'utf8');
const translation=(await Promise.all(['src/services/registry.js','src/translation/config.js','src/translation/custom.js','src/translation/provider.js'].map(path=>readFile(new URL('../'+path,import.meta.url),'utf8')))).join('\n');
const p=(extra={})=>({id:'one',serviceId:'example',name:'Example',revision:'1',type:'openai',endpoint:'https://example.com/v1',model:'model-one',apiKeys:['private-key'],limits:{concurrency:4,timeoutMs:2000},...extra});
const ok=(text='Xin chào')=>({status:200,responseText:JSON.stringify({choices:[{message:{content:text}}]}),responseHeaders:'Content-Type: application/json'});
const fail=(status=500,headers='')=>({status,responseText:JSON.stringify({error:{message:'unavailable'}}),responseHeaders:headers});
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function runtime({app=false,fallback=true,respond}={}){
    let now=Date.UTC(2026,11,12),handler=respond;
    class ClockDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
    const calls=[],storage=new Map(),controls={primaryProvider:{value:'index'},fallbackProvider:{value:'index9'},fallbackEnabled:{checked:fallback}};
    const context=vm.createContext({Date:ClockDate,URL,URLSearchParams,Blob,ArrayBuffer,Uint8Array,DataView,TextDecoder,atob,AbortController,performance,setTimeout,clearTimeout,queueMicrotask,structuredClone,
        GM_xmlhttpRequest(options){calls.push(options);queueMicrotask(()=>handler?.(options,calls.length));return {abort(){options.onabort?.();}};},
        GM_getValue:(key,value)=>storage.get(key)??value,GM_setValue:(key,value)=>storage.set(key,structuredClone(value)),
        localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
        $:id=>controls[id]||null,bufferConfig:{translationParallel:2,batchMax:15},verified:{key:'media'},video:{currentTime:0},videoKey:()=> 'media',mediaInfo:{key:'media'},
        sourceLanguage:()=> 'en',targetLanguage:()=> 'vi',languageName:id=>({vi:'Vietnamese',en:'English'}[id]||id),sameLanguage:()=>false,translationNeeded:()=>true,translationIdleLabel:()=> 'Dịch thuật đang tắt',sharedEnd:()=>10,cueStart:()=>0,allowStv:()=>false,wake:()=>{},nextTranslation:0,nextAudio:0,
        sentences:Array.from({length:10},(_,i)=>({contextIndex:i,text:'Hello '+i,start:i*2,end:i*2+2}))});
    vm.runInContext(transport+(app?'\n'+translation:'')+'\nglobalThis.api={requestServiceText,requestServiceTextCallback,requestServiceAudio,serviceHealthStatus,serviceHealthEpoch,resetServiceHealth};',context);
    return {context,api:context.api,calls,controls,evaluate:code=>vm.runInContext(code,context),setNow:value=>{now=value;},advance:ms=>{now+=ms;},get now(){return now;},respond:fn=>{handler=fn;}};
}

test('two transient errors open a model circuit and exactly one recovery probe runs',async()=>{
    const r=runtime({respond:o=>o.onload(fail())}),model=p();
    await assert.rejects(r.api.requestServiceText(model,'one'),/HTTP 500/);
    assert.equal(r.api.serviceHealthStatus(model).available,true);
    await assert.rejects(r.api.requestServiceText(model,'two'),/HTTP 500/);
    assert.equal(r.api.serviceHealthStatus(model).retryAfterMs,30000);
    await assert.rejects(r.api.requestServiceText(model,'cooldown'),e=>e.code==='SERVICE_COOLDOWN');assert.equal(r.calls.length,2);
    r.advance(30001);r.respond(null);
    const probe=r.api.requestServiceText(model,'probe');await turn();
    assert.equal(r.api.serviceHealthStatus(model).probing,true);
    await assert.rejects(r.api.requestServiceText(model,'second probe'),e=>e.code==='SERVICE_COOLDOWN');assert.equal(r.calls.length,3);
    r.calls[2].onload(ok());await probe;
    assert.equal(r.api.serviceHealthStatus(model).state,'ready');assert.equal(r.api.serviceHealthStatus(model).available,true);
});

test('failed probes back off exponentially with a five-minute ceiling',async()=>{
    const r=runtime({respond:o=>o.onload(fail())}),model=p();
    await assert.rejects(r.api.requestServiceText(model,'one'));await assert.rejects(r.api.requestServiceText(model,'two'));
    for(const delay of [30000,60000,120000,240000,300000,300000]){
        assert.equal(r.api.serviceHealthStatus(model).retryAfterMs,delay);r.advance(delay+1);
        await assert.rejects(r.api.requestServiceText(model,'retry'),/HTTP 500/);
    }
    assert.equal(r.calls.length,8);
});

test('key rotation skips throttled credentials and preserves Retry-After seconds',async()=>{
    const r=runtime({respond:(o,n)=>o.onload(n===1?fail(429,'Retry-After: 120'):ok())}),model=p({apiKeys:['first','second']});
    await assert.rejects(r.api.requestServiceText(model,'one'),e=>e.status===429&&e.retryAfterMs===120000);
    await r.api.requestServiceText(model,'two');await r.api.requestServiceText(model,'three');
    assert.deepEqual(r.calls.map(x=>x.headers.Authorization),['Bearer first','Bearer second','Bearer second']);
    r.advance(120001);await r.api.requestServiceText(model,'four');assert.equal(r.calls[3].headers.Authorization,'Bearer first');
});

test('Retry-After supports HTTP dates, defaults invalid or absent values to sixty seconds',async()=>{
    for(const variant of ['date','missing','invalid']){
        const r=runtime(),model=p();const headers=variant==='date'?'Retry-After: '+new Date(r.now+90000).toUTCString():variant==='invalid'?'Retry-After: -1':'';
        r.respond(o=>o.onload(fail(429,headers)));await assert.rejects(r.api.requestServiceText(model,'one'));
        assert.equal(r.api.serviceHealthStatus(model).retryAfterMs,variant==='date'?90000:60000);
    }
});

test('503 Retry-After is honored immediately and can exceed the normal backoff ceiling',async()=>{
    const r=runtime({respond:o=>o.onload(fail(503,'Retry-After: 600'))}),model=p();
    await assert.rejects(r.api.requestServiceText(model,'one'));assert.equal(r.api.serviceHealthStatus(model).retryAfterMs,600000);
    await assert.rejects(r.api.requestServiceText(model,'two'),e=>e.code==='SERVICE_COOLDOWN');assert.equal(r.calls.length,1);
});

test('401/403 block only their keys until editing configuration or manual retry',async()=>{
    const r=runtime({respond:(o,n)=>o.onload(fail(n===1?401:403))}),model=p({apiKeys:['first','second']});
    await assert.rejects(r.api.requestServiceText(model,'one'));await assert.rejects(r.api.requestServiceText(model,'two'));
    assert.equal(r.api.serviceHealthStatus(model).blocked,true);r.advance(86400000);
    await assert.rejects(r.api.requestServiceText(model,'again'),e=>e.blocked&&e.retryAt===Infinity);assert.equal(r.calls.length,2);
    r.respond(o=>o.onload(ok()));await r.api.requestServiceText({...model,revision:'2'},'edited');
    assert.equal(r.api.serviceHealthStatus(model).blocked,true);
    r.api.resetServiceHealth(model.id);await r.api.requestServiceText(model,'manual');assert.equal(r.api.serviceHealthStatus(model).available,true);
});

test('an aborted recovery probe releases its reservation without increasing failure count',async()=>{
    const r=runtime({respond:o=>o.onload(fail())}),model=p();
    await assert.rejects(r.api.requestServiceText(model,'one'));await assert.rejects(r.api.requestServiceText(model,'two'));r.advance(30001);r.respond(null);
    const ctrl=new AbortController(),probe=r.api.requestServiceText(model,'probe',ctrl.signal),rejection=assert.rejects(probe,e=>e.name==='AbortError');await turn();ctrl.abort();await rejection;
    assert.equal(r.api.serviceHealthStatus(model).available,true);assert.equal(r.api.serviceHealthStatus(model).probing,false);
    r.respond(o=>o.onload(ok()));await r.api.requestServiceText(model,'next');assert.equal(r.api.serviceHealthStatus(model).state,'ready');
});

test('queued requests stop after the circuit opens and stale successes cannot close it',async()=>{
    const r=runtime(),model=p({limits:{concurrency:1,timeoutMs:2000}});
    const a=r.api.requestServiceText(model,'one'),b=r.api.requestServiceText(model,'two'),c=r.api.requestServiceText(model,'three');
    const errors=[assert.rejects(a),assert.rejects(b),assert.rejects(c,e=>e.code==='SERVICE_COOLDOWN')];
    await turn();r.calls[0].onload(fail());await turn();r.calls[1].onload(fail());await Promise.all(errors);assert.equal(r.calls.length,2);
    const concurrent=runtime(),m=p();const one=concurrent.api.requestServiceText(m,'one'),two=concurrent.api.requestServiceText(m,'two'),late=concurrent.api.requestServiceText(m,'late');
    const failed=[assert.rejects(one),assert.rejects(two)];await turn();concurrent.calls[0].onload(fail());concurrent.calls[1].onload(fail());await Promise.all(failed);concurrent.calls[2].onload(ok());await late;
    assert.equal(concurrent.api.serviceHealthStatus(m).state,'cooldown');
});

test('invalid semantic output counts as a provider failure while successful validation recovers',async()=>{
    const r=runtime({respond:o=>o.onload(ok('invalid output'))}),model=p();const options={validate:()=>{throw Error('No valid IDs');}};
    await assert.rejects(r.api.requestServiceText(model,'one',undefined,options),/No valid IDs/);await assert.rejects(r.api.requestServiceText(model,'two',undefined,options));
    assert.equal(r.api.serviceHealthStatus(model).retryAfterMs,30000);
    r.advance(30001);await r.api.requestServiceText(model,'probe',undefined,{validate:text=>assert.equal(text,'invalid output')});assert.equal(r.api.serviceHealthStatus(model).available,true);
});

test('translation uses fallback throughout cooldown and restores the preferred model after recovery',async()=>{
    let primaryFailures=0;
    const r=runtime({app:true});
    // Read current configured names; the default model can change without changing this regression.
    const mainModel=r.evaluate("customFor('index').model");r.respond(o=>{const primary=JSON.parse(o.data).model===mainModel;o.onload(primary&&primaryFailures++<2?fail():ok(primary?'Bản chính':'Bản dự phòng'));});
    for(let i=0;i<3;i++){r.evaluate(`translate(sentences[${i}],1)`);await turn();}
    assert.equal(r.calls.length,5);assert.equal(r.evaluate('translationActualProvider'),'index9');assert.equal(r.controls.primaryProvider.value,'index');
    assert.equal(r.evaluate('translations.size'),3);assert.equal(r.evaluate('pending.size'),0);assert.equal(r.evaluate('inspector.length'),0);
    assert.ok(r.evaluate('translationProviderStatus()').includes('Nghỉ'));
    r.advance(30001);r.evaluate('translate(sentences[3],1)');await turn();
    assert.equal(r.calls.length,6);assert.equal(r.evaluate('translationActualProvider'),'index');assert.equal(r.evaluate('translations.size'),4);
});

test('all unavailable translation services wait without repeated jobs and manual reset wakes retries',async()=>{
    const r=runtime({app:true,respond:o=>o.onload(fail(429,'Retry-After: 90'))});
    r.evaluate('translate(sentences[0],1)');await turn();assert.equal(r.calls.length,2);assert.equal(r.evaluate('pending.size'),0);
    for(let i=0;i<100;i++)r.evaluate('translate(sentences[1],1)');await turn();assert.equal(r.calls.length,2);
    assert.equal(r.evaluate('translationRetryUntil'),r.now+90000);
    r.api.resetServiceHealth();r.respond(o=>o.onload(ok()));r.evaluate('translate(sentences[0],1)');await turn();
    assert.equal(r.calls.length,3);assert.equal(r.evaluate('translations.size'),1);
});

test('translation partial results survive fallback and invalid IDs open the same transport circuit',async()=>{
    const r=runtime({app:true}),mainModel=r.evaluate("customFor('index').model");
    r.respond(o=>o.onload(ok(JSON.parse(o.data).model===mainModel?'[0] Một':'Hai')));
    r.evaluate('translate(sentences[0],2)');await turn();assert.equal(r.calls.length,2);
    assert.equal(r.evaluate('translations.get(translationKey(sentences[0]))'),'Một');assert.equal(r.evaluate('translations.get(translationKey(sentences[1]))'),'Hai');
    r.respond(o=>o.onload(ok(JSON.parse(o.data).model===mainModel?'```json\n{"wrong":true}\n```':'Dự phòng')));
    r.evaluate('translate(sentences[2],1)');await turn();r.evaluate('translate(sentences[3],1)');await turn();
    assert.equal(r.evaluate("serviceHealthStatus(customFor('index')).state"),'cooldown');assert.equal(r.evaluate('translations.size'),4);
});

test('debug capture is opt-in, redacted, bounded, and clears all detailed records when disabled',async()=>{
    const r=runtime({app:true,respond:o=>o.onload(ok())});
    r.evaluate("inspect({provider:'index',response:'secret'});sample('index',100)");assert.equal(r.evaluate('inspector.length'),0);assert.equal(r.evaluate('Object.keys(providerSamples).length'),0);
    let result;await new Promise(resolve=>r.api.requestServiceTextCallback(p(),'hello',(error,text,raw,diagnostics)=>{result={error,text,raw,diagnostics};resolve();}));
    assert.equal(result.raw,'');assert.equal(result.diagnostics.requestPayload,undefined);
    r.evaluate("setDebugCapture(true);const records=serviceRecords();records[0].apiKeys=['secret-credential'];saveServiceRecords(records);for(let i=0;i<100;i++)inspect({provider:'index',status:'OK',response:'secret-credential '+('x'.repeat(20000)),targets:[{id:i,text:'hello'}]});sample('index',10)");
    assert.ok(r.evaluate('inspector.length')>0);assert.ok(r.evaluate('inspector.length')<=40);assert.ok(r.evaluate('inspectorBytes')<=262144);assert.ok(!r.evaluate('JSON.stringify(inspector)').includes('secret-credential'));
    r.evaluate('inspector.length=0;inspect({provider:"index",status:"OK"})');assert.equal(r.evaluate('inspector.length'),1);assert.ok(r.evaluate('inspectorBytes')<200);
    r.evaluate('setDebugCapture(false)');assert.equal(r.evaluate('inspector.length'),0);assert.equal(r.evaluate('inspectorBytes'),0);assert.equal(r.evaluate('Object.keys(providerSamples).length'),0);
});
