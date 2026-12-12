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
        const lang=selected?.lang||speechLocale(testLanguage),base=lang.toLowerCase().split('-')[0],candidates=[],seen=new Set(),failures=[];
        function add(voice,locale){const key=JSON.stringify([voice?.voiceURI||'',locale]);if(seen.has(key))return;seen.add(key);candidates.push({voice,locale});}
        add(selected,lang);
        if(!strict)add(undefined,lang);
        const local=available.find(v=>v.localService&&v.lang?.toLowerCase().split('-')[0]===base&&v.voiceURI!==selected?.voiceURI);
        if(!strict&&local)add(local,local.lang);
        if(!strict)add(undefined,'');
        const describe=c=>c.voice?c.voice.name+' · '+c.voice.lang+' · '+(c.voice.localService?'Local':'Online'):(c.locale?'Mặc định · '+c.locale:'Mặc định trình duyệt · không ép ngôn ngữ');
        const recoverable=new Set(['synthesis-failed','synthesis-unavailable','voice-unavailable','language-unavailable','audio-busy','network']);
        function attempt(index){
            if(active||utterance||enabled&&!allowPaused){stopSystemVoicePreview();return;}
            const c=candidates[index],u=new pageWindow.SpeechSynthesisUtterance(text);let started=false;
            if(c.voice)u.voice=c.voice;if(c.locale)u.lang=c.locale;u.volume=ttsVolume;if(typeof preferredSpeechRate==='function')u.rate=preferredSpeechRate();
            systemVoicePreview=u;
            function finish(message){if(systemVoicePreview!==u)return;systemVoicePreview=null;u.onstart=u.onend=u.onerror=null;report(message);}
            function fail(error){
                if(systemVoicePreview!==u)return;
                failures.push(describe(c)+': '+error);
                if(!started&&recoverable.has(error)&&index+1<candidates.length){
                    u.onstart=u.onend=u.onerror=null;
                    report('Đang thử lại '+(index+2)+'/'+candidates.length+' · '+describe(candidates[index+1])+' · '+error);
                    try{synth.cancel();}catch{}
                    systemVoiceRetry=setTimeout(()=>{systemVoiceRetry=null;if(systemVoicePreview!==u)return;attempt(index+1);},220);
                    return;
                }
                finish('System TTS lỗi: '+failures.join(' | ')+' · '+available.length+' giọng khả dụng');
            }
            u.onstart=()=>{if(systemVoicePreview===u){started=true;report('Đang đọc thử · '+describe(c));}};
            u.onend=()=>{if(systemVoicePreview!==u)return;if(started&&provider&&!provider.voice&&c.voice&&testLanguage===voiceLanguage()&&c.voice.lang?.toLowerCase().split('-')[0]===speechLocale(voiceLanguage()).toLowerCase().split('-')[0])speechWorkingVoices.set(voiceLanguage(),c.voice.voiceURI);finish(index===0?'Nghe thử hoàn tất':'Nghe thử hoàn tất · '+describe(c)+(c.locale?'':' (chưa xác nhận đúng ngôn ngữ)'));};
            u.onerror=e=>fail(e.error);
            try{synth.resume();synth.speak(u);}catch(e){finish(e.message||String(e));}
        }
        attempt(0);
    }
    function systemSpeechAvailable(){return !!synth && typeof pageWindow.SpeechSynthesisUtterance==='function';}
    function clearAudioPlayer(){if(audioPlayer){audioPlayer.onended=audioPlayer.onerror=audioPlayer.onplaying=null;audioPlayer.pause();audioPlayer.removeAttribute('src');audioPlayer.load();audioPlayer=null;}if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}}
    function playCached(c,a,t){
        cursor++;active=c;if(a.played)audioHits++;a.played=true;audioUrl=URL.createObjectURL(a.blob);const p=new Audio(audioUrl);audioPlayer=p;p.volume=ttsVolume;p.preservesPitch=true;
        const plan=adaptVideo(c,t,a.duration);p.playbackRate=plan.targetSpeech;syncBeginSpeech(c,t,a.duration,p.playbackRate);lastAudioProvider=a.provider||currentTts()?.name||'Edge TTS';
        const finish=err=>{if(audioPlayer!==p)return;clearAudioPlayer();active=null;if(err)errors++;else completed++;syncFinishSpeech();wake();};
        let heard=false;p.onplaying=()=>{if(audioPlayer!==p||heard)return;heard=true;if(syncSpeech){syncSpeech.startedAt=performance.now();syncSpeech.startDrift=(video?.currentTime??t)-syncCueWindow(c).start;syncSpeech.pausedMs=0;}if(video?.paused||buffering)p.pause();};
        p.onended=()=>finish(false);p.onerror=()=>finish(true);beginSpeechDucking();p.play().then(()=>{if(audioPlayer===p&&(video?.paused||buffering))p.pause();}).catch(e=>{if(e?.name==='AbortError'&&(video?.paused||buffering))return;finish(true);});updateSync(t,p.playbackRate);
    }
    function releaseHold(){hold=null;restoreVideoRate();restoreDucking();}
    function playSystemSpeech(c,speechText,provider,primary,backup,t,now){
        const v=ttsSystemVoice(provider);
        if(translationNeeded()){const k=translationKey(c);if(spokenKeys.has(k))ramHits++;spokenKeys.add(k);if(spokenKeys.size>10000)spokenKeys.delete(spokenKeys.values().next().value);}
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
