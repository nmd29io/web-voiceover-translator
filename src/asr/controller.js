    let asrJob=null,asrGeneratedTrack=null;
    const asrLogEntries=[];let asrLastStatus='Chưa bắt đầu';
    function asrBufferSnapshot(){
        const track=asrTrackFor(videoKey()),duration=Number(mediaInfo?.duration)||0,covered=Math.min(duration,track?.covered||0);
        return {covered,duration,cues:track?.cues.length||0,complete:!!track?.complete,running:!!asrJob};
    }
    function asrTrackFor(key){return asrGeneratedTrack?.identity===key?asrGeneratedTrack:null;}
    function cancelAsr(clear=false){asrJob?.controller.abort();if(clear)asrGeneratedTrack=null;}
    function asrLogText(){return asrLogEntries.map(x=>x.time+' '+x.text+(x.count>1?' ×'+x.count:'')).join('\n');}
    function asrRenderLog(){
        const out=$('wvAsrLog');if(out&&!out.closest('details')?.open)return;
        if(out){const bottom=out.scrollHeight-out.scrollTop-out.clientHeight<24;out.textContent=asrLogText()||'Chưa có log. Chọn ASR API và nhấn Bắt đầu.';if(bottom)out.scrollTop=out.scrollHeight;}
    }
    function asrReport(text){
        text=String(text).replace(/https?:\/\/[^\s]+/gi,'[URL]').replace(/(Bearer\s+)[\w.+/~=-]+/gi,'$1[redacted]').slice(0,500);
        asrLastStatus=text;
        for(const id of ['wvAsrStatus','wvAsrBufferStatus']){const out=$(id);if(out)out.textContent=text;}
        const time=new Date().toLocaleTimeString('vi-VN',{hour12:false}),prev=asrLogEntries.at(-1);
        // Coalesce repeated polling and download progress; retain phase transitions.
        const group=/^Tải audio [\d.]+ MiB/.test(text)?'download':/^Silero VAD \d+%/.test(text)?'vad':'';
        if(prev&&(prev.text===text||group&&prev.group===group)){prev.text=text;prev.time=time;prev.count++;}
        else{asrLogEntries.push({time,text,group,count:1});if(asrLogEntries.length>120)asrLogEntries.shift();}
        asrRenderLog();
    }
    function asrClearLog(){asrLogEntries.length=0;asrRenderLog();}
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
        if(asrJob){asrReport('ASR đang chạy');return;}if(subtitleSourceMode!=='asr'){asrReport('Chưa áp dụng nguồn ASR API');return;}
        const key=videoKey(),controller=new AbortController(),signal=controller.signal,job={key,controller};asrJob=job;
        const valid=()=>asrJob===job&&!signal.aborted&&videoKey()===key&&subtitleSourceMode==='asr';
        const check=()=>{asrCheck(signal);if(!valid())throw Error('Video hoặc nguồn đã đổi');};
        const report=text=>{if(valid())asrReport(text);};
        const button=$('wvAsrStart'),cancel=$('wvAsrCancel');button.disabled=true;cancel.disabled=false;
        asrReport('Bắt đầu phiên ASR');
        try{
            const primary=serviceProviderFor($('wvAsrPrimary').value),fallback=serviceProviderFor($('wvAsrFallback').value);
            if(primary?.kind!=='asr'||!primary.requests?.asr)throw Error('Chọn model ASR chính');
            const providers=[primary,...(fallback?.kind==='asr'&&fallback.requests?.asr&&fallback.id!==primary.id?[fallback]:[])],chunk=asrChunkSeconds(),vad=asrVadMode();
            report('Model '+primary.displayName+' · VAD '+vad+' · '+chunk+' giây/đoạn');
            report('Đang xác định video…');const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);check();
            if(mediaInfo?.key!==key)mediaInfo={...info,key};
            report('Video '+Math.round(info.duration)+' giây');
            if(!Number.isFinite(info.duration)||info.duration<=0||info.duration>ASR_MAX_SECONDS)throw Error('ASR thử nghiệm: tối đa 10 phút');
            const sourceKey=asrSourceKey(info),signature=JSON.stringify([sourceKey,'api-v1',providers.map(p=>[p.id,p.revision]),chunk,info.duration,...(vad==='off'?[]:[vad,asrVadVersion])]);
            let checkpoint=await asrCacheAccess('progress');check();if(checkpoint?.signature!==signature)checkpoint=null;
            const publish=(items,covered,complete=false)=>{
                check();asrGeneratedTrack={uid:'api-asr:'+primary.id,revision:signature+':'+items.length,asrSignature:signature,identity:key,generatedAsr:true,lan:'und',lan_doc:primary.displayName,source:'ASR API',cues:items.slice(),covered,complete};
                if(items.length)scheduleSubtitleDiscovery(0);
            };
            let cues=checkpoint?.complete?checkpoint.cues:null;if(cues)report('Cache hoàn thành: '+cues.length+' cue');else if(checkpoint)report('Tiếp tục checkpoint: '+(checkpoint.next||0)+' đoạn');
            if(!cues){
                if(!confirm('Gửi audio video tới '+providers.map(p=>p.displayName).join(' / ')+'? Có thể phát sinh phí API.')){report('Đã hủy xác nhận upload');return;}report('Đã xác nhận upload');
                const cached=await asrCacheAccess('audio');check();let blob=cached?.key===sourceKey?cached.blob:null;
                if(blob)report('Dùng audio cache '+(blob.size/1048576).toFixed(1)+' MiB');
                if(!blob){report('Đang tìm audio nguồn…');const source=await asrResolveAudio(info,signal);check();blob=await asrDownloadAudio(source,signal,(n,total)=>report('Tải audio '+(n/1048576).toFixed(1)+' MiB'),report);check();report('Tải audio xong '+(blob.size/1048576).toFixed(1)+' MiB');await asrCacheAccess('audio',{key:sourceKey,blob});}
                check();report('Đang giải mã PCM 16 kHz…');const pcm=await asrDecodeAudio(blob,signal);check();report('PCM sẵn sàng: '+(pcm.length/16000).toFixed(1)+' giây');
                if(checkpoint?.samples!==pcm.length)checkpoint=null;
                let plan=checkpoint?.plan;
                if(!Array.isArray(plan)||!plan.length||plan[0].from!==0||plan.at(-1).to!==pcm.length||plan.some((x,i)=>!Number.isInteger(x.from)||!Number.isInteger(x.to)||x.to<=x.from||x.from!==(i?plan[i-1].to:0))){
                    if(vad!=='off')checkpoint=null;
                    report('Lập kế hoạch đoạn · VAD '+vad);plan=await asrVadPlan(pcm,chunk,vad,signal,report);check();
                }
                report('Kế hoạch: '+plan.length+' đoạn · bắt đầu từ '+(checkpoint?.next||0));
                if(checkpoint?.next>0&&checkpoint.cues?.length)publish(checkpoint.cues,plan[checkpoint.next-1].to/16000);
                const save=async data=>{check();await asrCacheAccess('progress',{signature,samples:pcm.length,plan,...data});check();publish(data.cues,plan[data.next-1].to/16000);report('Buffer ASR: '+Math.round(plan[data.next-1].to/16000)+'/'+Math.round(info.duration)+'s · '+data.cues.length+' cue');};
                cues=await asrTranscribe(pcm,chunk,providers,checkpoint,signal,report,save,plan);check();
                await asrCacheAccess('progress',{signature,samples:pcm.length,cues,complete:true});
            }
            check();if(!cues.length)throw Error('Không có lời nói có timestamp hợp lệ');
            publish(cues,info.duration,true);
            report('Hoàn thành '+cues.length+' cue · chuyển tới bộ nạp phụ đề');scheduleSubtitleDiscovery(0);
        }catch(e){if(asrJob===job&&videoKey()===key)asrReport(signal.aborted?'Đã dừng ASR; giữ checkpoint':'Lỗi ASR: '+serviceRedact(String(e.message||e),serviceProviderFor($('wvAsrPrimary').value)||{}));}
        finally{if(asrJob===job){asrJob=null;button.disabled=false;cancel.disabled=true;}}
    }
