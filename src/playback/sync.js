    // One adaptive policy: keep speech natural, borrow a short silent gap, then
    // reduce video speed only when the speech-rate ceiling is insufficient.
    const SYNC_LOOKAHEAD=6, SYNC_RECOVERY_MS=1500;
    let syncRecovery=null,syncSpeech=null,syncRelaxUntil=0;
    try{
        for(const key of ['video','tts']){
            const raw=localStorage.getItem('bili-ai-'+key+'-volume');
            if(raw!==null&&Number.isFinite(Number(raw))){if(key==='video')videoVolume=clamp(Number(raw),0,1);else ttsVolume=clamp(Number(raw),0,1);}
        }
        const r=Number(localStorage.getItem('bili-ai-video-rate'));if(r>=.5&&r<=3)preferredRate=r;
    }catch{}
    const syncControl=(id,fallback,low,high)=>{const value=Number($?.(id)?.value);return clamp(Number.isFinite(value)?value:fallback,low,high);};
    function syncCachedDuration(c){
        const text=getSpeechText(c);
        const cached=typeof cachedAudioForCue==='function'?cachedAudioForCue(c,text)?.audio:text&&audioCache.get(audioKey(c,text));
        return cached&&Number.isFinite(cached.duration)&&cached.duration>0?cached.duration:null;
    }
    function syncPlan(c,t,remaining,fixedSpeechRate=0){
        const index=syncCueIndex(c),window=syncCueWindow(c,index),base=baseVideoRate();
        let demand=Math.max(0,remaining)/Math.max(.08,window.deadline-t),work=Math.max(0,remaining);
        for(let i=index+1;index>=0&&i<Math.min(sentences.length,index+SYNC_LOOKAHEAD);i++){
            const duration=syncCachedDuration(sentences[i]);if(duration===null)break;
            work+=duration;demand=Math.max(demand,work/Math.max(.08,syncCueWindow(sentences[i],i).deadline-t));
        }
        const speechLimit=fixedSpeechRate||maxRate(),floor=base*videoFloor();
        const targetVideo=clamp(speechLimit/Math.max(.001,demand),floor,base);
        const actualVideo=video?.playbackRate||base;
        const targetSpeech=clamp(Math.max(preferredSpeechRate(),demand*actualVideo),minRate(),maxRate());
        return {...window,targetVideo,targetSpeech,demand,base};
    }
    function syncBeginSpeech(c,t,duration,rate){
        syncRecovery=null;audioWait=0;
        syncSpeech={cue:c,startDrift:t-syncCueWindow(c).start,duration,rate,startedAt:performance.now(),pausedAt:null,pausedMs:0,rateAt:performance.now()};
    }
    function syncPauseSpeech(){if(syncSpeech&&syncSpeech.pausedAt===null)syncSpeech.pausedAt=performance.now();restoreVideoRate();restoreDucking();}
    function syncResumeSpeech(){
        if(syncRecovery)syncRecovery.startedAt=performance.now();
        if(syncSpeech&&syncSpeech.pausedAt!==null){const elapsed=performance.now()-syncSpeech.pausedAt;syncSpeech.pausedMs+=elapsed;if(utterance&&speechDeadline)speechDeadline+=elapsed;syncSpeech.pausedAt=null;}
        if(active)beginSpeechDucking();
    }
    function syncRemainingSpeech(){
        if(audioPlayer&&Number.isFinite(audioPlayer.duration))return Math.max(0,audioPlayer.duration-audioPlayer.currentTime);
        if(!syncSpeech)return 0;
        const now=syncSpeech.pausedAt??performance.now();
        return Math.max(0,syncSpeech.duration-(now-syncSpeech.startedAt-syncSpeech.pausedMs)/1000*syncSpeech.rate);
    }
    function syncUpdateActive(t){
        if(!active||!syncSpeech||!video||video.paused||buffering)return;
        const now=performance.now(),remaining=syncRemainingSpeech(),plan=adaptVideo(active,t,remaining,utterance?.rate||0);
        if(audioPlayer&&!audioPlayer.paused&&audioPlayer.readyState>=2){
            const elapsed=clamp((now-syncSpeech.rateAt)/1000,.016,1);syncSpeech.rateAt=now;
            const target=plan.targetSpeech,current=audioPlayer.playbackRate;
            if(Math.abs(target-current)>.025)audioPlayer.playbackRate=clamp(current+clamp((target-current)*(1-Math.exp(-elapsed/.35)),-.8*elapsed,.8*elapsed),minRate(),maxRate());
        }
    }
    function syncFinishSpeech(){syncSpeech=null;syncRecovery=null;audioWait=0;syncRelaxUntil=performance.now()+350;finishSpeechDucking();}
    function syncIdle(t){
        if(!video||!speedHold||performance.now()<syncRelaxUntil)return;
        const next=sentences[cursor];
        if(next&&syncCueWindow(next).start-t<.6){const duration=syncCachedDuration(next);if(duration!==null){adaptVideo(next,t,duration);return;}}
        applyAdaptiveVideoRate(baseVideoRate());
    }
    function syncAwaitCue(c,reason,t){
        const now=performance.now();
        if(syncRecovery?.cue!==c)syncRecovery={cue:c,reason,startedAt:now};else syncRecovery.reason=reason;
        audioWait=Math.max(0,now-syncRecovery.startedAt);
        return audioWait<SYNC_RECOVERY_MS&&t<syncCueWindow(c).deadline-.05;
    }
    function syncClearRecovery(){syncRecovery=null;audioWait=0;}
    function resetSyncPlayback(){syncSpeech=null;syncClearRecovery();syncRelaxUntil=0;restoreVideoRate();restoreDucking();hold=null;}
    function onSyncSettingsChange(){syncClearRecovery();nextAudio=0;syncRateTick=0;wake();}
