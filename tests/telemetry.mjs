import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {registrySource,transportSource} from './helpers/service-sources.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const metrics=(await Promise.all(['src/core/performance.js','src/core/telemetry.js'].map(read))).join('\n');
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const model=(extra={})=>({id:'model-one',serviceId:'service-one',name:'Demo',model:'chosen-model',type:'openai',endpoint:'https://api.example.test/v1?key=private-query',apiKeys:['private-key'],limits:{concurrency:1,timeoutMs:2000},...extra});
const ok=()=>({status:200,responseText:JSON.stringify({choices:[{message:{content:'Xin chào'}}]}),responseHeaders:'Content-Type: application/json'});
function runtime(){
    let now=0;const calls=[],context=vm.createContext({URL,URLSearchParams,Blob,FormData,ArrayBuffer,Uint8Array,DataView,TextDecoder,atob,AbortController,setTimeout,clearTimeout,queueMicrotask,structuredClone,GM_getValue:(_key,fallback)=>fallback,GM_setValue:()=>{},performance:{now:()=>now},GM_xmlhttpRequest(options){calls.push(options);return {abort(){options.onabort?.();}};}});
    vm.runInContext(metrics+'\n'+transportSource+'\nglobalThis.api={traceBegin,tracePhase,traceEnd,traceEvent,traceSnapshot,traceClear,traceSetRecording,traceExport,perfSnapshot,serviceErrorKind,serviceProblem,serviceProblemClear,serviceProblemSnapshot,serviceHealthTake,serviceHealthFinish,serviceHealthStatus,resetServiceHealth,requestServiceText};',context);
    return {api:context.api,calls,context,at:value=>{now=value;},evaluate:source=>vm.runInContext(source,context)};
}

test('trace uses monotonic phases and measures completed operations only',()=>{
    const r=runtime(),p=model(),id=r.api.traceBegin({kind:'asr',name:'Đoạn 1',provider:p,scope:'job',phase:'queue',audioSeconds:15});
    r.at(100);r.api.tracePhase(id,'request');assert.equal(r.api.perfSnapshot().groups[0].count,0);assert.equal(r.api.perfSnapshot().active,1);
    r.at(350);r.api.tracePhase(id,'poll');r.at(500);r.api.traceEnd(id,'success');
    const span=r.api.traceSnapshot().spans[0];assert.equal(span.duration,500);assert.equal(span.phases[0].end,100);assert.equal(span.phases[1].end,350);assert.equal(span.phases[2].end,500);
    const group=r.api.perfSnapshot().groups[0];assert.equal(group.count,1);assert.equal(group.p50,500);assert.equal(group.p95,500);assert.equal(group.active,0);
});

test('clearing and pausing diagnostic recording preserve runtime metrics and problems',()=>{
    const r=runtime(),p=model(),id=r.api.traceBegin({kind:'tts',provider:p,phase:'request'});r.at(10);r.api.traceEnd(id,'success');
    const active=r.api.traceBegin({kind:'tts',provider:p});r.api.serviceProblem('tts',p,Object.assign(Error('Network failed'),{code:'NETWORK_ERROR'}));
    r.api.traceClear();assert.equal(r.api.traceSnapshot().spans.length,1);assert.equal(r.api.perfSnapshot().groups[0].count,1);assert.equal(r.api.serviceProblemSnapshot().length,1);
    r.api.traceSetRecording(false);r.api.traceEvent({kind:'tts',message:'not recorded'});const hidden=r.api.traceBegin({kind:'tts',provider:p});r.at(30);r.api.traceEnd(hidden,'success');r.api.traceEnd(active,'success');
    assert.equal(r.api.traceSnapshot().events.length,0);assert.equal(r.api.perfSnapshot().groups[0].count,3);assert.equal(r.api.perfSnapshot().active,0);assert.equal(r.api.traceSnapshot().spans.length,1);
});

