import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const sources=Object.fromEntries(await Promise.all(['translation/text','playback/timeline','playback/speed','playback/ducking','playback/sync','ui/playback-controls','tts/cache','tts/player','ui/diagnostics','core/scheduler','subtitles/cues'].map(async p=>[p,await readFile(new URL('../src/'+p+'.js',import.meta.url),'utf8')])));
function harness({scheduler=false,cues=false}={}){
  let now=1000,nextTimer=1,ctx,volume=0.5,rate=1;
  const timers=new Map(),saved=new Map(),ui={};
  const element=(value='',checked=false)=>({value:String(value),checked,textContent:'',style:{},disabled:false,options:[],setAttribute(){}});
  for(const [id,value] of Object.entries({minRate:.9,rate:1.5,videoFloor:80,syncOffset:0,duckLevel:20,duckAttack:100,duckHold:300,duckRelease:250,videoVolume:50,ttsVolume:100,subMode:'both',engine:'api',edgeVoice:'',voices:''}))ui[id]=element(value);
  for(const id of ['translate','duckEnabled','speechFallback','showMusic','subVisible','skipMusic','mergeCue'])ui[id]=element('',id==='showMusic'||id==='subVisible');
  for(const id of ['videoVolumeOut','ttsVolumeOut','sync','audioStats','debug','bufferDetail','translationStatus','voiceStatus'])ui[id]=element();
  const stats={play:0,pause:0,tts:0,cancel:0,wakes:0,translated:0,requests:0};
  const schedule=(fn,delay=0)=>{const id=nextTimer++;timers.set(id,{at:now+delay,fn});return id;};
  const v={currentTime:0,duration:120,paused:false,seeking:false,ended:false,play(){stats.play++;this.paused=false;return Promise.resolve();},pause(){stats.pause++;this.paused=true;},get playbackRate(){return rate;},set playbackRate(value){rate=value;schedule(()=>run('onVideoRateChange()'),0);},get volume(){return volume;},set volume(value){volume=value;schedule(()=>run('onVideoVolumeChange()'),0);}};
  class FakeAudio{
    constructor(){this.duration=4;this.currentTime=0;this.readyState=3;this.paused=true;this.playbackRate=1;}
    play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}removeAttribute(){}load(){}
  }
  const synth={resume(){},pause(){},cancel(){stats.cancel++;},speak(u){stats.tts++;u.onstart?.();}};
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
  ctx=vm.createContext({console,Map,Set,WeakMap,Number,Math,JSON,Array,String,Error,Blob,AbortController,Audio:FakeAudio,AudioContext:class{},URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){}},setTimeout:schedule,clearTimeout:id=>timers.delete(id),performance:{now:()=>now},Date:{now:()=>now},localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,String(v))},$:id=>ui[id],video:v,mediaInfo:{key:'fixture'},videoKey:()=> 'fixture',sentences:[],segments:[],cursor:0,active:null,hold:null,utterance:null,buffering:false,enabled:true,verified:{key:'fixture'},generation:1,voices:[],speedByVoice:new Map(),clamp,ttsVolume:1,minRate:()=>Number(ui.minRate.value),maxRate:()=>Number(ui.rate.value),currentTts:()=>({id:'api',name:'Fixture API',revision:'1',limits:{}}),ttsPrimary:()=>({id:'api',name:'Fixture API',type:'http',revision:'1',limits:{}}),ttsFallback:()=>ui.speechFallback.checked?{id:'system',name:'Web Speech',type:'speech'}:null,ttsIsAudio:p=>!!p&&p.type!=='speech',ttsSystemVoice:()=>undefined,ttsVoiceId:()=>'',voiceLanguage:()=> 'en',translationNeeded:()=>ui.translate.checked,translationIdleLabel:()=> 'Dịch thuật đang tắt',edgeVoiceCatalog:{},bufferConfig:{audioParallel:2,audioMB:64,batchMax:15},cacheLimit:()=>64*1048576,translations:new Map(),translationKey:c=>c.text,pending:new Map(),spokenKeys:new Set(),ramHits:0,serviceRedact:x=>x,nextAudio:0,nextCaption:0,nextTranslation:0,nextMetrics:0,speechDeadline:0,completed:0,skippedLate:0,errors:0,synth,pageWindow:{SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}},units:text=>text.length,systemSpeechAvailable:()=>true,speechEngineLabel:()=> 'Web Speech',wake:()=>stats.wakes++,syncNativeCaptions(){},restoreNativeCaptions(){},overlay:element(),isMusicCue:()=>false,prefetch(){},cueStart:t=>{const i=ctx.sentences.findIndex(c=>c.end>t);return i<0?ctx.sentences.length:i;},bufferCapacity:()=>60,sharedEnd:start=>Math.min(ctx.sentences.length,start+60),bufferCues:0,batchRequests:0,singleRequests:0,batchFallbacks:0,translationError:'',translate:()=>stats.translated++,invalidateTranslation(){},reposition(){},status(){}});
  const run=code=>vm.runInContext(code,ctx);
  run(sources['translation/text']);run(sources['playback/timeline']);run(sources['playback/speed']);run(sources['playback/ducking']);run(sources['playback/sync']);run(sources['ui/playback-controls']);run(sources['tts/cache']);run(sources['tts/player']);run(sources['ui/diagnostics']);
  ctx.stop=()=>run('speechDeadline=0;clearAudioPlayer();utterance=null;active=null;synth.cancel();resetSyncPlayback()');
  if(cues)run(sources['subtitles/cues']);
  if(scheduler){run(sources['core/scheduler']);run('requestAudio=()=>{}');}
  function advance(ms){const end=now+ms;let count=0;while(true){let found;for(const [id,timer]of timers)if(timer.at<=end&&(!found||timer.at<found[1].at))found=[id,timer];if(!found)break;if(++count>10000)throw Error('Timer loop');timers.delete(found[0]);now=found[1].at;found[1].fn();}now=end;}
  function setCues(items){ctx.sentences=items.map((c,i)=>({...c,contextIndex:i}));ctx.segments=ctx.sentences;return ctx.sentences;}
  function cache(index,duration){const c=ctx.sentences[index];ctx.cacheItem={blob:new Blob(['fixture']),duration,played:false,provider:'Fixture API'};run('audioCache.set(audioKey(sentences['+index+'],sentences['+index+'].text),cacheItem)');}
  return {ctx,run,ui,v,stats,saved,advance,setCues,cache,timers};
}

