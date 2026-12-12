import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

import {transportSource as source} from './helpers/service-sources.mjs';
const wavBytes=()=>{const b=new Uint8Array(48);b.set(Buffer.from('RIFF'),0);new DataView(b.buffer).setUint32(4,40,true);b.set(Buffer.from('WAVEfmt '),8);b.set(Buffer.from('data'),36);return b;};
const arrayBuffer=value=>{const b=Buffer.isBuffer(value)?value:Buffer.from(value);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
const audioResponse=(bytes=wavBytes(),mime='audio/wav')=>({status:200,response:arrayBuffer(bytes),responseHeaders:'Content-Type: '+mime});
const jsonResponse=value=>({status:200,response:arrayBuffer(JSON.stringify(value)),responseText:JSON.stringify(value),responseHeaders:'Content-Type: application/json'});
const provider=(extra={})=>({id:'tts:test',serviceId:'service:test',type:'openai',endpoint:'https://api.example.com/v1',model:'test-model',voice:'test-voice',apiKeys:['secret-first','secret-second'],limits:{concurrency:2,timeoutMs:2000},...extra});
function runtime(respond){
    const calls=[];let aborts=0;
    const sandbox={URL,URLSearchParams,Blob,FormData,ArrayBuffer,Uint8Array,DataView,TextDecoder,atob,setTimeout,clearTimeout,performance,AbortController,
        GM_xmlhttpRequest(options){calls.push(options);queueMicrotask(()=>respond?.(options,calls.length));return {abort(){aborts++;options.onabort?.();}};}};
    vm.createContext(sandbox);vm.runInContext(source+'\nglobalThis.api={requestServiceAudio,requestServiceText,requestServiceTextCallback,serviceRequestPreview,serviceBuildRequest,servicePcmWav,serviceAudioBlob,serviceRedact,requestServiceData,requestAsrResult,serviceSubtitleCues};',sandbox);
    return {api:sandbox.api,calls,get aborts(){return aborts;}};
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));

test('OpenAI speech creates the documented payload and honors required key',async()=>{
    const r=runtime(o=>o.onload(audioResponse()));
    const result=await r.api.requestServiceAudio(provider({prompts:{tts:'Warm narration in {{language}}'}}),'Quoted "text"\nnext');
    assert.equal(result.type,'audio/wav');assert.equal(r.calls[0].url,'https://api.example.com/v1/audio/speech');
    const body=JSON.parse(r.calls[0].data);assert.equal(body.input,'Quoted "text"\nnext');assert.equal(body.voice,'test-voice');assert.equal(body.instructions,'Warm narration in vi');
    assert.equal(r.calls[0].headers.Authorization,'Bearer secret-first');assert.equal(r.calls[0].anonymous,true);assert.equal(r.calls[0].redirect,'error');
    await assert.rejects(r.api.requestServiceAudio(provider({id:'tts:missing',apiKeys:[],keyRequired:true}),'Hi'),e=>/API key/.test(e.message)&&e.code==='CONFIG_ERROR'&&e.retryable===false&&e.requestSent===false);
    assert.equal(r.calls.length,1);
});

test('Custom body and headers preserve exact endpoint and native JSON values',async()=>{
    const r=runtime(o=>o.onload(audioResponse()));
    const p=provider({type:'http',endpoint:'https://api.example.com/custom/speak',template:'{"input":"{{text}}","speed":"{{speed}}","key":"{{apiKey}}"}',headers:'{"Authorization":null,"X-Key":"{{apiKey}}"}'});
    await r.api.requestServiceAudio(p,'"line"\nnext');
    assert.equal(r.calls[0].url,p.endpoint);assert.equal(r.calls[0].headers.Authorization,undefined);assert.equal(r.calls[0].headers['X-Key'],'secret-first');
    const body=JSON.parse(r.calls[0].data);assert.equal(body.input,'"line"\nnext');assert.equal(body.speed,1);
    const preview=JSON.stringify(r.api.serviceRequestPreview(p,'tts','test'));assert.ok(!preview.includes('secret-first'));assert.ok(preview.includes('[redacted]'));
});