test('diagnostic exports omit payloads, credentials, query strings and interpolated job IDs',()=>{
    const r=runtime(),p=model({requests:{status:{path:'/jobs/{{jobId}}?token={{apiKey}}'}}});
    const id=r.api.traceBegin({kind:'asr',provider:p,name:'GET result',method:'GET',url:'https://api.example.test/jobs/super-secret-job?token=private-key',phase:'request',headers:{Authorization:'Bearer private-key'},payload:'AUDIOPAYLOAD',body:'AUDIOPAYLOAD',jobId:'super-secret-job'});
    r.api.traceEvent({kind:'asr',provider:p,message:'job_id=super-secret-job private-key https://api.example.test/result?key=private-query'});r.at(50);r.api.traceEnd(id,'error',{error:'Bearer private-key {"job_id":"super-secret-job"}'});
    for(const format of ['json','chrome']){const exported=r.api.traceExport(format);for(const secret of ['private-key','private-query','super-secret-job','AUDIOPAYLOAD','?token=','?key='])assert.ok(!exported.includes(secret),secret+' leaked in '+format);}
    assert.equal(r.api.traceSnapshot().spans[0].path,'/jobs/:value');const chrome=JSON.parse(r.api.traceExport('chrome'));assert.equal(chrome.traceEvents[0].ph,'X');assert.equal(chrome.traceEvents[0].dur,50000);
});

test('bounded history and snapshots do not share mutable diagnostic records',()=>{
    const r=runtime();for(let i=0;i<700;i++){r.at(i*10);const id=r.api.traceBegin({kind:'local',name:'Work '+i});r.api.traceEnd(id,'success');r.api.traceEvent({kind:'local',message:'Event '+i});}
    const snapshot=r.api.traceSnapshot();assert.equal(snapshot.spans.length,500);assert.equal(snapshot.events.length,500);assert.equal(snapshot.dropped,400);assert.equal(r.api.perfSnapshot().groups[0].count,700);assert.equal(r.api.perfSnapshot().groups[0].sampleCount,128);
    snapshot.spans[0].phases[0].name='mutated';snapshot.events[0].message='mutated';assert.notEqual(r.api.traceSnapshot().spans[0].phases[0].name,'mutated');assert.notEqual(r.api.traceSnapshot().events[0].message,'mutated');
});

test('queue wait and actual HTTP round-trip are separate grouped measurements',async()=>{
    const r=runtime(),p=model(),one=r.api.requestServiceText(p,'one'),two=r.api.requestServiceText(p,'two');await turn();assert.equal(r.calls.length,1);
    r.at(100);r.calls[0].onload(ok());await one;await turn();assert.equal(r.calls.length,2);
    r.at(160);r.calls[1].onload(ok());await two;await turn();
    const snapshot=r.api.traceSnapshot(),requests=snapshot.spans.filter(x=>x.scope==='request'),operations=snapshot.spans.filter(x=>x.scope==='operation');
    assert.deepEqual(Array.from(requests,x=>x.duration),[100,60]);assert.equal(operations[1].phases.find(x=>x.name==='queue').end,100);assert.equal(operations[1].duration,160);assert.ok(requests.every(x=>operations.some(parent=>parent.id===x.parentId)));assert.ok(requests.every(x=>x.kind==='translation'));
    const group=r.api.perfSnapshot().groups.find(x=>x.scope==='request');assert.equal(group.count,2);assert.equal(group.mean,80);assert.ok(!r.api.traceExport().includes('private-query'));assert.ok(!r.api.traceExport().includes('Xin chào'));
});

