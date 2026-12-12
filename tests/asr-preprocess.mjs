import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=(await Promise.all(['subtitles/parser','asr/engine'].map(p=>readFile(new URL('../src/'+p+'.js',import.meta.url),'utf8')))).join('\n');
const ctx=vm.createContext({Blob,ArrayBuffer,DataView,Uint8Array});vm.runInContext(source,ctx);
test('ASR WAV uses mono 16 kHz PCM16',async()=>{
 const blob=vm.runInContext('asrWav(new Float32Array([-1,0,1]))',ctx),b=Buffer.from(await blob.arrayBuffer());
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(24),16000);assert.equal(b.readUInt16LE(22),1);assert.equal(b.readInt16LE(44),-32768);assert.equal(b.readInt16LE(48),32767);
});
test('API cue offsets and millisecond timestamps remain absolute',()=>{
 ctx.data=[{start:1000,end:2000,text:'Hello'},{start:4000,end:9000,text:'Last'}];
 const cues=JSON.parse(JSON.stringify(vm.runInContext('asrTimestampCues(data,160000,240000,"ms")',ctx)));
 assert.deepEqual(cues,[{id:0,start:11,end:12,text:'Hello'},{id:1,start:14,end:15,text:'Last'}]);
});

test('VAD chunk plan covers the full original timeline and cuts at quiet frames',()=>{
 const result=vm.runInContext(`(()=>{const n=16000*65,scores=new Float32Array(Math.ceil(n/512)).fill(1);scores.fill(0,800,830);return asrPlanChunks(n,30,scores)})()`,ctx);
 assert.equal(result[0].from,0);assert.ok(result[0].to<480000);assert.ok(result[0].to>=384000);assert.equal(result.at(-1).to,1040000);
 for(let i=1;i<result.length;i++)assert.equal(result[i].from,result[i-1].to);
 assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('asrPlanChunks(500000,30)',ctx))),[{from:0,to:480000},{from:480000,to:500000}]);
});
test('RMS distinguishes quiet and loud frames',()=>{
 const scores=vm.runInContext('asrRmsScores(new Float32Array(1024).fill(0.2,512))',ctx);assert.deepEqual(Array.from(scores),[0,1]);
});
test('Silero WASM inference uses 512 samples, retains recurrent state and releases session',async()=>{
 ctx.setTimeout=setTimeout;ctx.asrCheck=signal=>{if(signal?.aborted)throw Error('abort');};
 let calls=0,released=false;
 class Tensor{constructor(type,data,dims){Object.assign(this,{type,data,dims});}dispose(){}}
 ctx.loader=async()=>({Tensor,InferenceSession:{create:async(url,options)=>{assert.equal(options.executionProviders[0],'wasm');return {run:async feeds=>{assert.equal(feeds.input.data.length,512);assert.equal(feeds.sr.data[0],16000n);assert.equal(feeds.state.data[0],calls);calls++;return {output:new Tensor('float32',new Float32Array([0.25]),[1,1]),stateN:new Tensor('float32',new Float32Array(256).fill(calls),[2,1,128])};},release:async()=>{released=true;}};}}});
 const scores=await vm.runInContext('asrSileroScores(new Float32Array(700),null,()=>{},loader)',ctx);assert.deepEqual(Array.from(scores),[0.25,0.25]);assert.equal(calls,2);assert.equal(released,true);
});

test('ASR status feeds the shared log without a separate diagnostic store',async()=>{
 const controller=await readFile(new URL('../src/asr/controller.js',import.meta.url),'utf8');
 const events=[],status={textContent:''},sandbox=vm.createContext({$:()=>status,traceEvent:event=>events.push(event)});vm.runInContext(controller,sandbox);
 vm.runInContext("asrReport('Tải audio 1.0 MiB');asrReport('Tải audio 1.0 MiB');asrReport('Upload ASR');",sandbox);
 assert.equal(events.length,2);assert.equal(events[0].kind,'asr');
 vm.runInContext("asrReport('https://example.test/?token=secret Bearer abc123');",sandbox);
 assert.ok(!events.at(-1).message.includes('secret'));assert.ok(!events.at(-1).message.includes('abc123'));assert.equal(status.textContent,'[URL] Bearer [redacted]');
 assert.equal(vm.runInContext('typeof asrLogEntries',sandbox),'undefined');
});

test('DASH byte range download assembles contiguous ranges and rejects incomplete response',async()=>{
 const source=await readFile(new URL('../src/asr/source.js',import.meta.url),'utf8');
 const sandbox=vm.createContext({Blob,AbortController});vm.runInContext(source,sandbox);
 const total=4*1024*1024+3,requests=[];
 sandbox.get=async(url,signal,progress,options)=>{const [a,b]=options.range;requests.push([a,b]);const end=Math.min(b,total-1);return {status:206,headers:'Content-Range: bytes '+a+'-'+end+'/'+total,blob:new Blob([new Uint8Array(end-a+1)],{type:'audio/mp4'})};};
 const out=await vm.runInContext("asrDownloadRanges('test',new AbortController().signal,()=>{},()=>{},get)",sandbox);
 assert.equal(out.size,total);assert.equal(out.type,'audio/mp4');assert.equal(requests.length,2);assert.equal(requests[1][0],4194304);
 sandbox.get=async()=>({status:206,headers:'Content-Range: bytes 1-3/4',blob:new Blob(['abc'])});
 await assert.rejects(vm.runInContext("asrDownloadRanges('test',new AbortController().signal,()=>{},()=>{},get)",sandbox),/Range/);
});

