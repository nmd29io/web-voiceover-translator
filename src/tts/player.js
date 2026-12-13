    let systemVoicePreview=null,systemVoiceRetry=null,voicePreviewStopper=null;
    let audioPlayer=null,audioUrl=null;
    function stopSystemVoicePreview(){
        if(systemVoiceRetry!==null){clearTimeout(systemVoiceRetry);systemVoiceRetry=null;}
        const preview=systemVoicePreview;if(!preview)return;
        systemVoicePreview=null;preview.onstart=preview.onend=preview.onerror=null;previewStatus('Đã dừng nghe thử');
        // SpeechSynthesis can only cancel the whole queue. Cancel only our test;
        // closing settings must never cancel an active narration utterance.
        if(!utterance)try{synth?.cancel();}catch{}
    }
    // Keep the user's enabled setting unchanged. Pause the media before
    // canceling an in-flight utterance so narration cannot race the preview.
    function prepareTtsPreview(){
        if(video&&!video.paused){video.pause();if(!video.paused)throw Error('Không thể tạm dừng video');}
        if(active||utterance||audioPlayer){const interrupted=active,index=interrupted?sentences.indexOf(interrupted):-1;stop(false);if(index>=0&&video&&syncCueWindow(interrupted,index).deadline>video.currentTime)cursor=Math.min(cursor,index);}
    }
    function stopVoicePreviews(){if(typeof stopBufferPreview==='function')stopBufferPreview();stopSystemVoicePreview();voicePreviewStopper?.();}
    function startSystemVoicePreview(provider=null,text=ttsTestText(),report=previewStatus,testLanguage=voiceLanguage(),strict=false,allowPaused=false){
        if(active||utterance||enabled&&!allowPaused){report('Đang phát thuyết minh');return;}
        stopSystemVoicePreview();
        if(!systemSpeechAvailable()){report('Web Speech không khả dụng');return;}
        const available=Array.from(synth?.getVoices?.()||voices),selected=provider?ttsSystemVoice(provider):available.find(v=>v.voiceURI===$('voices').value);
        const lang=selected?.lang||speechLocale(testLanguage),u=new pageWindow.SpeechSynthesisUtterance(text);
        if(selected)u.voice=selected;if(lang)u.lang=lang;u.volume=ttsVolume;if(typeof preferredSpeechRate==='function')u.rate=preferredSpeechRate();
        const describe=selected?selected.name+' · '+selected.lang:'Mặc định · '+lang;
        systemVoicePreview=u;
        const finish=message=>{if(systemVoicePreview!==u)return;systemVoicePreview=null;u.onstart=u.onend=u.onerror=null;report(message);};
        u.onstart=()=>{if(systemVoicePreview===u)report('Đang đọc thử · '+describe);};
        u.onend=()=>finish('Nghe thử hoàn tất');
        u.onerror=e=>{
            if(systemVoicePreview!==u)return;
            const error=Object.assign(Error(String(e.error||'Không đọc được giọng đã chọn')),{code:'SPEECH_ERROR',retryable:false});
            if(typeof traceEvent==='function')traceEvent({kind:'tts',level:'error',message:'Nghe thử · '+error.message,provider});
            finish('System TTS lỗi: '+describe+': '+error.message+' · Chọn giọng khác hoặc thử lại');
        };
        try{synth.resume();synth.speak(u);}catch(e){finish(e.message||String(e));}
    }
    function systemSpeechAvailable(){return !!synth && typeof pageWindow.SpeechSynthesisUtterance==='function';}
    function clearAudioPlayer(){if(audioPlayer){audioPlayer.onended=audioPlayer.onerror=audioPlayer.onplaying=null;audioPlayer.pause();audioPlayer.removeAttribute('src');audioPlayer.load();audioPlayer=null;}if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}}
    function playCached(c,a,t){
        cursor++;active=c;if(a.played)audioHits++;a.played=true;audioUrl=URL.createObjectURL(a.blob);const p=new Audio(audioUrl);audioPlayer=p;p.volume=ttsVolume;p.preservesPitch=true;
        const plan=adaptVideo(c,t,a.duration);p.playbackRate=plan.targetSpeech;syncBeginSpeech(c,t,a.duration,p.playbackRate);lastAudioProvider=a.provider||currentTts()?.name||'Edge TTS';
        const finish=err=>{if(audioPlayer!==p)return;clearAudioPlayer();active=null;if(err){errors++;c.audioFailed=true;const error=Object.assign(Error('Không phát được audio TTS đã nhận'),{code:'AUDIO_PLAYBACK',retryable:false});if(typeof serviceProblem==='function')serviceProblem('tts',ttsPrimary(),error);else if(typeof traceEvent==='function')traceEvent({kind:'tts',level:'error',message:error.message,provider:ttsPrimary()});}else completed++;syncFinishSpeech();wake();};
        let heard=false;p.onplaying=()=>{if(audioPlayer!==p||heard)return;heard=true;if(syncSpeech){syncSpeech.startedAt=performance.now();syncSpeech.startDrift=(video?.currentTime??t)-syncCueWindow(c).start;syncSpeech.pausedMs=0;}if(video?.paused||buffering)p.pause();};
        p.onended=()=>finish(false);p.onerror=()=>finish(true);beginSpeechDucking();p.play().then(()=>{if(audioPlayer===p&&(video?.paused||buffering))p.pause();}).catch(e=>{if(e?.name==='AbortError'&&(video?.paused||buffering))return;finish(true);});updateSync(t,p.playbackRate);
    }
    function releaseHold(){hold=null;restoreVideoRate();restoreDucking();}
    function playSystemSpeech(c,speechText,provider,t,now){
        const v=ttsSystemVoice(provider);
        if(translationNeeded()){const k=translationKey(c);if(spokenKeys.has(k))ramHits++;spokenKeys.add(k);if(spokenKeys.size>10000)spokenKeys.delete(spokenKeys.values().next().value);}
        cursor++;active=c;const u=new pageWindow.SpeechSynthesisUtterance(speechText);utterance=u;
        if(v)u.voice=v;u.volume=ttsVolume;u.lang=v?.lang||({vi:'vi-VN',zh:'zh-CN',en:'en-US'}[voiceLanguage()]||voiceLanguage());
        const key=v?.voiceURI||'default:'+u.lang,n=units(speechText),cps=speedByVoice.get(key)||(/zh/i.test(u.lang)?4.5:12),duration=n/cps;
        const plan=adaptVideo(c,t,duration);u.rate=plan.targetSpeech;syncBeginSpeech(c,t,duration,u.rate);lastAudioProvider=provider.name;
        let started=0,pausedAt=0,pausedTotal=0;speechDeadline=now+Math.max(10000,duration/u.rate*2000+5000);
        u.onstart=()=>{
            if(utterance!==u)return;started=performance.now();speechDeadline=started+Math.max(30000,duration/u.rate*3000+10000);
            u.onboundary=()=>{if(utterance===u)speechDeadline=Math.max(speechDeadline,performance.now()+15000);};
            if(syncSpeech){syncSpeech.audible=true;syncSpeech.startedAt=started;syncSpeech.startDrift=(video?.currentTime??t)-syncCueWindow(c).start;syncSpeech.pausedMs=0;syncSpeech.pausedAt=null;}
            if(video?.paused||buffering){synth.pause();syncPauseSpeech();}else beginSpeechDucking();
            if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent=speechEngineLabel()+' · '+(v?.name||u.lang+' mặc định');
        };
        u.onpause=()=>{if(!pausedAt)pausedAt=performance.now();};u.onresume=()=>{if(pausedAt)pausedTotal+=performance.now()-pausedAt;pausedAt=0;};
        function finish(error){
            if(utterance!==u)return;const elapsed=(performance.now()-started-pausedTotal)/1000;
            if(!error&&started&&elapsed>.2&&!pausedAt){const measured=n/elapsed/u.rate;speedByVoice.set(key,.8*cps+.2*clamp(measured,1,40));if(speedByVoice.size>100)speedByVoice.delete(speedByVoice.keys().next().value);}
            if(error)errors++;else completed++;utterance=null;active=null;speechDeadline=0;syncFinishSpeech();
            if(error){const failure=Object.assign(Error(String(error)),{code:'SPEECH_ERROR',retryable:false});recordAudioFailure(c,speechText,provider,failure);}else{audioFailures.delete(audioKey(c,speechText,provider));c.audioFailed=false;if(![...audioFailures.values()].some(f=>f.providerId===provider.id&&f.revision===(provider.revision||'')&&f.count>0)&&typeof serviceProblemClear==='function')serviceProblemClear('tts',provider);}
            if(typeof uiPageVisible!=='function'||uiPageVisible('engine'))$('voiceStatus').textContent=error?speechEngineLabel()+' · '+error:speechEngineLabel()+' · '+u.rate.toFixed(2)+'x';wake();
        }
        u.onend=()=>finish();u.onerror=e=>finish(e.error);try{beginSpeechDucking();synth.resume();synth.speak(u);}catch(e){finish(e.message);}
        updateSync(t,u.rate);
    }
