import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'

const script=readFileSync(new URL('softsub.user.js',import.meta.url),'utf8')
const token='a'.repeat(64)
function setup({input=token,status=200,network=false}={}){
  const menus=new Map(),values=new Map(),alerts=[],requests=[]
  let reloads=0
  runInNewContext(script,{
    GM_getValue:(key,d)=>values.get(key)??d,
    GM_setValue:(k,v)=>values.set(k,v),
    GM_registerMenuCommand:(label,fn)=>menus.set(label,fn),
    GM_xmlhttpRequest:req=>{
      requests.push(req)
      if(network)req.onerror()
      else req.onload({status,response:{voices:[]}})
    },
    window:{prompt:()=>input,alert:m=>alerts.push(m)},
    location:{reload:()=>reloads++},
    console:{info(){}}
  })
  return {menus,values,alerts,requests,get reloads(){return reloads}}
}
test('connection menu available with no stored token',async()=>{
  const e=setup()
  assert(e.menus.has('Kết nối Bridge'))
  await e.menus.get('Kiểm tra Bridge')()
  assert.match(e.alerts[0],/Chưa có token/)
  assert.equal(e.requests.length,0)
})
test('valid token checked against local Bridge, saved, and reloads',async()=>{
  const e=setup({input:' '+token+' '})
  await e.menus.get('Kết nối Bridge')()
  assert.equal(e.requests[0].url,'http://127.0.0.1:8765/voices')
  assert.equal(e.requests[0].headers.Authorization,'Bearer '+token)
  assert.equal(e.requests[0].redirect,'error')
  assert.equal(e.values.get('bridgeToken'),token)
  assert.equal(e.reloads,1)
  await e.menus.get('Kiểm tra Bridge')()
  assert.match(e.alerts.at(-1),/Đã kết nối/)
})
test('bad input, cancel, wrong token and unavailable server do not save',async()=>{
  for(const options of [{input:'bad'},{input:null},{status:401},{network:true}]){
    const e=setup(options)
    await e.menus.get('Kết nối Bridge')()
    assert.equal(e.values.size,0)
    assert.equal(e.reloads,0)
    assert(e.alerts.every(message=>!message.includes(token)))
  }
})
test('authenticated service warming up stores token and reports status',async()=>{
  const e=setup({status:503})
  await e.menus.get('Kết nối Bridge')()
  assert.equal(e.values.get('bridgeToken'),token)
  assert.match(e.alerts[0],/chưa sẵn sàng/)
})