test('Index Echo cue mapping preserves source text and clamps absolute timestamp to chunk',()=>{
 ctx.echo=[{st:0,et:0.88,zh:'从前，',tgt:'translated'},{st:29.08,et:30.08,zh:'滋养万物。',tgt:'translated'}];
 const cues=JSON.parse(JSON.stringify(vm.runInContext("asrTimestampCues(echo,480000,960000,'s',{start:'st',end:'et',text:'zh'})",ctx)));
 assert.deepEqual(cues,[{id:0,start:30,end:30.88,text:'从前，'},{id:1,start:59.08,end:60,text:'滋养万物。'}]);
});

test('ASR append preserves speech objects and cache epoch',async()=>{
 const source=await readFile(new URL('../src/subtitles/tracks.js',import.meta.url),'utf8');
 const sandbox=vm.createContext({videoKey:()=> 'v',verified:{key:'v',trackId:'a'},loadedTrackRevision:'1',subtitleLoadToken:0,mediaInfo:{duration:60},segments:[{start:0,end:1,text:'a'}],sentences:[{start:0,end:1,text:'a',contextIndex:0}],buildSentences:x=>x.map(c=>({...c})),$:()=>({checked:false}),bufferEnd:10,nextTranslation:1,nextAudio:1,nextCaption:1,wake:()=>{}});
 vm.runInContext(source,sandbox);
 const original=sandbox.sentences[0];sandbox.previous={uid:'a',revision:'1',generatedAsr:true,asrSignature:'s',cues:sandbox.segments.slice()};sandbox.track={...sandbox.previous,revision:'2',cues:[...sandbox.previous.cues,{start:30,end:31,text:'b'}]};
 assert.equal(vm.runInContext('asrAppendTrack(track,previous)',sandbox),true);assert.equal(sandbox.sentences[0],original);assert.equal(sandbox.sentences.length,2);assert.equal(sandbox.sentences[1].contextIndex,1);assert.equal(sandbox.bufferEnd,-1);assert.equal(sandbox.loadedTrackRevision,'2');
});

test('ASR lookahead prioritizes playhead and coverage does not count holes',()=>{
 const out=JSON.parse(JSON.stringify(vm.runInContext("(()=>{const plan=asrPlanChunks(16000*240,30),parts=new Map([[0,[]],[3,[]],[4,[]]]);return {wanted:asrWindowIndices(plan,95,60),coverage:asrCoverage(plan,parts,95),hole:asrCoverage(plan,parts,40)}})()",ctx)));
 assert.deepEqual(out.wanted,[3,4,5]);assert.equal(out.coverage.ahead,55);assert.equal(out.coverage.covered,90);assert.equal(out.hole.ahead,0);
});
test('ASR checkpoint migrates old prefix including silent chunks and sorts sparse results',()=>{
 const result=JSON.parse(JSON.stringify(vm.runInContext("(()=>{const plan=asrPlanChunks(16000*90,30),parts=asrRestoreParts(plan,{next:2,cues:[{start:31,end:32,text:'b'}]});parts.set(2,[{start:61,end:62,text:'c'}]);return {size:parts.size,cues:asrPartCues(parts)}})()",ctx)));
 assert.equal(result.size,3);assert.deepEqual(result.cues.map(x=>x.id),['1:0','2:0']);
});

test('ASR preserves cooldown metadata rather than counting it as transport failure',async()=>{
 const sandbox=vm.createContext({Blob,ArrayBuffer,DataView,Uint8Array,asrCheck:()=>{},serviceRedact:s=>s,asrRequestResult:()=>{}});
 const engine=await readFile(new URL('../src/asr/engine.js',import.meta.url),'utf8');vm.runInContext(engine,sandbox);
 vm.runInContext("asrRequestSegment=async()=>{throw Object.assign(Error('cooldown'),{code:'SERVICE_COOLDOWN',retryAt:12345})}",sandbox);
 await assert.rejects(vm.runInContext("asrProcessPart(new Float32Array(16),[{from:0,to:16}],0,{displayName:'test',model:'2b'},null,()=>{})",sandbox),e=>e.code==='SERVICE_COOLDOWN'&&e.retryAt===12345);
});

test('new ASR plan starts with at most six seconds and retains exact full coverage',()=>{
 const plan=JSON.parse(JSON.stringify(vm.runInContext('asrPlanChunks(16000*67,30,null,6)',ctx)));
 assert.equal(plan[0].to,96000);assert.equal(plan[1].to-plan[1].from,480000);assert.equal(plan.at(-1).to,1072000);
 for(let i=1;i<plan.length;i++)assert.equal(plan[i].from,plan[i-1].to);
});
