    function tick() {
        if(!video||!verified||verified.key!==videoKey()){restoreNativeCaptions();return;}
        const t=video.currentTime,now=performance.now();
        if(typeof syncObserveTimeline==='function')syncObserveTimeline(t);
        const presentation=typeof document==='undefined'||!document.hidden;
        const metricsVisible=typeof uiPageVisible!=='function'||uiPageVisible('buffer')||uiPageVisible('logs');
        processPresentation(t,now,presentation);
        processTranslation(t,now);
        processMetrics(t,now,metricsVisible);
        processSpeech(t,now,metricsVisible);
    }
    function processPresentation(t,now,presentation){
        if(presentation)syncNativeCaptions();
        if(presentation&&now>=nextCaption){
            nextCaption=now+100;let lo=0,hi=segments.length-1,i=-1;
            while(lo<=hi){const m=(lo+hi)>>1;if(segments[m].start<=t){i=m;lo=m+1;}else hi=m-1;}
            if(i>=0&&t>=segments[i].end)i=-1;
            const text=i<0||(!$('showMusic').checked&&isMusicCue(segments[i].text))?'':segments[i].text;
            let sl=0,sr=sentences.length-1,si=-1;while(sl<=sr){const m=(sl+sr)>>1;if(sentences[m].start<=t){si=m;sl=m+1;}else sr=m-1;}
            const sc=si>=0&&t<sentences[si].end?sentences[si]:null,vi=getTranslatedText(sc);
            if(overlay){const mode=$('subMode').value,caption=mode==='zh'?text:mode==='both'?[text,vi].filter(Boolean).join('\n'):vi||text;if(overlay.textContent!==caption)overlay.textContent=caption;const display=$('subVisible').checked&&caption?'':'none';if(overlay.style.display!==display)overlay.style.display=display;}
        }
    }
    function processTranslation(t,now){
        if(!video.seeking&&now>=nextTranslation){nextTranslation=now+500;prefetch(t);}
    }
    function processMetrics(t,now,metricsVisible){
        if(metricsVisible&&now>=nextMetrics){
            nextMetrics=now+500;
            $('bufferDetail').textContent=translationNeeded()?`Buffer: ${bufferCues} / ${bufferCapacity(cueStart(t))} cue | Pending: ${new Set(pending.values()).size} | Cached: ${translations.size} | Batch: ${batchRequests} | Single: ${singleRequests}${translationError?' | Lỗi: '+translationError:''}`:translationIdleLabel();
            $('translationStatus').textContent=typeof translationProviderStatus==='function'?translationProviderStatus():translationNeeded()?(translationError||'Dịch thuật đang bật'):translationIdleLabel();
        }
    }
    function processSpeech(t,now,metricsVisible){
        if(!enabled||video.seeking){if(metricsVisible)$('audioStats').textContent=enabled?'Đang tua':'TTS đang tắt';return;}
        if(now>=nextAudio){nextAudio=now+350;audioPrefetch(t);}
        if(active&&utterance&&speechDeadline&&now>speechDeadline&&((!video.paused&&!buffering)||video.ended)){stop();errors++;if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent='System TTS timeout';}
        if(active){
            // Let Web Speech finish, then skip expired cues. Cached audio keeps its deadline.
            if(!utterance&&!video.paused&&!buffering&&t>=syncCueWindow(active).deadline+.06){stop(false);skippedLate++;}
            else{syncUpdateActive(t);updateSync(t,audioPlayer?.playbackRate??utterance?.rate??1);return;}
        }
        syncIdle(t);updateSync(t,lastSyncRate);
        if(video.paused||buffering||video.ended)return;
        while(cursor<sentences.length&&syncCueWindow(sentences[cursor],cursor).deadline<=t){cursor++;skippedLate++;syncClearRecovery();}
        const c=sentences[cursor];if(!c||syncCueWindow(c,cursor).start>t+.04)return;
        const speechText=getSpeechText(c);
        if(translationNeeded()&&!speechText){translate(c,bufferConfig.batchMax);if(syncAwaitCue(c,'bản dịch',t))return;cursor++;skippedLate++;syncClearRecovery();wake();return;}
        const provider=ttsPrimary();
        if(ttsIsAudio(provider)){
            const ready=cachedAudioForCue(c,speechText);if(ready){playCached(c,ready.audio,t);return;}
            const key=audioKey(c,speechText,provider);requestAudio(c,speechText,provider);
            if(!c.audioWaited){c.audioWaited=true;audioUnderruns++;}
            if(!audioRouteUnavailable(provider,key)&&syncAwaitCue(c,'audio',t))return;
            c.audioFailed=true;cursor++;skippedLate++;syncClearRecovery();return;
        }
        if(provider?.type!=='speech'||!systemSpeechAvailable()){
            if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent='Model TTS đã chọn không khả dụng';
            if(typeof serviceProblem==='function')serviceProblem('tts',provider,Object.assign(Error('Model TTS đã chọn không khả dụng'),{code:'CONFIG_ERROR',retryable:false}));
            c.audioFailed=true;cursor++;skippedLate++;syncClearRecovery();return;
        }
        if(audioRouteUnavailable(provider,audioKey(c,speechText,provider))){c.audioFailed=true;cursor++;skippedLate++;syncClearRecovery();return;}
        playSystemSpeech(c,speechText,provider,t,now);
    }
    const events={
        volumechange:onVideoVolumeChange,
        timeupdate:()=>{renderVideoControls();wake();},
        durationchange:()=>{renderVideoControls();wake();},loadedmetadata:()=>{renderVideoControls();wake();},play:()=>{if(typeof stopVoicePreviews==='function')stopVoicePreviews();else if(typeof stopBufferPreview==='function')stopBufferPreview();if(typeof $==='function')$('wvServiceManager')?.stopTests?.();renderVideoControls();wake();},ratechange:onVideoRateChange,
        pause:()=>{renderVideoControls();if(video?.ended&&utterance)return;syncPauseSpeech();if(utterance)synth.pause();if(audioPlayer)audioPlayer.pause();wake();},
        playing:()=>{buffering=false;hold=null;syncResumeSpeech();if(utterance)synth.resume();if(audioPlayer){const p=audioPlayer;p.play().catch(e=>{if(e?.name==='AbortError'&&(video?.paused||buffering))return;if(audioPlayer===p){stop(false);errors++;}});}wake();},
        waiting:()=>{buffering=true;syncPauseSpeech();if(utterance)synth.pause();if(audioPlayer)audioPlayer.pause();wake();},
        seeking:()=>{if(typeof stopVoicePreviews==='function')stopVoicePreviews();if(typeof $==='function')$('wvServiceManager')?.stopTests?.();syncStartSeek();if(typeof runtimeMediaSeeked==='function')runtimeMediaSeeked();invalidateTranslation();stop(false);reposition();wake();},
        seeked:()=>{buffering=false;syncStartSeek();reposition();syncEndSeek();wake();},
        ended:()=>{
            // A natural media end may emit pause before ended. Finish only an
            // utterance already started, without ever calling video.play().
            if(utterance&&syncSpeech?.audible){syncResumeSpeech();synth.resume();restoreVideoRate();restoreDucking();}
            else stop(false);
            renderVideoControls();wake();
        }
    };