test('queued cancellation is an abort, does not call HTTP and does not count as failure',async()=>{
    const r=runtime(),p=model(),one=r.api.requestServiceText(p,'one'),ctrl=new AbortController(),two=r.api.requestServiceText(p,'two',ctrl.signal),aborted=assert.rejects(two,e=>e.name==='AbortError'&&e.requestSent===false);await turn();ctrl.abort();await aborted;
    r.at(30);r.calls[0].onload(ok());await one;await turn();assert.equal(r.calls.length,1);
    const groups=r.api.perfSnapshot().groups;assert.equal(groups.filter(x=>x.scope==='operation').reduce((sum,x)=>sum+x.aborts,0),1);assert.equal(groups.reduce((sum,x)=>sum+x.errors,0),0);assert.equal(r.api.serviceHealthStatus(p).available,true);
});

test('permanent model/schema errors pause until explicit retry and reset status routes too',()=>{
    const r=runtime(),p=model(),status={...p,id:p.id+'::status'},schema=Object.assign(Error('Invalid schema private-key'),{code:'RESPONSE_SCHEMA',retryable:false});
    r.api.serviceHealthFinish(r.api.serviceHealthTake(status),schema);r.api.serviceProblem('asr',p,schema);
    assert.equal(r.api.serviceHealthStatus(status).blocked,true);assert.equal(r.api.serviceHealthStatus(p).blocked,true);assert.equal(r.api.serviceProblemSnapshot()[0].classification,'permanent');assert.ok(!JSON.stringify(r.api.serviceProblemSnapshot()).includes('private-key'));
    r.api.serviceProblemClear('asr',p);r.api.serviceProblem('asr',p,Object.assign(Error('Generic blocked status'),{code:'SERVICE_COOLDOWN',blocked:true}));assert.ok(r.api.serviceProblemSnapshot()[0].message.includes('Invalid schema'));
    r.api.resetServiceHealth(p);assert.equal(r.api.serviceHealthStatus(status).available,true);assert.equal(r.api.serviceHealthStatus(p).available,true);assert.equal(r.api.serviceProblemSnapshot().length,0);
});

test('credential rotation stays within the selected model and cooldown/abort never become problems',()=>{
    const r=runtime(),p=model({apiKeys:['first-key','second-key']}),auth=Object.assign(Error('HTTP 401'),{status:401}),token=r.api.serviceHealthTake(p);r.api.serviceHealthFinish(token,auth);
    assert.equal(r.api.serviceErrorKind(auth,p),'transient');assert.equal(r.api.serviceHealthStatus(p).available,true);const next=r.api.serviceHealthTake(p);assert.equal(next.key,'second-key');r.api.serviceHealthFinish(next,auth);assert.equal(r.api.serviceErrorKind(auth,p),'permanent');
    r.api.serviceProblem('tts',p,Object.assign(Error('Wait'),{code:'SERVICE_COOLDOWN'}));r.api.serviceProblem('tts',p,Object.assign(Error('Abort'),{name:'AbortError'}));assert.equal(r.api.serviceProblemSnapshot().length,0);
    assert.equal(r.api.serviceErrorKind(Object.assign(Error('HTTP 400'),{status:400})),'permanent');assert.equal(r.api.serviceErrorKind(Object.assign(Error('HTTP 429'),{status:429})),'transient');assert.equal(r.api.serviceErrorKind(Object.assign(Error('Unknown job'),{code:'ASR_JOB_UNKNOWN',retryable:false})),'permanent');
});

test('missing selected model is a visible actionable problem without creating a health scope',()=>{
    const r=runtime();r.api.serviceProblem('translation',null,Object.assign(Error('Chưa chọn model'),{code:'CONFIG_ERROR',retryable:false}));
    const problem=r.api.serviceProblemSnapshot()[0];assert.equal(problem.kind,'translation');assert.equal(problem.providerId,'');assert.equal(problem.blocked,true);assert.equal(problem.retryAt,Infinity);assert.equal(r.evaluate('serviceHealth.size'),0);
});

