    let lastSyncRate=1;
    function updateSync(t,rate=lastSyncRate){
        lastSyncRate=rate;if(typeof uiPageVisible==='function'&&!uiPageVisible('debug'))return;
        const drift=syncSpeech?.startDrift||0,remaining=syncRemainingSpeech(),deadline=active?syncCueWindow(active).deadline:t;
        const projected=active?Math.max(0,remaining/Math.max(.1,rate)-(deadline-t)/Math.max(.1,video?.playbackRate||1)):0;
        const text=`Lệch bắt đầu: ${drift>=0?'+':''}${drift.toFixed(2)}s | Dự kiến trễ: ${projected.toFixed(2)}s | TTS: ${rate.toFixed(2)}x | Video: ${(video?.playbackRate||1).toFixed(2)}x${syncRecovery?' | Chờ '+syncRecovery.reason+': '+Math.round(audioWait)+' ms':''}`;
        if($('sync').textContent!==text)$('sync').textContent=text;
    }
