    const ASR_MODEL='onnx-community/whisper-base',ASR_REVISION='whisper-base-fp32-silero5.1.2-v1';
    const ASR_TRANSFORMERS='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
    const ASR_ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
    const ASR_VAD_MODEL='https://raw.githubusercontent.com/snakers4/silero-vad/v5.1.2/src/silero_vad/data/silero_vad.onnx';
    function asrSpeechWindows(probabilities,samples){
        const frames=[];let start=-1,last=-1;
        for(let i=0;i<probabilities.length;i++){
            if(probabilities[i]>=.5){if(start<0)start=i;last=i;}
            if(start>=0&&i-last>=11){if(last-start>=7)frames.push([start*512,(last+1)*512]);start=last=-1;}
        }
        if(start>=0&&last-start>=7)frames.push([start*512,(last+1)*512]);
        const result=[];let previousEnd=0;
        for(const [a,b] of frames){let from=Math.max(previousEnd,0,a-3200),end=Math.min(samples,b+3200);
            while(from<end){const to=Math.min(end,from+25*16000);if(to>from)result.push([from,to]);from=to;}previousEnd=end;
        }
        return result;
    }
    async function asrVad(pcm,signal,report){
        const ort=await import(ASR_ORT+'ort.wasm.min.mjs');asrCheck(signal);ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=ASR_ORT;
        const session=await ort.InferenceSession.create(ASR_VAD_MODEL,{executionProviders:['wasm']});
        let state=new Float32Array(256),context=new Float32Array(64);const probabilities=[];
        try{for(let offset=0;offset<pcm.length;offset+=512){asrCheck(signal);
            const input=new Float32Array(576);input.set(context);input.set(pcm.subarray(offset,offset+512),64);context=input.slice(512);
            const feeds={input:new ort.Tensor('float32',input,[1,576]),state:new ort.Tensor('float32',state,[2,1,128]),sr:new ort.Tensor('int64',BigInt64Array.of(16000n),[])};
            let output;try{output=await session.run(feeds);probabilities.push(Number(output.output.data[0]));state=new Float32Array(output.stateN.data);}finally{for(const t of Object.values(feeds))t.dispose?.();if(output)for(const t of Object.values(output))t.dispose?.();}
            if(probabilities.length%64===0)report('VAD '+Math.floor(100*offset/pcm.length)+'%');
        }}finally{await session.release();}
        return asrSpeechWindows(probabilities,pcm.length);
    }
    function asrTimestampCues(result,from,to){
        const chunks=Array.isArray(result?.chunks)?result.chunks:[],duration=(to-from)/16000,offset=from/16000;
        const cues=[];for(const chunk of chunks){const text=typeof chunk.text==='string'?chunk.text.trim():'',stamp=chunk.timestamp;if(!text||!Array.isArray(stamp)||!Number.isFinite(stamp[0]))continue;
            const start=Math.max(0,Math.min(duration,stamp[0])),end=Math.max(0,Math.min(duration,stamp[1]==null?duration:Number(stamp[1])));if(end>start)cues.push({start:offset+start,end:offset+end,text});}
        return cues.sort((a,b)=>a.start-b.start);
    }
    async function asrTranscribe(pcm,windows,checkpoint,signal,report,save){
        if(!navigator.gpu)throw Error('Whisper yêu cầu WebGPU; chưa hỗ trợ thiết bị này');
        report('Đang tải Whisper Base FP32…');const {pipeline,env}=await import(ASR_TRANSFORMERS);asrCheck(signal);env.allowLocalModels=false;
        const transcriber=await pipeline('automatic-speech-recognition',ASR_MODEL,{device:'webgpu',dtype:'fp32',progress_callback:p=>{if(p.status==='progress'&&Number.isFinite(p.progress))report('Whisper '+Math.round(p.progress)+'%');}});
        const cues=checkpoint?.cues?.slice()||[];let i=checkpoint?.next||0;
        try{for(;i<windows.length;i++){asrCheck(signal);const [from,to]=windows[i];report('Whisper '+(i+1)+'/'+windows.length);
            const result=await transcriber(pcm.slice(from,to),{return_timestamps:true,task:'transcribe'});asrCheck(signal);
            cues.push(...asrTimestampCues(result,from,to));await save({next:i+1,cues});}
        }finally{await transcriber.dispose?.();}
        return cues;
    }
