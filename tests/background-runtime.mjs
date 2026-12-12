import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const background=await readFile(new URL('../src/core/background.js',import.meta.url),'utf8');
import {adapterSource} from './helpers/subtitle-sources.mjs';
const run=(ctx,code)=>vm.runInContext(code,ctx);
function target(extra={}){
    const listeners=new Map();
    return Object.assign({addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn);},removeEventListener(name,fn){listeners.get(name)?.delete(fn);},emit(name,event={}){for(const fn of listeners.get(name)||[])fn(event);}},extra);
}
function runtimeFixture(){
    let now=100,id=0;const timers=new Map(),microtasks=[],calls={tick:0,mount:0,metrics:0,layout:0,scan:0,bind:0,cancel:0,stop:0,reposition:0,captionSuspend:0};
    const setTimer=(fn,ms=0)=>{const n=++id;timers.set(n,{fn,at:now+ms});return n;};
    function advance(ms){const until=now+ms;let n=0;while(true){const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>until)break;if(++n>100000)throw Error('Unbounded runtime timer loop');now=next[1].at;timers.delete(next[0]);next[1].fn();flush();}now=until;}
    function flush(){let count=0;while(microtasks.length){if(++count>1000)throw Error('Unbounded microtask loop');microtasks.shift()();}}
    let open=false,page='home';const document=target({hidden:false}),window=target(),root=target({host:{hidden:false}});
    const video={isConnected:true,paused:false,ended:false,currentTime:2,playbackRate:1,play(){throw Error('Engine must not auto-resume video');},pause(){throw Error('Visibility must not pause video');}};
    const translations=new Map([['ready','Xin chào']]),audioCache=new Map([['ready',{duration:1}]]),pending=new Map([['job',{abort(){}}]]);
    const layout={busy:()=>open,currentPage:()=>page,refresh(){calls.layout++;},close(){open=false;}};
    const ctx=vm.createContext({document,window,root,video,sentences:[],cursor:2,route:'same',verified:{key:'same'},autoTimer:null,decodeContext:null,nextTranslation:0,nextAudio:0,nextCaption:0,nextMetrics:0,performance:{now:()=>now},setTimeout:setTimer,clearTimeout:n=>timers.delete(n),queueMicrotask:fn=>microtasks.push(fn),translations,audioCache,pending,
        videoKey:()=> 'same',reset(){throw Error('Unexpected reset');},siteAdapter:{resetCapture(){}},updateStatusByCapture(){},status(){},analyze(){},bind(){calls.bind++;},refreshSubtitleDiscovery(){calls.scan++;},tick(){calls.tick++;},renderMetrics(){calls.metrics++;},renderVolumes(){},renderVideoControls(){},pauseSubtitleDiscovery(){},resumeSubtitleDiscovery(){},suspendCaptionPresentation(){calls.captionSuspend++;},invalidateTranslation(){calls.cancel++;pending.clear();},stop(){calls.stop++;},reposition(){calls.reposition++;}});
    run(ctx,background);
    ctx.fixtureUI={layout,mount(){calls.mount++;}};run(ctx,'installBackgroundRuntime(fixtureUI)');advance(0);
    return {ctx,document,root,video,calls,timers,advance,flush,translations,audioCache,pending,setOpen(value,name='home'){open=value;page=name;root.emit('wv-ui-change');advance(0);}};
}

test('hidden playing media retains the engine watchdog but performs no layout or metric rendering',()=>{
    const f=runtimeFixture();f.setOpen(true,'buffer');
    const uiBefore=f.calls.mount+f.calls.metrics+f.calls.layout, ticks=f.calls.tick;
    f.document.hidden=true;f.document.emit('visibilitychange');f.advance(12000);
    assert.ok(f.calls.tick>ticks,'media engine stopped on hide');
    assert.equal(f.calls.mount+f.calls.metrics+f.calls.layout,uiBefore,'hidden UI still renders');
    assert.equal(f.calls.stop,0);assert.equal(f.calls.cancel,0);assert.equal(f.video.paused,false);
    assert.equal(f.translations.get('ready'),'Xin chào');assert.equal(f.audioCache.size,1);
    assert.equal(f.calls.captionSuspend,1);assert.ok(f.timers.size<=1,'duplicate watchdog timers');
});

test('hidden paused playback uses a sparse watchdog and never resumes the video',()=>{
    const f=runtimeFixture();f.video.paused=true;f.document.hidden=true;f.document.emit('visibilitychange');f.advance(0);
    const start=f.calls.tick;f.advance(60000);
    assert.equal(f.calls.tick-start,12,'paused page should wake no more than every five seconds');
    assert.equal(f.video.paused,true);assert.equal(f.calls.stop,0);
});

