    let asrJob=null,asrGeneratedTrack=null,asrLastStatus='Chưa bắt đầu';
    function asrBufferSnapshot(){
        const track=asrTrackFor(videoKey()),duration=Number(mediaInfo?.duration)||0,position=video?.currentTime||0;
        const plan=asrJob?.plan||track?.plan||[],parts=asrJob?.parts||new Map((track?.done||[]).map(i=>[i,true]));
        const coverage=asrCoverage(plan,parts,position),failures=[...(asrJob?.failed?.values()||[])],blocked=failures.filter(x=>x.blocked).length;
        return {...coverage,duration,cues:track?.cues.length||0,complete:!!track?.complete,running:!!asrJob,pending:asrJob?.pending?.size||0,target:asrAheadSeconds(),plan,done:[...parts.keys()],inflight:[...(asrJob?.pending?.keys()||[])],failed:failures.length,blocked,state:blocked?'error':asrJob?.pending?.size?'busy':asrJob?'ready':'idle'};
    }
    function asrTrackFor(key){return asrGeneratedTrack?.identity===key?asrGeneratedTrack:null;}
    function cancelAsr(clear=false){
        asrJob?.controller.abort();
        if(clear){
            asrGeneratedTrack=null;asrLastStatus='Chưa bắt đầu';
            if(typeof $==='function')for(const id of ['wvAsrStatus','wvAsrBufferStatus']){const out=$(id);if(out)out.textContent=asrLastStatus;}
        }
    }
    function asrReport(text){
        text=String(text).replace(/https?:\/\/[^\s]+/gi,'[URL]').replace(/(Bearer\s+)[\w.+/~=-]+/gi,'$1[redacted]').slice(0,500);
        const changed=text!==asrLastStatus;asrLastStatus=text;
        for(const id of ['wvAsrStatus','wvAsrBufferStatus']){const out=$?.(id);if(out)out.textContent=text;}
        if(changed&&typeof traceEvent==='function')traceEvent({kind:'asr',level:/^Lỗi| lỗi |thất bại|Chưa xác định/.test(text)?'error':'info',message:text,provider:asrJob?.provider});
    }
    function asrChunkSeconds(){try{return Math.max(5,Math.min(120,Number(localStorage.getItem('wv-asr-chunk'))||30));}catch{return 30;}}
    function asrAheadSeconds(){try{return Math.max(30,Math.min(600,Number(localStorage.getItem('wv-asr-ahead'))||180));}catch{return 180;}}
    function asrParallel(){try{return Math.max(1,Math.min(8,Math.round(Number(localStorage.getItem('wv-asr-parallel'))||4)));}catch{return 4;}}
    function asrVadMode(){try{const mode=localStorage.getItem('wv-asr-vad');return ['off','rms','silero'].includes(mode)?mode:'off';}catch{return 'off';}}
    function refreshAsrOptions(change){
        const models=serviceProviders('asr').filter(p=>p.requests?.asr),select=$('wvAsrPrimary');if(!select)return;
        let value=select.value;if(!select.options.length)try{value=localStorage.getItem('wv-asr-primary')||'';}catch{}
        select.replaceChildren(new Option('Chưa chọn',''),...models.map(p=>new Option(p.displayName,p.id)));select.value=models.some(p=>p.id===value)?value:'';
        if(change&&(value!==select.value||change.changed.has(value))&&subtitleSourceMode==='asr')applySubtitleSource('asr');
    }
    function retryAsr(){
        const p=serviceProviderFor($('wvAsrPrimary')?.value);
        if(p&&typeof resetServiceHealth==='function'){resetServiceHealth(p.id);resetServiceHealth((p.modelId||p.id)+'::status');}
        if(typeof serviceProblemClear==='function')serviceProblemClear('asr',p);
        if(asrJob?.retry){asrJob.retry();return;}
        return startAsr({retry:true});
    }
    async function startAsr(options={}){
        if(asrJob){asrReport('ASR đang chạy');return;}if(subtitleSourceMode!=='asr'){asrReport('Chưa áp dụng nguồn ASR API');return;}
        const key=videoKey(),controller=new AbortController(),signal=controller.signal,job={key,controller};asrJob=job;
        const valid=()=>asrJob===job&&!signal.aborted&&videoKey()===key&&subtitleSourceMode==='asr';
        const check=()=>{asrCheck(signal);if(!valid())throw Object.assign(Error('Video hoặc nguồn đã đổi'),{name:'AbortError'});};
        const report=text=>{if(valid())asrReport(text);};
        const button=$('wvAsrStart'),cancel=$('wvAsrCancel');if(button)button.disabled=true;if(cancel)cancel.disabled=false;
        let firstCue,prepare,sourceTrace;let write=Promise.resolve();asrReport('Bắt đầu phiên ASR');
        try{
            const primary=serviceProviderFor($('wvAsrPrimary')?.value);job.provider=primary;
            if(primary?.kind!=='asr'||!primary.requests?.asr)throw Object.assign(Error('Chọn model ASR'),{retryable:false});
            const chunk=asrChunkSeconds(),vad=asrVadMode();
            report('Model '+primary.displayName+' · model '+primary.model+' · VAD '+vad+' · tối đa '+chunk+' giây/đoạn');
            report('Đang xác định video…');const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);check();
            if(mediaInfo?.key!==key)mediaInfo={...info,key};
            report('Video '+Math.round(info.duration)+' giây');
            if(!Number.isFinite(info.duration)||info.duration<=0)throw Object.assign(Error('Thời lượng video không hợp lệ'),{retryable:false});
            // Retain the existing single-model signature: old exact plans stay resumable.
            // A legacy checkpoint with multiple models has unknown provenance and is not reused.
            const sourceKey=asrSourceKey(info);let signature=JSON.stringify([sourceKey,'api-v1',[[primary.id,primary.revision]],chunk,info.duration,...(vad==='off'?[]:[vad,asrVadVersion])]);
            let checkpoint=await asrCacheAccess('progress');check();
            if(checkpoint?.signature!==signature){
                // A changed chunk preference must not orphan accepted or uncertain submissions.
                let prior;
                try{prior=JSON.parse(checkpoint?.signature||'null');}catch{}
                const next=JSON.parse(signature);
                if(Array.isArray(prior)&&prior[0]===sourceKey&&prior[1]===next[1]&&JSON.stringify(prior[2])===JSON.stringify(next[2])&&prior[4]===info.duration&&checkpoint.jobs?.some(x=>x.jobId||x.submittedAt||x.ambiguous)){
                    signature=checkpoint.signature;
                    report('Giữ kế hoạch cũ để tiếp tục job đã gửi');
                }else checkpoint=null;
            }
            const validPlan=(plan,samples)=>Array.isArray(plan)&&plan.length&&plan[0].from===0&&plan.at(-1).to===samples&&plan.every((x,i)=>Number.isInteger(x.from)&&Number.isInteger(x.to)&&x.to>x.from&&x.from===(i?plan[i-1].to:0));
            if(typeof traceBegin==='function'){
                firstCue=traceBegin({kind:'asr',provider:primary,scope:'job',metric:checkpoint?.parts?.some(x=>x.cues?.length)||checkpoint?.cues?.length?'cachedCue':'firstCue',name:'Tới phụ đề đầu tiên',phase:'local'});
                prepare=traceBegin({kind:'local',name:'Chuẩn bị audio ASR',phase:'local'});
            }
            let plan=checkpoint?.plan,pcm=null,reader=null,dash=!!checkpoint?.dash;
            if(checkpoint&&!validPlan(plan,checkpoint.samples)&&checkpoint.jobs?.length)
                throw Object.assign(Error('Checkpoint hỏng. Dừng để tránh gửi trùng job ASR.'),{retryable:false});
            if(!checkpoint?.complete||!validPlan(plan,checkpoint.samples)){
                let source;
                if(!checkpoint&&info.bvid&&info.cid){
                    source=await asrResolveAudio(info,signal,prepare);check();
                    if(source.indexEnd){
                        reader=await asrDashOpen(source,info.duration,signal,prepare);check();
                        dash=true;
                        plan=asrPlanChunks(reader.samples,vad==='off'?chunk:chunk*.8,null,Math.min(6,chunk),video?.currentTime||0);
                    }
                }
                if(dash){
                    report('ASR theo timeline DASH · '+plan.length+' đoạn · tải theo vị trí phát');
                }else{
                    if(info.duration>ASR_MAX_SECONDS)throw Object.assign(Error('Nguồn thiếu chỉ mục DASH tương thích. Giải mã toàn tệp chỉ hỗ trợ tối đa 10 phút.'),{retryable:false});
                    const cached=await asrCacheAccess('audio');check();let blob=cached?.key===sourceKey?cached.blob:null;
                    if(blob)report('Dùng audio cache '+(blob.size/1048576).toFixed(1)+' MiB');
                    if(!blob){
                        if(typeof traceBegin==='function')sourceTrace=traceBegin({parentId:prepare,kind:'media',name:'Tìm và tải audio nguồn',phase:'request'});
                        report('Đang tìm audio nguồn…');source??=await asrResolveAudio(info,signal,sourceTrace);check();blob=await asrDownloadAudio(source,signal,n=>report('Tải audio '+(n/1048576).toFixed(1)+' MiB'),report,sourceTrace);check();
                        if(sourceTrace){traceEnd(sourceTrace,'success',{bytes:blob.size});sourceTrace=null;}
                        await asrCacheAccess('audio',{key:sourceKey,blob});check();
                    }
                    const decodeTrace=typeof traceBegin==='function'?traceBegin({parentId:prepare,kind:'local',name:'Giải mã PCM 16 kHz',phase:'local'}):null;
                    report('Đang giải mã PCM 16 kHz…');
                    try{pcm=await asrDecodeAudio(blob,signal);check();if(typeof traceEnd==='function')traceEnd(decodeTrace,'success');}
                    catch(error){if(typeof traceEnd==='function')traceEnd(decodeTrace,error.name==='AbortError'?'abort':'error',{error:error.message});throw error;}
                    report('PCM sẵn sàng: '+(pcm.length/16000).toFixed(1)+' giây');
                    if(checkpoint?.jobs?.length&&(!validPlan(plan,pcm.length)||checkpoint.samples!==pcm.length))
                        throw Object.assign(Error('Audio hoặc ranh giới đoạn đã thay đổi. Dừng để tránh gửi trùng job ASR.'),{retryable:false});
                    if(checkpoint?.samples!==pcm.length)checkpoint=null;
                    plan=checkpoint?.plan;
                    if(!validPlan(plan,pcm.length)){
                        checkpoint=null;const vadTrace=typeof traceBegin==='function'?traceBegin({parentId:prepare,kind:'local',name:vad==='off'?'Chia đoạn ASR':'VAD '+vad,phase:'local'}):null;
                        try{plan=await asrVadPlan(pcm,chunk,vad,signal,report,Math.min(6,chunk),video?.currentTime||0);check();if(typeof traceEnd==='function')traceEnd(vadTrace,'success');}
                        catch(error){if(typeof traceEnd==='function')traceEnd(vadTrace,error.name==='AbortError'?'abort':'error',{error:error.message});throw error;}
                    }
                }
            }
            if(prepare){traceEnd(prepare,'success');prepare=null;tracePhase(firstCue,'execute');}
            const parts=asrRestoreParts(plan,checkpoint),pending=new Map(),failed=new Map(),remote=asrRestoreJobs(plan,checkpoint,parts);
            for(const item of checkpoint?.failures||[]){if(Number.isInteger(item.index)&&plan[item.index]&&!parts.has(item.index))failed.set(item.index,{count:Math.max(0,Number(item.count)||0),until:item.blocked?Infinity:Number(item.until)||0,blocked:!!item.blocked,error:Object.assign(Error(String(item.message||'ASR lỗi')), {code:item.code,retryable:!item.blocked})});}
            Object.assign(job,{plan,parts,pending,failed,remote});
            let revision=0,idle='',adaptiveLimit=1,successes=0,firstSuccess=parts.size>0;
            if(firstSuccess)adaptiveLimit=Math.min(2,asrParallel());
            const publish=()=>{
                check();const items=asrPartCues(parts);
                asrGeneratedTrack={uid:'api-asr:'+primary.id,revision:signature+':live:'+Array.from(parts.keys()).sort((a,b)=>a-b).join(',')+':'+(++revision),asrSignature:signature,identity:key,generatedAsr:true,lan:'und',lan_doc:primary.displayName,source:'ASR API',cues:items,plan,done:[...parts.keys()],complete:parts.size===plan.length};
                if(items.length){
                    if(firstCue){traceEnd(firstCue,'success');firstCue=null;}
                    scheduleSubtitleDiscovery(0);
                }
                const coverage=asrCoverage(plan,parts,video?.currentTime||0);report('Buffer ASR: trước '+Math.floor(coverage.ahead)+'s · tổng '+Math.floor(coverage.covered)+'s · '+items.length+' cue');
            };
            const save=()=>{
                const jobs=[...remote].filter(([index])=>!parts.has(index)).map(([index,state])=>({index,jobId:state.jobId||'',acceptedAt:state.acceptedAt||0,submittedAt:state.submittedAt||0,deadlineAt:state.deadlineAt||0,ambiguous:!!state.ambiguous,terminal:!!state.terminal,terminalMessage:state.terminalMessage||'',expired:!!state.expired}));
                const failures=[...failed].map(([index,state])=>({index,count:state.count,until:Number.isFinite(state.until)?state.until:0,blocked:state.blocked,code:state.error?.code,message:serviceRedact(state.error?.message||'',primary)}));
                const snapshot={signature,dash,samples:plan.at(-1).to,plan:plan.map(x=>({...x})),parts:[...parts].map(([index,cues])=>({index,cues})),jobs,failures,complete:parts.size===plan.length};
                write=write.then(async()=>{
                    const saved=await asrCacheAccess('progress',snapshot);
                    if(!saved&&!job.storageWarning){job.storageWarning=true;report('Không lưu được checkpoint trên đĩa. Giữ tab mở để tiếp tục ASR.');}
                });return write;
            };
            // Serialize local range/decode work while remote jobs run concurrently.
            let loading=null;
            const planVad=JSON.parse(signature)[5]||'off';
            async function runPart(index,state){
                if(!dash||state.jobId||state.ambiguous||state.terminal)
                    return asrProcessPart(pcm,plan,index,primary,signal,report,state);
                const local=new AbortController(),abort=()=>local.abort();
                signal.addEventListener('abort',abort,{once:true});loading={index,abort};
                let windowPcm;
                try{
                    if(!reader){
                        const source=await asrResolveAudio(info,local.signal);
                        if(!source.indexEnd)throw Error('Thiếu chỉ mục DASH để tiếp tục');
                        reader=await asrDashOpen(source,info.duration,local.signal);
                    }
                    if(reader.samples!==plan.at(-1).to)throw Error('Timeline DASH đã thay đổi');
                    const part=plan[index],next=plan[index+1];
                    windowPcm=await asrDashWindow(reader,part.from,part.to,local.signal,report);
                    asrCheck(local.signal);check();
                    if(planVad!=='off'&&!part.fixed&&next&&!next.fixed&&!parts.has(index+1)&&!remote.has(index+1)){
                        const trace=typeof traceBegin==='function'?traceBegin({kind:'local',phase:'vad',name:'VAD '+planVad}):null;
                        try{
                            const scores=planVad==='rms'?asrRmsScores(windowPcm):await asrSileroScores(windowPcm,local.signal,report);
                            asrCheck(local.signal);check();
                            const cut=asrQuietCut(scores,0,windowPcm.length);
                            if(cut<windowPcm.length){
                                next.from=part.to=part.from+cut;
                                windowPcm=windowPcm.subarray(0,cut);
                            }
                            if(trace)traceEnd(trace,'success');
                        }catch(error){if(trace)traceEnd(trace,local.signal.aborted?'abort':'error',{error:error.message});throw error;}
                    }
                    asrCheck(local.signal);check();
                    part.fixed=true;
                    if(!asrWindowIndices(plan,video?.currentTime||0,asrAheadSeconds()).includes(index))throw Object.assign(Error('Đã tua'),{name:'AbortError'});
                }catch(error){
                    if(error.status===403||error.status===410)reader=null;
                    if(local.signal.aborted)asrCheck(local.signal);
                    throw error;
                }finally{loading=null;signal.removeEventListener('abort',abort);}
                const task=asrProcessPart({windowPcm},plan,index,primary,signal,report,state);
                asrDispatch(job);
                return task;
            }
            job.retry=()=>{
                for(const [index,state] of remote){if(pending.has(index))continue;if(state.ambiguous||state.terminal)remote.delete(index);else{state.expired=false;state.deadlineAt=0;}}
                for(const index of failed.keys())if(!pending.has(index))failed.delete(index);
                idle='';report('Thử lại ASR · giữ đoạn hoàn thành và job đã nhận');void save();asrDispatch(job);
            };
            if(options?.retry===true)job.retry();
            else for(const [index,failure] of failed)if(failure.blocked&&typeof serviceProblem==='function'){
                const route=remote.get(index)?.jobId?{...primary,id:(primary.modelId||primary.id)+'::status',modelId:primary.modelId||primary.id}:primary;
                serviceProblem('asr',route,failure.error);
            }
            publish();report('ASR Live · '+asrAheadSeconds()+'s trước playhead · tối đa '+Math.min(asrParallel(),primary.limits?.concurrency||2)+' job · ưu tiên đoạn đầu ngắn');
            if(parts.size===plan.length){report('ASR cache hoàn thành');if(typeof serviceProblemClear==='function')serviceProblemClear('asr',primary);return;}
            await new Promise((resolve,reject)=>{
                const onAbort=()=>finish(Object.assign(Error('ASR đã hủy'),{name:'AbortError'}));
                let settled=false;
                function finish(error){if(settled)return;settled=true;job.pump=null;job.retry=null;signal.removeEventListener('abort',onAbort);error?reject(error):resolve();}
                signal.addEventListener('abort',onAbort,{once:true});
                job.pump=()=>{
                    if(settled)return;if(!valid()){onAbort();return;}
                    if(parts.size===plan.length&&!pending.size){finish();return;}
                    const wanted=asrWindowIndices(plan,video?.currentTime||0,asrAheadSeconds()),limit=Math.min(asrParallel(),adaptiveLimit,Math.max(1,primary.limits?.concurrency||2)),needsAction=[...failed.values()].some(f=>f.blocked);
                    if(loading&&!wanted.includes(loading.index))loading.abort();
                    let waiting='';
                    const firstGap=wanted.find(i=>!parts.has(i)),headWaiting=(failed.get(firstGap)?.until||0)>Date.now();
                    // Accepted jobs keep their handles across seek/retry; only missing parts POST.
                    for(const index of wanted){
                        if(pending.size>=limit)break;
                        if(parts.has(index)||pending.has(index))continue;
                        const failure=failed.get(index);if(failure?.blocked){waiting='ASR cần xử lý lỗi · nhấn Thử lại hoặc Đổi model';continue;}
                        if((failure?.until||0)>Date.now()){waiting='ASR chờ thử lại';continue;}
                        const state=remote.get(index)||{};
                        if(loading&&!state.jobId)continue;
                        if(headWaiting&&!state.jobId&&!needsAction)continue;
                        if(needsAction&&!state.jobId){waiting='ASR cần xử lý lỗi · nhấn Thử lại hoặc Đổi model';continue;}
                        const route=state.jobId?{...primary,id:(primary.modelId||primary.id)+'::status',modelId:primary.modelId||primary.id}:primary,health=serviceHealthStatus(route);
                        if(!health.available){waiting='ASR chờ dịch vụ · '+health.label;if(typeof serviceProblem==='function')serviceProblem('asr',route,serviceUnavailableError(route));continue;}
                        idle='';state.onChange=save;remote.set(index,state);
                        const task=runPart(index,state).then(async cues=>{
                            check();parts.set(index,cues);failed.delete(index);remote.delete(index);
                            if(!firstSuccess){firstSuccess=true;adaptiveLimit=Math.min(2,asrParallel());}
                            else if(++successes>=3){successes=0;adaptiveLimit=Math.min(asrParallel(),adaptiveLimit+1);}
                            if(!failed.size&&typeof serviceProblemClear==='function'){serviceProblemClear('asr',primary);serviceProblemClear('asr',(primary.modelId||primary.id)+'::status');}publish();await save();
                        }).catch(async error=>{
                            if(!valid())return;
                            const errorRoute=state.jobId?{...primary,id:(primary.modelId||primary.id)+'::status',modelId:primary.modelId||primary.id}:primary;
                            const kind=typeof serviceErrorKind==='function'?serviceErrorKind(error,errorRoute):error.name==='AbortError'?'abort':error.code==='SERVICE_COOLDOWN'?'cooldown':error.retryable===false?'permanent':'transient';
                            if(kind==='abort')return;
                            const failure=asrFailureState(failed.get(index),error,kind);if(failure)failed.set(index,failure);
                            if(typeof serviceProblem==='function')serviceProblem('asr',errorRoute,failure?.blocked&&kind==='transient'?Object.assign(Error(error.message+' · Đã thử 3 lần'),error,{code:'RETRY_EXHAUSTED',retryable:false}):error);
                            if(kind==='cooldown')report('Đoạn '+(index+1)+' chờ dịch vụ; giữ số lần thử');
                            else{if(kind==='transient'){successes=0;adaptiveLimit=Math.max(1,Math.floor(adaptiveLimit/2));}report('Đoạn '+(index+1)+' lỗi '+failure.count+'/3: '+serviceRedact(error.message||String(error),primary)+(failure.blocked?' · Nhấn Thử lại hoặc Đổi model':''));}
                            await save();
                        }).finally(()=>{pending.delete(index);delete state.onChange;if(valid())asrDispatch(job);});
                        pending.set(index,task);
                    }
                    if(!pending.size){const text=wanted.every(i=>parts.has(i))?'ASR đủ cửa sổ · chờ playhead':waiting||'ASR chờ thử lại';if(text!==idle){idle=text;report(text);}}
                };
                asrDispatch(job);
            });
            await write;check();report('ASR hoàn thành toàn bộ video');
        }catch(error){
            if(asrJob===job&&videoKey()===key&&subtitleSourceMode==='asr'&&$('wvAsrPrimary')?.value===job.provider?.id){
                if(signal.aborted||error.name==='AbortError')asrReport('Đã dừng ASR; giữ checkpoint');
                else{asrReport('Lỗi ASR: '+serviceRedact(String(error.message||error),job.provider||{}));if(typeof serviceProblem==='function')serviceProblem('asr',job.provider,error);}
            }
        }finally{
            // An aborted submit may still be persisting the server's ID or an unknown outcome.
            if(job.pending?.size)await Promise.allSettled([...job.pending.values()]);
            await write;
            for(const id of [sourceTrace,prepare,firstCue])if(id)traceEnd(id,signal.aborted?'abort':job.plan&&job.parts.size===job.plan.length?'deferred':'error');
            if(asrJob===job){asrJob=null;if(button)button.disabled=false;if(cancel)cancel.disabled=true;}}
    }
