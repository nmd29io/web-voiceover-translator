// Run from repo root: CHROMIUM_PATH=/path/to/chromium node v2/internal.cjs video.webm subtitles_en.vtt
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const data = (file,mime) => 'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64')
const input = {video:data(process.argv[2],'video/webm'), track:data(process.argv[3],'text/vtt')}
const src = fs.readFileSync('v2/latency.user.js','utf8')
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const results=[]
    const page=await browser.newPage()
    await page.setContent('<video muted></video>')
    await page.evaluate(()=>{window.GM_registerMenuCommand=()=>{}})
    await page.addScriptTag({content:src.replace('})();','Object.assign(window,{run,plugins,policy,summary})})();')})
    await page.evaluate(async({video,track})=>{
      const v=document.querySelector('video'), el=document.createElement('track')
      el.kind='subtitles'; el.src=track; v.append(el)
      const loaded=new Promise((resolve,reject)=>{el.onload=resolve;el.onerror=()=>reject(Error('WebVTT load failed'))})
      el.track.mode='hidden'; v.src=video
      await Promise.all([loaded,new Promise((resolve,reject)=>{v.oncanplaythrough=resolve;v.onerror=()=>reject(Error('WebM load failed'))})])
      window.cues=Array.from(el.track.cues,c=>({text:c.text,start:c.startTime,end:c.endTime}))
      if(!cues.length)throw Error('No cues')
      const buf=new ArrayBuffer(16044), d=new DataView(buf)
      for(const [pos,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])
        for(let i=0;i<str.length;i++)d.setUint8(pos+i,str.charCodeAt(i))
      for(const [pos,n] of [[4,16036],[16,16],[24,16000],[28,32000],[40,16000]])d.setUint32(pos,n,true)
      for(const [pos,n] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(pos,n,true)
      for(let i=0;i<8000;i++)d.setInt16(44+2*i,1000*Math.sin(i*Math.PI*440/8000),true)
      window.wav=new Blob([buf],{type:'audio/wav'})
    },input)
    const repeats=Number(process.env.REPEATS||4)
    for(let i=0;i<repeats;i++){
      const scenarios=[[40,0],[10,0],[40,2600]]
      if(i%2)scenarios.reverse()
      for(const [tickMs,delay] of scenarios){
        const report=await page.evaluate(async({tickMs,delay})=>{
          const video=document.querySelector('video')
          video.pause()
          if(video.currentTime>0)await new Promise(resolve=>{video.onseeked=resolve;video.currentTime=0})
          const {play}=await plugins.get('android')()
          const engine={name:'local tone',play,prepare:async()=>{
            if(delay)await new Promise(r=>setTimeout(r,delay))
            return wav
          }}
          await video.play()
          return new Promise(resolve=>{
            const stop=run(video,engine,cues,report=>{
              video.pause()
              resolve({tickMs,delay,reason:report.reason,rows:report.rows,valid:report.valid})
            },{...policy,tickMs})
            setTimeout(()=>stop('lab-timeout'),(video.duration+2)*1000)
          })
        },{tickMs,delay})
        assert.equal(report.valid,false)
        results.push(report)
        console.error(i,tickMs,delay,report.reason,report.rows.map(r=>[r.status,r.drift]))
      }
    }
    const stats=await page.evaluate(results=>[...new Set(results.map(r=>r.tickMs+'-'+r.delay))].map(key=>{
      const rows=results.filter(r=>r.tickMs+'-'+r.delay===key).flatMap(r=>r.rows)
      const {startDriftMs,dispatchToStartMs,outcomes}=summary(rows)
      return {key,startDriftMs,dispatchToStartMs,outcomes}
    }),results)
    console.log(JSON.stringify({browser:browser.version(),stats,results},null,2))
    assert(results.filter(r=>!r.delay).every(r=>r.reason==='complete'&&r.rows.every(c=>c.status==='done'&&Number.isFinite(c.drift))))
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
