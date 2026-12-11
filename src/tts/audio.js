    let decodeContext=null;
    const audioCache=new Map(), audioJobs=new Map(), audioFailures=new Map();
    let audioEpoch=0,audioBytes=0,audioPlayer=null,audioUrl=null,audioHits=0,audioErrors=0,audioUnderruns=0,audioLatency=0,audioDuration=0,audioGenerated=0,audioWait=0;
    let edgeCooldownUntil=0,lastAudioError='';
    const edgeEnabled=()=> !!currentTts()||$('engine').value==='edge' && !!edgeVoiceCatalog[voiceLanguage()]?.length && !!$('edgeVoice').value;
    function audioKey(c,text){return JSON.stringify([mediaInfo?.key,voiceLanguage(),c.start,c.end,$('engine').value,currentTts()?.revision,currentTts()?.voice,$('edgeVoice').value,text]);}
    function cancelAudioJobs(){audioEpoch++;lastAudioError='';for(const j of audioJobs.values())j.abort();audioJobs.clear();audioFailures.clear();audioWait=0;}
    function clearAudioPlayer(){if(audioPlayer){audioPlayer.onended=audioPlayer.onerror=null;audioPlayer.pause();audioPlayer.removeAttribute('src');audioPlayer.load();audioPlayer=null;}if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}}
    let speedHold=null, preferredRate=null, videoVolume=null, ttsVolume=1;
    try{for(const k of ['video','tts']){const raw=localStorage.getItem('bili-ai-'+k+'-volume');if(raw!==null&&Number.isFinite(Number(raw))){if(k==='video')videoVolume=clamp(Number(raw),0,1);else ttsVolume=clamp(Number(raw),0,1);}}}catch{}
    function renderVolumes(){if(!$||!$('videoVolume'))return;const v=$('videoVolume'),t=$('ttsVolume');v.disabled=!video;v.value=String(Math.round((video?.volume??videoVolume??1)*100));t.value=String(Math.round(ttsVolume*100));$('videoVolumeOut').textContent=v.value+'%';$('ttsVolumeOut').textContent=t.value+'%';}
    function onVideoVolumeChange(){if(video){videoVolume=video.volume;try{localStorage.setItem('bili-ai-video-volume',String(videoVolume));}catch{}}renderVolumes();}
    try{const r=Number(localStorage.getItem('bili-ai-video-rate'));if(r>=.5&&r<=2)preferredRate=r;}catch{}
    function saveVideoRate(r){preferredRate=r;try{localStorage.setItem('bili-ai-video-rate',String(r));}catch{}}
    function formatVideoTime(t){if(!Number.isFinite(t)||t<0)return '--:--';const n=Math.floor(t);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');}
    function renderVideoControls(){if(!$||!$('videoPlay'))return;const p=$('videoPlay'),r=$('videoRate'),t=$('videoTime');const playing=!!video&&!video.paused&&!video.ended,rate=preferredRate??video?.playbackRate??1;p.disabled=!video;r.disabled=!video;if(![...r.options].some(o=>Number(o.value)===rate))r.add(new Option(rate+'x',String(rate)));r.value=String(rate);const label=playing?'Pause':'Play';p.title=label;p.setAttribute('aria-label',label);p.textContent=playing?'Ⅱ':'▶';const time=formatVideoTime(video?.currentTime)+' / '+formatVideoTime(video?.duration);if(t.textContent!==time)t.textContent=time;}
    const baseVideoRate=()=>speedHold&&speedHold.video===video?speedHold.base:(video?.playbackRate||1);
    const videoFloor=()=> $('adaptiveRate').checked?clamp(Number($('videoFloor').value)||80,50,100)/100:1;
    function adaptVideo(c,t,duration){
        const base=baseVideoRate(), slot=Math.max(0,c.end-Math.max(t,c.start));
        const target=Math.min(base,Math.max(base*videoFloor(),slot*maxRate()/Math.max(.001,duration)));
        if(target>=base-.005){restoreVideoRate();return;}
        if(!speedHold)speedHold={video,base,applied:target};
        speedHold.applied=target;video.playbackRate=target;
    }
    function restoreVideoRate(){const h=speedHold;speedHold=null;if(h&&Math.abs(h.video.playbackRate-h.applied)<.005)h.video.playbackRate=h.base;}
    function onVideoRateChange(){if(!video)return;if(speedHold&&Math.abs(video.playbackRate-speedHold.applied)>=.005)speedHold=null;if(!speedHold&&Math.abs(video.playbackRate-(preferredRate??1))>=.005)saveVideoRate(video.playbackRate);renderVideoControls();wake();}
    function requestAudio(c,text){const k=audioKey(c,text);if(Date.now()<edgeCooldownUntil||audioCache.has(k)||audioJobs.has(k)||audioJobs.size>=bufferConfig.audioParallel||(audioFailures.get(k)?.until||0)>Date.now())return;
        const epoch=audioEpoch,ctrl=new AbortController(),start=performance.now(),selectedProvider=currentTts();audioJobs.set(k,ctrl);
        let timer;const deadlineMs=selectedProvider?Math.max(1000,Math.min(300000,Number(selectedProvider.limits?.timeoutMs)||60000))+65000:20000;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{ctrl.abort();reject(Error('TTS hard timeout'));},deadlineMs);});
        (async()=>{try{const lib=typeof EdgeTTS!=='undefined'?EdgeTTS:pageWindow.EdgeTTS; if(!lib&&!selectedProvider)throw Error('EdgeTTS library unavailable');
            const p=selectedProvider;const result=await Promise.race([deadline,p?customTtsAudio(p,text,ctrl.signal):new lib().generate(text,$('edgeVoice').value,{rate:'0%',outputFormat:'audio-24khz-48kbitrate-mono-mp3',signal:ctrl.signal})]);
            if(ctrl.signal.aborted||epoch!==audioEpoch)return;
            const blob=result instanceof Blob?result:new Blob([result.audio],{type:'audio/mpeg'});if(!blob.size)throw Error('Empty audio');
            const ac=decodeContext||(decodeContext=new AudioContext());const decoded=await Promise.race([deadline,ac.decodeAudioData(await blob.arrayBuffer())]);const duration=decoded.duration;
            if(epoch!==audioEpoch||ctrl.signal.aborted)return;
            if(blob.size>cacheLimit())throw Error('Audio too large');
            while(audioBytes+blob.size>cacheLimit()&&audioCache.size){const old=audioCache.keys().next().value;audioBytes-=audioCache.get(old).blob.size;audioCache.delete(old);}
            audioCache.set(k,{blob,duration,end:c.end,media:videoKey(),played:false});audioBytes+=blob.size;audioGenerated++;audioLatency+=performance.now()-start;audioDuration+=duration;audioFailures.delete(k);lastAudioError='';nextAudio=0;
        }catch(e){if(epoch===audioEpoch){lastAudioError=serviceRedact(e.message||String(e),selectedProvider||{});audioErrors++;if(/websocket|network|timeout|socket/i.test(String(e)))edgeCooldownUntil=Date.now()+30000;const count=(audioFailures.get(k)?.count||0)+1;audioFailures.set(k,{count,until:Date.now()+(count>=3?60000:2000)});console.warn('[Web Voice-over] Audio TTS',lastAudioError);}}finally{clearTimeout(timer);if(audioJobs.get(k)===ctrl){audioJobs.delete(k);nextAudio=0;wake();}}})();
    }
    function audioPrefetch(t){if(!edgeEnabled()){ $('audioStats').textContent='Audio buffer đang tắt';return;}
        const start=cueStart(t),limit=sharedEnd(start);
        let first=null;
        for(let i=start;i<limit;i++){const c=sentences[i];if(c.end<=t)continue;const text=$('translate').checked?translations.get(translationKey(c)):c.text;const a=text&&audioCache.get(audioKey(c,text));if(!a){if(first===null)first=i-start;if(text)requestAudio(c,text);}}
        const continuous=first??(limit-start);
        $('audioStats').textContent=`Audio buffer: ${continuous} / ${bufferCapacity(start)} cue | Pending: ${audioJobs.size} | RAM: ${(audioBytes/1048576).toFixed(2)} / ${bufferConfig.audioMB} MB${lastAudioError?' | Lỗi audio: '+lastAudioError:''}`;
    }
    let lastSyncRate=1;
    function updateSync(t,rate=lastSyncRate){lastSyncRate=rate;const lag=active?Math.max(0,t-active.end):0;const text=`TTS lag: ${lag.toFixed(1)}s | ${rate.toFixed(2)}x | Video: ${(video?.playbackRate||1).toFixed(2)}x`;if($('sync').textContent!==text)$('sync').textContent=text;}
    function playCached(c,a,t){cursor++;active=c;if(a.played)audioHits++;a.played=true;audioUrl=URL.createObjectURL(a.blob);const p=new Audio(audioUrl);audioPlayer=p;p.volume=ttsVolume;p.preservesPitch=true;adaptVideo(c,t,a.duration);p.playbackRate=clamp(a.duration/Math.max(.25,(c.end-Math.max(t,c.start))/Math.max(.1,video.playbackRate)),minRate(),maxRate());
        const finish=err=>{if(audioPlayer!==p)return;clearAudioPlayer();active=null;if(err)errors++;else completed++;releaseHold();wake();};p.onended=()=>finish(false);p.onerror=()=>finish(true);p.play().catch(()=>finish(true));updateSync(t,p.playbackRate);}
    function releaseHold(){hold=null;restoreVideoRate();}
