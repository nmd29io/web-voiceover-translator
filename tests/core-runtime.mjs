import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
import {sessionSource,adapterSource} from './helpers/subtitle-sources.mjs';
const files=Object.fromEntries(await Promise.all(['src/translation/text.js','src/core/scheduler.js','src/ui/captions.js','src/translation/prefetch.js'].map(async p=>[p,await read(p)])));
const run=(ctx,source)=>vm.runInContext(source,ctx);
const element=(extra={})=>({textContent:'',style:{display:''},checked:false,value:'',...extra});
const context=(values={})=>vm.createContext({console,URL,TextDecoder,Response,performance,setTimeout,clearTimeout,queueMicrotask,Map,WeakMap,Set,translationNeeded:()=>!!values.$?.('translate')?.checked,translationIdleLabel:()=> 'Dịch thuật đang tắt',...values});

test('translation and captions run with TTS disabled; no audio work starts',()=>{
  const ui={showMusic:element({checked:true}),translate:element({checked:true}),subMode:element({value:'both'}),subVisible:element({checked:true}),debug:element(),bufferDetail:element(),translationStatus:element(),audioStats:element()};
  let translationsStarted=0,audioStarted=0;
  const ctx=context({$:id=>ui[id],video:{currentTime:1,seeking:false},verified:{key:'current'},videoKey:()=> 'current',segments:[{start:0,end:3,text:'Hello'}],sentences:[{start:0,end:3,text:'Hello'}],nextCaption:0,nextMetrics:0,nextTranslation:0,nextAudio:0,enabled:false,overlay:element(),translations:new Map([['cue','Xin chào']]),translationKey:()=> 'cue',isMusicCue:()=>false,prefetch:()=>translationsStarted++,audioPrefetch:()=>audioStarted++,syncNativeCaptions:()=>{},restoreNativeCaptions:()=>{},bufferCues:1,bufferCapacity:()=>60,cueStart:()=>0,pending:new Map(),completed:0,skippedLate:0,audioUnderruns:0,audioErrors:0,errors:0,batchRequests:0,singleRequests:0,batchFallbacks:0,translationError:'',onVideoVolumeChange:()=>{},renderVideoControls:()=>{},onVideoRateChange:()=>{}});
  run(ctx,files['src/translation/text.js']);run(ctx,files['src/core/scheduler.js']);run(ctx,'tick()');
  assert.equal(translationsStarted,1);assert.equal(audioStarted,0);
  assert.equal(ctx.overlay.textContent,'Hello\nXin chào');assert.equal(ui.audioStats.textContent,'TTS đang tắt');
  assert.match(ui.bufferDetail.textContent,/Buffer: 1/);
});

test('translation window follows timeline instead of stopped speech cursor',()=>{
  const ctx=context({sentences:[{start:0,end:10},{start:2,end:3},{start:11,end:15}],cursor:3,active:null});
  run(ctx,files['src/translation/prefetch.js']);
  assert.equal(run(ctx,'cueStart(5)'),0,'overlapping early cue is still relevant');
  assert.equal(run(ctx,'cueStart(12)'),2);assert.equal(run(ctx,'cueStart(20)'),3);
});

test('TTS toggle off preserves translation jobs and cache',()=>{
  let invalidations=0,audioCancelled=0,stops=0;
  const ui={ttsToggle:{setAttribute(){}},audioStats:element()};
  const ctx=context({$:id=>ui[id],enabled:true,nextAudio:10,bufferConfig:{},invalidateTranslation:()=>invalidations++,cancelAudioJobs:()=>audioCancelled++});
  run(ctx,sessionSource);
  ctx.countStop=()=>stops++;
  run(ctx,'stop=countStop;renderMetrics=()=>{};setTtsEnabled(false)');
  assert.equal(ctx.enabled,false);assert.equal(invalidations,0);assert.equal(audioCancelled,1);assert.equal(stops,1);
});

