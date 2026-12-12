    const bufferDefaults={bufferMax:60,batchMax:15,audioMB:64,audioParallel:5};
    const bufferConfig={...bufferDefaults,translationParallel:2};
    function normalizeBuffer(){bufferConfig.batchMax=clamp(Math.round(bufferConfig.batchMax),1,15);bufferConfig.bufferMax=clamp(Math.round(bufferConfig.bufferMax),bufferConfig.batchMax,600);bufferConfig.audioMB=clamp(Math.round(bufferConfig.audioMB),32,256);bufferConfig.audioParallel=clamp(Math.round(bufferConfig.audioParallel),1,16);}
    try{const saved=JSON.parse(localStorage.getItem('bili-ai-buffer-unified')||'{}');for(const k of Object.keys(bufferDefaults))if(Number.isFinite(saved[k]))bufferConfig[k]=saved[k];}catch{}
    normalizeBuffer();
    const refillThreshold=()=>bufferConfig.bufferMax-bufferConfig.batchMax;
    let bufferEnd=-1;
    function bufferWindow(start,total,end,max,batch){return end<start||end-start<=max-batch?Math.min(total,start+max):Math.min(total,end,start+max);}
    function sharedEnd(start){bufferEnd=bufferWindow(start,sentences.length,bufferEnd,bufferConfig.bufferMax,bufferConfig.batchMax);return bufferEnd;}
    const cacheLimit=()=>bufferConfig.audioMB*1048576;
    const bufferCapacity=start=>Math.min(bufferConfig.bufferMax,Math.max(0,sentences.length-start));