test('adaptive plan uses a silent gap and offsets without crossing the following cue',()=>{
  const h=harness();h.setCues([{start:2,end:4,text:'A'},{start:6,end:8,text:'B'}]);
  const natural=h.run('syncPlan(sentences[0],2,3)');
  assert.equal(natural.deadline,6);assert.equal(natural.targetSpeech,1);assert.equal(natural.targetVideo,1);
  h.ui.syncOffset.value='-500';const earlier=h.run('syncCueWindow(sentences[0])');assert.equal(earlier.start,1.5);assert.equal(earlier.deadline,5.5);
  h.ui.syncOffset.value='500';const later=h.run('syncCueWindow(sentences[0])');assert.equal(later.start,2.5);assert.equal(later.deadline,6.5);
});

test('lookahead prepares for measured upcoming work but never exceeds relative video floor',()=>{
  const h=harness();h.setCues([{start:0,end:2,text:'A'},{start:2,end:4,text:'B'},{start:4,end:5,text:'C'}]);h.cache(1,6);h.cache(2,5);
  h.v.playbackRate=1.5;h.advance(0);const plan=h.run('syncPlan(sentences[0],0,1)');assert.ok(Math.abs(plan.targetVideo-1.2)<1e-9);assert.equal(plan.targetSpeech,1.5);
  for(let i=0;i<20;i++){h.run('applyAdaptiveVideoRate(0.1)');h.advance(100);assert.ok(h.v.playbackRate>=1.2-1e-9);}
  h.run('restoreVideoRate()');h.advance(0);assert.equal(h.v.playbackRate,1.5);assert.equal(h.saved.get('bili-ai-video-rate'),'1.5');
});

test('active audio rate can move both up and down smoothly with changed remaining duration',()=>{
  const h=harness();h.setCues([{start:0,end:4,text:'A'},{start:4,end:8,text:'B'}]);h.cache(0,6);h.run('playCached(sentences[0],cacheItem,0)');
  h.run('audioPlayer.duration=6;audioPlayer.currentTime=0;audioPlayer.playbackRate=1');h.advance(250);h.v.currentTime=1;h.run('syncUpdateActive(1)');
  const raised=h.run('audioPlayer.playbackRate');assert.ok(raised>1&&raised<1.5);
  h.run('audioPlayer.currentTime=5.8');h.advance(250);h.v.currentTime=1.25;h.run('syncUpdateActive(1.25)');
  assert.ok(h.run('audioPlayer.playbackRate')<raised);assert.ok(h.run('audioPlayer.playbackRate')>=.9);
});

