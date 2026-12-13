    let decodeContext=null,firstAudioTrace=null,firstAudioReady=false;
    const audioCache=new Map(), audioJobs=new Map(), audioFailures=new Map();
    let audioEpoch=0,audioBytes=0,audioHits=0,audioErrors=0,audioUnderruns=0,audioLatency=0,audioDuration=0,audioGenerated=0,audioWait=0;
    let edgeCooldownUntil=0,edgeConsecutiveErrors=0,lastAudioError='',lastAudioProvider='';
    const edgeEnabled=()=>ttsIsAudio(ttsPrimary());
    function audioKey(c,text,p=ttsPrimary()){return JSON.stringify([mediaInfo?.key,typeof selectedTrackId==='string'?selectedTrackId:null,typeof sourceLanguage==='function'?sourceLanguage():null,c.text,voiceLanguage(),c.start,c.end,p?.id,p?.model,p?.revision,p?.type==='edge'?ttsVoiceId(p):p?.voice,p?.prompts?.tts||'',text]);}
    function cancelAudioJobs(){
        if(firstAudioTrace)traceEnd(firstAudioTrace,'abort');
        firstAudioTrace=null;firstAudioReady=false;audioEpoch++;lastAudioError='';for(const j of audioJobs.values())j.abort();audioJobs.clear();audioWait=0;}
    function cachedAudioForCue(c,text){
        const p=ttsPrimary();if(!text||!ttsIsAudio(p))return null;
        const key=audioKey(c,text,p),audio=audioCache.get(key);return audio?{key,audio}:null;
    }
    function retryAudio(){
        const p=ttsPrimary();if(p&&typeof resetServiceHealth==='function')resetServiceHealth(p);
        if(typeof serviceProblemClear==='function')serviceProblemClear('tts',p);
        for(const [key,failure] of audioFailures)if(!failure.providerId||failure.providerId===p?.id)audioFailures.delete(key);edgeCooldownUntil=edgeConsecutiveErrors=0;lastAudioError='';nextAudio=0;
        // A manual retry may revisit a failed cue while its own time window is still open.
        const index=sentences.findIndex((c,i)=>c.audioFailed&&syncCueWindow(c,i).deadline>(video?.currentTime||0));
        if(!active&&index>=0)cursor=Math.min(cursor,index);
        for(const c of sentences)c.audioFailed=false;
        wake();
    }
    function recordAudioFailure(c,text,p,error){
        const kind=typeof serviceErrorKind==='function'?serviceErrorKind(error,p):error?.name==='AbortError'?'abort':error?.code==='SERVICE_COOLDOWN'?'cooldown':error?.retryable===false?'permanent':'transient';
        if(kind==='abort')return;
        const k=audioKey(c,text,p),prior=audioFailures.get(k),count=(prior?.count||0)+(error.code==='SERVICE_COOLDOWN'?0:1);
        const health=p&&typeof serviceHealthStatus==='function'?serviceHealthStatus(p):null;
        const until=kind==='permanent'||kind==='cooldown'&&error.blocked||count>=3?Infinity:Math.max(Date.now()+1000,Number(error.retryAt)||0,Number.isFinite(error.retryAfterMs)?Date.now()+error.retryAfterMs:0,health&&!health.available?health.retryAt:0,kind==='cooldown'?0:Date.now()+2000*2**Math.max(0,count-1));
        audioFailures.set(k,{count,until,providerId:p?.id,revision:p?.revision||''});while(audioFailures.size>1000)audioFailures.delete(audioFailures.keys().next().value);
        if(kind!=='cooldown'){
            c.audioFailed=true;lastAudioError=serviceRedact(error.message||String(error),p||{});if(p?.type!=='speech')audioErrors++;
            if(p?.type==='edge'&&kind==='transient'&&++edgeConsecutiveErrors>=2)edgeCooldownUntil=Date.now()+Math.min(300000,30000*2**Math.min(4,edgeConsecutiveErrors-2));
            if(typeof serviceProblem==='function')serviceProblem('tts',p,count>=3?Object.assign(Error(lastAudioError+' · Đã thử 3 lần'),error,{exhausted:true,retryable:false,code:'RETRY_EXHAUSTED'}):error);
            else if(typeof traceEvent==='function')traceEvent({kind:'tts',level:'error',message:lastAudioError,provider:p});
        }
    }
    function audioRouteUnavailable(p,key){
        if(audioJobs.has(key))return false;
        if((audioFailures.get(key)?.until||0)>Date.now())return true;
        if(p?.type==='edge'&&Date.now()<edgeCooldownUntil)return true;
        const health=p&&typeof serviceHealthStatus==='function'?serviceHealthStatus(p):null;
        return !!health&&!health.available&&!health.probing;
    }
    function requestAudio(c,text,p=ttsPrimary()){if(!ttsIsAudio(p))return;const k=audioKey(c,text,p),selectedProvider=p.type==='edge'?null:p;
        const health=typeof serviceHealthStatus==='function'?serviceHealthStatus(p):null;
        if((health&&!health.available||p.type==='edge'&&Date.now()<edgeCooldownUntil)||audioCache.has(k)||audioJobs.has(k)||audioJobs.size>=bufferConfig.audioParallel||(audioFailures.get(k)?.until||0)>Date.now())return;
        const modelLimit=Math.max(1,Number(p.limits?.concurrency)||bufferConfig.audioParallel);if([...audioJobs.values()].filter(job=>job.providerId===p.id).length>=modelLimit)return;
        if(!firstAudioReady&&!firstAudioTrace&&typeof traceBegin==='function')firstAudioTrace=traceBegin({kind:'tts',scope:'job',metric:'firstAudio',provider:p,name:'Tới audio TTS đầu tiên',phase:'execute'});
        const epoch=audioEpoch,ctrl=new AbortController(),start=performance.now();ctrl.providerId=p.id;audioJobs.set(k,ctrl);
        let timer,timedOut=false,onAbort;const deadlineMs=selectedProvider?Math.max(1000,Math.min(300000,Number(selectedProvider.limits?.timeoutMs)||60000))+65000:20000;const deadline=new Promise((_,reject)=>{
            onAbort=()=>{const error=Error('Audio request cancelled');error.name='AbortError';reject(error);};
            ctrl.signal.addEventListener('abort',onAbort,{once:true});
            timer=setTimeout(()=>{timedOut=true;reject(Object.assign(Error('TTS hard timeout'),{code:'TIMEOUT'}));ctrl.abort();},deadlineMs);
        });
        (async()=>{try{const result=await Promise.race([deadline,ttsProviderAudio(p,text,ctrl.signal)]);
            if(ctrl.signal.aborted||epoch!==audioEpoch)return;
            const blob=result instanceof Blob?result:new Blob([result.audio],{type:'audio/mpeg'});if(!blob.size)throw Object.assign(Error('Audio trả về rỗng'),{code:'RESPONSE_SCHEMA',retryable:false});
            const ac=decodeContext||(decodeContext=new AudioContext());const decoded=await Promise.race([deadline,blob.arrayBuffer().then(data=>{if(ctrl.signal.aborted){const error=Error('Audio request cancelled');error.name='AbortError';throw error;}return ac.decodeAudioData(data).catch(()=>{throw Object.assign(Error('Không giải mã được audio TTS'),{code:'RESPONSE_SCHEMA',retryable:false});});})]);const duration=decoded.duration;if(!Number.isFinite(duration)||duration<=0)throw Object.assign(Error('Thời lượng audio không hợp lệ'),{code:'RESPONSE_SCHEMA',retryable:false});
            if(epoch!==audioEpoch||ctrl.signal.aborted)return;
            if(blob.size>cacheLimit())throw Object.assign(Error('Audio vượt giới hạn RAM đã chọn'),{code:'CONFIG_ERROR',retryable:false});
            while((audioBytes+blob.size>cacheLimit()||audioCache.size>=1000)&&audioCache.size){const old=audioCache.keys().next().value;audioBytes-=audioCache.get(old).blob.size;audioCache.delete(old);}
            audioCache.set(k,{blob,duration,end:c.end,media:videoKey(),played:false,provider:p.name,modelName:p.displayName||p.modelName||p.name,voiceLabel:typeof ttsVoiceLabel==='function'?ttsVoiceLabel(p):p.voice||''});if(firstAudioTrace){traceEnd(firstAudioTrace,'success');firstAudioTrace=null;firstAudioReady=true;}
            audioBytes+=blob.size;audioGenerated++;audioLatency+=performance.now()-start;audioDuration+=duration;audioFailures.delete(k);c.audioFailed=false;if(!selectedProvider)edgeConsecutiveErrors=0;nextAudio=0;
            if(![...audioFailures.values()].some(f=>f.providerId===p.id&&f.revision===(p.revision||'')&&f.count>0)){lastAudioError='';if(typeof serviceProblemClear==='function')serviceProblemClear('tts',p);}
            if(typeof traceEvent==='function')traceEvent({kind:'tts',level:'info',message:'Audio sẵn sàng · '+duration.toFixed(2)+'s',provider:p});
        }catch(e){if(epoch===audioEpoch&&(!ctrl.signal.aborted||timedOut)&&(e?.name!=='AbortError'||timedOut)){
            recordAudioFailure(c,text,p,e);
        }}finally{clearTimeout(timer);ctrl.signal.removeEventListener('abort',onAbort);if(audioJobs.get(k)===ctrl){audioJobs.delete(k);
            if(!audioJobs.size&&firstAudioTrace){traceEnd(firstAudioTrace,'error');firstAudioTrace=null;}
            nextAudio=0;wake();}}})();
    }
    function audioPrefetch(t){if(!edgeEnabled()){if(typeof uiPageVisible!=='function'||uiPageVisible('buffer'))$('audioStats').textContent='Audio buffer đang tắt';return;}
        const relevant=cursor<sentences.length&&syncCueWindow(sentences[cursor]).deadline>t?cursor:cueStart(t-syncOffsetSeconds()),start=Math.min(cueStart(t-syncOffsetSeconds()),relevant),limit=sharedEnd(start);
        let first=null;
        for(let i=start;i<limit;i++){const c=sentences[i];if(syncCueWindow(c,i).deadline<=t)continue;const text=getSpeechText(c);const a=cachedAudioForCue(c,text)?.audio;if(!a){if(first===null)first=i-start;if(text)requestAudio(c,text,ttsPrimary());}}
        const continuous=first??(limit-start);
        if(typeof uiPageVisible!=='function'||uiPageVisible('buffer')){
            const p=currentTts(),health=p&&typeof serviceProviderStatus==='function'?serviceProviderStatus(p):Date.now()<edgeCooldownUntil?'Edge nghỉ '+Math.ceil((edgeCooldownUntil-Date.now())/1000)+'s':'';
            $('audioStats').textContent=`Audio buffer: ${continuous} / ${bufferCapacity(start)} cue | Pending: ${audioJobs.size} | RAM: ${(audioBytes/1048576).toFixed(2)} / ${bufferConfig.audioMB} MB | Dịch vụ: ${health||lastAudioProvider||p?.name||'Edge TTS'}${health&&lastAudioProvider&&p?.name&&lastAudioProvider!==p.name?' · Đã phát: '+lastAudioProvider:''}${syncRecovery?' | Chờ: '+syncRecovery.reason+' '+Math.round(audioWait)+' ms':''}${lastAudioError?' | Lỗi audio: '+lastAudioError:''}`;
        }
    }
