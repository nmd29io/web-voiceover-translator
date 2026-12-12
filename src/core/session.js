    let speechDeadline=0;
    function stop(resume=true) { if(typeof ttsCueFallbacks!=='undefined')ttsCueFallbacks=new WeakSet(); if(typeof stopBufferPreview==='function')stopBufferPreview(); speechDeadline=0; clearAudioPlayer(); audioWait=0; utterance = null; active=null; synth?.cancel(); synth?.resume(); releaseHold(resume); if(typeof resetSyncPlayback==='function')resetSyncPlayback(); }
    let analysisSequence=0, subtitleLoadToken=0, selectedTrackId='', loadedTrackRevision='';
    function reset() {
        cancelSubtitleApi();
        if(typeof cancelAsr==='function')cancelAsr(true);
        restoreNativeCaptions();
        verified=null; mediaInfo=null; selectedTrackId=''; loadedTrackRevision=''; subtitleLoadToken=0; analysisSequence++;
        if($){$('contextMeta').textContent='';$('verified').textContent='Chưa xác minh — TTS khóa';}
        invalidateTranslation(); ++generation; stop(false); segments=[]; sentences=[]; cursor=0;
        skippedMusic=completed=errors=skippedLate=0; tracks=[]; last=-1; busy=false;
        if($){$('tracks').replaceChildren();if($('sourceLanguage')){$('sourceLanguage').value='auto';$('sourceLanguage').disabled=true;}
            if($('sourceLanguageInfo'))$('sourceLanguageInfo').textContent='Chưa có phụ đề';$('load').disabled=false;}
        if(overlay){overlay.textContent='';overlay.style.display='none';}
    }
    function setTtsEnabled(value){
        if(value){if(typeof stopVoicePreviews==='function')stopVoicePreviews();$('wvServiceManager')?.stopTests?.();}
        enabled=!!value;$('ttsToggle').setAttribute('aria-checked',String(enabled));nextAudio=0;
        if(enabled){synth?.resume();loadVoices();reposition();wake();}
        else{cancelAudioJobs();stop();$('audioStats').textContent='TTS đang tắt';}
        renderMetrics();
    }
    let nextTranslation=0,nextAudio=0,nextMetrics=0,nextCaption=0;
