    let decodeContext=null;
    const audioCache=new Map(), audioJobs=new Map(), audioFailures=new Map();
    let audioEpoch=0,audioBytes=0,audioPlayer=null,audioUrl=null,audioHits=0,audioErrors=0,audioUnderruns=0,audioLatency=0,audioDuration=0,audioGenerated=0,audioWait=0;
    let edgeCooldownUntil=0,edgeConsecutiveErrors=0,lastAudioError='',lastAudioProvider='',audioHealthEpoch=-1;
    const edgeEnabled=()=>ttsIsAudio(ttsPrimary());
    function audioKey(c,text,p=ttsPrimary()){return JSON.stringify([mediaInfo?.key,voiceLanguage(),c.start,c.end,p?.id,p?.revision,p?.type==='edge'?ttsVoiceId(p):p?.voice,p?.prompts?.tts||'',text]);}
    function cancelAudioJobs(){audioEpoch++;lastAudioError='';for(const j of audioJobs.values())j.abort();audioJobs.clear();audioFailures.clear();audioWait=0;}
    function clearAudioPlayer(){if(audioPlayer){audioPlayer.onended=audioPlayer.onerror=audioPlayer.onplaying=null;audioPlayer.pause();audioPlayer.removeAttribute('src');audioPlayer.load();audioPlayer=null;}if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}}
    function cachedAudioForCue(c,text){if(!text)return null;for(const p of [ttsPrimary(),ttsFallback()]){if(!ttsIsAudio(p))continue;const key=audioKey(c,text,p),audio=audioCache.get(key);if(audio)return {key,audio};}return null;}
    function requestAudio(c,text,p=ttsPrimary()){if(!ttsIsAudio(p))return;const k=audioKey(c,text,p),selectedProvider=p.type==='edge'?null:p;
        const healthEpoch=typeof serviceHealthEpoch==='function'?serviceHealthEpoch():0;
        if(audioHealthEpoch!==healthEpoch){audioHealthEpoch=healthEpoch;audioFailures.clear();lastAudioError='';}
        const health=selectedProvider&&typeof serviceHealthStatus==='function'?serviceHealthStatus(selectedProvider):null;
        if((selectedProvider?health&&!health.available:Date.now()<edgeCooldownUntil)||audioCache.has(k)||audioJobs.has(k)||audioJobs.size>=bufferConfig.audioParallel||(audioFailures.get(k)?.until||0)>Date.now())return;
        const modelLimit=Math.max(1,Number(p.limits?.concurrency)||bufferConfig.audioParallel);if([...audioJobs.values()].filter(job=>job.providerId===p.id).length>=modelLimit)return;
        const epoch=audioEpoch,ctrl=new AbortController(),start=performance.now();ctrl.providerId=p.id;audioJobs.set(k,ctrl);
        let timer,timedOut=false;const deadlineMs=selectedProvider?Math.max(1000,Math.min(300000,Number(selectedProvider.limits?.timeoutMs)||60000))+65000:20000;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;ctrl.abort();reject(Error('TTS hard timeout'));},deadlineMs);});
        (async()=>{try{const result=await Promise.race([deadline,ttsProviderAudio(p,text,ctrl.signal)]);
            if(ctrl.signal.aborted||epoch!==audioEpoch)return;
            const blob=result instanceof Blob?result:new Blob([result.audio],{type:'audio/mpeg'});if(!blob.size)throw Error('Empty audio');
            const ac=decodeContext||(decodeContext=new AudioContext());const decoded=await Promise.race([deadline,ac.decodeAudioData(await blob.arrayBuffer())]);const duration=decoded.duration;
            if(epoch!==audioEpoch||ctrl.signal.aborted)return;
            if(blob.size>cacheLimit())throw Error('Audio too large');
            while((audioBytes+blob.size>cacheLimit()||audioCache.size>=1000)&&audioCache.size){const old=audioCache.keys().next().value;audioBytes-=audioCache.get(old).blob.size;audioCache.delete(old);}
            audioCache.set(k,{blob,duration,end:c.end,media:videoKey(),played:false,provider:p.name,modelName:p.displayName||p.modelName||p.name,voiceLabel:typeof ttsVoiceLabel==='function'?ttsVoiceLabel(p):p.voice||''});audioBytes+=blob.size;audioGenerated++;audioLatency+=performance.now()-start;audioDuration+=duration;audioFailures.delete(k);lastAudioError='';if(!selectedProvider)edgeConsecutiveErrors=0;nextAudio=0;
        }catch(e){if(epoch===audioEpoch&&(!ctrl.signal.aborted||timedOut)&&(e?.name!=='AbortError'||timedOut)){
            if(e?.code==='SERVICE_COOLDOWN')return;
            lastAudioError=serviceRedact(e.message||String(e),selectedProvider||{});audioErrors++;
            if(!selectedProvider&&++edgeConsecutiveErrors>=2)edgeCooldownUntil=Date.now()+Math.min(300000,30000*2**Math.min(4,edgeConsecutiveErrors-2));
            const count=(audioFailures.get(k)?.count||0)+1;audioFailures.set(k,{count,until:Math.max(Date.now()+(count>=3?60000:2000),Number(e?.retryAt)||0)});while(audioFailures.size>1000)audioFailures.delete(audioFailures.keys().next().value);
            if(typeof debugCaptureEnabled==='function'&&debugCaptureEnabled())console.warn('[Web Voice-over] Audio TTS',lastAudioError);
        }}finally{clearTimeout(timer);if(audioJobs.get(k)===ctrl){audioJobs.delete(k);const backup=ttsFallback();if(epoch===audioEpoch&&audioFailures.has(k)&&p.id===ttsPrimary()?.id&&ttsIsAudio(backup))requestAudio(c,text,backup);nextAudio=0;wake();}}})();
    }
    function audioPrefetch(t){if(!edgeEnabled()){if(typeof uiPageVisible!=='function'||uiPageVisible('buffer'))$('audioStats').textContent='Audio buffer đang tắt';return;}
        const relevant=cursor<sentences.length&&syncCueWindow(sentences[cursor]).deadline>t?cursor:cueStart(t-syncOffsetSeconds()),start=Math.min(cueStart(t-syncOffsetSeconds()),relevant),limit=sharedEnd(start);
        let first=null;
        for(let i=start;i<limit;i++){const c=sentences[i];if(syncCueWindow(c,i).deadline<=t)continue;const text=$('translate').checked?translations.get(translationKey(c)):c.text;const a=cachedAudioForCue(c,text)?.audio;if(!a){if(first===null)first=i-start;if(text)requestAudio(c,text);}}
        const continuous=first??(limit-start);
        if(typeof uiPageVisible!=='function'||uiPageVisible('buffer')){
            const p=currentTts(),health=p&&typeof serviceProviderStatus==='function'?serviceProviderStatus(p):Date.now()<edgeCooldownUntil?'Edge nghỉ '+Math.ceil((edgeCooldownUntil-Date.now())/1000)+'s':'';
            $('audioStats').textContent=`Audio buffer: ${continuous} / ${bufferCapacity(start)} cue | Pending: ${audioJobs.size} | RAM: ${(audioBytes/1048576).toFixed(2)} / ${bufferConfig.audioMB} MB | Dịch vụ: ${health||lastAudioProvider||p?.name||'Edge TTS'}${health&&lastAudioProvider&&p?.name&&lastAudioProvider!==p.name?' · Đã phát: '+lastAudioProvider:''}${syncRecovery?' | Chờ: '+syncRecovery.reason+' '+Math.round(audioWait)+' ms':''}${lastAudioError?' | Lỗi audio: '+lastAudioError:''}`;
        }
    }
    let lastSyncRate=1;
    function updateSync(t,rate=lastSyncRate){
        lastSyncRate=rate;if(typeof uiPageVisible==='function'&&!uiPageVisible('debug'))return;
        const drift=syncSpeech?.startDrift||0,remaining=syncRemainingSpeech(),deadline=active?syncCueWindow(active).deadline:t;
        const projected=active?Math.max(0,remaining/Math.max(.1,rate)-(deadline-t)/Math.max(.1,video?.playbackRate||1)):0;
        const text=`Lệch bắt đầu: ${drift>=0?'+':''}${drift.toFixed(2)}s | Dự kiến trễ: ${projected.toFixed(2)}s | TTS: ${rate.toFixed(2)}x | Video: ${(video?.playbackRate||1).toFixed(2)}x${syncRecovery?' | Chờ '+syncRecovery.reason+': '+Math.round(audioWait)+' ms':''}`;
        if($('sync').textContent!==text)$('sync').textContent=text;
    }
    function playCached(c,a,t){
        cursor++;active=c;if(a.played)audioHits++;a.played=true;audioUrl=URL.createObjectURL(a.blob);const p=new Audio(audioUrl);audioPlayer=p;p.volume=ttsVolume;p.preservesPitch=true;
        const plan=adaptVideo(c,t,a.duration);p.playbackRate=plan.targetSpeech;syncBeginSpeech(c,t,a.duration,p.playbackRate);lastAudioProvider=a.provider||currentTts()?.name||'Edge TTS';
        const finish=err=>{if(audioPlayer!==p)return;clearAudioPlayer();active=null;if(err)errors++;else completed++;syncFinishSpeech();wake();};
        let heard=false;p.onplaying=()=>{if(audioPlayer!==p||heard)return;heard=true;if(syncSpeech){syncSpeech.startedAt=performance.now();syncSpeech.startDrift=(video?.currentTime??t)-syncCueWindow(c).start;syncSpeech.pausedMs=0;}if(video?.paused||buffering)p.pause();};
        p.onended=()=>finish(false);p.onerror=()=>finish(true);beginSpeechDucking();p.play().then(()=>{if(audioPlayer===p&&(video?.paused||buffering))p.pause();}).catch(e=>{if(e?.name==='AbortError'&&(video?.paused||buffering))return;finish(true);});updateSync(t,p.playbackRate);
    }
    function releaseHold(){hold=null;restoreVideoRate();restoreDucking();}
