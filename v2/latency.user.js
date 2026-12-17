// ==UserScript==
// @name         WVT v2 Bilibili latency lab
// @namespace    nmd29io/wvt/v2
// @version      0.2.0-alpha.2
// @match        https://www.bilibili.com/video/*
// @match        https://m.bilibili.com/video/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      127.0.0.1
// @run-at       document-idle
// ==/UserScript==
(() => {
'use strict'
const policy = {
  ahead: 12, cacheBytes: 16 * 1024 ** 2, attempts: 2, retryMs: 300,
  tickMs: 40, timeoutMs: 25000, maxRate: 1.5, voiceWaitMs: 4000
}
const samples = [
  'Chúng ta bắt đầu chuyến đi từ Trái Đất.',
  'Ánh sáng cần thời gian để đi qua không gian.',
  'Hãy nhìn vào những ngôi sao ở phía xa.',
  'Mặt Trăng chuyển động quanh Trái Đất.',
  'Khoảng cách giữa các thiên hà rất lớn.',
  'Chuyến đi của chúng ta kết thúc tại đây.'
]
const now = () => performance.now()
function deadline(cues,i,duration) {
  return Math.min(cues[i+1]?.start ?? cues[i].end ?? duration, duration)
}
function percentile(values,p) {
  if (!values.length) return null
  return [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]
}
function summary(rows) {
  const stats = key => {
    const a = rows.map(r=>r[key]).filter(Number.isFinite)
    return {n:a.length,p50:percentile(a,.5),p95:percentile(a,.95)}
  }
  return {startDriftMs:stats('drift'), androidWavMs:stats('wav'),
    dispatchToStartMs:stats('startup'), outcomes:rows.map(r=>r.status)}
}
function naturalVoice(voices) {
  return voices.find(v=>/^vi(-|$)/i.test(v.lang) && /microsoft/i.test(v.name) && /natural/i.test(v.name))
}
function androidRequest(text,signal,voice='') {
  const token=GM_getValue('bridgeToken','')
  if(!/^[0-9a-f]{64}$/i.test(token)) throw Error('BRIDGE_TOKEN_REQUIRED')
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    const request=GM_xmlhttpRequest({
      method:'POST',url:'http://127.0.0.1:8765/'+(voice?'natural':'tts'),anonymous:true,redirect:'error',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      data:JSON.stringify({text,voice,language:'vi-VN'}),
      timeout:policy.timeoutMs,responseType:'arraybuffer',
      onload:r=>{
        if(r.status!==200) return reject(Error('BRIDGE_HTTP_'+r.status))
        const bytes=new Uint8Array(r.response)
        if(voice){
          if(bytes.length<4||!(bytes[0]===255&&(bytes[1]&224)===224||String.fromCharCode(...bytes.slice(0,3))==='ID3'))return reject(Error('INVALID_MP3'))
          return resolve(new Blob([bytes],{type:'audio/mpeg'}))
        }
        if(String.fromCharCode(...bytes.slice(0,4))!=='RIFF' ||
           String.fromCharCode(...bytes.slice(8,12))!=='WAVE') return reject(Error('INVALID_WAV'))
        resolve(new Blob([bytes],{type:'audio/wav'}))
      },
      ontimeout:()=>reject(Error('BRIDGE_TIMEOUT')),
      onerror:()=>reject(Error('BRIDGE_UNAVAILABLE')),
      onabort:()=>reject(Error('CANCELLED'))
    })
    signal.addEventListener('abort',()=>request.abort(),{once:true})
  })
}
const plugins = new Map()
plugins.set('android',async()=>({
  id:'android',name:'Android Bridge vi-VN',prepare:androidRequest,
  play(blob,started,finish,seconds){
    const url=URL.createObjectURL(blob), audio=new Audio()
    audio.onloadedmetadata=()=>{audio.playbackRate=Math.min(policy.maxRate,Math.max(1,audio.duration/seconds))}
    audio.onplaying=started
    audio.onended=()=>finish('done')
    audio.onerror=()=>finish('audio-error')
    audio.src=url
    audio.play().catch(()=>finish('play-rejected'))
    return ()=>{audio.onplaying=audio.onloadedmetadata=audio.onended=audio.onerror=null
      audio.pause();audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url)}
  }
}))
for(const voice of ['vi-VN-NamMinhNeural','vi-VN-HoaiMyNeural']){
  plugins.set(voice,async()=>({...await plugins.get('android')(),id:voice,name:'Microsoft Java '+voice,
    prepare:(text,signal)=>androidRequest(text,signal,voice)}))
}
plugins.set('natural',async()=>{
  const synth=window.speechSynthesis
  if(!synth) throw Error('NO_WEB_SPEECH')
  if(!naturalVoice(synth.getVoices())) await new Promise(resolve=>{
    const done=()=>{clearTimeout(timer);synth.removeEventListener('voiceschanged',changed);resolve()}
    const changed=()=>{if(naturalVoice(synth.getVoices()))done()}
    const timer=setTimeout(done,policy.voiceWaitMs)
    synth.addEventListener('voiceschanged',changed)
  })
  const voice=naturalVoice(synth.getVoices())
  if(!voice) throw Error('NO_MICROSOFT_NATURAL_VI')
  return {id:'natural',name:voice.name,play(text,started,finish){
    if(synth.speaking||synth.pending) throw Error('SPEECH_BUSY')
    const u=new SpeechSynthesisUtterance(text)
    u.voice=voice;u.lang=voice.lang;u.onstart=started
    let ended=false
    u.onend=()=>{ended=true;finish('done')}
    u.onerror=e=>{ended=true;finish('speech-'+e.error)}
    synth.speak(u)
    return ()=>{u.onstart=u.onend=u.onerror=null;if(!ended)synth.cancel()}
  }}
})
function run(video,engine,cues,report,config=policy) {
  const rate=video.playbackRate, path=location.pathname, lifetime=new AbortController(), signal=lifetime.signal
  const rows=cues.map((c,i)=>({i,start:c.start,status:'queued',attempts:0}))
  const cache=new Map()
  let cursor=0,busy=false,active=null,timer,bytes=0
  function stop(reason='cancelled'){
    if(signal.aborted)return
    clearInterval(timer);lifetime.abort();active?.dispose()
    for(const row of rows)if(['queued','ready','loading','playing'].includes(row.status))row.status=reason
    cache.clear()
    report({path,rate,engine:engine.name,reason,rows,valid:plugins.has(engine.id)&&/^\/video\/BV[0-9a-z]{10}\b/i.test(path)&&rows.length===samples.length&&reason==='complete'&&rows.every(r=>r.status==='done'&&Number.isFinite(r.drift)),stats:summary(rows)})
  }
  async function fill(i){
    const row=rows[i],begin=now()
    busy=true;row.attempts++;row.status='loading'
    try {
      const blob=await engine.prepare(cues[i].text,signal)
      if(signal.aborted||i<cursor)return
      if(blob.size>config.cacheBytes)throw Error('WAV_TOO_LARGE')
      if(bytes+blob.size>config.cacheBytes){row.status='queued';row.attempts--;return}
      row.wav=Math.round(now()-begin);cache.set(i,blob);bytes+=blob.size;row.status='ready'
    }catch(e){
      if(signal.aborted||i<cursor)return
      if(e.message==='BRIDGE_UNAVAILABLE'&&row.attempts<config.attempts){
        row.retryAt=now()+config.retryMs;row.status='queued'
      }else {row.status='failed';row.error=e.message}
    }finally{busy=false}
  }
  function tick(){
    if(signal.aborted)return
    if(path!==location.pathname||!video.isConnected)return stop('source-changed')
    if(video.ended)return stop('ended')
    if(video.paused||video.seeking||video.readyState<2)return
    const t=video.currentTime
    if(active){
      if(t>=active.end)active.finish('cut')
      else if(now()-active.sent>=config.timeoutMs)active.finish('timeout')
    }
    while(cursor<cues.length&&deadline(cues,cursor,video.duration)<=t){
      const row=rows[cursor]
      if(row.status!=='failed')row.status='missed'
      bytes-=cache.get(cursor)?.size||0;cache.delete(cursor++)
    }
    if(cursor===cues.length&&!active)return stop('complete')
    if(engine.prepare&&!busy){
      const index=rows.findIndex(r=>r.i>=cursor&&r.start<=t+config.ahead&&r.status==='queued')
      if(index>=0&&now()>=(rows[index].retryAt||0)&&(!cache.size||bytes<config.cacheBytes/2))void fill(index)
    }
    if(active||cursor>=cues.length||t<cues[cursor].start)return
    const row=rows[cursor]
    if(row.status==='failed'){cursor++;return}
    if(engine.prepare&&!cache.has(cursor))return
    const i=cursor++, payload=cache.get(i)??cues[i].text
    bytes-=cache.get(i)?.size||0;cache.delete(i)
    row.status='playing'
    const job={end:deadline(cues,i,video.duration),sent:now(),dispose:()=>{}}
    active=job
    job.finish=status=>{
      if(active!==job||signal.aborted)return
      active=null;row.status=status;job.dispose()
    }
    const started=()=>{
      if(active!==job||signal.aborted||row.startup!==undefined)return
      row.startup=Math.round(now()-job.sent)
      row.drift=Math.round((video.currentTime-row.start)*1000)
    }
    try{
      const release=engine.play(payload,started,job.finish,(job.end-t)/video.playbackRate)
      if(active===job)job.dispose=release
      else release()
    }catch(e){row.error=e.message;job.finish('failed')}
  }
  for(const event of ['pause','seeking','waiting','ended','ratechange','emptied'])
    video.addEventListener(event,()=>stop(event),{signal})
  window.addEventListener('pagehide',()=>stop('pagehide'),{signal})
  timer=setInterval(tick,config.tickMs)
  tick()
  return stop
}
async function benchmark(id){
  const video=[...document.querySelectorAll('video')].filter(v=>!v.paused&&v.currentTime>0&&v.readyState>=2)
    .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0]
  if(!video||!Number.isFinite(video.duration))throw Error('PLAY_BILIBILI_VIDEO_FIRST')
  const engine=await plugins.get(id)()
  if(video.paused||!video.isConnected||video.duration-video.currentTime<40)throw Error('NEED_40S_PLAYBACK')
  const base=video.currentTime+2
  const cues=samples.map((text,i)=>({text,start:base+i*6}))
  cues.at(-1).end=base+36
  return new Promise(resolve=>run(video,engine,cues,resolve))
}
let running=false
function idIsMicrosoft(id){return id.startsWith('vi-VN-')}
function record(data){
  if(idIsMicrosoft(data.id)&&data.stats){
    data.stats.microsoftMp3Ms=data.stats.androidWavMs
    delete data.stats.androidWavMs
    for(const r of data.rows){r.mp3=r.wav;delete r.wav}
  }
  console.log('[WVT latency]',JSON.stringify(data))
  GM_setValue('last:'+data.id,JSON.stringify(data))
}
GM_registerMenuCommand('WVT · Token Voice Bridge Lab',()=>{
  const token=prompt('Token cục bộ Voice Bridge Lab')
  if(token!==null&&/^[0-9a-f]{64}$/i.test(token.trim()))GM_setValue('bridgeToken',token.trim())
})
for(const id of plugins.keys())GM_registerMenuCommand('WVT test '+(id==='natural'?'Web Speech Natural':id),async()=>{
  if(running)return
  running=true
  try{record({id,...await benchmark(id)})}
  catch(e){record({id,error:e.message})}
  finally{running=false}
})
})();