test('native user speed changes during adaptation become the new baseline',()=>{
  const h=harness();h.setCues([{start:0,end:3,text:'A'}]);h.run('applyAdaptiveVideoRate(.8)');h.advance(0);assert.ok(h.v.playbackRate<1);
  h.v.playbackRate=1.25;h.advance(0);assert.equal(h.run('baseVideoRate()'),1.25);
  h.run('applyAdaptiveVideoRate(1)');h.advance(200);h.run('restoreVideoRate()');h.advance(0);
  assert.equal(h.v.playbackRate,1.25);assert.equal(h.saved.get('bili-ai-video-rate'),'1.25');
});

test('internal playback-rate events do not recursively wake the scheduler',()=>{
  const h=harness();h.setCues([{start:0,end:3,text:'A'}]);
  for(let i=0;i<10;i++){h.run('applyAdaptiveVideoRate(.8)');h.advance(100);}
  assert.equal(h.stats.wakes,0);h.run('restoreVideoRate()');h.advance(0);assert.equal(h.stats.wakes,0);
  h.v.playbackRate=1.25;h.advance(0);assert.equal(h.stats.wakes,1,'a real player speed change still wakes the engine');
});

test('ducking uses baseline times level; internal fades never persist a reduced volume',()=>{
  const h=harness();h.ui.duckEnabled.checked=true;h.run('beginSpeechDucking()');h.advance(120);
  assert.ok(Math.abs(h.v.volume-.1)<1e-9);assert.equal(h.saved.has('bili-ai-video-volume'),false);
  h.run('setVideoBaselineVolume(.8)');h.advance(0);assert.ok(Math.abs(h.v.volume-.16)<1e-9);assert.equal(h.saved.get('bili-ai-video-volume'),'0.8');
  h.run('restoreDucking()');h.advance(0);assert.equal(h.v.volume,.8);assert.equal(h.saved.get('bili-ai-video-volume'),'0.8');
});

test('close utterances cancel duck release and a user volume change survives stop',()=>{
  const h=harness();h.ui.duckEnabled.checked=true;h.run('beginSpeechDucking()');h.advance(120);h.run('finishSpeechDucking()');h.advance(200);assert.equal(h.v.volume,.1);
  h.run('beginSpeechDucking()');h.advance(150);assert.equal(h.v.volume,.1,'new speech cancels the old hold timeout');
  h.v.volume=.7;h.advance(0);assert.ok(Math.abs(h.v.volume-.14)<1e-9);assert.equal(h.saved.get('bili-ai-video-volume'),'0.7');
  h.run('resetSyncPlayback()');h.advance(1000);assert.equal(h.v.volume,.7);assert.equal(h.timers.size,0);
});

test('ducking hold and release complete at configured delays, including a zero attack',()=>{
  const h=harness();h.ui.duckEnabled.checked=true;h.ui.duckAttack.value='0';h.run('beginSpeechDucking()');h.advance(0);assert.equal(h.v.volume,.1);
  h.run('finishSpeechDucking()');h.advance(299);assert.equal(h.v.volume,.1);h.advance(120);assert.ok(h.v.volume>.1&&h.v.volume<.5);
  h.advance(300);assert.equal(h.v.volume,.5);assert.equal(h.timers.size,0);
});

test('bounded missing translation recovery never pauses or automatically resumes the video',()=>{
  const h=harness({scheduler:true});h.setCues([{start:0,end:5,text:'Missing translation'},{start:5,end:8,text:'Next'}]);h.ui.translate.checked=true;
  h.run('tick()');assert.equal(h.ctx.cursor,0);h.advance(1600);h.v.currentTime=1.6;h.run('tick()');assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.skippedLate,1);
  assert.equal(h.stats.pause,0);assert.equal(h.stats.play,0);
  h.v.paused=true;h.v.currentTime=5;h.run('tick()');h.advance(2000);h.run('tick()');assert.equal(h.ctx.cursor,1);assert.equal(h.stats.play,0);
});

