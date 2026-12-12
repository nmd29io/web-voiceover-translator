    let asrJob=null,asrGeneratedTrack=null;
    function asrTrackFor(key){return asrGeneratedTrack?.identity===key?asrGeneratedTrack:null;}
    function cancelAsr(clear=false){asrJob?.controller.abort();if(clear)asrGeneratedTrack=null;}
    function asrReport(text){const out=$?.('wvAsrStatus');if(out)out.textContent=text;}
    async function startAsr(){
        if(asrJob)return;
        const key=videoKey(),controller=new AbortController(),signal=controller.signal,job={key,controller};asrJob=job;
        const valid=()=>asrJob===job&&!signal.aborted&&videoKey()===key;
        const check=()=>{asrCheck(signal);if(!valid())throw Error('Video đã đổi');};
        const report=text=>{if(valid())asrReport(text);};
        const button=$('wvAsrStart'),cancel=$('wvAsrCancel');button.disabled=true;cancel.disabled=false;
        try{
            if(!navigator.gpu)throw Error('Không có WebGPU');
            const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);check();
            if(!Number.isFinite(info.duration)||info.duration<=0||info.duration>ASR_MAX_SECONDS)throw Error('Bản thử nghiệm chỉ hỗ trợ video có thời lượng tối đa 10 phút');
            const sourceKey=asrSourceKey(info),signature=JSON.stringify([sourceKey,ASR_REVISION,info.duration]);
            let checkpoint=await asrCacheAccess('progress');check();
            if(checkpoint?.signature!==signature)checkpoint=null;
            let cues=checkpoint?.complete?checkpoint.cues:null;
            if(!cues){
                const cached=await asrCacheAccess('audio');check();let blob=cached?.key===sourceKey?cached.blob:null;
                if(!blob){report('Đang tìm audio nguồn…');const source=await asrResolveAudio(info,signal);check();blob=await asrDownloadAudio(source,signal,(n,total)=>report('Tải audio '+(n/1048576).toFixed(1)+' MiB'+(total?' / '+(total/1048576).toFixed(1):'')));check();await asrCacheAccess('audio',{key:sourceKey,blob});}
                check();report('Đang giải mã PCM 16 kHz…');const pcm=await asrDecodeAudio(blob,signal);check();
                const windows=checkpoint?.samples===pcm.length&&Array.isArray(checkpoint.windows)?checkpoint.windows:await asrVad(pcm,signal,report);check();
                if(checkpoint?.samples!==pcm.length)checkpoint=null;
                const save=async data=>{check();await asrCacheAccess('progress',{signature,samples:pcm.length,windows,...data});};
                await save(checkpoint?{next:checkpoint.next,cues:checkpoint.cues}:{next:0,cues:[]});
                cues=windows.length?await asrTranscribe(pcm,windows,checkpoint,signal,report,save):[];check();
                await asrCacheAccess('progress',{signature,samples:pcm.length,windows,next:windows.length,cues,complete:true});
            }
            check();if(!cues.length)throw Error('Không tìm thấy lời nói có timestamp hợp lệ');
            asrGeneratedTrack={uid:'local-asr:'+ASR_REVISION,revision:ASR_REVISION+':'+cues.length,identity:key,generatedAsr:true,lan:'und',lan_doc:'Whisper Base',source:'ASR local',cues};
            report('Hoàn thành '+cues.length+' cue; chọn Whisper Base trong Nguồn phụ đề');scheduleSubtitleDiscovery(0);
        }catch(e){if(asrJob===job&&videoKey()===key)asrReport(signal.aborted?'Đã hủy ASR; checkpoint được giữ':String(e.message||e));}
        finally{if(asrJob===job){asrJob=null;button.disabled=false;cancel.disabled=true;}}
    }
