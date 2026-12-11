    function tick() {
        if(!video || !verified || verified.key!==videoKey()){restoreNativeCaptions();return;}
        const t=video.currentTime, now=performance.now();syncNativeCaptions(); if(now>=nextCaption){nextCaption=now+100; let lo=0,hi=segments.length-1,i=-1;
        while(lo<=hi){const m=(lo+hi)>>1;if(segments[m].start<=t){i=m;lo=m+1;}else hi=m-1;}
        if(i>=0 && t>=segments[i].end)i=-1;
        const text=i<0||(!$('showMusic').checked&&isMusicCue(segments[i].text))?'':segments[i].text; let sl=0,sr=sentences.length-1,si=-1;while(sl<=sr){const m=(sl+sr)>>1;if(sentences[m].start<=t){si=m;sl=m+1;}else sr=m-1;}const sc=si>=0&&t<sentences[si].end?sentences[si]:null;const vi=$('translate').checked&&sc?translations.get(translationKey(sc)):null;if(overlay){const mode=$('subMode').value;const caption=mode==='zh'?text:mode==='both'?[text,vi].filter(Boolean).join('\n'):vi||text;if(overlay.textContent!==caption)overlay.textContent=caption;const display=$('subVisible').checked&&caption?'':'none';if(overlay.style.display!==display)overlay.style.display=display;}}
        if(now>=nextMetrics){$('debug').textContent=`Đã đọc: ${completed} | Quá hạn: ${skippedLate} | Thiếu audio khi phát: ${audioUnderruns} | Lỗi tạo audio: ${audioErrors} | Lỗi phát TTS: ${errors}`;
        }
        if(!video.seeking&&now>=nextTranslation){nextTranslation=now+500;prefetch(t);}
        if(now>=nextMetrics){nextMetrics=now+500;
            $('bufferDetail').textContent=$('translate').checked?`Buffer: ${bufferCues} / ${bufferCapacity(cueStart(t))} cue | Pending: ${new Set(pending.values()).size} | Cached: ${translations.size} | Batch: ${batchRequests} | Single: ${singleRequests} | Fallback: ${batchFallbacks}${translationError?' | Lỗi: '+translationError:''}`:'Dịch thuật đang tắt';
            $('translationStatus').textContent=translationError||($('translate').checked?'Dịch thuật đang bật':'Dịch thuật đang tắt');
        }
        if(!enabled||video.seeking){$('audioStats').textContent=enabled?'Đang tua':'TTS đang tắt';return;}
        if(now>=nextAudio){nextAudio=now+250;audioPrefetch(t);}
        if(active && utterance && speechDeadline && now>speechDeadline && !video.paused && !buffering){stop();errors++;$('voiceStatus').textContent='System TTS timeout';}
        if(active){
            if(audioPlayer&&!video.paused&&!buffering&&!audioPlayer.paused&&audioPlayer.readyState>=2&&Number.isFinite(audioPlayer.duration)){const remaining=Math.max(0,audioPlayer.duration-audioPlayer.currentTime);const target=clamp(remaining/Math.max(.25,(active.end-t)/Math.max(.1,video.playbackRate)),minRate(),maxRate());if(target>audioPlayer.playbackRate+.05)audioPlayer.playbackRate=target;}
            updateSync(t,audioPlayer?.playbackRate??utterance?.rate??1);
            return;
        }
        updateSync(t,lastSyncRate);
        if(video.paused||buffering||video.ended)return;
        while(cursor<sentences.length&&sentences[cursor].end<=t){cursor++;skippedLate++;}
        const c=sentences[cursor];if(!c||c.start>t+0.05)return;
        let speechText=c.text;
        if($('translate').checked){const translated=translations.get(translationKey(c));if(!translated){translate(c,bufferConfig.batchMax);if(t<c.end)return;cursor++;skippedLate++;return;}speechText=translated;}
        if(edgeEnabled()){const a=audioCache.get(audioKey(c,speechText));if(a){playCached(c,a,t);return;}requestAudio(c,speechText);if(!c.audioWaited){c.audioWaited=true;audioUnderruns++;}if(!$('speechFallback').checked){if(t>=c.end){cursor++;skippedLate++;}return;}}
        const v=voices.find(v=>v.voiceURI===$('voices').value);
        if(!systemSpeechAvailable()){$('voiceStatus').textContent='Web Speech không khả dụng';return;}
        if($('translate').checked){const k=translationKey(c);if(spokenKeys.has(k))ramHits++;spokenKeys.add(k);if(spokenKeys.size>10000)spokenKeys.delete(spokenKeys.values().next().value);}cursor++;active=c;
        const u=new pageWindow.SpeechSynthesisUtterance(speechText);utterance=u;
        if(v)u.voice=v;u.volume=ttsVolume;u.lang=v?.lang||({vi:'vi-VN',zh:'zh-CN',en:'en-US'}[voiceLanguage()]||voiceLanguage());
        const key=v?.voiceURI||'default:'+u.lang;const n=units(speechText);const cps=speedByVoice.get(key)||(/zh/i.test(u.lang)?4.5:12);
        adaptVideo(c,t,n/cps);
        const available=Math.max(.25,(c.end-Math.max(t,c.start))/Math.max(.1,video.playbackRate));
        u.volume=ttsVolume;u.rate=clamp(n/cps/available,minRate(),maxRate());
        let started=0,pausedAt=0,pausedTotal=0;speechDeadline=performance.now()+Math.max(10000,n/cps/u.rate*2000+5000);u.onstart=()=>{started=performance.now();speechDeadline=started+Math.max(10000,n/cps/u.rate*2000+5000);$('voiceStatus').textContent=speechEngineLabel()+' · '+(v?.name||u.lang+' mặc định');};
        u.onpause=()=>{pausedAt=performance.now();};u.onresume=()=>{if(pausedAt){const delta=performance.now()-pausedAt;pausedTotal+=delta;speechDeadline+=delta;}pausedAt=0;};
        function finish(error){if(utterance!==u)return;const elapsed=(performance.now()-started-pausedTotal)/1000;if(!error&&started&&elapsed>.2&&!pausedAt){const measured=n/elapsed/u.rate;speedByVoice.set(key,.8*cps+.2*clamp(measured,1,40));}if(error)errors++;else completed++;utterance=null;active=null;speechDeadline=0;releaseHold();$('voiceStatus').textContent=error?speechEngineLabel()+' · '+error:speechEngineLabel()+' · '+u.rate.toFixed(2)+'x';wake();}
        u.onend=()=>finish();u.onerror=e=>finish(e.error);try{synth.resume();synth.speak(u);}catch(e){finish(e.message);}
        updateSync(t,u.rate);
    }
    const events={volumechange:onVideoVolumeChange,timeupdate:()=>{renderVideoControls();wake();},durationchange:renderVideoControls,loadedmetadata:renderVideoControls,play:renderVideoControls,ratechange:onVideoRateChange,pause:()=>{renderVideoControls();if(utterance&&!hold)synth.pause();if(audioPlayer&&!hold)audioPlayer.pause();},playing:()=>{buffering=false;hold=null;if(utterance)synth.resume();if(audioPlayer)audioPlayer.play().catch(()=>{});},waiting:()=>{buffering=true;if(utterance&&!hold)synth.pause();if(audioPlayer&&!hold)audioPlayer.pause();},seeking:()=>{invalidateTranslation();stop(false);reposition();},seeked:()=>{buffering=false;reposition();},ended:()=>{stop(false);renderVideoControls();}};
