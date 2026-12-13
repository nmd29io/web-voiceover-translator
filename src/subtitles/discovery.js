    let subtitleSourceMode='soft';
    try{const saved=localStorage.getItem('wv-subtitle-source');if(['soft','api','asr'].includes(saved))subtitleSourceMode=saved;}catch{}
    function applySubtitleSource(mode){
        if(!['soft','api','asr'].includes(mode))return;
        subtitleSourceMode=mode;try{localStorage.setItem('wv-subtitle-source',mode);}catch{}
        const info=mediaInfo?.key===videoKey()?mediaInfo:null;
        reset();subtitleRetry=0;
        if(info)mediaInfo=info;
        scheduleSubtitleDiscovery(0);
    }
    async function analyze(options={}) {
        if(busy||subtitleLoadToken)return false;
        const automatic=options?.automatic===true, key=videoKey();
        if(mediaInfo?.key!==key){
            if(subtitleSourceMode==='asr'&&typeof asrJob!=='undefined'&&asrJob?.key===key)return false;
            reset();
        }
        busy=true;$('load').disabled=true;const run=++analysisSequence,token=generation;
        const valid=()=>run===analysisSequence&&token===generation&&key===videoKey();
        try{
            const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);
            if(!valid())return false;
            $('contextMeta').textContent=[info.title,...(info.tags||[])].join(' | ');
            mediaInfo={...info,key};$('media').textContent=siteAdapter.describe(info);
            if(!automatic||!verified)status('Đang tìm phụ đề...');
            let found=[];
            if(subtitleSourceMode==='soft')found=await siteAdapter.getTracks(info,{key,valid,allowApi:$('api').checked,automatic});
            else if(subtitleSourceMode==='api'){const external=await externalSubtitleTrack(info,key,valid,!automatic);if(external)found=[external];}
            else if(subtitleSourceMode==='asr'){const generated=typeof asrTrackFor==='function'?asrTrackFor(key):null;if(generated)found=[generated];}
            if(!valid())return false;
            const old=new Map(tracks.map(t=>[subtitleTrackKey(t),t]));
            const previous=selectedTrackId||subtitleTrackKey(tracks[Number($('tracks').value)]);
            const unique=new Map();
            for(const raw of found){const id=subtitleTrackKey(raw);if(unique.has(id))continue;const prior=old.get(id);unique.set(id,{...raw,lan:normalizeLanguage(raw.lan)!=='und'?normalizeLanguage(raw.lan):languageFromLabel(raw.lan_doc),...(prior?.overrideLang?{overrideLang:prior.overrideLang}:{}),...(prior?.detectedLang&&!raw.detectedLang?{detectedLang:prior.detectedLang}:{})});}
            tracks=[...unique.values()];refreshTrackUI();
            if(!tracks.length){
                if(verified){restoreNativeCaptions();verified=null;segments=[];sentences=[];selectedTrackId='';loadedTrackRevision='';invalidateTranslation();stop();if(overlay){overlay.textContent='';overlay.style.display='none';}}
                $('verified').textContent='Đang chờ phụ đề';
                if(subtitleSourceMode==='soft')status('Chưa thấy softsub. Hãy bật CC hoặc chọn nguồn khác thủ công.');else if(subtitleSourceMode==='asr')status('Chọn model và nhấn Bắt đầu ASR.');
                return false;
            }
            const retained=tracks.findIndex(t=>subtitleTrackKey(t)===previous),index=retained>=0?retained:preferredSubtitleIndex(tracks);
            $('tracks').value=String(index);refreshTrackUI();
            const track=tracks[index];
            if(verified?.key===key&&selectedTrackId===subtitleTrackKey(track)&&loadedTrackRevision===subtitleTrackRevision(track)){updateStatusByCapture();return true;}
            if(asrAppendTrack(track,old.get(subtitleTrackKey(track)))){updateStatusByCapture();return true;}
            return await loadTrack(index,{automatic:true});
        }catch(e){if(valid())status(e.message);return false;}
        finally{if(run===analysisSequence){busy=false;$('load').disabled=false;}}
    }
    // Discovery is independent of the speech scheduler and never toggles a player's CC button.
    let subtitleDiscoveryStarted=false,subtitleDiscoveryTimer=null,subtitleDiscoveryDue=0,subtitleDiscoveryPaused=false;
    let subtitleDiscoveryKey='',subtitleRetry=0,subtitleScanQueued=false;
    const subtitleRetryDelays=[2000,5000,12000];
    function scheduleSubtitleDiscovery(delay=150){
        if(!subtitleDiscoveryStarted)return;
        subtitleScanQueued=true;
        if(subtitleDiscoveryPaused)return;
        const due=Date.now()+delay;
        if(subtitleDiscoveryTimer!==null){if(subtitleDiscoveryDue<=due)return;clearTimeout(subtitleDiscoveryTimer);}
        subtitleDiscoveryDue=due;subtitleDiscoveryTimer=setTimeout(async()=>{
            subtitleDiscoveryTimer=null;
            if(busy||subtitleLoadToken){scheduleSubtitleDiscovery(300);return;}
            subtitleScanQueued=false;
            const key=videoKey(),found=await analyze({automatic:true});
            if(key!==videoKey())return;
            const queued=subtitleScanQueued;
            if(found){subtitleRetry=0;}
            else if(subtitleSourceMode==='soft'&&!queued&&!verified&&subtitleRetry<subtitleRetryDelays.length){scheduleSubtitleDiscovery(subtitleRetryDelays[subtitleRetry++]);}
            if(queued)scheduleSubtitleDiscovery();
        },delay);
    }
    function refreshSubtitleDiscovery(){
        if(!subtitleDiscoveryStarted||subtitleDiscoveryPaused)return;
        const key=videoKey();
        if(key!==subtitleDiscoveryKey){subtitleDiscoveryKey=key;subtitleRetry=0;scheduleSubtitleDiscovery(300);}
        if(subtitleSourceMode==='soft')siteAdapter.poll?.();updateStatusByCapture();syncNativeCaptions();
    }
    function onSubtitleVideoChanged(){
        restoreNativeCaptions();
        if(!subtitleDiscoveryStarted)return;
        subtitleDiscoveryKey=videoKey();subtitleRetry=0;if(subtitleSourceMode==='soft')siteAdapter.poll?.();scheduleSubtitleDiscovery(250);
    }
    function installSubtitleDiscovery(){
        if(subtitleDiscoveryStarted)return;
        subtitleDiscoveryStarted=true;subtitleDiscoveryKey=videoKey();
        siteAdapter.subscribe?.(()=>{if(subtitleSourceMode==='soft')scheduleSubtitleDiscovery();});
        window.addEventListener('pagehide',restoreNativeCaptions);
        scheduleSubtitleDiscovery(200);
    }
    function pauseSubtitleDiscovery(){subtitleDiscoveryPaused=true;if(subtitleDiscoveryTimer!==null)clearTimeout(subtitleDiscoveryTimer);subtitleDiscoveryTimer=null;}
    function resumeSubtitleDiscovery(){subtitleDiscoveryPaused=false;if(subtitleScanQueued||!verified)scheduleSubtitleDiscovery(200);}

