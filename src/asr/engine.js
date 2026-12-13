    // API ASR: encode bounded PCM windows and reuse the shared HTTP/health queue.
    function asrWav(pcm){
        const bytes=new ArrayBuffer(44+pcm.length*2),d=new DataView(bytes),u=new Uint8Array(bytes);
        const tag=(at,s)=>{for(let i=0;i<s.length;i++)u[at+i]=s.charCodeAt(i);};
        tag(0,'RIFF');d.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,pcm.length*2,true);
        for(let i=0;i<pcm.length;i++){const x=Math.max(-1,Math.min(1,pcm[i]||0));d.setInt16(44+2*i,x<0?x*32768:x*32767,true);}return new Blob([bytes],{type:'audio/wav'});
    }
    function asrTimestampCues(data,from,to,timeUnit='s',cueFields=null){
        if(Array.isArray(data)&&!data.length)return [];
        const duration=(to-from)/16000,offset=from/16000;
        return serviceSubtitleCues(data,timeUnit,cueFields).map(c=>({...c,start:offset+Math.min(duration,c.start),end:offset+Math.min(duration,c.end)})).filter(c=>c.end>c.start);
    }
    async function asrAudioContext(p,blob,signal,filename){
        asrCheck(signal);if(!blob?.size||blob.size>64*1024*1024)throw Error('Audio rỗng hoặc vượt 64 MiB');
        const context={audioFile:blob,audioFilename:filename};
        if(p.requests?.asr?.bodyType==='json'){const bytes=new Uint8Array(await blob.arrayBuffer());let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));context.audioBase64=btoa(str);}
        asrCheck(signal);return context;
    }
    async function asrRequestSegment(p,blob,from,to,signal,report,state={}){
        const context=state.jobId||state.ambiguous||state.terminal?{}:await asrAudioContext(p,blob,signal);
        context.traceId=state.traceId;
        const result=await requestAsrResult(p,context,signal,report,state);asrCheck(signal);const spec=p.polling?p.requests?.status:p.requests?.asr;
        try{return asrTimestampCues(result,from,to,spec?.timeUnit,spec?.cueFields);}
        catch(error){error.code='ASR_RESULT_INVALID';error.retryable=false;throw error;}
    }
    // VAD only selects boundaries: never discard audio or compress its timeline.
    const asrVadVersion='silero-v5-ort-1.20.1-boundary-v1';
    let asrOrtPromise=null;
    async function asrLoadOrt(){
        if(!asrOrtPromise)asrOrtPromise=(async()=>{
            const runtime=await import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.wasm.min.mjs');
            runtime.env.wasm.numThreads=1;runtime.env.wasm.proxy=false;
            runtime.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
            return runtime;
        })().catch(e=>{asrOrtPromise=null;throw e;});
        return asrOrtPromise;
    }
    function asrRmsScores(pcm){
        const scores=new Float32Array(Math.ceil(pcm.length/512));
        for(let i=0;i<scores.length;i++){const from=i*512,to=Math.min(pcm.length,from+512);let energy=0;for(let j=from;j<to;j++)energy+=pcm[j]*pcm[j];scores[i]=Math.sqrt(energy/(to-from))>=0.012?1:0;}
        return scores;
    }
    async function asrSileroScores(pcm,signal,report,load=asrLoadOrt){
        asrCheck(signal);report('Đang tải Silero VAD / WASM…');
        const ort=await load();asrCheck(signal);report('WASM runtime đã tải; đang mở model Silero');
        const session=await ort.InferenceSession.create('https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.24/dist/silero_vad_v5.onnx',{executionProviders:['wasm']});
        try{
            asrCheck(signal);report('Silero session sẵn sàng');const scores=new Float32Array(Math.ceil(pcm.length/512));let state=new ort.Tensor('float32',new Float32Array(256),[2,1,128]);
            const sr=new ort.Tensor('int64',BigInt64Array.of(16000n),[]);
            try{
                for(let i=0;i<scores.length;i++){
                    asrCheck(signal);const frame=new Float32Array(512);frame.set(pcm.subarray(i*512,(i+1)*512));
                    const input=new ort.Tensor('float32',frame,[1,512]);let output;
                    try{output=await session.run({input,state,sr});asrCheck(signal);scores[i]=output.output.data[0];if(!Number.isFinite(scores[i]))throw Error('Silero trả xác suất không hợp lệ');state.dispose?.();state=output.stateN;output.stateN=null;}
                    finally{input.dispose?.();output?.output?.dispose?.();output?.stateN?.dispose?.();}
                    if(i%64===0){report('Silero VAD '+Math.floor(100*i/Math.max(1,scores.length))+'%');await new Promise(resolve=>setTimeout(resolve,0));}
                }
                report('Silero VAD hoàn thành');return scores;
            }finally{state.dispose?.();sr.dispose?.();}
        }finally{await session.release();}
    }
    function asrQuietCut(scores,from,to){
        // Prefer a >= 320 ms quiet run in the final 20% of each chunk.
        const min=Math.ceil((from+(to-from)*0.8)/512),max=Math.floor(to/512);
        let best=0,run=0;
        for(let i=min;i<max;i++){if(scores[i]<0.35){run++;if(run>=10)best=(i-4)*512;}else run=0;}
        return best>from&&best<=to?best:to;
    }
    function asrPlanChunks(samples,seconds,scores=null,startupSeconds=0,position=0){
        const size=Math.max(1,Math.round(seconds*16000)),chunks=[];
        // Only a fresh plan is partitioned. Keep one second of lead-in at a mid-video start.
        const play=Math.min(samples-1,Math.max(0,Math.floor(position*16000)));
        const anchor=startupSeconds>0&&play>=32000?play-16000:0;
        let from=0;while(from<samples){
            let length=from===anchor&&startupSeconds>0?Math.min(size,Math.round(startupSeconds*16000)):size;
            if(from<anchor){
                const left=anchor-from;
                length=left<=size?left:left-size<32000?Math.ceil(left/2):size;
            }
            let to=Math.min(samples,from+length);
            if(scores&&to<samples&&to!==anchor){
                to=asrQuietCut(scores,from,to);
            }
            chunks.push({from,to});from=to;
        }return chunks;
    }
    async function asrVadPlan(pcm,chunk,mode,signal,report,startupSeconds=0,position=0){
        if(mode==='off')return asrPlanChunks(pcm.length,chunk,null,startupSeconds,position);
        if(mode==='rms'){asrCheck(signal);return asrPlanChunks(pcm.length,chunk,asrRmsScores(pcm),startupSeconds,position);}
        try{return asrPlanChunks(pcm.length,chunk,await asrSileroScores(pcm,signal,report),startupSeconds,position);}
        catch(e){asrCheck(signal);throw Error('Silero VAD không chạy được: '+String(e.message||e)+' · Chọn RMS hoặc Tắt trong Buffer');}
    }
    function asrWindowIndices(plan,position,ahead){
        const from=Math.max(0,position)*16000,to=(Math.max(0,position)+ahead)*16000;
        return plan.map((c,i)=>({c,i})).filter(({c})=>c.to>from&&c.from<to).map(({i})=>i);
    }
    function asrRestoreParts(plan,checkpoint){
        const parts=new Map();if(!checkpoint)return parts;
        if(Array.isArray(checkpoint.parts)){for(const x of checkpoint.parts)if(Number.isInteger(x.index)&&plan[x.index]&&Array.isArray(x.cues))parts.set(x.index,x.cues);return parts;}
        const next=checkpoint.complete?plan.length:Math.min(plan.length,checkpoint.next||0);
        for(let i=0;i<next;i++)parts.set(i,(checkpoint.cues||[]).filter(c=>c.start>=plan[i].from/16000&&c.start<plan[i].to/16000));
        return parts;
    }
    function asrCoverage(plan,parts,position){
        const t=Math.max(0,position)*16000;let end=t,covered=0;
        for(let i=0;i<plan.length;i++){const c=plan[i];if(parts.has(i)){covered+=c.to-c.from;if(c.from<=end&&c.to>end)end=c.to;}}
        return {ahead:(end-t)/16000,covered:covered/16000};
    }
    function asrPartCues(parts){
        return [...parts].sort((a,b)=>a[0]-b[0]).flatMap(([index,cues])=>cues.map((c,i)=>({...c,id:index+':'+i})));
    }
    function asrRestoreJobs(plan,checkpoint,parts=new Map()){
        const jobs=new Map();
        for(const item of checkpoint?.jobs||[]){
            if(!Number.isInteger(item.index)||!plan[item.index]||parts.has(item.index))continue;
            const jobId=['string','number'].includes(typeof item.jobId)?String(item.jobId):'';
            if(jobId.length>512||!jobId&&!item.ambiguous&&!item.submittedAt)continue;
            jobs.set(item.index,{jobId,acceptedAt:Number(item.acceptedAt)||0,submittedAt:Number(item.submittedAt)||0,deadlineAt:Number(item.deadlineAt)||0,ambiguous:!!item.ambiguous||!jobId&&!!item.submittedAt,terminal:!!item.terminal,terminalMessage:String(item.terminalMessage||'').slice(0,500),expired:!!item.expired});
        }return jobs;
    }
    function asrFailureState(previous,error,kind,now=Date.now()){
        const count=previous?.count||0;
        if(kind==='abort')return previous||null;
        if(kind==='cooldown'||error?.code==='SERVICE_COOLDOWN')return {count,until:error.retryAt??now+1000,blocked:!!error.blocked,error};
        const next=count+1,blocked=kind==='permanent'||error.retryable===false||next>=3;
        return {count:next,until:blocked?Infinity:now+Math.min(60000,5000*next),blocked,error};
    }
    async function asrProcessPart(pcm,plan,index,p,signal,report,state={}){
        asrCheck(signal);if(!p)throw Error('Chưa chọn model ASR');
        const {from,to}=plan[index],name='Đoạn '+(index+1)+' · '+(from/16000).toFixed(1)+'–'+(to/16000).toFixed(1)+'s';
        const traceId=typeof traceBegin==='function'?traceBegin({kind:'asr',scope:'job',metric:state.jobId?'resume':'segment',name,provider:p,phase:'local',audioSeconds:state.jobId?undefined:(to-from)/16000}):null;
        state.traceId=traceId;
        try{
            report('ASR '+(index+1)+'/'+plan.length+' · '+(from/16000).toFixed(1)+'–'+(to/16000).toFixed(1)+'s · '+p.displayName+' · model '+p.model);
            const blob=state.jobId||state.ambiguous||state.terminal?null:asrWav(pcm.windowPcm||pcm.subarray(from,to)),cues=await asrRequestSegment(p,blob,from,to,signal,text=>report('#'+(index+1)+' '+text),state);
            if(typeof traceEnd==='function')traceEnd(traceId,'success');return cues;
        }catch(error){
            if(typeof traceEnd==='function')traceEnd(traceId,error.name==='AbortError'?'abort':error.code==='SERVICE_COOLDOWN'?'deferred':'error',{error:serviceRedact(error.message||String(error),p),status:error.status});
            // Preserve error classification and the accepted remote job handle.
            error.message=serviceRedact(error.message||String(error),p);throw error;
        }finally{delete state.traceId;}
    }
    // One dispatcher, woken by the existing runtime and request completions.
    function asrDispatch(job){
        if(!job?.pump||job.controller.signal.aborted)return;job.pump();
    }
