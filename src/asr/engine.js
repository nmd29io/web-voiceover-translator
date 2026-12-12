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
    async function asrRequestSegment(p,blob,from,to,signal,report){
        const context=await asrAudioContext(p,blob,signal);
        const result=await requestAsrResult(p,context,signal,report);asrCheck(signal);const spec=p.polling?p.requests?.status:p.requests?.asr;return asrTimestampCues(result,from,to,spec?.timeUnit,spec?.cueFields);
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
    function asrPlanChunks(samples,seconds,scores=null){
        const size=Math.max(1,Math.round(seconds*16000)),chunks=[];
        let from=0;while(from<samples){
            let to=Math.min(samples,from+size);
            if(scores&&to<samples){
                // Prefer a >= 320 ms quiet run in the final 20% of each chunk.
                const min=Math.ceil((from+size*0.8)/512),max=Math.floor(to/512);
                let best=0,run=0;
                for(let i=min;i<max;i++){if(scores[i]<0.35){run++;if(run>=10)best=(i-4)*512;}else run=0;}
                if(best>from&&best<=to)to=best;
            }
            chunks.push({from,to});from=to;
        }return chunks;
    }
    async function asrVadPlan(pcm,chunk,mode,signal,report){
        if(mode==='off')return asrPlanChunks(pcm.length,chunk);
        if(mode==='rms'){asrCheck(signal);return asrPlanChunks(pcm.length,chunk,asrRmsScores(pcm));}
        try{return asrPlanChunks(pcm.length,chunk,await asrSileroScores(pcm,signal,report));}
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
    async function asrProcessPart(pcm,plan,index,providers,signal,report){
        const {from,to}=plan[index],blob=asrWav(pcm.subarray(from,to));let error,deferred;
        for(const p of providers){asrCheck(signal);try{report('ASR '+(index+1)+'/'+plan.length+' · '+(from/16000).toFixed(1)+'–'+(to/16000).toFixed(1)+'s · '+p.displayName+' · model '+p.model);return await asrRequestSegment(p,blob,from,to,signal,text=>report('#'+(index+1)+' '+text));}catch(e){asrCheck(signal);const safe=Object.assign(Error(serviceRedact(e.message||String(e),p)),{code:e.code,retryAt:e.retryAt,blocked:e.blocked,status:e.status});if(e.code==='SERVICE_COOLDOWN'){if(!deferred||(safe.retryAt??Infinity)<(deferred.retryAt??Infinity))deferred=safe;report('Hoãn đoạn '+(index+1)+' · '+safe.message);}else{error=safe;report('Lỗi đoạn '+(index+1)+' · '+error.message);}}}
        throw error||deferred||Error('Chưa chọn model ASR');
    }
    // One dispatcher, woken by the existing runtime and request completions.
    function asrDispatch(job){
        if(!job?.pump||job.controller.signal.aborted)return;job.pump();
    }
