    let asrJob=null,asrGeneratedTrack=null;
    const asrLogEntries=[];let asrLastStatus='Chưa bắt đầu';
    function asrBufferSnapshot(){
        const track=asrTrackFor(videoKey()),duration=Number(mediaInfo?.duration)||0,position=video?.currentTime||0;
        const plan=asrJob?.plan||track?.plan||[],parts=asrJob?.parts||new Map((track?.done||[]).map(i=>[i,true]));
        const coverage=asrCoverage(plan,parts,position);
        return {...coverage,duration,cues:track?.cues.length||0,complete:!!track?.complete,running:!!asrJob,pending:asrJob?.pending?.size||0,target:asrAheadSeconds(),plan,done:[...parts.keys()],inflight:[...(asrJob?.pending?.keys()||[])]};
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
    function asrAheadSeconds(){try{return Math.max(60,Math.min(600,Number(localStorage.getItem('wv-asr-ahead'))||180));}catch{return 180;}}
    function asrParallel(){try{return Math.max(1,Math.min(8,Math.round(Number(localStorage.getItem('wv-asr-parallel'))||4)));}catch{return 4;}}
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
            report('Model '+primary.displayName+' · model '+primary.model+' · VAD '+vad+' · '+chunk+' giây/đoạn');
            report('Đang xác định video…');const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);check();
            if(mediaInfo?.key!==key)mediaInfo={...info,key};
            report('Video '+Math.round(info.duration)+' giây');
            if(!Number.isFinite(info.duration)||info.duration<=0||info.duration>ASR_MAX_SECONDS)throw Error('ASR thử nghiệm: tối đa 10 phút');
            const sourceKey=asrSourceKey(info),signature=JSON.stringify([sourceKey,'api-v1',providers.map(p=>[p.id,p.revision]),chunk,info.duration,...(vad==='off'?[]:[vad,asrVadVersion])]);
            let checkpoint=await asrCacheAccess('progress');check();if(checkpoint?.signature!==signature)checkpoint=null;
            const validPlan=(plan,samples)=>Array.isArray(plan)&&plan.length&&plan[0].from===0&&plan.at(-1).to===samples&&plan.every((x,i)=>Number.isInteger(x.from)&&Number.isInteger(x.to)&&x.to>x.from&&x.from===(i?plan[i-1].to:0));
            if(!checkpoint?.complete&&!confirm('Gửi audio trong cửa sổ ASR tới '+providers.map(p=>p.displayName).join(' / ')+'? Có thể phát sinh phí API.')){report('Đã hủy xác nhận upload');return;}
            let plan=checkpoint?.plan,pcm=null;
            if(!checkpoint?.complete||!validPlan(plan,checkpoint.samples)){
                const cached=await asrCacheAccess('audio');check();let blob=cached?.key===sourceKey?cached.blob:null;
                if(blob)report('Dùng audio cache '+(blob.size/1048576).toFixed(1)+' MiB');
                if(!blob){report('Đang tìm audio nguồn…');const source=await asrResolveAudio(info,signal);check();blob=await asrDownloadAudio(source,signal,(n)=>report('Tải audio '+(n/1048576).toFixed(1)+' MiB'),report);check();await asrCacheAccess('audio',{key:sourceKey,blob});}
                report('Đang giải mã PCM 16 kHz…');pcm=await asrDecodeAudio(blob,signal);check();report('PCM sẵn sàng: '+(pcm.length/16000).toFixed(1)+' giây');
                if(checkpoint?.samples!==pcm.length)checkpoint=null;
                plan=checkpoint?.plan;
                if(!validPlan(plan,pcm.length)){if(vad!=='off'&&!checkpoint?.complete)checkpoint=null;plan=await asrVadPlan(pcm,chunk,vad,signal,report);check();}
            }
            const parts=asrRestoreParts(plan,checkpoint),pending=new Map(),failed=new Map();
            Object.assign(job,{plan,parts,pending});
            let revision=0,write=Promise.resolve(),idle=false,adaptiveLimit=asrParallel(),successes=0;
            const publish=()=>{
                check();const items=asrPartCues(parts);
                asrGeneratedTrack={uid:'api-asr:'+primary.id,revision:signature+':live:'+Array.from(parts.keys()).sort((a,b)=>a-b).join(',')+':'+(++revision),asrSignature:signature,identity:key,generatedAsr:true,lan:'und',lan_doc:primary.displayName,source:'ASR API',cues:items,plan,done:[...parts.keys()],complete:parts.size===plan.length};
                if(items.length)scheduleSubtitleDiscovery(0);
                const coverage=asrCoverage(plan,parts,video?.currentTime||0);report('Buffer ASR: trước '+Math.floor(coverage.ahead)+'s · tổng '+Math.floor(coverage.covered)+'s · '+items.length+' cue');
            };
            const save=()=>{const snapshot={signature,samples:plan.at(-1).to,plan,parts:[...parts].map(([index,cues])=>({index,cues})),complete:parts.size===plan.length};write=write.then(()=>asrCacheAccess('progress',snapshot));return write;};
            publish();report('ASR Live · '+asrAheadSeconds()+'s trước playhead · tối đa '+Math.min(asrParallel(),primary.limits?.concurrency||2)+' job');
            if(parts.size===plan.length){report('ASR cache hoàn thành');return;}
            await new Promise((resolve,reject)=>{
                const onAbort=()=>finish(Object.assign(Error('ASR đã hủy'),{name:'AbortError'}));
                let settled=false;
                function finish(error){if(settled)return;settled=true;job.pump=null;signal.removeEventListener('abort',onAbort);error?reject(error):resolve();}
                signal.addEventListener('abort',onAbort,{once:true});
                job.pump=()=>{
                    if(settled)return;if(!valid()){onAbort();return;}
                    if(parts.size===plan.length&&!pending.size){finish();return;}
                    const wanted=asrWindowIndices(plan,video?.currentTime||0,asrAheadSeconds()),health=providers.map(serviceHealthStatus),available=health.some(h=>h.available),limit=Math.min(asrParallel(),adaptiveLimit,...providers.map(p=>Math.max(1,p.limits?.concurrency||2)));
                    if(!available){if(!idle){idle=true;report('ASR chờ dịch vụ · '+health.map(h=>h.label).join(' / '));}return;}
                    // Keep accepted remote jobs alive when seeking: cancelling HTTP does not cancel server compute.
                    for(const index of wanted){
                        if(pending.size>=limit)break;
                        if(parts.has(index)||pending.has(index)||(failed.get(index)?.until||0)>Date.now())continue;
                        if((failed.get(index)?.count||0)>=3)continue;
                        idle=false;
                        const task=asrProcessPart(pcm,plan,index,providers,signal,report).then(async cues=>{check();parts.set(index,cues);failed.delete(index);if(++successes>=3){successes=0;adaptiveLimit=Math.min(asrParallel(),adaptiveLimit+1);}publish();await save();}).catch(error=>{
                            if(!valid())return;
                            const previous=failed.get(index)?.count||0;
                            if(error.code==='SERVICE_COOLDOWN'){failed.set(index,{count:previous,until:Math.max(Date.now()+1000,error.retryAt??Date.now()+1000)});report('Đoạn '+(index+1)+' chờ dịch vụ; giữ retry '+previous+'/3');return;}
                            successes=0;adaptiveLimit=Math.max(1,Math.floor(adaptiveLimit/2));report('ASR giảm song song còn '+adaptiveLimit);
                            const count=previous+1;failed.set(index,{count,until:Date.now()+Math.min(60000,5000*count)});
                            report('Đoạn '+(index+1)+' lỗi '+count+'/3: '+serviceRedact(error.message||String(error),primary));
                        }).finally(()=>{pending.delete(index);if(valid())asrDispatch(job);});
                        pending.set(index,task);
                    }
                    if(!pending.size&&!idle){idle=true;report(wanted.every(i=>parts.has(i))?'ASR đủ cửa sổ · chờ playhead':'ASR chờ retry / đoạn lỗi 3 lần; nhấn Dừng và Bắt đầu để thử lại');}
                };
                asrDispatch(job);
            });
            await write;check();report('ASR hoàn thành toàn bộ video');
        }catch(e){if(asrJob===job&&videoKey()===key)asrReport(signal.aborted?'Đã dừng ASR; giữ checkpoint':'Lỗi ASR: '+serviceRedact(String(e.message||e),serviceProviderFor($('wvAsrPrimary').value)||{}));}
        finally{if(asrJob===job){asrJob=null;button.disabled=false;cancel.disabled=true;}}
    }
