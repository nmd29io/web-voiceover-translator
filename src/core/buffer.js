    const bufferDefaults={bufferMax:60,batchMax:15,audioMB:64,audioParallel:5};
    const bufferConfig={...bufferDefaults,translationParallel:2};
    function normalizeBuffer(){bufferConfig.batchMax=clamp(Math.round(bufferConfig.batchMax),1,15);bufferConfig.bufferMax=clamp(Math.round(bufferConfig.bufferMax),bufferConfig.batchMax,600);bufferConfig.audioMB=clamp(Math.round(bufferConfig.audioMB),32,256);bufferConfig.audioParallel=clamp(Math.round(bufferConfig.audioParallel),1,16);}
    try{const saved=JSON.parse(localStorage.getItem('bili-ai-buffer-unified')||'{}');for(const k of Object.keys(bufferDefaults))if(Number.isFinite(saved[k]))bufferConfig[k]=saved[k];}catch{}
    normalizeBuffer();
    let bufferEnd=-1;
    function bufferWindow(start,total,end,max,batch){return end<start||end-start<=max-batch?Math.min(total,start+max):Math.min(total,end,start+max);}
    function sharedEnd(start){bufferEnd=bufferWindow(start,sentences.length,bufferEnd,bufferConfig.bufferMax,bufferConfig.batchMax);return bufferEnd;}
    const cacheLimit=()=>bufferConfig.audioMB*1048576;
    const bufferCapacity=start=>Math.min(bufferConfig.bufferMax,Math.max(0,sentences.length-start));
    // Coverage is video time, including only silence within a known source range.
    function continuousReadySeconds(cues,position,knownEnd,ready,maxCues=600){
        const end=Math.max(position,Number(knownEnd)||position);let count=0;
        for(const cue of cues){if(cue.end<=position)continue;if(cue.start>=end)break;if(count++>=maxCues||!ready(cue))return Math.max(0,Math.min(end,cue.start)-position);}
        return Math.max(0,end-position);
    }
    function readyAheadSnapshot(){
        const position=Number(video?.currentTime)||0,useTranslation=translationNeeded(),p=ttsPrimary();
        if(!verified&&subtitleSourceMode==='asr'){
            const asr=asrBufferSnapshot();
            if(asr.cues===0&&asr.ahead>0){
                const mode=!enabled?'text':p?.type==='speech'?'speech':ttsIsAudio(p)?'audio':'unknown';
                const silence=Math.min(asr.ahead,Number.isFinite(video?.duration)?Math.max(0,video.duration-position):Infinity);
                return {source:silence,translation:silence,audio:mode==='audio'?silence:null,playable:mode==='unknown'?0:silence,mode};
            }
        }
        if(!verified||verified.key!==videoKey())return {source:0,translation:0,audio:null,playable:0,mode:'unknown'};
        const asr=subtitleSourceMode==='asr'?asrBufferSnapshot():null,sourceEnd=asr?position+asr.ahead:Math.max(position,...sentences.slice(-1).map(c=>c.end));
        const knownEnd=Number.isFinite(video?.duration)?Math.min(sourceEnd,video.duration):sourceEnd;
        const textReady=c=>!useTranslation||!!getSpeechText(c),translation=continuousReadySeconds(sentences,position,knownEnd,textReady,bufferConfig.bufferMax);
        const audio=enabled&&ttsIsAudio(p)?continuousReadySeconds(sentences,position,knownEnd,c=>{const text=getSpeechText(c);return textReady(c)&&!!text&&!!cachedAudioForCue(c,text);},bufferConfig.bufferMax):null;
        const mode=!enabled?'text':p?.type==='speech'?'speech':ttsIsAudio(p)?'audio':'unknown';
        return {source:Math.max(0,knownEnd-position),translation,audio,playable:mode==='audio'?audio:mode==='unknown'?0:translation,mode};
    }