test('request/media event bursts coalesce without accumulating timers',()=>{
    const f=runtimeFixture();const before=f.calls.tick;
    run(f.ctx,'for(let i=0;i<1000;i++)wake()');f.flush();
    assert.equal(f.calls.tick,before+1);assert.equal(f.timers.size,1);
    f.advance(500);assert.ok(f.timers.size<=1);
});

test('freeze cancels transient work but preserves successful buffers and resumes against current media time',()=>{
    const f=runtimeFixture();f.ctx.reposition=()=>{f.calls.reposition++;f.ctx.cursor=0;};f.document.emit('freeze');const ticks=f.calls.tick;
    f.advance(10000);assert.equal(f.calls.tick,ticks);assert.equal(f.timers.size,0);
    assert.equal(f.calls.cancel,1);assert.equal(f.calls.stop,1);assert.equal(f.pending.size,0);
    assert.equal(f.translations.size,1);assert.equal(f.audioCache.size,1);
    f.video.currentTime=45;f.video.paused=true;f.document.emit('resume');f.advance(0);
    assert.equal(f.calls.reposition,1);assert.equal(f.ctx.cursor,2,'thaw replayed already consumed cues');assert.ok(f.calls.tick>ticks);assert.equal(f.video.currentTime,45);assert.equal(f.video.paused,true);
    f.document.emit('resume');f.advance(0);assert.equal(f.calls.reposition,1,'duplicate resume must not replay/reposition');
});

test('visible page with closed menu keeps metric rendering dormant and refreshes when opened',()=>{
    const f=runtimeFixture();f.advance(2000);assert.equal(f.calls.metrics,0);assert.equal(f.calls.layout,0);
    f.setOpen(true,'buffer');assert.ok(f.calls.metrics>0);assert.equal(run(f.ctx,"uiPageVisible('buffer')"),true);
    f.setOpen(true,'debug-inspector');assert.equal(run(f.ctx,"uiPageVisible('debug')"),true);
    f.setOpen(false);const before=f.calls.metrics;f.advance(1000);assert.equal(f.calls.metrics,before);
});

test('an explicit backward seek while suspended may replay earlier cues',()=>{
    const f=runtimeFixture();f.ctx.reposition=()=>{f.ctx.cursor=0;};f.document.emit('freeze');
    f.video.currentTime=0;run(f.ctx,'runtimeMediaSeeked()');f.document.emit('resume');f.advance(0);
    assert.equal(f.ctx.cursor,0);
});

test('a simulated three-hour hidden run has bounded timers, sparse discovery and no UI work',()=>{
    const f=runtimeFixture();f.document.hidden=true;f.document.emit('visibilitychange');f.advance(3*60*60*1000);
    assert.ok(f.calls.tick>=21000&&f.calls.tick<=21602);assert.ok(f.calls.scan<=362);
    assert.equal(f.calls.metrics,0);assert.equal(f.timers.size,1);assert.equal(f.calls.stop,0);
});

test('HTML5 media identity is stable offscreen and does not rescan the DOM on every engine call',()=>{
    let scans=0,geometry=0;
    const v={isConnected:true,paused:false,ended:false,currentSrc:'https://site.test/video.mp4',getBoundingClientRect(){geometry++;return {left:0,right:640,top:0,bottom:360};}};
    const document=target({hidden:false,querySelectorAll(selector){if(selector==='video'){scans++;return [v];}return [];}});
    const ctx=vm.createContext({document,window:{},pageWindow:{},location:{hostname:'site.test',href:'https://site.test/watch'},performance:{now:()=>100},innerWidth:1000,innerHeight:800,URL,TextDecoder,Map,WeakMap,Set});
    run(ctx,adapterSource);const key=run(ctx,'genericAdapter.key()');
    run(ctx,'for(let i=0;i<1000;i++)genericAdapter.key()');assert.equal(scans,1);assert.equal(geometry,1);
    document.hidden=true;v.getBoundingClientRect=()=>{throw Error('Hidden playback queried geometry');};
    assert.equal(run(ctx,'genericAdapter.key()'),key);assert.equal(scans,1);
    v.currentSrc='https://site.test/next.mp4';assert.notEqual(run(ctx,'genericAdapter.key()'),key,'source changes remain observable without a DOM walk');
});

test('a failing runtime cycle keeps one watchdog and recovers on the next tick',()=>{
    const f=runtimeFixture(),original=f.ctx.tick;let failed=false;
    f.ctx.tick=()=>{if(!failed){failed=true;throw Error('transient fixture failure');}original();};
    const before=f.calls.tick;f.advance(250);assert.equal(failed,true);assert.equal(f.timers.size,1);
    f.advance(250);assert.ok(f.calls.tick>before);assert.equal(f.timers.size,1);
});