function styleObject(value='',priority=''){
  let v=value,p=priority;
  return {getPropertyValue:()=>v,getPropertyPriority:()=>p,setProperty(_k,n,q=''){v=n;p=q;},removeProperty(){v='';p='';}};
}
function captionsContext(){
  const showing={kind:'subtitles',mode:'showing'},disabled={kind:'captions',mode:'disabled'},node={style:styleObject('visible'),isConnected:true,contains:()=>false};
  const scope={querySelectorAll:s=>s==='video'?[v]:[node],querySelector:()=>node};
  const v={textTracks:[showing,disabled],closest:()=>scope};
  const ui={subVisible:{checked:true}};
  const ctx=context({video:v,verified:{key:'video'},segments:[{start:0,end:1,text:'hi'}],overlay:{isConnected:true},$:id=>ui[id],videoKey:()=> 'video',document:{body:{},documentElement:{}},window:{addEventListener(){}},MutationObserver:class {observe(){}disconnect(){}}});
  run(ctx,files['src/ui/captions.js']);return {ctx,showing,disabled,node,ui};
}
test('caption suppression preserves collection mode and restores exact presentation',()=>{
  const {ctx,showing,disabled,node,ui}=captionsContext();
  run(ctx,'syncNativeCaptions()');assert.equal(showing.mode,'hidden');assert.equal(disabled.mode,'disabled');
  assert.equal(node.style.getPropertyValue('visibility'),'hidden');assert.equal(node.style.getPropertyPriority('visibility'),'important');
  ui.subVisible.checked=false;run(ctx,'syncNativeCaptions()');
  assert.equal(showing.mode,'showing');assert.equal(disabled.mode,'disabled');assert.equal(node.style.getPropertyValue('visibility'),'visible');assert.equal(node.style.getPropertyPriority('visibility'),'');
});
test('captions stay native until verification; external disable is preserved on restore',()=>{
  const {ctx,showing,node}=captionsContext();ctx.verified=null;run(ctx,'syncNativeCaptions()');
  assert.equal(showing.mode,'showing');assert.equal(node.style.getPropertyValue('visibility'),'visible');
  ctx.verified={key:'video'};run(ctx,'syncNativeCaptions()');showing.mode='disabled';run(ctx,'restoreNativeCaptions()');assert.equal(showing.mode,'disabled');
});

function eventList(items=[]){
  const events=new Map();
  Object.assign(items,{addEventListener(k,fn){if(!events.has(k))events.set(k,new Set());events.get(k).add(fn);},removeEventListener(k,fn){events.get(k)?.delete(fn);},emit(k){for(const fn of events.get(k)||[])fn();}});
  return items;
}
function genericContext(){
  const cues=[{startTime:0,endTime:2,text:'Hello'}],modes=[];
  let mode='disabled';
  const track=eventList();Object.assign(track,{kind:'subtitles',language:'en',label:'English'});
  Object.defineProperties(track,{mode:{get:()=>mode,set(v){mode=v;modes.push(v);}},cues:{get:()=>mode==='disabled'?null:cues}});
  const tracks=eventList([track]),trackEl={track,src:'https://site.test/english.vtt',default:true};
  const video=eventList();Object.assign(video,{isConnected:true,paused:true,ended:false,currentSrc:'https://site.test/video.mp4',duration:100,textTracks:tracks,getBoundingClientRect:()=>({left:0,right:640,top:0,bottom:360}),querySelectorAll:s=>s==='track'?[trackEl]:[]});
  const location={href:'https://site.test/watch/1',hostname:'site.test'};
  let fetchImpl=async()=>new Response('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nHello\n',{headers:{'content-type':'text/vtt'}});
  const pageWindow={fetch:(...args)=>fetchImpl(...args)};
  const document={title:'Fixture',querySelectorAll:s=>s==='video'?[video]:[]};
  const ctx=context({location,document,window:{},pageWindow,innerWidth:1000,innerHeight:800,normalizeLanguage:x=>x||'und',languageFromLabel:()=> 'und',inferSubtitleLanguage:()=> 'en'});
  run(ctx,adapterSource);
  return {ctx,adapter:run(ctx,'genericAdapter'),track,modes,video,trackEl,cues,location,setFetch:f=>{fetchImpl=f;}};
}
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
test('disabled native tracks load without becoming visible and avoid endless rediscovery',async()=>{
  const {adapter,track,modes}=genericContext();let changes=0;adapter.subscribe(()=>changes++);
  adapter.poll();const info=await adapter.getMedia(()=>true),first=(await adapter.getTracks(info,{valid:()=>true}))[0];
  const cues=await adapter.getCues(first,info);assert.equal(cues[0].text,'Hello');assert.deepEqual(modes,['hidden','disabled']);assert.equal(track.mode,'disabled');
  adapter.poll();const after=changes;adapter.poll();assert.equal(changes,after,'stable disabled cues must not trigger repeated scans');
  const refreshed=(await adapter.getTracks(info,{valid:()=>true}))[0];assert.equal(refreshed.revision,first.revision,'loaded revision survives disabled mode');
});
test('network subtitles notify discovery, deduplicate native URLs and discard previous-video responses',async()=>{
  const {ctx,adapter,setFetch,location}=genericContext();let changes=0;adapter.subscribe(()=>changes++);
  const info=await adapter.getMedia(()=>true);await ctx.pageWindow.fetch('https://site.test/english.vtt');await flush();
  assert.ok(changes>0);assert.equal((await adapter.getTracks(info,{valid:()=>true})).length,1,'native and captured network track share one entry');
  let resolve;setFetch(()=>new Promise(r=>{resolve=r;}));const pending=ctx.pageWindow.fetch('https://site.test/old.vtt');
  location.href='https://site.test/watch/2';adapter.resetCapture();resolve(new Response('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nStale subtitle\n',{headers:{'content-type':'text/vtt'}}));
  await pending;await flush();assert.match(adapter.capture(),/0 network tracks/);
});

