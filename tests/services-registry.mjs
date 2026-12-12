import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

import {registrySource,transportSource} from './helpers/service-sources.mjs';
const providerSources=await Promise.all(['config.js','custom.js','provider.js'].map(name=>readFile(new URL('../src/translation/'+name,import.meta.url),'utf8')));

function registry(initial={},withTransport=false){
    const storage=new Map(Object.entries(structuredClone(initial))),writes=[];
    const context=vm.createContext({structuredClone,console,URL,URLSearchParams,GM_getValue:(key,fallback)=>storage.has(key)?structuredClone(storage.get(key)):fallback,GM_setValue:(key,value)=>{writes.push(key);storage.set(key,structuredClone(value));}});
    vm.runInContext(registrySource+(withTransport?'\n'+transportSource:''),context);
    const evaluate=code=>vm.runInContext(code,context);
    const json=code=>JSON.parse(evaluate('JSON.stringify('+code+')'));
    return {storage,writes,context,evaluate,json};
}

test('first load groups built-in Index models under one editable service',()=>{
    const app=registry(),services=app.json('serviceRecords()');
    assert.deepEqual(services.map(s=>s.id),['builtin:index','builtin:stv','builtin:edge','builtin:speech']);
    assert.deepEqual(services[0].models.map(m=>m.id),['index','index9']);
    assert.equal(app.json('serviceProviderFor("index9")').model,'Index-Translate-9B');
    app.evaluate('const edited=serviceRecords();edited[0].endpoint="https://api.example/translate";edited[0].models[0].model="replacement";saveServiceRecords(edited)');
    assert.equal(app.json('serviceProviderFor("index")').endpoint,'https://api.example/translate');
    assert.equal(app.json('serviceProviderFor("index")').model,'replacement');
});

test('deleted defaults stay deleted after reload and an empty registry is valid',()=>{
    const app=registry();app.evaluate('saveServiceRecords([])');
    const reloaded=registry(Object.fromEntries(app.storage));
    assert.deepEqual(reloaded.json('serviceRecords()'),[]);
    assert.equal(reloaded.writes.length,0,'reload must not reseed defaults');
});

test('migration preserves existing provider IDs, credentials, voice and request template',()=>{
    const oldChat={id:'custom:chat',name:'My chat',endpoint:'https://api.example/v1/chat/completions',apiKey:'user-chat-key',model:'model-a',revision:7};
    const oldTts={id:'tts:voice',name:'Voice API',type:'http',endpoint:'https://voice.example/speak',apiKey:'user-voice-key',model:'voice-model',voice:'voice-a',format:'wav',template:'{"sentence":"{{text}}"}',revision:11};
    const app=registry({'wv-custom-providers-v1':[oldChat],'wv-tts-providers-v1':[oldTts]});
    assert.equal(app.json('serviceProviderFor("custom:chat")').apiKey,oldChat.apiKey);
    const migrated=app.json('serviceProviderFor("tts:voice")');
    assert.equal(migrated.voice,oldTts.voice);assert.equal(migrated.kind,'tts');assert.equal(migrated.format,'wav');
    assert.deepEqual(JSON.parse(migrated.template),JSON.parse(oldTts.template));
    assert.deepEqual(app.storage.get('wv-custom-providers-v1'),[oldChat]);
    assert.deepEqual(app.storage.get('wv-tts-providers-v1'),[oldTts]);
    assert.equal(app.storage.get('wv-services-v2').version,2);
});

test('one malformed legacy provider cannot erase valid migrated models or built-ins',()=>{
    const old=[{id:'tts:broken',name:'Broken JSON',endpoint:'https://tts.example',type:'http',template:'{broken',apiKey:'keep-for-recovery'},{id:'tts:good',name:'Working',endpoint:'https://good.example/v1',model:'speech',voice:'voice',type:'openai',apiKey:'preserved-key'}];
    const app=registry({'wv-tts-providers-v1':old});
    assert.deepEqual(app.json('serviceProviders().map(p=>p.id)'),['index','index9','stv','edge','system','tts:good']);
    assert.equal(app.json('serviceProviderFor("tts:good")').apiKey,'preserved-key');
    assert.deepEqual(app.storage.get('wv-tts-providers-v1'),old,'malformed legacy data remains intact for recovery');
    assert.match(app.evaluate('serviceRegistryIssue'),/^1 mục cấu hình cũ/);
    assert.equal(app.storage.get('wv-services-v2').migrationSkipped,1);
    app.evaluate('saveServiceRecords([])');
    const reloaded=registry(Object.fromEntries(app.storage));
    assert.deepEqual(reloaded.json('serviceProviders()'),[],'legacy providers must not resurrect on reload');
    assert.match(reloaded.evaluate('serviceRegistryIssue'),/^1 mục cấu hình cũ/);
});