test('saving a repaired configuration clears only changed routes and their status problems',()=>{
    const r=runtime();vm.runInContext(registrySource,r.context);const selected=r.evaluate("serviceProviderFor('index')"),sibling=r.evaluate("serviceProviderFor('index9')"),untouched=r.evaluate("serviceProviderFor('stv')"),status={...selected,id:'index::status'},error=Object.assign(Error('Invalid response schema'),{code:'RESPONSE_SCHEMA',retryable:false});
    r.api.serviceProblem('translation',selected,error);r.api.serviceProblem('asr',status,error);r.api.serviceProblem('translation',sibling,error);r.api.serviceProblem('translation',untouched,error);
    r.evaluate("const fixed=serviceRecords();fixed[0].models[0].revision=nextServiceRevision();saveServiceRecords(fixed)");
    assert.equal(r.api.serviceHealthStatus(r.evaluate("serviceProviderFor('index')")).available,true);assert.equal(r.api.serviceHealthStatus(status).available,true);assert.equal(r.api.serviceHealthStatus(sibling).blocked,true);assert.equal(r.api.serviceHealthStatus(untouched).blocked,true);
    assert.deepEqual(Array.from(r.api.serviceProblemSnapshot(),p=>p.providerId).sort(),['index9','stv']);
});

test('request statistics separate slow submits from quick polls, including active requests',()=>{
    const r=runtime();
    const start=method=>r.api.traceBegin({provider:model(),kind:'asr',scope:'request',method});
    const post=start('POST');r.at(12000);r.api.traceEnd(post);
    for(let i=1;i<=5;i++){const get=start('GET');r.at(12000+i*10);r.api.traceEnd(get);}
    start('GET');
    const groups=r.api.perfSnapshot().groups;
    assert.equal(groups.length,2);
    assert.equal(groups.find(x=>x.method==='POST').p50,12000);
    assert.equal(groups.find(x=>x.method==='GET').p50,10);
    assert.equal(groups.find(x=>x.method==='GET').active,1);
    assert.equal(groups.find(x=>x.method==='POST').active,0);
});
test('export omits unlabelled response echoes and keeps structural timing only',()=>{
    const r=runtime(),secret='a private subtitle or remote handle',id=r.api.traceBegin({kind:'asr',name:secret,model:secret,path:'/jobs/rawHandle',bytes:null});
    r.api.traceEvent({kind:'asr',message:secret});r.at(25);r.api.traceEnd(id,'error',{error:secret});
    for(const format of ['json','chrome']){
        const out=r.api.traceExport(format);
        assert.ok(!out.includes(secret)&&!out.includes('rawHandle'));
        assert.ok(out.includes('error'));
    }
    assert.equal(r.api.traceSnapshot().spans[0].bytes,undefined);
    assert.equal(r.api.traceSnapshot().spans[0].error,secret);
});
test('polls can pass waiting uploads twice, then a waiting upload runs',async()=>{
    const r=runtime(),run=r.evaluate('serviceWithSlot'),p=model(),order=[];
    let release;
    const busy=run(p,'',null,()=>new Promise(resolve=>{release=resolve;}));await turn();
    const jobs=['post1','post2','get1','get2','get3'].map(id=>run(p,'',null,()=>order.push(id),{poll:id.startsWith('get')}));
    release();await Promise.all([busy,...jobs]);
    assert.deepEqual(order,['get1','get2','post1','get3','post2']);
});
test('a later temporary failure cannot replace the action for an unresolved permanent failure',()=>{
    const r=runtime(),p=model();
    r.api.serviceProblem('tts',p,Object.assign(Error('bad voice'),{retryable:false}));
    r.api.serviceProblem('tts',p,Error('network'));
    assert.equal(r.api.serviceProblemSnapshot()[0].message,'bad voice');
});
test('resumed polling and cached captions never dilute complete ASR segment measurements',()=>{
 const r=runtime();
 for(const metric of ['segment','resume','cachedCue','firstCue']){
   const id=r.api.traceBegin({kind:'asr',scope:'job',metric});
   r.api.traceEnd(id);
 }
 assert.equal(r.api.perfSnapshot().groups.length,4);
});