function sessionContext(){
  const select=element({value:'0',options:[],replaceChildren(...items){this.options=items;},add(option){this.options.push(option);}});
  const ui={tracks:select,sourceLanguage:element(),sourceLanguageInfo:element(),load:element(),contextMeta:element(),media:element(),status:element(),capture:element(),verified:element(),api:element({checked:true})};
  const current={uid:'one',revision:'r1',lan:'en',lan_doc:'English',source:'HTML5'};
  let reads=0,invalidations=0,mediaKey='current',provider;
  const siteAdapter={id:'html5',describe:info=>info.title,capture:()=>'',getTracks:async()=>provider?provider():[{uid:'new',revision:'r1',lan:'vi',lan_doc:'Vietnamese',source:'Network'}, {...current}],getCues:async()=>{reads++;return [];}};
  const ctx=context({$:id=>ui[id],root:{},tracks:[current],mediaInfo:{key:'current',title:'Video',tags:[]},verified:{key:'current'},segments:[{start:0,end:2,text:'Hello'}],sentences:[],busy:false,generation:0,videoKey:()=>mediaKey,video:{currentTime:1},overlay:element(),siteAdapter,bufferConfig:{},Option:class {constructor(text,value){this.textContent=text;this.value=value;}},localStorage:{getItem:()=>null,setItem(){}},normalizeLanguage:x=>x||'und',languageFromLabel:()=> 'und',languageName:x=>x,invalidateTranslation:()=>invalidations++,restoreNativeCaptions:()=>{},console:{log(){},warn(){}}});
  run(ctx,sessionSource);run(ctx,"selectedTrackId='one';loadedTrackRevision='r1';stop=()=>{};");
  return {ctx,ui,stats:()=>({reads,invalidations}),setKey:key=>{mediaKey=key;},setProvider:fn=>{provider=fn;}};
}
test('automatic track refresh preserves selected identity and active captions without reloading',async()=>{
  const {ctx,ui,stats}=sessionContext();
  assert.equal(await run(ctx,'analyze({automatic:true})'),true);
  assert.equal(ui.tracks.value,'1','selected source remains selected after reordering');assert.equal(ctx.verified.key,'current');
  assert.deepEqual(stats(),{reads:0,invalidations:0});assert.equal(ctx.segments[0].text,'Hello');
});
test('analyze discards a discovery response after the media changes',async()=>{
  const {ctx,setKey,setProvider}=sessionContext();let resolve;
  setProvider(()=>new Promise(r=>{resolve=r;}));const request=run(ctx,'analyze({automatic:true})');
  setKey('next-video');resolve([{uid:'wrong',lan:'en',revision:'r1'}]);assert.equal(await request,false);
  assert.equal(ctx.tracks[0].uid,'one');assert.equal(ctx.busy,false);
});
test('discovery does not duplicate an in-progress manual source load',async()=>{
  const {ctx,stats}=sessionContext();let resolve,loads=0;
  ctx.siteAdapter.getCues=()=>{loads++;return new Promise(r=>{resolve=r;});};
  const request=run(ctx,'loadTrack(0)');
  assert.equal(await run(ctx,'analyze({automatic:true})'),false);
  assert.equal(await run(ctx,'loadTrack(0)'),false);assert.equal(loads,1);
  resolve([]);assert.equal(await request,false);assert.equal(run(ctx,'subtitleLoadToken'),0);
  assert.equal(stats().invalidations,1);
});