test('invalid stored registry is not overwritten with defaults',()=>{
    const original={version:99,services:[]},app=registry({'wv-services-v2':original});
    assert.deepEqual(app.storage.get('wv-services-v2'),original);
    assert.equal(app.writes.length,0);assert.match(app.evaluate('serviceRegistryIssue'),/Không đọc/);
});

test('duplicate model IDs fail atomically and do not notify listeners',()=>{
    const app=registry(),before=app.json('serviceRecords()');
    app.evaluate('let calls=0;onServiceRegistryChange(()=>calls++)');
    assert.throws(()=>app.evaluate('const bad=serviceRecords();bad[1].models[0].id="index";saveServiceRecords(bad)'),/trùng/);
    assert.deepEqual(app.json('serviceRecords()'),before);assert.equal(app.evaluate('calls'),0);
});

test('shared service can expose translation and TTS models without mixing credentials into model data',()=>{
    const app=registry();
    app.evaluate('saveServiceRecords([{id:"service:mixed",name:"Mixed",type:"openai",endpoint:"https://api.example/v1",apiKeys:[" key-a ","key-b","key-a"],models:[{id:"custom:chat",kind:"translation",name:"Chat",model:"m1"},{id:"tts:speak",kind:"tts",name:"Speech",model:"m2",voice:"voice-a"}]}])');
    assert.equal(app.json('serviceProviders("translation")').length,1);
    assert.equal(app.json('serviceProviders("tts")').length,1);
    assert.deepEqual(app.json('serviceProviderFor("tts:speak").apiKeys'),['key-a','key-b']);
    assert.equal(Object.hasOwn(app.json('serviceRecords()[0].models[0]'),'apiKey'),false);
});

test('reasoning is disabled unless model support is explicitly enabled',()=>{
    const app=registry();
    assert.equal(app.json('normalizeServiceModel({reasoning:"high"},"openai")').reasoning,'');
    assert.equal(app.json('normalizeServiceModel({supportsReasoning:true,reasoning:"high"},"openai")').reasoning,'high');
});

test('services validate endpoint, proxy and headers before saving even without models',()=>{
    const app=registry();
    for(const endpoint of ['javascript:alert(1)','http://remote.example/api','https://user:pass@example.com/api','https://example.com/api#key']){
        app.context.endpoint=endpoint;
        assert.throws(()=>app.evaluate('saveServiceRecords([{name:"Bad URL",endpoint,models:[]}])'));
    }
    assert.throws(()=>app.evaluate('saveServiceRecords([{name:"Bad header",endpoint:"https://api.example",headers:"{\\\"X-Test\\\":{}}",models:[]}])'),/header/);
    assert.throws(()=>app.evaluate('saveServiceRecords([{name:"Bad proxy",endpoint:"https://api.example",proxy:"https://proxy.example",models:[]}])'),/Proxy/);
    assert.doesNotThrow(()=>app.evaluate('saveServiceRecords([{name:"Local",endpoint:"http://localhost:8080/api",models:[]}])'));
});

