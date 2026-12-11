    function cueStart(t){const i=sentences.findIndex(c=>c.end>t);return i<0?sentences.length:i;}
    function prefetch(t){
        if(!$('translate').checked){bufferCues=readyCount=missingCount=0;return;}
        const start=cueStart(t),window=sentences.slice(start,sharedEnd(start));measuredAhead=window.length;
        const keys=window.map(translationKey);
        let ready=0;while(ready<keys.length&&translations.has(keys[ready]))ready++;
        bufferCues=ready;
        readyCount=keys.filter(k=>translations.has(k)).length;missingCount=keys.length-readyCount;
        if(!missingCount)return;
        const size=bufferConfig.batchMax;
        for(let j=0;j<window.length&&new Set(pending.values()).size<bufferConfig.translationParallel;j++){
            const k=keys[j];if(translations.has(k)||pending.has(k))continue;
            translate(window[j],size);
        }
    }
