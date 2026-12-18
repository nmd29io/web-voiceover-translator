const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('node:fs')
const video='data:video/webm;base64,'+fs.readFileSync(process.argv[2]).toString('base64')
const source=fs.readFileSync('v2/softsub.user.js','utf8')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']})
try{
await Promise.all(['vi','zh','pause','seek','error','bili','rate'].map(async mode=>{
 const p=await b.newPage()
 {
   await p.route('https://www.bilibili.com/**',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
   await p.goto('https://www.bilibili.com/video/BV1o1rHBxEbe/')
 }
 const logs=[]
 p.on('console',m=>logs.push(m.text()))
 p.on('pageerror',e=>logs.push(e.message))
 await p.setContent('<video muted></video>')
 await p.evaluate(async({video,mode})=>{
   const v=document.querySelector('video');v.src=video
   await new Promise(r=>v.oncanplaythrough=r)
   const t=v.addTextTrack(mode==='bili'?'metadata':'subtitles','test',mode==='zh'?'zh':'vi');t.mode='hidden'
   for(const start of [.3,1.2,2.3])t.addCue(new VTTCue(start,start+.2,mode==='zh'?'你好':'Xin chào'))
   window.GM_registerMenuCommand=()=>{};
   window.GM_setValue=()=>{};
   window.GM_getValue=(k,d)=>k==='bridgeToken'?'a'.repeat(64):d
   window.calls=[];window.pauses=0
   v.onpause=()=>pauses++
   window.GM_xmlhttpRequest=req=>{
     if(!req.url.includes('127.0.0.1')){
       if(req.headers.Authorization)throw Error('Token leaked')
       const response=req.url.includes('/view?')?{code:0,data:{bvid:'BV1o1rHBxEbe',aid:42,pages:[{cid:123,duration:v.duration}]}}:
         req.url.includes('/dm/view')?{code:0,data:{subtitle:{subtitles:[{lan:'vi',subtitle_url:'//i0.hdslb.com/demo.json'}]}}}:
           {body:[.3,1.2,2.3].map(from=>({from,to:from+.2,content:'Xin chào'}))}
       setTimeout(()=>req.onload({status:200,response}),0)
       return {abort(){}}
     }
     const body=JSON.parse(req.data)
     const route=req.url.split('/').pop()
     calls.push({route,...body})
     const reply=route==='source'||route==='track'?{id:'session'}:
       mode==='zh'&&body.seq===1?{waiting:0,etaMs:300}:mode==='error'?{error:'Natural HTTP 403'}:{}
     const id=setTimeout(()=>{req.onload({status:200,response:reply});req.onloadend()},10)
     return {abort(){clearTimeout(id);req.onabort()}}
   }
   await v.play()
   if(mode==='pause')setTimeout(()=>v.pause(),650)
   if(mode==='rate')setTimeout(()=>v.playbackRate=.75,500)
   if(mode==='seek')setTimeout(()=>v.currentTime=2.15,600)
 },{video,mode})
 await p.addScriptTag({content:source})
 await p.waitForTimeout(4000)
 const state=await p.evaluate(()=>({calls,pauses,paused:document.querySelector('video').paused}))
 const track=state.calls.find(x=>x.route==='track'),updates=state.calls.filter(x=>x.route==='sync')
 assert.equal(track.route,'track')
 assert.equal(track.source,mode==='zh'?'zh':'vi')
 assert.equal(track.cues.length,3)
 assert.equal(track.metadata.bvid,'BV1o1rHBxEbe')
 assert.equal(state.paused,mode==='pause')
 assert(updates.length>=2&&updates.every(x=>x.route==='sync'&&x.id==='session'&&!x.cues&&!x.voice&&!x.items))
 if(mode==='pause')assert.equal(updates.at(-1).playing,false)
 if(mode==='seek')assert(updates.some(x=>x.seek&&x.time>=2))
 if(mode==='rate')assert(updates.some(x=>x.rate===.75))
 if(mode==='zh')assert(state.pauses>0&&logs.some(x=>x.includes('ETA ms 300')))
 if(mode==='error')assert(logs.some(x=>x.includes('Natural HTTP 403')))
 if(mode==='vi')assert(updates.length>=2)
 console.log('PASS',mode,track.cues.length,'cues, 1 track,',updates.length,'updates')
}))
}finally{await b.close()}
})()
