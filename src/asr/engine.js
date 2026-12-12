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
    async function asrTranscribe(pcm,chunk,providers,checkpoint,signal,report,save,plan=null){
        const chunks=plan||asrPlanChunks(pcm.length,chunk),total=chunks.length,cues=checkpoint?.cues?.slice()||[];
        for(let i=checkpoint?.next||0;i<total;i++){
            asrCheck(signal);const {from,to}=chunks[i],blob=asrWav(pcm.subarray(from,to));let result,lastError;
            for(const p of providers){asrCheck(signal);try{report('ASR '+(i+1)+'/'+total+' · '+(from/16000).toFixed(1)+'–'+(to/16000).toFixed(1)+'s · '+(blob.size/1024).toFixed(0)+' KiB · '+p.displayName);result=await asrRequestSegment(p,blob,from,to,signal,report);break;}catch(e){asrCheck(signal);lastError=Error(serviceRedact(e.message||String(e),p));report('Lỗi model '+p.displayName+': '+lastError.message);}}
            if(!result)throw lastError||Error('Chưa chọn model ASR');for(const cue of result)cues.push({...cue,id:cues.length});await save({next:i+1,cues});report('Đoạn '+(i+1)+'/'+total+' xong: +'+result.length+' cue · tổng '+cues.length);
        }return cues;
    }
