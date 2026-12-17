// ==UserScript==
// @name         WVT Softsub Lab
// @namespace    nmd29io/wvt/v2
// @version      0.2.1
// @description  Vietnamese narration for Bilibili. Chinese cues are sent to Index Translate.
// @match        https://www.bilibili.com/video/*
// @match        https://m.bilibili.com/video/*
// @connect      127.0.0.1
// @connect      api.bilibili.com
// @connect      hdslb.com
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==
(()=>{
'use strict'
const settings={ahead:15,batch:8,waitMs:5000,maxRate:1.5,voice:GM_getValue('voice','')}
const token=GM_getValue('bridgeToken','')
const log=(...a)=>console.info('[WVT softsub]',...a)
if(!/^[a-f0-9]{64}$/i.test(token)){log('Thiếu bridgeToken trong bộ nhớ userscript');return}
const key=()=>location.pathname+'?p='+(new URLSearchParams(location.search).get('p')||1)
function request(url,signal,data,audio=false){
  const local=!!data
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    const fail=()=>reject(Error('Network or timeout'))
    const req=GM_xmlhttpRequest({url,method:local?'POST':'GET',redirect:'error',anonymous:local,
      headers:local?{'Content-Type':'application/json',Authorization:'Bearer '+token}:{},
      data:local?JSON.stringify(data):undefined,timeout:25000,responseType:audio?'blob':'json',
      onload:r=>r.status===200&&r.response?resolve(r.response):reject(Error('HTTP '+r.status)),
      onerror:fail,ontimeout:fail,onabort:fail,onloadend:()=>signal.removeEventListener('abort',abort)})
    function abort(){req.abort()}
    signal.addEventListener('abort',abort,{once:true})
  })
}
const bridge=(route,data,signal)=>request('http://127.0.0.1:8765/'+route,signal,data,route!=='translate')
const lang=s=>String(s).toLowerCase().replace(/^ai-/,'').split(/[-_]/)[0]
function pick(tracks){
  return ['vi','zh'].map(l=>tracks.find(t=>lang(t.language||t.lan)===l)).find(Boolean)
}
function clean(items){
  return items.map(c=>({start:Number(c.startTime??c.from),end:Number(c.endTime??c.to),
    text:String(c.text??c.content??'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()}))
    .filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.text)
    .sort((a,b)=>a.start-b.start)
}
async function source(v,signal){
  const native=pick([...v.textTracks].filter(t=>['subtitles','captions'].includes(t.kind)))
  if(native){
    const disabled=native.mode==='disabled'
    if(disabled)native.mode='hidden'
    try{
      for(let i=0;i<12&&!native.cues?.length&&!signal.aborted;i++)await new Promise(r=>setTimeout(r,100))
      if(native.cues?.length)return {language:lang(native.language),cues:clean([...native.cues])}
    }finally{if(disabled&&native.mode==='hidden')native.mode='disabled'}
  }
  const id=location.pathname.match(/\/video\/(BV[\da-z]{10})/i)?.[1]
  if(!id)throw Error('Không có BV ID')
  const part=Number(new URLSearchParams(location.search).get('p')||1)
  const api='https://api.bilibili.com/x/'
  const info=await request(api+'web-interface/view?bvid='+id,signal)
  const cid=info.data?.pages?.[part-1]?.cid
  if(!cid||info.data.bvid!==id)throw Error('Không xác minh được video')
  const player=await request(api+'player/v2?bvid='+id+'&cid='+cid,signal)
  if(player.data?.bvid!==id||String(player.data.cid)!==String(cid))throw Error('Không xác minh được track')
  const track=pick((player.data.subtitle?.subtitles||[]).filter(t=>t.subtitle_url))
  if(!track)throw Error('Không có softsub vi/zh khả dụng')
  const url=new URL(track.subtitle_url,'https://www.bilibili.com')
  if(url.protocol!=='https:'||!url.hostname.endsWith('.hdslb.com'))throw Error('Subtitle host unsupported')
  const file=await request(url.href,signal)
  return {language:lang(track.lan),cues:clean(file.body||[])}
}
function attach(v,{language,cues},life){
  if(!cues.length)throw Error('Track rỗng')
  const signal=life.signal
  const translated=new Map()
  let index=0, work, current, hold, timer, ready=[], generation=0, bypass=-1
  const history={translate:[],tts:[]}
  const now=()=>performance.now()
  const end=i=>Math.min(cues[i+1]?.start??cues[i].end,v.duration||Infinity)
  const mean=k=>history[k].length?history[k].reduce((a,b)=>a+b,0)/history[k].length:null
  function eta(){
    if(!work)return null
    let ms=mean(work.stage)
    if(ms===null)return null
    ms-=now()-work.since
    if(ms<0)return null
    if(work.stage==='translate'){
      if(mean('tts')===null)return null
      ms+=mean('tts')
    }
    return Math.round(ms)
  }
  function stopAudio(){
    if(!current)return
    const a=current;current=null
    a.onended=a.onerror=a.onloadedmetadata=a.onplaying=null
    a.pause();URL.revokeObjectURL(a.src);a.removeAttribute('src');a.load()
  }
  function release(){
    if(!hold)return
    hold=null
    if(v.paused&&!v.ended&&!v.seeking&&v.isConnected)v.play().catch(()=>log('Cần nhấn phát'))
  }
  function reset(){
    generation++;translated.clear();work?.controller.abort();work=null;ready=[];stopAudio()
    index=cues.findIndex(c=>c.end>v.currentTime)
    if(index<0)index=cues.length
    bypass=-1
  }
  async function prepare(i){
    const job={controller:new AbortController()},epoch=generation
    work=job
    async function stage(k,body){
      job.stage=k;job.since=now()
      const result=await bridge(k==='tts'&&settings.voice?'natural':k,body,job.controller.signal)
      job.controller.signal.throwIfAborted()
      const samples=history[k];samples.push(now()-job.since);if(samples.length>10)samples.shift()
      return result
    }
    try{
      let text=cues[i].text
      if(language==='zh'){
        if(!translated.has(i)){
          const items=[]
          let total=0
          for(const c of cues.slice(i,i+settings.batch)){
            if(c.start>v.currentTime+settings.ahead||total+c.text.length+6>4000)break
            total+=c.text.length+6;items.push(c.text)
          }
          if(!items.length)throw Error('Cue quá dài')
          const result=await stage('translate',{items})
          if(epoch!==generation)return
          if(!Array.isArray(result.items)||result.items.length!==items.length)throw Error('Sai số lượng câu')
          result.items.forEach((line,j)=>translated.set(i+j,line))
        }
        text=translated.get(i);translated.delete(i)
      }
      if(!text)throw Error('Bản dịch rỗng')
      const blob=await stage('tts',{text,language:'vi-VN',voice:settings.voice})
      if(!blob.size)throw Error('Audio rỗng')
      if(epoch===generation)ready.push({i,blob})
    }catch(e){
      if(epoch===generation){log('Lỗi cue',i,job.stage,e.message);ready.push({i,error:true})}
    }finally{if(work===job){work=null;wake()}}
  }
  function play(blob,i){
    const a=current=new Audio(URL.createObjectURL(blob))
    a.onloadedmetadata=()=>{a.playbackRate=Math.max(1,Math.min(settings.maxRate,a.duration*v.playbackRate/Math.max(.01,end(i)-v.currentTime)))}
    a.onplaying=()=>log('cue',i,'driftMs',Math.round((v.currentTime-cues[i].start)*1000))
    a.onended=()=>{if(current===a){stopAudio();wake()}}
    a.onerror=()=>{if(current===a){log('Audio lỗi',i);stopAudio()}}
    a.play().catch(()=>{if(current===a&&!v.paused)a.onerror()})
  }
  function tick(){
    clearTimeout(timer)
    if(signal.aborted||key()!==route||v.seeking||v.ended||v.paused&&!hold)return
    const t=v.currentTime
    if(current&&t>=end(index-1))stopAudio()
    while(index<cues.length&&end(index)<=t){log('Quá hạn',index);index++}
    while(ready.length&&ready[0].i<index)ready.shift()
    if(index>=cues.length){release();if(current)timer=setTimeout(tick,Math.max(10,(end(index-1)-t)*1000/v.playbackRate));return}
    const next=index+ready.length
    if(!work&&next<cues.length&&cues[next].start<=t+settings.ahead&&ready.reduce((n,x)=>n+(x.blob?.size||0),0)<16*1024*1024)void prepare(next)
    const delta=cues[index].start-t
    if(!current&&delta<=0){
      if(ready[0]?.i===index){
        if(hold){release();return}
        const row=ready.shift();index++
        if(!row.error)play(row.blob,row.i)
      }else if(!hold&&bypass!==index&&settings.waitMs>0&&work&&!v.paused){
        hold={since:now(),last:-Infinity};v.pause()
      }
      if(hold){
        if(now()-hold.last>=500){log('Chờ cue',index,work?.stage,'ETA ms',eta()??'đang ước tính');hold.last=now()}
        if(now()-hold.since>=settings.waitMs){bypass=index;release();return}
      }
    }
    const remaining=(cues[index]?.start-t)*1000/v.playbackRate
    timer=setTimeout(tick,hold?200:remaining>0?Math.min(500,Math.max(5,remaining)):50)
  }
  function wake(){clearTimeout(timer);timer=setTimeout(tick,0)}
  function listen(name,fn){v.addEventListener(name,fn,{signal})}
  listen('pause',()=>{current?.pause();if(!hold)clearTimeout(timer)})
  listen('play',()=>{if(hold){bypass=index;hold=null}wake()})
  listen('waiting',()=>current?.pause())
  listen('playing',()=>{if(current?.paused)current.play().catch(()=>log('Không thể tiếp tục audio'));wake()})
  listen('seeking',()=>{hold=null;reset()})
  listen('seeked',()=>{reset();wake()})
  listen('ratechange',()=>{
    if(current&&Number.isFinite(current.duration)){
      const remaining=(end(index-1)-v.currentTime)/v.playbackRate
      current.playbackRate=Math.min(settings.maxRate,Math.max(1,(current.duration-current.currentTime)/Math.max(.01,remaining)))
    }
    wake()
  })
  listen('ended',()=>{hold=null;reset()})
  signal.addEventListener('abort',()=>{clearTimeout(timer);hold=null;reset()},{once:true})
  reset();wake();log(language,cues.length,'cue')
}
let previous,route,life
function scan(){
  const video=[...document.querySelectorAll('video')].sort((a,b)=>Number(a.paused)-Number(b.paused)||b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0]
  if(video===previous&&key()===route)return
  life?.abort();previous=video;route=key()
  if(!video)return
  const owner=life=new AbortController()
  source(video,owner.signal).then(track=>{
    if(!owner.signal.aborted&&route===key())attach(video,track,owner)
  }).catch(e=>{if(!owner.signal.aborted)log(e.message)})
  video.textTracks.addEventListener('addtrack',()=>{if(!owner.signal.aborted){previous=null;scan()}},{signal:owner.signal})
}
window.addEventListener('pagehide',()=>{life?.abort();previous=null})
setInterval(scan,1000);scan()
})()