test('Gemini Native decodes base64 PCM with response sample rate and channels',async()=>{
    const pcm=Buffer.from([0,0,1,0,255,127,0,128]);
    const r=runtime(o=>o.onload(jsonResponse({candidates:[{content:{parts:[{text:'metadata'},{inlineData:{data:pcm.toString('base64'),mimeType:'audio/L16;rate=48000;channels=2'}}]}}]})));
    const blob=await r.api.requestServiceAudio(provider({type:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta',model:'user-selected-model'}),'Hello');
    const b=Buffer.from(await blob.arrayBuffer());assert.equal(b.subarray(0,4).toString(),'RIFF');assert.equal(b.readUInt32LE(24),48000);assert.equal(b.readUInt16LE(22),2);assert.deepEqual(b.subarray(44),pcm);
    assert.equal(r.calls[0].url,'https://generativelanguage.googleapis.com/v1beta/models/user-selected-model:generateContent');assert.equal(r.calls[0].headers['x-goog-api-key'],'secret-first');
    const body=JSON.parse(r.calls[0].data);assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'test-voice');assert.deepEqual(body.generationConfig.responseModalities,['AUDIO']);
});

test('Gemini WAV output is not wrapped twice and interactions response works',async()=>{
    const bytes=Buffer.from(wavBytes());
    const r=runtime(o=>o.onload(jsonResponse({steps:[{type:'model_output',content:[{type:'audio',data:bytes.toString('base64'),mime_type:'audio/wav'}]}]})));
    const blob=await r.api.requestServiceAudio(provider({type:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/interactions'}),'Hello');
    assert.deepEqual(Buffer.from(await blob.arrayBuffer()),bytes);const body=JSON.parse(r.calls[0].data);assert.equal(body.generation_config.speech_config[0].voice,'test-voice');
});

test('HTTP error and 200 JSON error expose message without credentials',async()=>{
    const r=runtime(o=>o.onload({...jsonResponse({error:{message:'bad key secret-first'}}),status:401}));
    await assert.rejects(r.api.requestServiceAudio(provider(),'Hi'),e=>/HTTP 401/.test(e.message)&&!e.message.includes('secret-first'));
    const successError=runtime(o=>o.onload(jsonResponse({error:{message:'model unavailable secret-first'}})));
    await assert.rejects(successError.api.requestServiceAudio(provider(),'Hi'),e=>/model unavailable/.test(e.message)&&!e.message.includes('secret-first'));
});

test('JSON audio URL retrieval does not forward service credentials',async()=>{
    const r=runtime((o,index)=>o.onload(index===1?jsonResponse({data:{url:'https://cdn.example.com/audio.wav?signature=signed'}}):audioResponse()));
    const blob=await r.api.requestServiceAudio(provider({type:'http',responseType:'url',responsePath:'data.url',headers:'{"X-Secret":"value"}'}),'Hi');
    assert.equal(blob.type,'audio/wav');assert.equal(r.calls[1].method,'GET');assert.deepEqual(Object.keys(r.calls[1].headers),[]);assert.equal(r.calls[1].anonymous,true);
});

test('Malformed base64, missing path and JSON pretending to be audio fail',async()=>{
    const r=runtime(o=>o.onload(jsonResponse({data:'bad@@@'})));
    await assert.rejects(r.api.requestServiceAudio(provider({type:'http',responseType:'base64',responsePath:'data'}),'Hi'),/Base64/);
    await assert.rejects(r.api.requestServiceAudio(provider({id:'missing-path',type:'http',responseType:'base64',responsePath:'missing.data'}),'Hi'),/Base64/);
    const wrong=runtime(o=>o.onload(audioResponse(Buffer.from('{"error":"no audio"}'),'application/octet-stream')));
    await assert.rejects(wrong.api.requestServiceAudio(provider({responseType:'binary'}),'Hi'),/JSON/);
});

test('Concurrency queue rotates keys and canceled queued jobs never send',async()=>{
    const r=runtime(),p=provider({limits:{concurrency:1,timeoutMs:2000}}),first=r.api.requestServiceAudio(p,'first'),ctrl=new AbortController();
    const second=r.api.requestServiceAudio(p,'canceled',ctrl.signal);const aborted=assert.rejects(second,/Aborted/);await turn();assert.equal(r.calls.length,1);ctrl.abort();await aborted;
    r.calls[0].onload(audioResponse());await first;await turn();assert.equal(r.calls.length,1);
    const third=r.api.requestServiceAudio(p,'third');await turn();assert.equal(r.calls.length,2);assert.equal(r.calls[1].headers.Authorization,'Bearer secret-second');r.calls[1].onload(audioResponse());await third;
});

test('Aborting in-flight request aborts the userscript request and rejects once',async()=>{
    const r=runtime(),ctrl=new AbortController(),pending=r.api.requestServiceAudio(provider(),'Hi',ctrl.signal);const rejected=assert.rejects(pending,/Aborted/);
    await turn();ctrl.abort();await rejected;assert.equal(r.aborts,1);r.calls[0].onload(audioResponse());
});

test('RPM queue can be canceled without leaving its one-minute timer alive',async()=>{
    const r=runtime(o=>o.onload(audioResponse())),p=provider({limits:{rpm:1,concurrency:2,timeoutMs:2000}});
    await r.api.requestServiceAudio(p,'first');const ctrl=new AbortController(),pending=r.api.requestServiceAudio(p,'wait',ctrl.signal);const rejected=assert.rejects(pending,/Aborted/);
    await turn();assert.equal(r.calls.length,1);ctrl.abort();await rejected;
});

test('Chat presets parse text and STV uses its form protocol',async()=>{
    const r=runtime(o=>o.onload({status:200,responseText:JSON.stringify({choices:[{message:{content:'Xin chào'}}]}),responseHeaders:'Content-Type: application/json'}));
    const result=await r.api.requestServiceText(provider(),'Hello');assert.equal(result.text,'Xin chào');assert.equal(r.calls[0].url,'https://api.example.com/v1/chat/completions');
    const stv=runtime(o=>o.onload({status:200,responseText:'[1] Xin chào'}));
    await stv.api.requestServiceText(provider({type:'stv',endpoint:'https://example.com/index.php?langhint=chinese'}),'[1] 你好');
    assert.equal(stv.calls[0].headers['Content-Type'],'application/x-www-form-urlencoded');assert.equal(new URLSearchParams(stv.calls[0].data).get('content'),'[1] 你好');
});

test('Callback adapter does not deliver canceled completion',async()=>{
    let called=false;const r=runtime(),handle=r.api.requestServiceTextCallback(provider(),'Hello',()=>{called=true;});
    await turn();handle.abort();r.calls[0].onload({status:200,responseText:'{"choices":[{"message":{"content":"Hello"}}]}'});await turn();assert.equal(called,false);
});

test('Auto parser follows the protocol and JSON response rather than an old binary default',async()=>{
    const bytes=Buffer.from(wavBytes()),response={candidates:[{content:{parts:[{inlineData:{data:bytes.toString('base64'),mimeType:'audio/wav'}}]}}]};
    const r=runtime(o=>o.onload(jsonResponse(response)));
    const blob=await r.api.requestServiceAudio(provider({type:'gemini',responseType:'auto'}),'Hi');assert.equal(blob.size,bytes.length);
    const http=runtime(o=>o.onload(jsonResponse({result:{audio:bytes.toString('base64')}})));
    assert.equal((await http.api.requestServiceAudio(provider({type:'http',responseType:'auto',responsePath:'result.audio'}),'Hi')).type,'audio/wav');
});

test('Queued requests use their own edited provider credentials',async()=>{
    const r=runtime(),old=provider({apiKeys:['old-key'],limits:{concurrency:1,timeoutMs:2000}}),updated={...old,apiKeys:['new-key']};
    const first=r.api.requestServiceAudio(old,'first'),second=r.api.requestServiceAudio(updated,'second');await turn();r.calls[0].onload(audioResponse());await first;await turn();
    assert.equal(r.calls[1].headers.Authorization,'Bearer new-key');r.calls[1].onload(audioResponse());await second;
});

test('Custom GET templates encode text into endpoint and do not send a JSON body',async()=>{
    const r=runtime(o=>o.onload(audioResponse()));await r.api.requestServiceAudio(provider({type:'http',method:'GET',endpoint:'https://api.example.com/speak?text={{text}}&voice={{voice}}'}),'x & y');
    const url=new URL(r.calls[0].url);assert.equal(url.searchParams.get('text'),'x & y');assert.equal(url.searchParams.get('voice'),'test-voice');assert.equal(r.calls[0].data,undefined);
});

test('PCM with a bracket byte is still valid PCM',async()=>{
    const r=runtime(o=>o.onload(audioResponse(Buffer.from([91,0,0,0]),'audio/L16;rate=24000')));
    const result=await r.api.requestServiceAudio(provider({responseType:'pcm',format:'pcm'}),'Hi');assert.equal(result.size,48);assert.equal(result.type,'audio/wav');
});

test('Arraybuffer JSON still parses when userscript manager exposes empty responseText',async()=>{
    const response=jsonResponse({candidates:[{content:{parts:[{inlineData:{data:Buffer.from(wavBytes()).toString('base64'),mimeType:'audio/wav'}}]}}]});response.responseText='';
    const r=runtime(o=>o.onload(response));assert.equal((await r.api.requestServiceAudio(provider({type:'gemini'}),'Hello')).type,'audio/wav');
});

test('Automatic audio format maps to valid API defaults',()=>{
    const r=runtime();const openai=r.api.serviceBuildRequest(provider({format:'auto'}),'tts','Hello','key');assert.equal(openai.body.response_format,'mp3');
    const gemini=r.api.serviceBuildRequest(provider({type:'gemini',format:'auto'}),'tts','Hello','key');assert.equal(gemini.body.generationConfig.responseFormat,undefined);
    const pcm=r.api.serviceBuildRequest(provider({type:'gemini',format:'pcm',sampleRate:48000}),'tts','Hello','key');assert.equal(pcm.body.generationConfig.responseFormat.audio.mimeType,'AUDIO_L16');assert.equal(pcm.body.generationConfig.responseFormat.audio.sampleRate,48000);
});

test('Base64 audio larger than the text-response cap is decoded in full',async()=>{
    const pcm=Buffer.alloc(1800000),response=jsonResponse({audio:{data:pcm.toString('base64'),mimeType:'audio/L16;rate=24000'}});response.responseText='';
    const r=runtime(o=>o.onload(response));const blob=await r.api.requestServiceAudio(provider({type:'http',responseType:'base64',responsePath:'audio.data'}),'Hi');assert.equal(blob.size,pcm.length+44);
});

test('Request previews and echoed errors redact hardcoded template and URL credentials',async()=>{
    const p=provider({type:'http',apiKeys:[],endpoint:'https://example.com/api?client_token=url-credential',template:'{"api_key":"body-credential","text":"{{text}}"}'});
    const r=runtime(o=>o.onload({...jsonResponse({error:{message:'body-credential url-credential rejected'}}),status:400}));
    const preview=JSON.stringify(r.api.serviceRequestPreview(p,'tts','hello'));assert.ok(!preview.includes('body-credential'));assert.ok(!preview.includes('url-credential'));
    await assert.rejects(r.api.requestServiceAudio(p,'hello'),e=>!e.message.includes('body-credential')&&!e.message.includes('url-credential'));
});

test('Gemini numeric reasoning budget differs from named thinking level',()=>{
    const r=runtime(),budget=r.api.serviceBuildRequest(provider({type:'gemini',reasoning:'2048'}),'translation','Hello','key');assert.equal(budget.body.generationConfig.thinkingConfig.thinkingBudget,2048);
    const level=r.api.serviceBuildRequest(provider({type:'gemini',reasoning:'low'}),'translation','Hello','key');assert.equal(level.body.generationConfig.thinkingConfig.thinkingLevel,'LOW');
});


test('named subtitle requests share HTTP transport and encode video URL in query',async()=>{
    const r=runtime(o=>o.onload(jsonResponse({data:{cues:[{start:1000,end:2000,text:'Hello'}]}})));
    const p=provider({kind:'subtitle',type:'http',requests:{subtitle:{path:'/subtitles?url={{videoUrl}}',method:'GET',responsePath:'data.cues',timeUnit:'ms'}}});
    const result=await r.api.requestServiceData(p,'subtitle',{videoUrl:'https://site.test/watch?v=42'});
    assert.equal(r.calls[0].url,'https://api.example.com/subtitles?url=https%3A%2F%2Fsite.test%2Fwatch%3Fv%3D42');
    assert.equal(r.calls[0].data,undefined);assert.equal(r.calls[0].anonymous,true);assert.equal(r.calls[0].redirect,'error');
    assert.equal(r.api.serviceSubtitleCues(result,'ms')[0].start,1);
});

test('secondary TTS path overrides the shared chat endpoint and named auxiliary data is parsed',async()=>{
    const r=runtime(o=>o.onload(o.url.endsWith('/voices')?jsonResponse({data:['a','b']}):audioResponse()));
    const p=provider({modelId:'mixed',requests:{tts:{path:'/v1/audio/speech',method:'POST'},voices:{path:'/voices',method:'GET',responsePath:'data'}}});
    const audio=await r.api.requestServiceAudio(p,'Hello');
    assert.equal(audio.type,'audio/wav');assert.equal(r.calls[0].url,'https://api.example.com/v1/audio/speech');
    assert.deepEqual(Array.from(await r.api.requestServiceData(p,'voices',{})),['a','b']);
});


test('Gemini 3.8 single-speaker interactions sends style annotation and preserves WAV output',async()=>{
    for(const model of ['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts']){
        const r=runtime(o=>o.onload(jsonResponse({steps:[{type:'model_output',content:[{type:'audio',data:Buffer.from(wavBytes()).toString('base64'),mime_type:'audio/wav'}]}]})));
        const p=provider({type:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/interactions',model,voice:'Kore',format:'auto',prompts:{tts:'Natural Vietnamese narration'}});
        const audio=await r.api.requestServiceAudio(p,'Xin chào');
        const body=JSON.parse(r.calls[0].data);
        assert.equal(body.model,model);assert.equal(body.input[0].content[0].text,'Xin chào');
        assert.equal(body.input[0].content[0].annotations[0].style,'Natural Vietnamese narration');
        assert.equal(body.generation_config.speech_config[0].voice,'Kore');
        assert.equal(body.response_format.type,'audio');assert.equal(body.stream,false);
        assert.equal(r.calls[0].headers['x-goog-api-key'],'secret-first');
        assert.equal(audio.type,'audio/wav');assert.equal(audio.size,wavBytes().length);
    }
});

test('Gemini 3.8 GenerateContent uses the new voice field while preserving older model schema',()=>{
    const r=runtime();
    const p=provider({type:'gemini',model:'gemini-3.8-flash-tts',voice:'vi-custom-id'});
    const req=r.api.serviceBuildRequest(p,'tts','Hello','key');
    assert.equal(req.body.generationConfig.speechConfig.voiceConfig.voice,'vi-custom-id');
    const legacy=r.api.serviceBuildRequest({...p,model:'gemini-2.5-flash-preview-tts'},'tts','Hello','key');
    assert.equal(legacy.body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'vi-custom-id');
    assert.throws(()=>r.api.serviceBuildRequest({...p,format:'mp3'},'tts','Hello','key'),/WAV/);
});

test('ASR multipart preserves original MP3 filename and raw async job response',async()=>{
    const r=runtime(o=>o.onload(jsonResponse({ok:true,job_id:'test-job'})));
    const p=provider({kind:'asr',type:'http',model:'9b',requests:{asr:{path:'/api/echo/s2tt',method:'POST',bodyType:'multipart',template:'{"file":"{{audioFile}}","lang":"zh","model":"{{model}}","src":"zh","with_ts":"1"}',responseType:'json',responsePath:'job_id'}}});
    const context={audioFile:new Blob(['test'],{type:'audio/mpeg'}),audioFilename:'sample.mp3'};
    const raw=await r.api.requestServiceData(p,'asr',context,undefined,{rawResponse:true});
    assert.equal(raw.job_id,'test-job');assert.equal(raw.ok,true);
    const req=r.calls[0],file=req.data.get('file');
    assert.equal(file.name,'sample.mp3');assert.equal(file.type,'audio/mpeg');assert.equal(req.data.get('model'),'9b');assert.equal(req.data.get('with_ts'),'1');assert.equal(req.headers['Content-Type'],undefined);
    assert.equal(req.anonymous,true);
    assert.equal(await r.api.requestServiceData(p,'asr',context),'test-job');
    const preview=r.api.serviceRequestPreview(p,'asr','',context);assert.equal(preview.body.file.filename,'sample.mp3');assert.equal(preview.body.lang,'zh');assert.equal(preview.body.file.bytes,4);
});
test('ASR binary preserves MIME and JSON preview removes base64 payload',()=>{
    const r=runtime(),context={audioFile:new Blob(['test'],{type:'audio/mpeg'}),audioBase64:'dGVzdA=='};
    const p=provider({kind:'asr',type:'http',requests:{asr:{path:'/asr',bodyType:'binary'}}});
    assert.equal(r.api.serviceBuildRequest(p,'asr','','key',context).headers['Content-Type'],'audio/mpeg');
    const j={...p,requests:{asr:{path:'/asr',bodyType:'json',template:'{"audio":"{{audioBase64}}","model":"{{model}}"}'}}};
    const request=r.api.serviceBuildRequest(j,'asr','','key',context);assert.equal(JSON.parse(request.data).audio,context.audioBase64);
    const preview=r.api.serviceRequestPreview(j,'asr','',context);assert.equal(preview.body.audio,'[audio base64]');assert.ok(!JSON.stringify(preview).includes(context.audioBase64));
});
test('manual status test can return complete JSON without changing configured response path',async()=>{
    const r=runtime(o=>o.onload(jsonResponse({state:'done',data:{text:'hello'}})));
    const p=provider({type:'http',requests:{status:{path:'/status/{{jobId}}',method:'GET',responsePath:'data.text'}}});
    assert.equal(await r.api.requestServiceData(p,'status',{jobId:'abc'}),'hello');
    assert.equal((await r.api.requestServiceData(p,'status',{jobId:'abc'},undefined,{rawResponse:true})).state,'done');
});

test('ASR JSON templates substitute numeric suffixes in nested and embedded audio variables',()=>{
    const r=runtime(),context={audioFile:new Blob(['test'],{type:'audio/mpeg'}),audioBase64:'dGVzdA=='};
    const p=provider({kind:'asr',type:'http',requests:{asr:{path:'/asr',bodyType:'json',template:'{"nested":[{"data":"{{audioBase64}}","url":"data:audio/mpeg;base64,{{audioBase64}}","model":"{{model}}","unknown":"{{unknown2}}"}]}'}}});
    const req=r.api.serviceBuildRequest(p,'asr','','key',context),body=JSON.parse(req.data);
    assert.equal(body.nested[0].data,context.audioBase64);
    assert.equal(body.nested[0].url,'data:audio/mpeg;base64,'+context.audioBase64);
    assert.equal(body.nested[0].model,p.model);
    assert.equal(body.nested[0].unknown,'{{unknown2}}');
    const preview=r.api.serviceRequestPreview(p,'asr','',context);
    assert.equal(preview.body.nested[0].data,'[audio base64]');
    assert.equal(preview.body.nested[0].url,'data:audio/mpeg;base64,[audio base64]');
    assert.ok(!JSON.stringify(preview).includes(context.audioBase64));
});

test('ASR async job polls configured status and returns timestamped result',async()=>{
 const r=runtime((o,n)=>o.onload(jsonResponse(n===1?{ok:true,job_id:'abc/123'}:n===2?{state:'running'}:{state:'done',data:{cues:[{start:0,end:1,text:'hello'}]}})));
 const p=provider({kind:'asr',type:'http',requests:{asr:{path:'/asr',bodyType:'multipart',responsePath:'job_id'},status:{path:'/jobs/{{jobId}}',method:'GET',responseType:'json'}},polling:{jobIdPath:'job_id',statePath:'state',resultPath:'data.cues',doneValues:['done'],errorValues:['failed'],intervalMs:1,timeoutMs:2000}});
 const data=await r.api.requestAsrResult(p,{audioFile:new Blob(['test'],{type:'audio/wav'})});
 assert.equal(data[0].text,'hello');assert.equal(r.calls.length,3);assert.equal(r.calls[1].url,'https://api.example.com/jobs/abc%2F123');assert.equal(r.calls[1].data,undefined);
});
test('ASR job without polling config gives a clear error',async()=>{
 const r=runtime(o=>o.onload(jsonResponse({job_id:'abc'})));
 const p=provider({kind:'asr',type:'http',requests:{asr:{path:'/asr',responsePath:'job_id'}}});
 await assert.rejects(r.api.requestAsrResult(p,{audioFile:new Blob(['test'])}),/polling/);
});
test('ASR polling stops on failure and timeout',async()=>{
 const base=provider({kind:'asr',type:'http',requests:{asr:{path:'/asr'},status:{path:'/jobs/{{jobId}}',method:'GET'}},polling:{jobIdPath:'job_id',statePath:'state',resultPath:'data',doneValues:['done'],errorValues:['failed'],intervalMs:1,timeoutMs:2000}});
 const context={audioFile:new Blob(['test'])},r=runtime((o,n)=>o.onload(jsonResponse(n===1?{job_id:'abc'}:{state:'failed'})));
 await assert.rejects(r.api.requestAsrResult(base,context),/thất bại/);
 const t=runtime((o,n)=>o.onload(jsonResponse(n===1?{job_id:'abc'}:{state:'running'})));
 await assert.rejects(t.api.requestAsrResult({...base,polling:{...base.polling,timeoutMs:25}},context),/Hết thời gian/);
});
