    // One adaptive policy: keep speech natural, borrow a short silent gap, then
    // reduce video speed only when the speech-rate ceiling is insufficient.
    const SYNC_LOOKAHEAD=6, SYNC_MAX_GAP=2, SYNC_RECOVERY_MS=1500;
    let speedHold=null, preferredRate=null, videoVolume=null, ttsVolume=1;
    let syncRecovery=null,syncSpeech=null,syncRateTick=0,syncRelaxUntil=0,syncTimeline=null;
    const syncRateWrites=new WeakMap(),syncVolumeWrites=new WeakMap();
    let duckState=null,duckFadeTimer=null,duckHoldTimer=null;
    try{
        for(const key of ['video','tts']){
            const raw=localStorage.getItem('bili-ai-'+key+'-volume');
            if(raw!==null&&Number.isFinite(Number(raw))){if(key==='video')videoVolume=clamp(Number(raw),0,1);else ttsVolume=clamp(Number(raw),0,1);}
        }
        const r=Number(localStorage.getItem('bili-ai-video-rate'));if(r>=.5&&r<=3)preferredRate=r;
    }catch{}
    const syncControl=(id,fallback,low,high)=>{const value=Number($?.(id)?.value);return clamp(Number.isFinite(value)?value:fallback,low,high);};
    const preferredSpeechRate=()=>syncControl('ttsPreferredRate',1,.5,2);
    const syncOffsetSeconds=()=>syncControl('syncOffset',0,-2000,2000)/1000;
    const videoFloor=()=>syncControl('videoFloor',80,50,100)/100;
    const baseVideoRate=()=>speedHold?.video===video?speedHold.base:(video?.playbackRate||1);
    function syncEnsureTimeline(){
        const key=verified?.key||mediaInfo?.key||'';
        if(!syncTimeline||syncTimeline.video!==video||syncTimeline.cues!==sentences||syncTimeline.key!==key)syncTimeline={video,cues:sentences,key,time:video?.currentTime||0,consumed:0,seek:null,fresh:true};
        return syncTimeline;
    }
    function syncObserveTimeline(t){
        const timeline=syncEnsureTimeline();
        // timeupdate may arrive during a seek, after currentTime has already
        // changed. Keep the last ordinary sample as the direction anchor.
        if(video?.seeking||timeline.seek)return;
        timeline.time=t;timeline.consumed=Math.max(timeline.consumed,cursor);timeline.fresh=false;
    }
    function syncStartSeek(){
        const timeline=syncEnsureTimeline();
        if(!timeline.seek)timeline.seek={from:timeline.time,consumed:Math.max(timeline.consumed,cursor)};
    }
    function syncRepositionCursor(candidate){
        const timeline=syncEnsureTimeline(),t=video?.currentTime||0,seek=timeline.seek;
        const backwards=!!seek&&t<seek.from-.05;
        const consumed=seek?seek.consumed:Math.max(timeline.consumed,timeline.fresh?0:cursor);
        const position=backwards?candidate:Math.max(candidate,consumed);
        timeline.consumed=position;timeline.fresh=false;if(!seek)timeline.time=t;
        return position;
    }
    function syncEndSeek(){const timeline=syncEnsureTimeline();timeline.time=video?.currentTime||0;timeline.consumed=cursor;timeline.seek=null;}
    function syncCueIndex(c){return Number.isInteger(c.contextIndex)&&sentences[c.contextIndex]===c?c.contextIndex:sentences.indexOf(c);}
    function syncCueWindow(c,index=syncCueIndex(c)){
        const offset=syncOffsetSeconds(),start=Math.max(0,c.start+offset),end=Math.max(start+.05,c.end+offset);
        const next=index>=0?sentences[index+1]:null,nextStart=next?Math.max(0,next.start+offset):Infinity;
        const mediaEnd=Number.isFinite(video?.duration)?video.duration:Infinity;
        // Do not run into the following cue. Overlapping source cues have only
        // the time up to the next cue; the scheduler resolves expired ones.
        const deadline=Math.max(start+.05,Math.min(end+SYNC_MAX_GAP,nextStart,mediaEnd));
        return {start,end,deadline};
    }
    function syncCachedDuration(c){
        const text=$('translate').checked?translations.get(translationKey(c)):c.text;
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
    function syncWriteVideoRate(v,value){if(!v||Math.abs(v.playbackRate-value)<.002)return;syncRateWrites.set(v,value);v.playbackRate=value;}
    function applyAdaptiveVideoRate(target,now=performance.now()){
        if(!video)return;
        const base=baseVideoRate(),floor=base*videoFloor();target=clamp(target,floor,base);
        const elapsed=syncRateTick?clamp((now-syncRateTick)/1000,.016,1):.25;syncRateTick=now;
        if(Math.abs(target-video.playbackRate)<.015){
            if(speedHold&&target>=base-.015&&Math.abs(video.playbackRate-base)<.015){syncWriteVideoRate(video,base);speedHold=null;}
            return;
        }
        if(!speedHold)speedHold={video,base,applied:video.playbackRate};
        const step=.45*elapsed,rate=clamp(video.playbackRate+clamp(target-video.playbackRate,-step,step),floor,base);
        speedHold.applied=rate;syncWriteVideoRate(video,rate);
        if(Math.abs(rate-base)<.002&&target>=base-.002)speedHold=null;
    }
    function adaptVideo(c,t,duration,fixedSpeechRate=0){const plan=syncPlan(c,t,duration,fixedSpeechRate);applyAdaptiveVideoRate(plan.targetVideo);return plan;}
    function restoreVideoRate(){
        const h=speedHold;speedHold=null;syncRateTick=0;
        if(h&&Math.abs(h.video.playbackRate-h.applied)<.02)syncWriteVideoRate(h.video,h.base);
    }
    function saveVideoRate(r){preferredRate=r;try{localStorage.setItem('bili-ai-video-rate',String(r));}catch{}}
    function onUserVideoRate(r){
        if(!Number.isFinite(r)||r<=0)return;saveVideoRate(r);speedHold=null;syncRateTick=0;
        if(video)syncWriteVideoRate(video,r);renderVideoControls();wake();
    }
    function onVideoRateChange(){
        if(!video)return;
        const expected=syncRateWrites.get(video),own=expected!==undefined&&Math.abs(video.playbackRate-expected)<.005;
        // Media ratechange is asynchronous. An internal write must not wake
        // the scheduler again and turn a smooth adjustment into a busy loop.
        if(own)return;
        speedHold=null;syncRateTick=0;saveVideoRate(video.playbackRate);
        renderVideoControls();wake();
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
    function duckConfig(){return {enabled:!!$?.('duckEnabled')?.checked,level:syncControl('duckLevel',20,0,100)/100,attack:syncControl('duckAttack',100,0,3000),hold:syncControl('duckHold',300,0,5000),release:syncControl('duckRelease',250,0,5000)};}
    function syncWriteVideoVolume(v,value){if(!v)return;value=clamp(value,0,1);syncVolumeWrites.set(v,value);if(Math.abs(v.volume-value)>.0001)v.volume=value;}
    function duckCancelTimers(){clearTimeout(duckFadeTimer);clearTimeout(duckHoldTimer);duckFadeTimer=duckHoldTimer=null;}
    function duckFadeTo(factor,duration,complete){
        if(!duckState)return;clearTimeout(duckFadeTimer);duckFadeTimer=null;
        const owner=duckState,from=owner.factor,start=performance.now();
        const step=()=>{
            if(duckState!==owner)return;const progress=duration>0?clamp((performance.now()-start)/duration,0,1):1;
            owner.factor=progress>=1?factor:from+(factor-from)*progress;syncWriteVideoVolume(owner.video,owner.base*owner.factor);
            if(progress<1)duckFadeTimer=setTimeout(step,40);else{duckFadeTimer=null;complete?.();}
        };step();
    }
    function beginSpeechDucking(){
        const config=duckConfig();if(!config.enabled||!video||video.paused||buffering){restoreDucking();return;}
        duckCancelTimers();
        if(duckState?.video!==video){restoreDucking();duckState={video,base:video.volume,factor:1,speaking:true};}
        duckState.speaking=true;duckFadeTo(config.level,config.attack);
    }
    function finishSpeechDucking(){
        if(!duckState)return;duckState.speaking=false;clearTimeout(duckHoldTimer);
        const owner=duckState,config=duckConfig();
        duckHoldTimer=setTimeout(()=>{duckHoldTimer=null;if(duckState!==owner||owner.speaking)return;duckFadeTo(1,config.release,()=>{if(duckState===owner)duckState=null;});},config.hold);
    }
    function restoreDucking(){const owner=duckState;duckCancelTimers();duckState=null;if(owner)syncWriteVideoVolume(owner.video,owner.base);}
    function refreshDucking(){if(!duckConfig().enabled||!active||video?.paused||buffering){restoreDucking();return;}beginSpeechDucking();}
    function setVideoBaselineVolume(value){
        videoVolume=clamp(value,0,1);try{localStorage.setItem('bili-ai-video-volume',String(videoVolume));}catch{}
        if(video){if(duckState?.video===video){duckState.base=videoVolume;syncWriteVideoVolume(video,videoVolume*duckState.factor);}else syncWriteVideoVolume(video,videoVolume);}
        renderVolumes();
    }
    function onVideoVolumeChange(){
        if(!video)return;
        const expected=syncVolumeWrites.get(video);
        if(expected===undefined||Math.abs(video.volume-expected)>.0001)setVideoBaselineVolume(video.volume);
        else renderVolumes();
    }
    function renderVolumes(){
        if(!$||!$('videoVolume')||(typeof uiPageVisible==='function'&&!uiPageVisible('volume')))return;
        const v=$('videoVolume'),t=$('ttsVolume');v.disabled=!video;v.value=String(Math.round((duckState?.video===video?duckState.base:videoVolume??video?.volume??1)*100));t.value=String(Math.round(ttsVolume*100));$('videoVolumeOut').textContent=v.value+'%';$('ttsVolumeOut').textContent=t.value+'%';
    }
    function formatVideoTime(t){if(!Number.isFinite(t)||t<0)return '--:--';const n=Math.floor(t);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');}
    function renderVideoControls(){
        if(!$||!$('videoPlay')||(typeof uiVisible==='function'&&!uiVisible()))return;
        const p=$('videoPlay'),r=$('videoRate'),t=$('videoTime'),playing=!!video&&!video.paused&&!video.ended,rate=preferredRate??baseVideoRate();p.disabled=!video;r.disabled=!video;
        if(![...r.options].some(o=>Number(o.value)===rate))r.add(new Option(rate+'x',String(rate)));r.value=String(rate);const slider=$('wvVideoSpeed'),out=$('wvVideoSpeedOut');if(slider&&root.activeElement!==slider)slider.value=String(rate);if(out)out.textContent=rate.toFixed(2)+'×';
        const label=playing?'Pause':'Play';p.title=label;p.setAttribute('aria-label',label);p.textContent=playing?'Ⅱ':'▶';const time=formatVideoTime(video?.currentTime)+' / '+formatVideoTime(video?.duration);if(t.textContent!==time)t.textContent=time;
    }
