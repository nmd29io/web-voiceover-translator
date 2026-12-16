const {chromium}=require('playwright'); (async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']})
try{
const p=await b.newPage()
await p.setContent('<video muted></video>')
await p.evaluate(()=>{
window.GM_registerMenuCommand=()=>{}
window.GM_setValue=()=>{}
window.GM_getValue=()=>'' 
})
await p.addScriptTag({content:require('fs').readFileSync('v2/latency.user.js','utf8').replace('})();','Object.assign(window,{run,plugins})})();')})
const report=await p.evaluate(async()=>{
const v=document.querySelector('video'), canvas=document.createElement('canvas')
const context=canvas.getContext('2d')
setInterval(()=>context.fillRect(0,0,50,50),33)
v.srcObject=canvas.captureStream(30)
await v.play()
const natural=await plugins.get('natural')().then(x=>x.name).catch(e=>e.message)
const android=await plugins.get('android')()
const result=await new Promise((resolve,reject)=>{setTimeout(()=>reject(Error('smoke timeout')),6000);run(v,{...android,name:'synthetic WAV',prepare:async()=>{const buf=new ArrayBuffer(3244),d=new DataView(buf)
for(const [offset,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])Array.from(str).forEach((c,i)=>d.setUint8(offset+i,c.charCodeAt(0)))
for(const [offset,n] of [[4,3236],[16,16],[24,16000],[28,32000],[40,3200]])d.setUint32(offset,n,true)
for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(offset,n,true)
return new Blob([buf],{type:'audio/wav'})}},[{start:v.currentTime+.3,end:v.currentTime+1.5,text:'test'}],resolve)})
return {natural,result}
})
console.log(JSON.stringify(report))
require('node:assert/strict').equal(report.result.rows[0].status,'done')
require('node:assert/strict').equal(report.result.stats.startDriftMs.n,1)
}finally{await b.close()}
})()
