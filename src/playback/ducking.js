    let videoVolume=null, ttsVolume=1;
    const syncVolumeWrites=new WeakMap();
    let duckState=null,duckFadeTimer=null,duckHoldTimer=null;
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
