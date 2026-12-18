import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
const script=readFileSync(new URL('softsub.user.js',import.meta.url),'utf8')
const bvid='BV1o1rHBxEbe', aid='12345', cid='67890', digest='a'.repeat(32)
function setup({path=aid+cid+digest,lan='ai-zh',duration=10,expected=10,ends=3,empty=false,apiCode=0,native=false,command=false}={}){
  const calls=[], logs=[],menus=new Map(),timers=[]
  let doc=new EventTarget(),win=new EventTarget()
  let video=Object.assign(new EventTarget(),{
    textTracks:Object.assign([], {addEventListener(){}}),currentSrc:'blob:fixture',duration,clientHeight:360,clientWidth:640,
    paused:true,ended:false,seeking:false,readyState:4,playbackRate:1,currentTime:0,isConnected:true,
    play(){this.paused=false;this.playCalls=(this.playCalls||0)+1;return Promise.resolve()},
    pause(){this.paused=true}
  })
  if(native)video.textTracks.push({kind:'subtitles',label:'native',language:'zh',mode:'hidden',cues:[{startTime:1,endTime:2,text:'hello'}]})
  doc.hidden=false;doc.querySelectorAll=()=>[video]
  const response=req=>{
    if(req.url.includes('127.0.0.1')){
      const body=JSON.parse(req.data),route=req.url.split('/').pop();calls.push({route,...body})
      return route==='source'?body.state==='searching'?{id:'session'}:{}:
        route==='track'?{id:body.id}:command?{command:1,seekTo:1}:{}
    }
    assert.equal(req.headers.Authorization,undefined)
    calls.push({url:req.url})
    if(req.url.includes('/web-interface/view'))return {code:0,data:{bvid,aid,title:'Fixture',pages:[{cid,duration:expected}]}}
    if(req.url.includes('/v2/dm/view'))return {code:apiCode,data:{subtitle:{subtitles:empty?[]:[{lan,subtitle_url:'//aisubtitle.hdslb.com/bfs/ai_subtitle/prod/'+path}]}}}
    return {body:[{from:0,to:1,content:'你好'},{from:1,to:ends,content:'再见'}]}
  }
  const env={window:win,document:doc,location:{pathname:'/video/'+bvid+'/',search:''},URL,URLSearchParams,AbortController,queueMicrotask,
    GM_getValue:()=> 'a'.repeat(64),GM_setValue(){},GM_registerMenuCommand:(k,v)=>menus.set(k,v),
    GM_xmlhttpRequest:req=>{const timer=setImmediate(()=>{req.onload({status:200,response:response(req)});req.onloadend?.()});return {abort(){clearImmediate(timer);req.onabort?.()}}},
    console:{info:(...args)=>logs.push(args.join(' '))},performance:{now:()=>0},
    setInterval(){},setTimeout(fn){timers.push(fn);return fn},clearTimeout(){}
  }
  runInNewContext(script,env)
  return {calls,logs,video,menus,win,doc,timers,settle:async()=>{for(let i=0;i<18;i++)await new Promise(setImmediate)}}
}
test('ID verified from AI URL, duration and cue bounds, metadata and source state',async()=>{
  const e=setup();await e.settle()
  const track=e.calls.find(c=>c.route==='track')
  assert.equal(track.id,'session');assert.equal(track.metadata.verification,'url');assert.equal(track.metadata.cid,cid)
  assert.equal(track.cues.length,2);assert(e.calls.some(c=>c.route==='sync'))
  assert(e.calls.some(c=>c.url?.includes('/dm/view?type=1&aid='+aid+'&oid='+cid)))
})
test('wrong or prefix-collision video IDs rejected before subtitle download',async()=>{
 for(const path of ['987654321'+digest,aid+cid+'1'+digest]){
   const e=setup({path});await e.settle()
   assert(e.calls.some(c=>c.state==='mismatch'));assert(!e.calls.some(c=>c.route==='track'||c.url?.includes('aisubtitle')))
 }
})
test('query-only tracks are labeled separately, native tracks bound to player',async()=>{
 for(const options of [{path:digest},{native:true}]){
   const e=setup(options);await e.settle()
   assert.equal(e.calls.find(c=>c.route==='track').metadata.verification,options.native?'native':'query')
 }
})
test('timeline mismatch, unavailable tracks and API error reported',async()=>{
 for(const [options,state] of [[{expected:100},'mismatch'],[{ends:99},'mismatch'],[{empty:true},'no-track'],[{apiCode:-352},'error']]){
   const e=setup(options);await e.settle()
   assert(e.calls.some(c=>c.state===state));assert(!e.calls.some(c=>c.route==='track'))
 }
})
test('seek/play command applied only once, acknowledged and sync refreshed',async()=>{
 const e=setup({command:true});await e.settle()
 assert.equal(e.video.currentTime,1);assert.equal(e.video.playCalls,1)
 assert(e.calls.some(c=>c.route==='sync'&&c.ack===1&&c.seek===true))
 e.timers.at(-1)?.();await e.settle()
 assert.equal(e.video.playCalls,1)
 e.win.dispatchEvent(new Event('pagehide'));await e.settle()
 assert(e.calls.some(c=>c.state==='close'&&c.id==='session'))
})