test('external subtitle request is opt-in, cached, and rejects previous media responses',async()=>{
  const {ctx,ui,setKey}=sessionContext();
  let calls=0,release;
  const provider={id:'sub',kind:'subtitle',revision:'1',displayName:'Subtitle API',requests:{subtitle:{timeUnit:'s'}}};
  Object.assign(ctx,{AbortController,location:{href:'https://site.test/watch/1?v=123&token=secret#part'},targetLanguage:()=> 'vi',serviceProviderFor:id=>id==='sub'?provider:null,requestServiceData:async(_p,_kind,input)=>{calls++;assert.equal(input.videoUrl,'https://site.test/watch/1?v=123');return [{start:0,end:2,text:'Hello'}];},serviceSubtitleCues:x=>x,serviceRedact:x=>x});
  ui.wvSubtitleProvider=element({value:''});
  assert.equal(await run(ctx,'externalSubtitleTrack(mediaInfo,"current",()=>true)'),null);assert.equal(calls,0);
  ui.wvSubtitleProvider.value='sub';
  const first=await run(ctx,'externalSubtitleTrack(mediaInfo,"current",()=>videoKey()==="current")');
  assert.equal(first.externalApi,true);assert.equal(first.identity,'current');
  assert.equal(await run(ctx,'externalSubtitleTrack(mediaInfo,"current",()=>true)'),first);assert.equal(calls,1);
  ctx.requestServiceData=()=>new Promise(r=>{release=r;});
  const pending=run(ctx,'externalSubtitleTrack(mediaInfo,"current",()=>videoKey()==="current",true)');
  setKey('next');release([{start:0,end:1,text:'Wrong'}]);
  assert.equal(await pending,null);
});


test('same-language subtitles bypass translation without filling the translation cache',async()=>{
  const bootstrap=await read('src/subtitles/language.js');
  const functions=bootstrap.slice(bootstrap.indexOf('    function normalizeLanguage('),bootstrap.indexOf('    function languageFromLabel('));
  const registry=bootstrap.slice(bootstrap.indexOf('    const languageCodes='),bootstrap.indexOf('    function languageName('));
  const policy=bootstrap.slice(bootstrap.indexOf('    function sameLanguage('),bootstrap.indexOf('    function allowStv('));
  let source='vi-VN',target='vi',enabled=true,requests=0;
  const ctx=context({$:()=>({checked:enabled}),sourceLanguage:()=>source,targetLanguage:()=>target,bufferCues:5,readyCount:5,missingCount:5,translate:()=>requests++});
  run(ctx,registry+functions+policy+files['src/translation/prefetch.js']);
  assert.equal(run(ctx,'translationNeeded()'),false);
  run(ctx,'prefetch(0)');assert.equal(ctx.bufferCues,0);assert.equal(ctx.missingCount,0);assert.equal(requests,0);
  assert.match(run(ctx,'translationIdleLabel()'),/đọc phụ đề gốc/);
  source='und';assert.equal(run(ctx,'translationNeeded()'),true);
  source='zh-Hant';target='zh';assert.equal(run(ctx,'translationNeeded()'),true);
  enabled=false;assert.equal(run(ctx,'translationNeeded()'),false);
});

test('shared speech text policy reads original, translated or pending text without mutating cache',()=>{
  let needed=false,lookups=0;const cache=new Map([['cue','Xin chào']]);const ctx=context({translationNeeded:()=>needed,translations:cache,translationKey:c=>{lookups++;return c.key;},cue:{key:'cue',text:'Hello'},missing:{key:'missing',text:'Pending'}});
  run(ctx,files['src/translation/text.js']);assert.equal(run(ctx,'getSpeechText(cue)'),'Hello');assert.equal(run(ctx,'getTranslatedText(cue)'),null);assert.equal(lookups,0);
  needed=true;assert.equal(run(ctx,'getSpeechText(cue)'),'Xin chào');assert.equal(run(ctx,'getTranslatedText(cue)'),'Xin chào');assert.equal(run(ctx,'getSpeechText(missing)'),undefined);assert.equal(run(ctx,'getSpeechText(null)'),null);assert.equal(cache.size,1);
});

test('changing subtitle source reuses the current media and invalidates a late softsub result',async()=>{
  const {ctx,setProvider}=sessionContext();
  let resolve;setProvider(()=>new Promise(r=>{resolve=r;}));
  const pending=run(ctx,'analyze({automatic:true})');
  const info=ctx.mediaInfo;let starts=0;ctx.startAsr=()=>starts++;
  run(ctx,"applySubtitleSource('asr')");
  assert.equal(ctx.mediaInfo,info);assert.equal(ctx.verified,null);
  resolve([{uid:'old',revision:'r1',lan:'en'}]);assert.equal(await pending,false);
  assert.equal(ctx.tracks.length,0);assert.equal(starts,0);
  assert.equal(await run(ctx,'analyze({automatic:true})'),false);assert.equal(starts,0);
});
test('automatic discovery does not reset ASR while it resolves the same video',async()=>{
  const {ctx,stats}=sessionContext();ctx.mediaInfo=null;ctx.asrJob={key:'current'};
  run(ctx,"subtitleSourceMode='asr'");
  assert.equal(await run(ctx,'analyze({automatic:true})'),false);assert.equal(stats().invalidations,0);
});
