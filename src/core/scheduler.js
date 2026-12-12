    let ttsCueFallbacks=new WeakSet();
    function tick() {
        if(!video||!verified||verified.key!==videoKey()){restoreNativeCaptions();return;}
        const t=video.currentTime,now=performance.now();
        if(typeof syncObserveTimeline==='function')syncObserveTimeline(t);
        const presentation=typeof document==='undefined'||!document.hidden;
        const metricsVisible=typeof uiPageVisible!=='function'||uiPageVisible('buffer')||uiPageVisible('debug');
        if(presentation)syncNativeCaptions();
        if(presentation&&now>=nextCaption){
            nextCaption=now+100;let lo=0,hi=segments.length-1,i=-1;
            while(lo<=hi){const m=(lo+hi)>>1;if(segments[m].start<=t){i=m;lo=m+1;}else hi=m-1;}
            if(i>=0&&t>=segments[i].end)i=-1;
            const text=i<0||(!$('showMusic').checked&&isMusicCue(segments[i].text))?'':segments[i].text;
            let sl=0,sr=sentences.length-1,si=-1;while(sl<=sr){const m=(sl+sr)>>1;if(sentences[m].start<=t){si=m;sl=m+1;}else sr=m-1;}
            const sc=si>=0&&t<sentences[si].end?sentences[si]:null,vi=$('translate').checked&&sc?translations.get(translationKey(sc)):null;
            if(overlay){const mode=$('subMode').value,caption=mode==='zh'?text:mode==='both'?[text,vi].filter(Boolean).join('\n'):vi||text;if(overlay.textContent!==caption)overlay.textContent=caption;const display=$('subVisible').checked&&caption?'':'none';if(overlay.style.display!==display)overlay.style.display=display;}
        }
        if(!video.seeking&&now>=nextTranslation){nextTranslation=now+500;prefetch(t);}
        if(metricsVisible&&now>=nextMetrics){
            nextMetrics=now+500;
            $('debug').textContent=`Đã đọc: ${completed} | Quá hạn: ${skippedLate} | Thiếu audio khi phát: ${audioUnderruns} | Lỗi tạo audio: ${audioErrors} | Lỗi phát TTS: ${errors} | Batch: ${batchRequests} | Single: ${singleRequests} | Fallback: ${batchFallbacks}`;
            $('bufferDetail').textContent=$('translate').checked?`Buffer: ${bufferCues} / ${bufferCapacity(cueStart(t))} cue | Pending: ${new Set(pending.values()).size} | Cached: ${translations.size} | Batch: ${batchRequests} | Single: ${singleRequests} | Fallback: ${batchFallbacks}${translationError?' | Lỗi: '+translationError:''}`:'Dịch thuật đang tắt';
            $('translationStatus').textContent=typeof translationProviderStatus==='function'?translationProviderStatus():translationError||($('translate').checked?'Dịch thuật đang bật':'Dịch thuật đang tắt');
        }
        if(!enabled||video.seeking){if(metricsVisible)$('audioStats').textContent=enabled?'Đang tua':'TTS đang tắt';return;}
        if(now>=nextAudio){nextAudio=now+350;audioPrefetch(t);}
        if(active&&utterance&&speechDeadline&&now>speechDeadline&&!video.paused&&!buffering){stop();errors++;if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent='System TTS timeout';}
        if(active){
            // A delayed callback must never play an old sentence over the next
            // one. The permitted gap is included in this deadline.
            if(!video.paused&&!buffering&&t>=syncCueWindow(active).deadline+.06){stop(false);skippedLate++;}
            else{syncUpdateActive(t);updateSync(t,audioPlayer?.playbackRate??utterance?.rate??1);return;}
        }
        syncIdle(t);updateSync(t,lastSyncRate);
        if(video.paused||buffering||video.ended)return;
        while(cursor<sentences.length&&syncCueWindow(sentences[cursor],cursor).deadline<=t){cursor++;skippedLate++;syncClearRecovery();}
        const c=sentences[cursor];if(!c||syncCueWindow(c,cursor).start>t+.04)return;
        let speechText=c.text;
        if($('translate').checked){
            const translated=translations.get(translationKey(c));
            if(!translated){translate(c,bufferConfig.batchMax);if(syncAwaitCue(c,'bản dịch',t))return;cursor++;skippedLate++;syncClearRecovery();wake();return;}
            speechText=translated;
        }
        const primary=ttsPrimary(),backup=ttsFallback();let provider=ttsCueFallbacks.has(c)?backup:primary;
        const readyAudio=ttsIsAudio(provider)&&cachedAudioForCue(c,speechText);if(readyAudio){playCached(c,readyAudio.audio,t);return;}
        while(provider&&ttsIsAudio(provider)){
            const key=audioKey(c,speechText,provider),cached=audioCache.get(key);if(cached){playCached(c,cached,t);return;}
            requestAudio(c,speechText,provider);if(!c.audioWaited){c.audioWaited=true;audioUnderruns++;}
            const failed=audioFailures.has(key)||(provider.type==='edge'&&Date.now()<edgeCooldownUntil);
            if(!failed&&syncAwaitCue(c,'audio',t))return;
            if(provider.id!==primary?.id||!backup){provider=null;break;}
            ttsCueFallbacks.add(c);provider=backup;
        }
        if(provider?.type==='speech'&&!systemSpeechAvailable()&&provider.id===primary?.id&&backup){ttsCueFallbacks.add(c);wake();return;}
        if(provider?.type!=='speech'||!systemSpeechAvailable()){
            if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent='Không có TTS khả dụng';
            cursor++;skippedLate++;syncClearRecovery();return;
        }
        const v=ttsSystemVoice(provider);
        if($('translate').checked){const k=translationKey(c);if(spokenKeys.has(k))ramHits++;spokenKeys.add(k);if(spokenKeys.size>10000)spokenKeys.delete(spokenKeys.values().next().value);}
        cursor++;active=c;const u=new pageWindow.SpeechSynthesisUtterance(speechText);utterance=u;
        if(v)u.voice=v;u.volume=ttsVolume;u.lang=v?.lang||({vi:'vi-VN',zh:'zh-CN',en:'en-US'}[voiceLanguage()]||voiceLanguage());
        const key=v?.voiceURI||'default:'+u.lang,n=units(speechText),cps=speedByVoice.get(key)||(/zh/i.test(u.lang)?4.5:12),duration=n/cps;
        const plan=adaptVideo(c,t,duration);u.rate=plan.targetSpeech;syncBeginSpeech(c,t,duration,u.rate);lastAudioProvider=provider.name;
        let started=0,pausedAt=0,pausedTotal=0;speechDeadline=now+Math.max(10000,duration/u.rate*2000+5000);
        u.onstart=()=>{
            if(utterance!==u)return;started=performance.now();speechDeadline=started+Math.max(10000,duration/u.rate*2000+5000);
            if(syncSpeech){syncSpeech.startedAt=started;syncSpeech.startDrift=(video?.currentTime??t)-syncCueWindow(c).start;syncSpeech.pausedMs=0;syncSpeech.pausedAt=null;}
            if(video?.paused||buffering){synth.pause();syncPauseSpeech();}else beginSpeechDucking();
            if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent=speechEngineLabel()+' · '+(v?.name||u.lang+' mặc định');
        };
        u.onpause=()=>{if(!pausedAt)pausedAt=performance.now();};u.onresume=()=>{if(pausedAt)pausedTotal+=performance.now()-pausedAt;pausedAt=0;};
        function finish(error){
            if(utterance!==u)return;const elapsed=(performance.now()-started-pausedTotal)/1000;
            if(!error&&started&&elapsed>.2&&!pausedAt){const measured=n/elapsed/u.rate;speedByVoice.set(key,.8*cps+.2*clamp(measured,1,40));if(speedByVoice.size>100)speedByVoice.delete(speedByVoice.keys().next().value);}
            if(error)errors++;else completed++;utterance=null;active=null;speechDeadline=0;syncFinishSpeech();
            if(error&&!started&&['synthesis-failed','synthesis-unavailable','voice-unavailable','language-unavailable','audio-busy','network','not-allowed'].includes(error)&&provider.id===primary?.id&&backup&&!ttsCueFallbacks.has(c)&&sentences[cursor-1]===c&&video.currentTime<syncCueWindow(c,cursor-1).deadline-.05){ttsCueFallbacks.add(c);cursor--;}
            if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent=error?speechEngineLabel()+' · '+error:speechEngineLabel()+' · '+u.rate.toFixed(2)+'x';wake();
        }
        u.onend=()=>finish();u.onerror=e=>finish(e.error);try{beginSpeechDucking();synth.resume();synth.speak(u);}catch(e){finish(e.message);}
        updateSync(t,u.rate);
    }
    const events={
        volumechange:onVideoVolumeChange,
        timeupdate:()=>{renderVideoControls();wake();},
        durationchange:()=>{renderVideoControls();wake();},loadedmetadata:()=>{renderVideoControls();wake();},play:()=>{if(typeof stopVoicePreviews==='function')stopVoicePreviews();else if(typeof stopBufferPreview==='function')stopBufferPreview();if(typeof $==='function')$('wvServiceManager')?.stopTests?.();renderVideoControls();wake();},ratechange:onVideoRateChange,
        pause:()=>{renderVideoControls();syncPauseSpeech();if(utterance)synth.pause();if(audioPlayer)audioPlayer.pause();wake();},
        playing:()=>{buffering=false;hold=null;syncResumeSpeech();if(utterance)synth.resume();if(audioPlayer){const p=audioPlayer;p.play().catch(e=>{if(e?.name==='AbortError'&&(video?.paused||buffering))return;if(audioPlayer===p){stop(false);errors++;}});}wake();},
        waiting:()=>{buffering=true;syncPauseSpeech();if(utterance)synth.pause();if(audioPlayer)audioPlayer.pause();wake();},
        seeking:()=>{if(typeof stopVoicePreviews==='function')stopVoicePreviews();if(typeof $==='function')$('wvServiceManager')?.stopTests?.();syncStartSeek();if(typeof runtimeMediaSeeked==='function')runtimeMediaSeeked();invalidateTranslation();stop(false);reposition();wake();},
        seeked:()=>{buffering=false;syncStartSeek();reposition();syncEndSeek();wake();},
        ended:()=>{stop(false);renderVideoControls();wake();}
    };