test('late cached audio may use the silent gap but cannot overlap or replay the next cue',()=>{
  const h=harness({scheduler:true});h.setCues([{start:0,end:1,text:'A'},{start:3,end:6,text:'B'}]);h.cache(0,1);
  h.v.currentTime=1.2;h.run('tick()');assert.equal(h.ctx.active.text,'A');assert.equal(h.ctx.cursor,1);
  h.advance(250);h.v.currentTime=1.45;h.run('tick()');assert.equal(h.ctx.cursor,1);
  h.v.currentTime=3.1;h.run('tick()');assert.equal(h.ctx.active,null);assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.skippedLate,1);
  h.cache(1,2);h.run('tick()');assert.equal(h.ctx.active.text,'B');assert.equal(h.ctx.cursor,2);h.run('tick()');assert.equal(h.ctx.cursor,2);
});

test('pause/buffering restore volume and preserve one utterance for resume; seek clears it',()=>{
  const h=harness({scheduler:true,cues:true});h.ui.duckEnabled.checked=true;h.setCues([{start:0,end:4,text:'A'},{start:4,end:8,text:'B'}]);h.cache(0,3);h.run('tick()');h.advance(120);assert.equal(h.v.volume,.1);
  h.v.paused=true;h.run('events.pause()');h.advance(0);assert.equal(h.v.volume,.5);assert.equal(h.run('audioPlayer.paused'),true);assert.equal(h.ctx.cursor,1);
  h.advance(2000);h.v.paused=false;h.run('events.playing()');h.advance(120);assert.equal(h.v.volume,.1);assert.equal(h.ctx.cursor,1);
  h.v.currentTime=4.5;h.run('events.seeking()');h.advance(0);assert.equal(h.ctx.active,null);assert.equal(h.v.volume,.5);assert.equal(h.ctx.cursor,1);
  assert.equal(h.stats.play,0,'only audio playback resumes; scheduler never starts the video');
});

test('an unavailable audio model never switches to Web Speech after the recovery wait',()=>{
  const h=harness({scheduler:true});h.ui.speechFallback.checked=true;
  h.ctx.ttsFallback=()=>{throw Error('legacy fallback must not be consulted');};
  h.setCues([{start:0,end:6,text:'A moderately long sentence.'},{start:6,end:9,text:'Next'}]);
  h.run('tick()');assert.equal(h.stats.tts,0);h.advance(1600);h.v.currentTime=1.6;h.run('tick()');
  assert.equal(h.stats.tts,0);assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.active,null);
});

test('explicit Web Speech selection stays one utterance per cue',()=>{
  const h=harness({scheduler:true});h.ctx.ttsPrimary=()=>({id:'system',name:'Web Speech',type:'speech'});
  h.setCues([{start:0,end:6,text:'A moderately long sentence.'},{start:6,end:9,text:'Next'}]);
  h.run('tick()');assert.equal(h.stats.tts,1);assert.equal(h.ctx.cursor,1);
  h.advance(300);h.v.currentTime=.3;h.run('tick()');assert.equal(h.stats.tts,1);
  const current=h.ctx.utterance;
  h.v.currentTime=6.1;h.run('tick()');assert.equal(h.ctx.utterance,current);assert.equal(h.stats.tts,1);
  current.onend();h.run('tick()');assert.equal(h.ctx.active.text,'Next');assert.equal(h.stats.tts,2);
});

test('hidden playing video continues cached speech without caption or metrics rendering',()=>{
  const h=harness({scheduler:true});h.setCues([{start:0,end:4,text:'A'},{start:4,end:8,text:'B'}]);h.cache(0,3);
  h.ctx.document={hidden:true};h.ctx.uiPageVisible=()=>false;h.ctx.overlay.textContent='unchanged';h.ui.audioStats.textContent='unchanged';
  h.run('tick()');assert.equal(h.ctx.active.text,'A');assert.equal(h.ctx.cursor,1);
  assert.equal(h.ctx.overlay.textContent,'unchanged');assert.equal(h.ui.audioStats.textContent,'unchanged');assert.equal(h.ui.debug.textContent,'');
});

test('long user pause extends the system-speech watchdog before asynchronous resume events',()=>{
  const h=harness({scheduler:true});h.ctx.ttsPrimary=()=>({id:'system',name:'Web Speech',type:'speech'});h.setCues([{start:0,end:6,text:'A moderately long sentence.'},{start:6,end:9,text:'Next'}]);
  h.run('tick()');const active=h.ctx.utterance;assert.ok(active);
  h.v.paused=true;h.run('events.pause()');h.advance(20000);h.v.paused=false;h.run('events.playing();tick()');
  assert.equal(h.ctx.utterance,active);assert.equal(h.stats.tts,1);assert.equal(h.ctx.errors,0);
});

