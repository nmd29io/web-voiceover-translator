import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
const src=readFileSync(new URL('latency.user.js',import.meta.url),'utf8')
function setup(){
  const env={window:new EventTarget(),location:{pathname:'/video/demo'},GM_registerMenuCommand(){},
    performance:{now:()=>env.time},time:0,AbortController,setInterval(fn){env.tick=fn},clearInterval(){}}
  runInNewContext(src.replace('})();','Object.assign(globalThis,{run,summary,deadline,naturalVoice,plugins})})();'),env)
  env.video=Object.assign(new EventTarget(),{currentTime:0,duration:32,playbackRate:1,readyState:4,isConnected:true})
  env.cues=[{start:1,text:'a'},{start:10,text:'b'}]
  env.launch=engine=>env.run(env.video,engine,env.cues,r=>env.result=r)
  return env
}
test('full gap, drift, deadline and natural completion',()=>{
  const e=setup()
  let finish,disposed=0
  e.launch({play(text,start,end){finish=end;start();return ()=>disposed++}})
  e.video.currentTime=1.15;e.tick()
  e.video.currentTime=9;e.tick();assert.equal(disposed,0)
  e.video.currentTime=10;e.tick();assert.equal(disposed,1)
  finish('done');e.tick()
  assert.equal(e.result.stats.startDriftMs.p95,150)
  assert.equal(e.result.rows[0].status,'cut')
  assert.equal(e.result.rows[1].status,'done')
})
test('seek invalidates delayed preparation',async()=>{
  const e=setup()
  let resolve
  e.launch({prepare:()=>new Promise(r=>resolve=r)})
  e.video.dispatchEvent(new Event('seeking'));resolve({size:100});await Promise.resolve()
  assert.equal(e.result.rows[0].status,'seeking')
  assert.equal(e.result.stats.androidWavMs.n,0)
})
test('bridge retries once, prefetch serves correct cue',async()=>{
  const e=setup()
  let count=0,played
  const stop=e.launch({prepare:async text=>{if(!count++)throw Error('BRIDGE_UNAVAILABLE');return {text,size:5}},
    play(blob,start){played=blob.text;start();return ()=>{}}})
  await new Promise(setImmediate);e.time=350;e.tick();await new Promise(setImmediate)
  e.video.currentTime=1;e.tick();stop()
  assert.equal(played,'a');assert.equal(e.result.rows[0].attempts,2)
})
test('no substitution for Natural vi',()=>{
  const e=setup()
  assert.equal(e.naturalVoice([{name:'Microsoft Natural',lang:'en-US'},{name:'Microsoft',lang:'vi-VN'}]),undefined)
  assert.equal(e.naturalVoice([{name:'Microsoft HoaiMy Online (Natural)',lang:'vi-VN'}]).lang,'vi-VN')
})
test('no audio yields null statistics',()=>{
  const e=setup()
  e.video.currentTime=32;e.launch({})
  assert.equal(e.result.stats.startDriftMs.p95,null)
  assert.equal(e.result.rows[1].status,'missed')
})
test('bridge uses loopback and rejects malformed payload',async()=>{
  const e=setup()
  e.GM_getValue=()=> 'a'.repeat(64)
  e.GM_xmlhttpRequest=req=>{
    assert.equal(req.url,'http://127.0.0.1:8765/tts')
    assert.equal(req.redirect,'error')
    assert.equal(JSON.parse(req.data).language,'vi-VN')
    req.onload({status:200,response:new ArrayBuffer(4)})
    return {abort(){}}
  }
  const a=await e.plugins.get('android')()
  await assert.rejects(a.prepare('test',new AbortController().signal),/INVALID_WAV/)
})
test('six complete samples qualify only on a Bilibili video path',()=>{
  const e=setup()
  e.location.pathname='/video/BV1o1rHBxEbe/'
  e.cues=Array.from({length:6},(_,i)=>({start:i,text:'test'}))
  e.launch({id:'natural',play(text,start,end){start();end('done');return ()=>{}}})
  for(let i=1;i<=6;i++){e.video.currentTime=i;e.tick()}
  assert.equal(e.result.valid,true)
})
test('Java Natural sends explicit voice and accepts MP3 only',async()=>{
  const e=setup()
  e.Blob=Blob
  e.GM_getValue=()=> 'a'.repeat(64)
  let ok=true
  e.GM_xmlhttpRequest=req=>{
    assert.equal(req.url,'http://127.0.0.1:8765/natural')
    assert.equal(req.redirect,'error')
    assert.equal(JSON.parse(req.data).voice,'vi-VN-NamMinhNeural')
    req.onload({status:200,response:new Uint8Array(ok?[255,243,100,0]:[0,0,0,0]).buffer})
    return {abort(){}}
  }
  const provider=await e.plugins.get('vi-VN-NamMinhNeural')()
  const prepare=()=>provider.prepare('test',new AbortController().signal)
  assert.equal((await prepare()).type,'audio/mpeg')
  ok=false
  await assert.rejects(prepare(),/INVALID_MP3/)
})
