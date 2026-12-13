import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=['source','dash','engine','controller'].map(name=>readFileSync(new URL('../src/asr/'+name+'.js',import.meta.url),'utf8')).join('\n');
const words=(...items)=>{const b=Buffer.alloc(items.length*4);items.forEach((v,i)=>b.writeUInt32BE(v,i*4));return b;};
const box=(name,...parts)=>{const body=Buffer.concat(parts);return Buffer.concat([words(body.length+8),Buffer.from(name),body]);};

// Tiny structural fixture: 720 one-second fragments, each with a distinct 4-byte sample.
// No codec, network or browser dependencies in the CI suite.
function fixture(version=1){
    const header=words(0,0,0,16000,0,0);
    const stbl=box('stbl',box('stsd',words(0,1),box('mp4a')));
    const mdia=box('mdia',box('mdhd',header),box('hdlr'),box('minf',box('smhd'),box('dinf'),stbl));
    const init=Buffer.concat([box('ftyp'),box('moov',box('mvhd',header),box('trak',box('tkhd',header),mdia),
        box('mvex',box('trex',words(0,1,1,16000,4,0))))]);
    const fragments=Array.from({length:720},(_,i)=>{
        const moof=offset=>box('moof',box('traf',box('tfhd',words(0x20000,1)),box('tfdt',words(0,i*16000)),box('trun',words(1,1,offset))));
        return Buffer.concat([moof(moof(0).length+8),box('mdat',words(i))]);
    });
    const index=box('sidx',words(version<<24,1,16000),Buffer.alloc(version?16:8),words(fragments.length),
        ...fragments.map(f=>words(f.length,16000,0)));
    const bytes=Buffer.concat([init,index,...fragments]),indexEnd=init.length+index.length;
    const calls=[],decoded=[],provider={kind:'asr',id:'chosen',revision:1,displayName:'Chosen',model:'2b',requests:{asr:{}},limits:{concurrency:1}};
    const ctx=vm.createContext({location:{href:'https://www.bilibili.com/'},Blob,AbortController,URL,URLSearchParams,performance,console,setTimeout,clearTimeout,
        video:{currentTime:610},videoKey:()=> 'video',subtitleSourceMode:'asr',mediaInfo:{key:'video',bvid:'b',cid:1,duration:720},
        localStorage:{getItem:()=>null},$:id=>id==='wvAsrPrimary'?{value:'chosen'}:null,serviceProviderFor:()=>provider,
        serviceHealthStatus:()=>({available:true}),serviceRedact:s=>s,confirm:()=>true,scheduleSubtitleDiscovery:()=>{}});
    vm.runInContext(source,ctx);
    ctx.asrGmGet=async(url,signal,progress,options)=>{
        if(options.json)return {code:0,data:{dash:{audio:[{baseUrl:'https://cdn.bilivideo.com/audio',segment_base:{index_range:init.length+'-'+(indexEnd-1)}}]}}};
        const [a,b]=options.range;calls.push([a,b]);
        return {status:206,headers:'Content-Range: bytes '+a+'-'+b+'/'+bytes.length,blob:new Blob([bytes.subarray(a,b+1)])};
    };
    ctx.asrDecodeAudio=async blob=>{
        const data=Buffer.from(await blob.arrayBuffer()),start=data.indexOf('mdat')+4;
        assert.ok(data.indexOf('moov')<start);
        assert.equal(data.readUInt32BE(data.indexOf('stco')+12),start);
        const seconds=[];
        for(let i=start;i<data.length;i+=4)seconds.push(data.readUInt32BE(i));
        decoded.push(seconds);return new Float32Array(seconds.length*16000);
    };
    return {ctx,calls,decoded,bytes,indexEnd,step:fragments[0].length};
}
for(const version of [0,1])test('SIDX v'+version+' fetches just the selected interval, reuses a shared fragment, and seeks backwards',async()=>{
    const {ctx,calls,decoded,step,indexEnd}=fixture(version),signal=new AbortController().signal;
    const source=await ctx.asrResolveAudio(ctx.mediaInfo,signal);
    const reader=await ctx.asrDashOpen(source,720,signal);
    const read=(a,b)=>ctx.asrDashWindow(reader,a*16000,b*16000,signal,()=>{});
    assert.equal((await read(609.5,615.5)).length,96000);
    await read(615.5,617);await read(1,3);
    assert.deepEqual(calls,[[0,indexEnd-1],[indexEnd+609*step,indexEnd+616*step-1],[indexEnd+616*step,indexEnd+617*step-1],[indexEnd+step,indexEnd+3*step-1]]);
    assert.deepEqual(decoded,[[609,610,611,612,613,614,615],[615,616],[1,2]]);
});
test('a server ignoring Range or sending a mismatched timeline cannot trigger a full decode',async()=>{
    const {ctx,bytes,indexEnd,decoded}=fixture();
    assert.throws(()=>ctx.asrDashIndex(bytes.subarray(0,indexEnd),600),/Timeline/);
    ctx.asrGmGet=async()=>({status:200,headers:'',blob:new Blob([bytes])});
    await assert.rejects(ctx.asrDashOpen({urls:['mock'],indexEnd},720,new AbortController().signal),/Range/);
    assert.equal(decoded.length,0);
});
test('live controller submits one short mid-video window before fetching later audio',async()=>{
    const {ctx,calls,decoded}=fixture();const slots=new Map();
    ctx.asrCacheAccess=async(k,v)=>{if(v){slots.set(k,v);return true;}return slots.get(k);};
    let received;
    ctx.asrProcessPart=async(pcm,plan,index)=>{
        received=[plan[index].from/16000,plan[index].to/16000,pcm.windowPcm.length,calls.length];
        ctx.cancelAsr();return [];
    };
    await ctx.startAsr();
    assert.deepEqual(received,[609,615,96000,2]);assert.equal(decoded.length,1);
    assert.ok(!slots.has('audio'));
});
test('seek aborts local preparation before submission and reprioritizes the new window',async()=>{
    const {ctx}=fixture();ctx.asrCacheAccess=async()=>null;
    const windows=[],posts=[];
    let started;const loading=new Promise(resolve=>{started=resolve;});
    ctx.asrDashWindow=async(reader,from,to,signal)=>{
        windows.push([from/16000,to/16000]);
        if(windows.length===1)return new Promise((_,reject)=>{
            signal.addEventListener('abort',()=>reject(Object.assign(Error('seek'),{name:'AbortError'})));started();
        });
        return new Float32Array(to-from);
    };
    ctx.asrProcessPart=async(pcm,plan,i)=>{posts.push(i);ctx.cancelAsr();return [];};
    const running=ctx.startAsr();await loading;ctx.video.currentTime=10;
    vm.runInContext('asrDispatch(asrJob)',ctx);await running;
    assert.equal(windows.length,2);assert.deepEqual(posts,[0]);assert.deepEqual(windows[0],[609,615]);
});
test('a resumed DASH job can poll without fetching a new source or decoding PCM',async()=>{
    const {ctx,calls}=fixture();
    const plan=ctx.asrPlanChunks(720*16000,30,null,6,610);
    const index=ctx.asrWindowIndices(plan,610,180)[0];
    const signature=JSON.stringify([ctx.asrSourceKey(ctx.mediaInfo),'api-v1',[['chosen',1]],30,720]);
    ctx.asrCacheAccess=async()=>({signature,plan,samples:720*16000,dash:true,jobs:[{index,jobId:'existing'}]});
    ctx.asrResolveAudio=()=>assert.fail('unexpected source lookup');
    let job;
    ctx.requestAsrResult=async(p,context,signal,report,state)=>{job=state.jobId;ctx.cancelAsr();return [];};
    await ctx.startAsr();assert.equal(job,'existing');assert.equal(calls.length,0);
});
