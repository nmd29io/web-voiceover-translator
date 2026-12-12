    // API ASR: encode bounded PCM windows and reuse the shared HTTP/health queue.
    function asrWav(pcm){
        const bytes=new ArrayBuffer(44+pcm.length*2),d=new DataView(bytes),u=new Uint8Array(bytes);
        const tag=(at,s)=>{for(let i=0;i<s.length;i++)u[at+i]=s.charCodeAt(i);};
        tag(0,'RIFF');d.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,pcm.length*2,true);
        for(let i=0;i<pcm.length;i++){const x=Math.max(-1,Math.min(1,pcm[i]||0));d.setInt16(44+2*i,x<0?x*32768:x*32767,true);}return new Blob([bytes],{type:'audio/wav'});
    }
    function asrTimestampCues(data,from,to,timeUnit='s'){
        if(Array.isArray(data)&&!data.length)return [];
        const duration=(to-from)/16000,offset=from/16000;
        return serviceSubtitleCues(data,timeUnit).map(c=>({...c,start:offset+Math.min(duration,c.start),end:offset+Math.min(duration,c.end)})).filter(c=>c.end>c.start);
    }
    async function asrAudioContext(p,blob,signal,filename){
        asrCheck(signal);if(!blob?.size||blob.size>64*1024*1024)throw Error('Audio rỗng hoặc vượt 64 MiB');
        const context={audioFile:blob,audioFilename:filename};
        if(p.requests?.asr?.bodyType==='json'){const bytes=new Uint8Array(await blob.arrayBuffer());let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));context.audioBase64=btoa(str);}
        asrCheck(signal);return context;
    }
    async function asrRequestSegment(p,blob,from,to,signal){
        const context=await asrAudioContext(p,blob,signal);
        const result=await requestServiceData(p,'asr',context,signal);asrCheck(signal);return asrTimestampCues(result,from,to,p.requests?.asr?.timeUnit);
    }
    async function asrTranscribe(pcm,chunk,providers,checkpoint,signal,report,save){
        const size=chunk*16000,total=Math.ceil(pcm.length/size),cues=checkpoint?.cues?.slice()||[];
        for(let i=checkpoint?.next||0;i<total;i++){
            asrCheck(signal);const from=i*size,to=Math.min(pcm.length,from+size),blob=asrWav(pcm.subarray(from,to));let result,lastError;
            for(const p of providers){asrCheck(signal);try{report('ASR '+(i+1)+'/'+total+' · '+p.displayName);result=await asrRequestSegment(p,blob,from,to,signal);break;}catch(e){asrCheck(signal);lastError=Error(serviceRedact(e.message||String(e),p));}}
            if(!result)throw lastError||Error('Chưa chọn model ASR');cues.push(...result);await save({next:i+1,cues});
        }return cues;
    }
