    let asrJob=null,asrGeneratedTrack=null;
    function asrTrackFor(key){return asrGeneratedTrack?.identity===key?asrGeneratedTrack:null;}
    function cancelAsr(clear=false){asrJob?.controller.abort();if(clear)asrGeneratedTrack=null;}
    function asrReport(text){for(const id of ['wvAsrStatus','wvAsrBufferStatus']){const out=$?.(id);if(out)out.textContent=text;}}
    function asrChunkSeconds(){try{return Math.max(15,Math.min(120,Number(localStorage.getItem('wv-asr-chunk'))||30));}catch{return 30;}}
    function asrVadMode(){try{const mode=localStorage.getItem('wv-asr-vad');return ['off','rms','silero'].includes(mode)?mode:'off';}catch{return 'off';}}
    function refreshAsrOptions(change){
        const models=serviceProviders('asr').filter(p=>p.requests?.asr);
        for(const [id,key] of [['wvAsrPrimary','wv-asr-primary'],['wvAsrFallback','wv-asr-fallback']]){
            const select=$(id);if(!select)continue;let value=select.value;if(!select.options.length)try{value=localStorage.getItem(key)||'';}catch{}
            select.replaceChildren(new Option(id==='wvAsrPrimary'?'Chưa chọn':'Tắt',''),...models.map(p=>new Option(p.displayName,p.id)));select.value=models.some(p=>p.id===value)?value:'';
            if(change&&(value!==select.value||change.changed.has(value))&&subtitleSourceMode==='asr')applySubtitleSource('asr');
        }
    }
    async function startAsr(){
        if(asrJob||subtitleSourceMode!=='asr')return;
        const key=videoKey(),controller=new AbortController(),signal=controller.signal,job={key,controller};asrJob=job;
        const valid=()=>asrJob===job&&!signal.aborted&&videoKey()===key&&subtitleSourceMode==='asr';
        const check=()=>{asrCheck(signal);if(!valid())throw Error('Video hoặc nguồn đã đổi');};
        const report=text=>{if(valid())asrReport(text);};
        const button=$('wvAsrStart'),cancel=$('wvAsrCancel');button.disabled=true;cancel.disabled=false;
        try{
            const primary=serviceProviderFor($('wvAsrPrimary').value),fallback=serviceProviderFor($('wvAsrFallback').value);
            if(primary?.kind!=='asr'||!primary.requests?.asr)throw Error('Chọn model ASR chính');
            const providers=[primary,...(fallback?.kind==='asr'&&fallback.requests?.asr&&fallback.id!==primary.id?[fallback]:[])],chunk=asrChunkSeconds(),vad=asrVadMode();
            const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);check();
            if(!Number.isFinite(info.duration)||info.duration<=0||info.duration>ASR_MAX_SECONDS)throw Error('ASR thử nghiệm: tối đa 10 phút');
            const sourceKey=asrSourceKey(info),signature=JSON.stringify([sourceKey,'api-v1',providers.map(p=>[p.id,p.revision]),chunk,info.duration,...(vad==='off'?[]:[vad,asrVadVersion])]);
            let checkpoint=await asrCacheAccess('progress');check();if(checkpoint?.signature!==signature)checkpoint=null;
            let cues=checkpoint?.complete?checkpoint.cues:null;
            if(!cues){
                if(!confirm('Gửi audio video tới '+providers.map(p=>p.displayName).join(' / ')+'? Có thể phát sinh phí API.'))return;
                const cached=await asrCacheAccess('audio');check();let blob=cached?.key===sourceKey?cached.blob:null;
                if(!blob){report('Đang tìm audio nguồn…');const source=await asrResolveAudio(info,signal);check();blob=await asrDownloadAudio(source,signal,(n,total)=>report('Tải audio '+(n/1048576).toFixed(1)+' MiB'));check();await asrCacheAccess('audio',{key:sourceKey,blob});}
                check();report('Đang giải mã PCM 16 kHz…');const pcm=await asrDecodeAudio(blob,signal);check();
                if(checkpoint?.samples!==pcm.length)checkpoint=null;
                let plan=checkpoint?.plan;
                if(!Array.isArray(plan)||!plan.length||plan[0].from!==0||plan.at(-1).to!==pcm.length||plan.some((x,i)=>!Number.isInteger(x.from)||!Number.isInteger(x.to)||x.to<=x.from||x.from!==(i?plan[i-1].to:0))){
                    if(vad!=='off')checkpoint=null;
                    plan=await asrVadPlan(pcm,chunk,vad,signal,report);check();
                }
                const save=async data=>{check();await asrCacheAccess('progress',{signature,samples:pcm.length,plan,...data});};
                cues=await asrTranscribe(pcm,chunk,providers,checkpoint,signal,report,save,plan);check();
                await asrCacheAccess('progress',{signature,samples:pcm.length,cues,complete:true});
            }
            check();if(!cues.length)throw Error('Không có lời nói có timestamp hợp lệ');
            asrGeneratedTrack={uid:'api-asr:'+primary.id,revision:signature+':'+cues.length,identity:key,generatedAsr:true,lan:'und',lan_doc:primary.displayName,source:'ASR API',cues};
            report('Hoàn thành '+cues.length+' cue');scheduleSubtitleDiscovery(0);
        }catch(e){if(asrJob===job&&videoKey()===key)asrReport(signal.aborted?'Đã dừng ASR; giữ checkpoint':String(e.message||e));}
        finally{if(asrJob===job){asrJob=null;button.disabled=false;cancel.disabled=true;}}
    }