test('registry and transport coexist in one scope without JSON helper collisions',()=>{
    const app=registry({},true);
    app.evaluate('saveServiceRecords([{id:"service:a",name:"API",type:"openai",endpoint:"https://api.example/v1",headers:{"X-Test":"value"},models:[{id:"custom:a",name:"Model",kind:"translation",model:"a",template:{prompt:"{{text}}"}}]}])');
    assert.equal(typeof app.json('serviceRecords()[0]').headers,'string');
    assert.equal(typeof app.json('serviceRecords()[0].models[0]').template,'string');
    const preview=app.json('serviceRequestPreview(serviceProviderFor("custom:a"),"translation","Hello")');
    assert.equal(preview.headers['X-Test'],'value');assert.equal(preview.body.prompt,'Hello');
    const names=[...registrySource.matchAll(/^    function (\w+)\(/gm),...transportSource.matchAll(/^    (?:async )?function (\w+)\(/gm)].map(match=>match[1]);
    assert.equal(new Set(names).size,names.length,'top-level helper names must be unique in concatenated build');
});

test('translation does not substitute a removed or language-incompatible selected model',()=>{
    const app=registry(),requests=[],controls={primaryProvider:{value:'stv'},fallbackProvider:{value:'index9'},fallbackEnabled:{checked:true}};
    Object.assign(app.context,{localStorage:{getItem:()=>null,setItem:()=>{}},structuredClone,$:id=>controls[id],allowStv:()=>false,bufferConfig:{translationParallel:2,batchMax:15},verified:{key:'media'},video:{currentTime:0},videoKey:()=> 'media',mediaInfo:{key:'media'},sourceLanguage:()=> 'en',targetLanguage:()=> 'vi',sameLanguage:()=>false,sharedEnd:()=>1,cueStart:()=>0,sentences:[{contextIndex:0,start:0,end:1,text:'Hello'}],cancelAudioJobs(){},wake(){},nextTranslation:0,nextAudio:0,nextMetrics:0,requestServiceTextCallback:(p)=>{requests.push(p.id);return {abort(){}};}});
    vm.runInContext(providerSources.join('\n'),app.context);
    app.evaluate('translate(sentences[0],1)');assert.equal(requests.length,0);assert.match(app.evaluate('translationError'),/chỉ hỗ trợ Trung → Việt/);
    assert.equal(app.evaluate('pending.size'),0);assert.equal(app.evaluate('translations.size'),0);
    app.evaluate('saveServiceRecords([]);invalidateTranslation();translate(sentences[0],1)');
    assert.equal(requests.length,0);assert.match(app.evaluate('translationError'),/Chưa có model dịch/);
});

test('native TTS providers migrate once without resurrecting deleted services',()=>{
    const app=registry({'wv-services-v2':{version:2,services:[]}});
    assert.deepEqual(app.json('serviceProviders("tts").map(p=>p.id)'),['edge','system']);
    assert.equal(app.json('serviceProviderFor("system")').endpoint,'');
    app.evaluate('saveServiceRecords([])');
    const reloaded=registry(Object.fromEntries(app.storage));
    assert.deepEqual(reloaded.json('serviceRecords()'),[]);
});


test('old presets expose execution method and preserve existing route IDs',()=>{
    const app=registry();
    assert.equal(app.json('serviceProviderFor("index")').transport,'http');
    assert.equal(app.json('serviceProviderFor("edge")').transport,'websocket');
    assert.equal(app.json('serviceProviderFor("system")').transport,'local');
    assert.equal(app.json('serviceProviderFor("index::image")').modelId,'index');
    assert.deepEqual(app.json('serviceProviders("image").map(p=>p.id)'),['index::image','index9::image']);
});

test('multiple capabilities share model and credentials with stable distinct routes',()=>{
    const app=registry({},true);
    app.evaluate('saveServiceRecords([{id:"s",name:"API",type:"http",endpoint:"https://example.org/v1",apiKeys:["secret-token"],models:[{id:"m",name:"Mixed",kind:"translation",model:"ai",capabilities:["translation","tts","subtitle"],requests:{subtitle:{path:"/subtitles",method:"GET",responsePath:"data.cues"}}}]}])');
    assert.equal(app.json('serviceProviderFor("m::tts")').model,'ai');
    const req=app.json('serviceBuildRequest(serviceProviderFor("m::subtitle"),"subtitle","","secret-token",{videoUrl:"https://video.example/watch"})');
    assert.equal(req.url,'https://example.org/subtitles');assert.equal(req.method,'GET');
    assert.equal(req.headers.Authorization,'Bearer secret-token');assert.equal(req.responsePath,'data.cues');
    assert.throws(()=>app.evaluate('normalizeServiceRequests({subtitle:{path:"//evil.example"}},"http")'),/path/);
    assert.throws(()=>app.evaluate('normalizeServiceModel({kind:"tts",capabilities:["subtitle"]},"android")'),/tương thích/);
});

test('subtitle JSON, SRT and VTT normalize to the same seconds-based cues',()=>{
    const app=registry({},true);
    assert.deepEqual(app.json('serviceSubtitleCues([{start:1000,end:2200,text:"Hello"}],"ms")'),[{id:0,start:1,end:2.2,text:'Hello'}]);
    app.context.vtt='WEBVTT\n\n00:01.000 --> 00:02.200\nHello';
    assert.deepEqual(app.json('serviceSubtitleCues(vtt)'),[{id:0,start:1,end:2.2,text:'Hello'}]);
    assert.throws(()=>app.evaluate('serviceSubtitleCues([{start:null,end:2,text:"Bad"}])'),/cue/);
});

test('image preset builds image_url content without changing translation request',()=>{
    const app=registry({},true);
    const req=app.json('serviceBuildRequest(serviceProviderFor("index::image"),"image","Translate","",{imageUrl:"https://example.org/image.png"})');
    assert.equal(req.body.messages[0].content[1].image_url.url,'https://example.org/image.png');
    assert.equal(app.json('serviceBuildRequest(serviceProviderFor("index"),"translation","Hello").body.messages[0].content'),'Hello');
});


test('legacy primary IDs stay stable for TTS and multi-capability models after reload',()=>{
    const app=registry({'wv-services-v2':{version:2,nativeTts:true,services:[{id:'s',name:'My service',type:'http',endpoint:'https://example.org/api',models:[{id:'old-tts',kind:'tts',name:'Voice',voice:'saved-voice',template:'{"input":"{{text}}"}'}]}]}},true);
    assert.equal(app.json('serviceProviderFor("old-tts")').voice,'saved-voice');
    app.evaluate('const updated=serviceRecords();updated[0].models[0].capabilities.push("translation");saveServiceRecords(updated)');
    assert.equal(app.json('serviceProviderFor("old-tts")').kind,'tts');
    assert.equal(app.json('serviceProviderFor("old-tts::translation")').template,'');
    const loaded=registry(Object.fromEntries(app.storage));
    assert.equal(loaded.json('serviceProviderFor("old-tts::translation")').kind,'translation');
    assert.equal(loaded.json('serviceProviderFor("old-tts")').voice,'saved-voice');
});

test('same-named models remain distinguishable without changing routing IDs',()=>{
    const app=registry();
    app.evaluate('saveServiceRecords([{id:"s",name:"API",type:"http",endpoint:"https://example.org",models:[{id:"a",name:"Same"},{id:"b",name:"Same"}]}])');
    assert.deepEqual(app.json('serviceProviders("translation").map(p=>p.id)'),['a','b']);
    assert.equal(new Set(app.json('serviceProviders("translation").map(p=>p.displayName)')).size,2);
});


test('Gemini 3.8 opt-in template groups both models under one HTTP service',()=>{
    const app=registry();
    const preset=app.json('normalizeServiceRecord(gemini38TtsTemplate())');
    assert.equal(preset.transport,'http');assert.equal(preset.preset,'gemini');
    assert.equal(preset.keyRequired,true);
    assert.deepEqual(preset.models.map(m=>m.model),['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts']);
    assert.ok(preset.models.every(m=>m.kind==='tts'&&m.voice==='Kore'&&m.format==='auto'));
    assert.ok(app.json('serviceRecords()').every(s=>s.name!=='Gemini 3.8 TTS'),'template is opt-in');
});


test('compact config JSON round trips existing models, IDs, prompts and request templates without exposing keys',()=>{
    const app=registry();
    app.evaluate('saveServiceRecords([{id:"s",name:"API",type:"http",endpoint:"https://example.org/v1",apiKeys:["SECRET"],headers:{Authorization:"Bearer {{apiKey}}"},models:[{id:"m",name:"Mixed",kind:"translation",model:"model",capabilities:["translation","tts","subtitle"],voice:"saved",template:{text:"{{text}}"},prompts:{tts:"calm"},limits:{concurrency:5},requests:{subtitle:{path:"/subtitles",method:"POST",template:{url:"{{videoUrl}}"},responsePath:"data",timeUnit:"ms"}}}]}])');
    const text=app.evaluate('serviceConfigText(serviceRecords()[0])');
    assert.ok(!text.includes('SECRET'));assert.ok(!text.includes('apiKeys'));assert.ok(!text.includes('revision'));
    assert.equal(JSON.parse(text).models[0].requests.subtitle.template.url,'{{videoUrl}}');
    app.context.edited=text;
    app.evaluate('const prev=serviceRecords()[0];const draft=serviceConfigDraft(edited,prev,prev.apiKeys);saveServiceRecords([draft])');
    const saved=app.json('serviceRecords()[0]');
    assert.equal(saved.id,'s');assert.equal(saved.models[0].id,'m');assert.equal(saved.apiKeys[0],'SECRET');
    assert.equal(saved.models[0].voice,'saved');assert.equal(saved.models[0].limits.concurrency,5);
    assert.equal(saved.models[0].prompts.tts,'calm');assert.equal(saved.models[0].requests.subtitle.timeUnit,'ms');
    assert.deepEqual(JSON.parse(saved.models[0].template),{text:'{{text}}'});
    assert.equal(app.json('serviceProviderFor("m::tts")').kind,'tts');
});

test('config editor accepts presets and rejects invalid JSON, unknown fields and changed primary route',()=>{
    const app=registry();
    const draft=app.json('serviceConfigDraft(serviceConfigText(serviceConfigTemplate("gemini")),null,["KEY"])');
    assert.equal(draft.models.length,2);assert.equal(draft.apiKeys[0],'KEY');
    assert.throws(()=>app.evaluate('serviceConfigDraft("{",null,[])'),/JSON/);
    assert.throws(()=>app.evaluate('serviceConfigDraft(JSON.stringify({name:"X",preset:"bad",models:[]}),null,[])'),/Preset/);
    assert.throws(()=>app.evaluate('serviceConfigDraft(JSON.stringify({...serviceConfigObject(serviceRecords()[0]),apiKeys:["SECRET"]}),null,[])'),/apiKeys/);
    assert.throws(()=>app.evaluate('const previous=serviceRecords()[0];const config=serviceConfigObject(previous);config.models[0].kind="tts";serviceConfigDraft(JSON.stringify(config),previous,[])'),/không đổi kind/);
    assert.equal(app.json('serviceConfigDraft(serviceConfigText(serviceConfigTemplate("subtitle")),null,[]).models[0].requests.subtitle').responsePath,'data.cues');
});


test('config validation rejects silently coerced numbers and missing credentials',()=>{
    const app=registry();
    assert.throws(()=>app.evaluate('serviceConfigDraft(serviceConfigText(serviceConfigTemplate("gemini")),null,[])'),/API key/);
    assert.throws(()=>app.evaluate('const c=serviceConfigObject(serviceConfigTemplate("http"));c.models[0].limits={concurrency:0};serviceConfigDraft(JSON.stringify(c),null,[])'),/concurrency/);
    assert.throws(()=>app.evaluate('const c2=serviceConfigObject(serviceConfigTemplate("http"));c2.keyRequired="false";serviceConfigDraft(JSON.stringify(c2),null,[])'),/true hoặc false/);
});

test('model-only edits preserve unaffected connection and route revisions',()=>{
    const app=registry();
    app.evaluate('let changed;onServiceRegistryChange(event=>changed=[...event.changed]);const before=serviceRecords()[0];const config=serviceConfigObject(before);config.models[0].name="Edited";const edited=serviceConfigDraft(JSON.stringify(config),before,[]);saveServiceRecords(serviceRecords().map(s=>s.id===edited.id?edited:s))');
    assert.deepEqual(app.json('changed.sort()'),['index','index::image']);
    assert.equal(app.evaluate('edited.revision===before.revision'),true);
    assert.equal(app.evaluate('edited.models[1].revision===before.models[1].revision'),true);
    assert.equal(app.evaluate('edited.models[0].revision!==before.models[0].revision'),true);
});

test('copied config regenerates model IDs only when creating a new service and masks recognized secrets',()=>{
    const app=registry();
    const ids=app.json('serviceConfigDraft(serviceConfigText(serviceRecords()[0]),null,[]).models.map(m=>m.id)');
    assert.ok(ids.every(id=>!['index','index9'].includes(id)));
    app.context.raw=JSON.stringify({name:'test',headers:{Authorization:'Bearer literal-secret','X-API-Key':'hardcoded',Other:'Bearer {{apiKey}}'},endpoint:'https://api.example?token=abc',models:[{template:{token:'foo',text:'{{text}}'}}]});
    const copy=app.json('JSON.parse(serviceConfigShareText(raw,[]))');
    assert.equal(copy.headers.Authorization,'[redacted]');assert.equal(copy.headers['X-API-Key'],'[redacted]');
    assert.equal(copy.headers.Other,'Bearer {{apiKey}}');assert.equal(copy.models[0].template.token,'[redacted]');assert.match(copy.endpoint,/redacted/);
});

test('Index Echo preset round trips polling and cue fields through registry',()=>{
 const app=registry();
 const cfg=app.json("serviceConfigTemplate('index-echo')");
 assert.equal(cfg.models[0].polling.resultPath,'echo.segs');
 const record=app.json("serviceConfigDraft(JSON.stringify(serviceConfigTemplate('index-echo')),null,[])");
 assert.deepEqual(record.models[0].requests.status.cueFields,{start:'st',end:'et',text:'zh'});
 app.context.record=record;
 const round=app.json("serviceConfigDraft(serviceConfigText(record),record,[])");
 assert.deepEqual(round.models[0].requests.status.cueFields,{start:'st',end:'et',text:'zh'});
 assert.deepEqual(round.models[0].polling.doneValues,['done']);
});
