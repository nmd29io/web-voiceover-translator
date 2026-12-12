import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const request=await readFile(new URL('../src/services/request.js',import.meta.url),'utf8');
const engine=await readFile(new URL('../src/asr/engine.js',import.meta.url),'utf8');
const controller=await readFile(new URL('../src/asr/controller.js',import.meta.url),'utf8');
const p={id:'asr:one',modelId:'asr:one',kind:'asr',displayName:'One',model:'2b',revision:1,requests:{asr:{bodyType:'multipart'},status:{responsePath:'data'}},limits:{concurrency:1},polling:{jobIdPath:'job_id',statePath:'state',resultPath:'data',doneValues:['done'],errorValues:['failed'],intervalMs:1,timeoutMs:2000}};
const done={state:'done',data:[{start:0,end:1,text:'Hello'}]};
function runtime(respond){
 const calls=[],sandbox=vm.createContext({Blob,FormData,ArrayBuffer,DataView,Uint8Array,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,performance,serviceAbortError:()=>Object.assign(Error('Aborted'),{name:'AbortError'})});
 vm.runInContext(request+'\n'+engine,sandbox);
 sandbox.requestServiceData=async(provider,kind,context,signal)=>{calls.push({provider,kind,context});return respond(kind,context,calls.length,signal);};
 sandbox.serviceJobDelay=async(ms,signal)=>{if(signal?.aborted)throw Object.assign(Error('Aborted'),{name:'AbortError'});await new Promise(resolve=>setTimeout(resolve,1));};
 return {sandbox,calls,run:job=>sandbox.requestAsrResult(p,{audioFile:new Blob(['audio'])},undefined,()=>{},job)};
}
test('ASR resumes the accepted job after a GET failure without uploading audio twice',async()=>{
 let gets=0,changes=0;const r=runtime(kind=>kind==='asr'?{job_id:'accepted'}:++gets===1?Promise.reject(Object.assign(Error('Network error'),{retryable:true})):done),job={onChange:()=>{changes++;}};
 await assert.rejects(r.run(job),/Network/);assert.equal(job.jobId,'accepted');assert.ok(changes>=2);
 assert.deepEqual(await r.run(job),done.data);assert.equal(r.calls.filter(c=>c.kind==='asr').length,1);assert.equal(r.calls.filter(c=>c.kind==='status').length,2);
 assert.equal(r.calls.at(-1).context.jobId,'accepted');
});
test('an ambiguous POST timeout requires explicit retry before another POST',async()=>{
 const r=runtime(()=>{throw Error('Timeout sau 120 giây');}),job={};
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_UNKNOWN'&&e.retryable===false);assert.equal(job.ambiguous,true);
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_UNKNOWN');assert.equal(r.calls.length,1);
 delete job.ambiguous;job.deadlineAt=0;
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_UNKNOWN');assert.equal(r.calls.length,2);
});
test('terminal remote failure does not silently submit a replacement',async()=>{
 const r=runtime(kind=>kind==='asr'?{job_id:'bad'}:{state:'failed',message:'unsupported audio'}),job={};
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_FAILED'&&e.retryable===false);assert.equal(job.terminal,true);
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_FAILED');assert.equal(r.calls.length,2);
});
test('cooldown while polling preserves the remote job',async()=>{
 let gets=0;const r=runtime(kind=>kind==='asr'?{job_id:'one'}:++gets===1?Promise.reject(Object.assign(Error('cooldown'),{code:'SERVICE_COOLDOWN',retryAt:Date.now()+1})):done);
 assert.deepEqual(await r.run({}),done.data);assert.equal(r.calls.filter(c=>c.kind==='asr').length,1);
});
test('a missing result is permanent but keeps the accepted ID for inspection or retry',async()=>{
 const r=runtime(kind=>kind==='asr'?{job_id:'one'}:{state:'done'}),job={};
 await assert.rejects(r.run(job),e=>e.code==='ASR_RESULT_INVALID'&&e.retryable===false);assert.equal(job.jobId,'one');
 await assert.rejects(r.run(job),e=>e.code==='ASR_RESULT_INVALID');assert.equal(r.calls.filter(c=>c.kind==='asr').length,1);
});
test('remote job deadline requires manual continuation and never causes a new POST',async()=>{
 const r=runtime(()=>done),job={jobId:'existing',acceptedAt:Date.now()-200,deadlineAt:Date.now()-1};
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_TIMEOUT');assert.equal(job.expired,true);
 await assert.rejects(r.run(job),e=>e.code==='ASR_JOB_TIMEOUT');
 job.expired=false;job.deadlineAt=0;assert.deepEqual(await r.run(job),done.data);
 assert.equal(r.calls.filter(c=>c.kind==='asr').length,0);
});
test('restoring checkpoints excludes finished chunks and guards unknown submissions',()=>{
 const r=runtime(()=>{});r.sandbox.checkpoint={jobs:[{index:0,jobId:'finished'},{index:1,jobId:'accepted',acceptedAt:5},{index:2,submittedAt:6},{index:100,jobId:'bad'}]};
 const result=vm.runInContext('asrRestoreJobs(asrPlanChunks(16000*90,30),checkpoint,new Map([[0,[]]]))',r.sandbox);
 assert.equal(result.size,2);assert.equal(result.get(1).jobId,'accepted');assert.equal(result.get(2).ambiguous,true);
});
test('ASR retry budget ignores cooldown and abort, and stops after three real failures',()=>{
 const r=runtime(()=>{}),f=r.sandbox.asrFailureState;
 const first=f(null,Error('network'),'transient',100);assert.equal(first.count,1);assert.equal(first.until,5100);
 const cooled=f(first,{code:'SERVICE_COOLDOWN',retryAt:9000},'cooldown',100);assert.equal(cooled.count,1);assert.equal(cooled.until,9000);
 assert.equal(f(cooled,Error('abort'),'abort',100),cooled);
 const third=f(f(cooled,Error('network'),'transient',100),Error('network'),'transient',100);assert.equal(third.count,3);assert.equal(third.blocked,true);assert.equal(third.until,Infinity);
 assert.equal(f(null,{retryable:false},'permanent',100).blocked,true);
});
test('cancelling polling retains a serializable accepted handle for the next session',async()=>{
 let resumed=false;const r=runtime((kind,context,count,signal)=>kind==='asr'?{job_id:'accepted'}:resumed?done:new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Object.assign(Error('Aborted'),{name:'AbortError'})),{once:true}))),ctrl=new AbortController(),job={};
 const pending=r.sandbox.requestAsrResult(p,{audioFile:new Blob(['audio'])},ctrl.signal,()=>{},job);
 for(let i=0;i<30&&r.calls.length<2;i++)await new Promise(resolve=>setTimeout(resolve,1));
 assert.equal(job.jobId,'accepted');ctrl.abort();await assert.rejects(pending,e=>e.name==='AbortError');
 r.sandbox.checkpoint={jobs:[{index:0,...JSON.parse(JSON.stringify(job))}]};
 const restored=vm.runInContext('asrRestoreJobs(asrPlanChunks(16000*6,6),checkpoint)',r.sandbox).get(0);
 resumed=true;assert.deepEqual(await r.run(restored),done.data);assert.equal(r.calls.filter(c=>c.kind==='asr').length,1);
});
test('manual retry retains successful ASR chunks and retries only unfinished work',async()=>{
 const nodes={wvAsrPrimary:{value:p.id},wvAsrStart:{},wvAsrCancel:{},wvAsrStatus:{},wvAsrBufferStatus:{}};
 const calls=[],slots=new Map(),sandbox=vm.createContext({Blob,ArrayBuffer,DataView,Uint8Array,AbortController,performance,setTimeout,clearTimeout,localStorage:{getItem:()=>null},$:id=>nodes[id]||null,video:{currentTime:0},mediaInfo:{key:'video',bvid:'b',cid:'c',duration:12},subtitleSourceMode:'asr',videoKey:()=> 'video',serviceProviderFor:()=>p,ASR_MAX_SECONDS:600,confirm:()=>true,asrCheck:signal=>{if(signal?.aborted)throw Object.assign(Error('aborted'),{name:'AbortError'});},asrSourceKey:()=> 'source',asrCacheAccess:async(key,value)=>{if(value!==undefined){slots.set(key,value);return true;}return slots.get(key)||null;},asrResolveAudio:async()=>({}),asrDownloadAudio:async()=>new Blob(['audio']),asrDecodeAudio:async()=>new Float32Array(16000*12),scheduleSubtitleDiscovery:()=>{},serviceHealthStatus:()=>({available:true}),serviceRedact:value=>value,resetServiceHealth:()=>{}});
 vm.runInContext(engine+'\n'+controller,sandbox);
 let fail=true;sandbox.asrProcessPart=async(pcm,plan,index)=>{calls.push(index);if(index===1&&fail)throw Object.assign(Error('manual retry required'),{retryable:false});return [{start:plan[index].from/16000,end:plan[index].to/16000,text:'part '+index}];};
 const running=sandbox.startAsr();
 for(let i=0;i<20&&!vm.runInContext('asrJob?.failed?.size',sandbox);i++)await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[0,1]);assert.equal(vm.runInContext('asrJob.parts.size',sandbox),1);
 fail=false;sandbox.retryAsr();await running;
 assert.deepEqual(calls,[0,1,1]);assert.equal(slots.get('progress').complete,true);assert.equal(slots.get('progress').parts.length,2);
});