test('forward seek into borrowed silence preserves a completed cue; backward seek allows replay',()=>{
  const h=harness({scheduler:true,cues:true});h.setCues([{start:0,end:1,text:'A'},{start:3,end:6,text:'B'}]);h.cache(0,.6);
  h.run('tick()');h.v.currentTime=.6;h.run('audioPlayer.onended();tick()');assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.active,null);
  h.v.seeking=true;h.v.currentTime=1.5;h.run('tick();events.seeking()');h.v.seeking=false;h.run('events.seeked();tick()');
  assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.active,null,'a completed cue must not restart in its silent gap after forward seeking');
  h.v.seeking=true;h.v.currentTime=.1;h.run('tick();events.seeking()');h.v.seeking=false;h.run('events.seeked();tick()');
  assert.equal(h.ctx.active.text,'A','intentional backwards seek replays the earlier cue');assert.equal(h.ctx.cursor,1);
});

test('continuous seek gesture retains its original direction anchor and new media resets consumed progress',()=>{
  const h=harness({scheduler:true,cues:true});h.setCues([{start:0,end:1,text:'A'},{start:3,end:6,text:'B'}]);h.cache(0,.6);
  h.run('tick()');h.v.currentTime=.6;h.run('audioPlayer.onended();tick()');
  h.v.seeking=true;h.v.currentTime=.1;h.run('events.seeking();tick()');assert.equal(h.ctx.cursor,0);
  h.v.currentTime=1.5;h.run('events.seeking();tick()');h.v.seeking=false;h.run('events.seeked();tick()');assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.active,null);
  h.v.currentTime=0;h.setCues([{start:0,end:1,text:'New video'},{start:3,end:6,text:'Next'}]);h.run('reposition()');assert.equal(h.ctx.cursor,0,'new cue identity discards the previous consumed cursor');
});


test('same-language playback uses original text and cached audio with translation switch on',()=>{
  const h=harness({scheduler:true});h.ui.translate.checked=true;
  h.ctx.translationNeeded=()=>false;h.ctx.translationIdleLabel=()=> 'Trùng ngôn ngữ · đọc phụ đề gốc';
  h.setCues([{start:0,end:4,text:'Original subtitle'},{start:4,end:8,text:'Next'}]);h.cache(0,2);
  h.run('tick()');assert.equal(h.ctx.active.text,'Original subtitle');
  assert.equal(h.ctx.cursor,1);assert.equal(h.stats.translated,0);
  assert.equal(h.ctx.overlay.textContent,'Original subtitle');
});

test('cancelled audio job releases its hard timeout even if the provider ignores abort',async()=>{
  const h=harness();h.setCues([{start:0,end:5,text:'A'}]);
  h.ctx.ttsProviderAudio=()=>new Promise(()=>{});
  h.run('requestAudio(sentences[0],sentences[0].text)');
  assert.equal(h.run('audioJobs.size'),1);assert.equal(h.timers.size,1);
  h.run('cancelAudioJobs()');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.run('audioJobs.size'),0);assert.equal(h.timers.size,0);
  assert.equal(h.run('audioErrors'),0);
});

test('cooldown skips a blocked audio route without switching providers',()=>{
  const h=harness({scheduler:true});h.ui.speechFallback.checked=true;
  h.ctx.serviceHealthStatus=()=>({available:false,probing:false});
  h.setCues([{start:0,end:6,text:'A moderately long sentence.'}]);h.run('tick()');
  assert.equal(h.stats.tts,0);assert.equal(h.ctx.cursor,1);assert.equal(h.ctx.active,null);
});

test('expired cue failure does not prevent a fresh audio wait',()=>{
  const h=harness({scheduler:true});h.ui.speechFallback.checked=true;
  h.setCues([{start:0,end:6,text:'A moderately long sentence.'}]);
  h.run('audioFailures.set(audioKey(sentences[0],sentences[0].text),{count:1,until:Date.now()-1});tick()');
  assert.equal(h.stats.tts,0);assert.equal(h.ctx.cursor,0);
});


