const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('node:fs')
const video='data:video/webm;base64,'+fs.readFileSync(process.argv[2]).toString('base64')
const source=fs.readFileSync('v2/softsub.user.js','utf8')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']})
try{
await Promise.all(['vi','zh','pause','seek','error','bili'].map(async mode=>{
 const p=await b.newPage()
 if(mode==='bili'){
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
   window.GM_getValue=(k,d)=>k==='bridgeToken'?'a'.repeat(64):d
   window.calls=[];window.pauses=0
   v.onpause=()=>pauses++
   window.GM_xmlhttpRequest=req=>{
     if(!req.url.includes('127.0.0.1')){
       if(req.headers.Authorization)throw Error('Token leaked')
       const response=req.url.includes('/view?')?{data:{bvid:'BV1o1rHBxEbe',pages:[{cid:123}]}}:
         req.url.includes('/player/')?{data:{cid:123,bvid:'BV1o1rHBxEbe',subtitle:{subtitles:[{lan:'vi',subtitle_url:'//i0.hdslb.com/demo.json'}]}}}:
           {body:[.3,1.2,2.3].map(from=>({from,to:from+.2,content:'Xin chào'}))}
       setTimeout(()=>req.onload({status:200,response}),0)
       return {abort(){}}
     }
     const tr=req.url.endsWith('translate')
     calls.push(tr?'translate':'tts')
     const data=new ArrayBuffer(3244),d=new DataView(data)
     for(const [at,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])Array.from(s).forEach((c,i)=>d.setUint8(at+i,c.charCodeAt(0)))
     for(const [at,n] of [[4,3236],[16,16],[24,16000],[28,32000],[40,3200]])d.setUint32(at,n,true)
     for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(at,n,true)
     const id=setTimeout(()=>{req.onload({status:mode==='error'?502:200,response:tr?{items:JSON.parse(req.data).items.map(()=> 'Xin chào')}:new Blob([data],{type:'audio/wav'})});req.onloadend()},mode==='zh'&&!tr?1050:20)
     return {abort(){clearTimeout(id);req.onabort()}}
   }
   await v.play()
   if(mode==='pause')setTimeout(()=>v.pause(),650)
   if(mode==='seek')setTimeout(()=>v.currentTime=2.15,600)
 },{video,mode})
 await p.addScriptTag({content:source})
 await p.waitForTimeout(4000)
 const state=await p.evaluate(()=>({calls,pauses,paused:document.querySelector('video').paused}))
 console.log(mode,state,logs)
 assert.equal(state.paused,mode==='pause')
 assert.equal(state.calls.filter(x=>x==='translate').length,mode==='zh'?1:0)
 assert.equal(logs.filter(x=>x.includes('driftMs')).length,({pause:1,seek:2,error:0})[mode]??3)
 if(mode==='zh')assert(state.pauses>0&&logs.some(x=>/ETA ms [0-9]/.test(x)))
}))
}finally{await b.close()}
})()
