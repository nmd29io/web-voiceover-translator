    let speedHold=null, preferredRate=null;
    let syncRateTick=0;
    const syncRateWrites=new WeakMap();
    const preferredSpeechRate=()=>syncControl('ttsPreferredRate',1,.5,2);
    const videoFloor=()=>syncControl('videoFloor',80,50,100)/100;
    const baseVideoRate=()=>speedHold?.video===video?speedHold.base:(video?.playbackRate||1);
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