test('TTS network failures have a three-attempt ceiling; manual retry keeps completed cache',async()=>{
  const h=harness();h.setCues([{start:0,end:5,text:'A'},{start:5,end:8,text:'B'}]);h.cache(1,2);
  let requests=0;h.ctx.ttsProviderAudio=async()=>{requests++;throw Object.assign(Error('Network error'),{code:'NETWORK_ERROR'});};
  for(let i=0;i<3;i++){h.run('requestAudio(sentences[0],sentences[0].text)');await new Promise(resolve=>setImmediate(resolve));h.advance(10000);}
  assert.equal(requests,3);assert.equal(h.run('audioFailures.get(audioKey(sentences[0],sentences[0].text)).count'),3);
  assert.equal(h.run('audioFailures.get(audioKey(sentences[0],sentences[0].text)).until'),Infinity);
  h.advance(3600000);h.run('requestAudio(sentences[0],sentences[0].text)');await new Promise(resolve=>setImmediate(resolve));assert.equal(requests,3);
  h.run('retryAudio();requestAudio(sentences[0],sentences[0].text)');await new Promise(resolve=>setImmediate(resolve));assert.equal(requests,4);
  assert.equal(h.run('audioCache.size'),1);assert.ok(h.run('cachedAudioForCue(sentences[1],sentences[1].text)'));
});

test('TTS cooldown deferrals do not use the attempt budget and cancellation preserves completed audio',async()=>{
  const h=harness();h.setCues([{start:0,end:5,text:'A'},{start:5,end:8,text:'B'}]);h.cache(1,2);
  h.ctx.ttsProviderAudio=async()=>{throw Object.assign(Error('cooldown'),{code:'SERVICE_COOLDOWN',retryAt:10000});};
  h.run('requestAudio(sentences[0],sentences[0].text)');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.run('audioFailures.get(audioKey(sentences[0],sentences[0].text)).count'),0);assert.equal(h.run('audioErrors'),0);
  h.run('cancelAudioJobs()');assert.equal(h.run('audioCache.size'),1);
});

test('audio cache is reusable only for the currently selected model and voice',()=>{
  const h=harness();h.setCues([{start:0,end:5,text:'A'}]);h.cache(0,2);
  assert.ok(h.run('cachedAudioForCue(sentences[0],sentences[0].text)'));
  h.ctx.ttsPrimary=()=>({id:'other',name:'Other',type:'http',revision:'1',voice:'new'});
  assert.equal(h.run('cachedAudioForCue(sentences[0],sentences[0].text)'),null);assert.equal(h.run('audioCache.size'),1);
  h.ctx.ttsPrimary=()=>({id:'api',name:'Fixture API',type:'http',revision:'1',limits:{}});
  assert.ok(h.run('cachedAudioForCue(sentences[0],sentences[0].text)'));
});

test('identical speech output cannot leak cached audio across source tracks or language changes',()=>{
  const h=harness({scheduler:true});h.setCues([{start:0,end:4,text:'Hello'}]);
  h.ctx.selectedTrackId='A';h.ctx.sourceLanguage=()=> 'en';h.cache(0,1);
  const lookup=()=>h.run("cachedAudioForCue(sentences[0],'Hello')");
  assert.ok(lookup());h.ctx.selectedTrackId='B';assert.equal(lookup(),null);
  h.ctx.selectedTrackId='A';h.ctx.sourceLanguage=()=> 'fr';assert.equal(lookup(),null);
  h.ctx.sourceLanguage=()=> 'en';h.ctx.sentences[0].text='Changed';assert.equal(lookup(),null);
});

test('Web Speech completes a long sentence and skips fully expired intervening cues',()=>{
  const h=harness({scheduler:true});h.ctx.ttsPrimary=()=>({id:'system',type:'speech'});
  h.setCues([{start:0,end:1,text:'Long sentence'},{start:1,end:2,text:'Expired'},{start:2,end:6,text:'Current'}]);
  h.run('tick()');const u=h.ctx.utterance;h.v.currentTime=2.3;h.run('tick()');
  assert.equal(h.ctx.utterance,u);u.onend();h.run('tick()');
  assert.equal(h.ctx.active.text,'Current');assert.equal(h.stats.tts,2);
  const next=h.ctx.utterance;u.onend();assert.equal(h.ctx.utterance,next);
});
test('natural end permits the final started utterance to finish while video stays paused',()=>{
  const h=harness({scheduler:true});h.ctx.ttsPrimary=()=>({id:'system',type:'speech'});
  h.setCues([{start:0,end:1,text:'Final sentence'}]);
  h.run('tick()');const u=h.ctx.utterance;h.v.currentTime=1;h.v.paused=true;h.v.ended=true;
  h.run('events.pause();events.ended();tick()');assert.equal(h.ctx.utterance,u);
  u.onend();assert.equal(h.v.paused,true);assert.equal(h.ctx.completed,1);
});
