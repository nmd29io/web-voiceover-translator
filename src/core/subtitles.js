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
            else if(!queued&&!verified&&subtitleRetry<subtitleRetryDelays.length){scheduleSubtitleDiscovery(subtitleRetryDelays[subtitleRetry++]);}
            if(queued)scheduleSubtitleDiscovery();
        },delay);
    }
    function refreshSubtitleDiscovery(){
        if(!subtitleDiscoveryStarted||subtitleDiscoveryPaused)return;
        const key=videoKey();
        if(key!==subtitleDiscoveryKey){subtitleDiscoveryKey=key;subtitleRetry=0;scheduleSubtitleDiscovery(300);}
        siteAdapter.poll?.();updateStatusByCapture();syncNativeCaptions();
    }
    function onSubtitleVideoChanged(){
        restoreNativeCaptions();
        if(!subtitleDiscoveryStarted)return;
        subtitleDiscoveryKey=videoKey();subtitleRetry=0;siteAdapter.poll?.();scheduleSubtitleDiscovery(250);
    }
    function installSubtitleDiscovery(){
        if(subtitleDiscoveryStarted)return;
        subtitleDiscoveryStarted=true;subtitleDiscoveryKey=videoKey();
        siteAdapter.subscribe?.(()=>scheduleSubtitleDiscovery());
        window.addEventListener('pagehide',restoreNativeCaptions);
        scheduleSubtitleDiscovery(200);
    }
    function pauseSubtitleDiscovery(){subtitleDiscoveryPaused=true;if(subtitleDiscoveryTimer!==null)clearTimeout(subtitleDiscoveryTimer);subtitleDiscoveryTimer=null;}
    function resumeSubtitleDiscovery(){subtitleDiscoveryPaused=false;if(subtitleScanQueued||!verified)scheduleSubtitleDiscovery(200);}

    // Preserve subtitle data. Native tracks remain readable in hidden mode; only renderer
    // visibility is changed for custom players. Restore only values still owned by us.
    const hiddenNativeTracks=new Map(),hiddenCaptionNodes=new Map();
    let captionOwner=null,captionRoot=null,captionObserver=null,captionScanAt=0,captionSyncing=false;
    const captionRendererSelector='.vjs-text-track-display,.plyr__captions,.shaka-text-container,.jw-captions,.dplayer-subtitle,.bpx-player-subtitle,.bilibili-player-video-subtitle,.ytp-caption-window-container';
    function nativeCaptionScope(v){
        const known=v?.closest?.('.video-js,.plyr,.shaka-video-container,.jwplayer,.dplayer,.bpx-player-container,.bilibili-player,.html5-video-player');
        if(known)return known;
        let node=v?.parentElement,best=node;
        for(let i=0;i<3&&node&&node!==document.body&&node!==document.documentElement;i++,node=node.parentElement){
            if(node.querySelectorAll('video').length>1)break;
            best=node;if(node.querySelector(captionRendererSelector))return node;
        }
        return best===document.body||best===document.documentElement?null:best;
    }
    function restoreNativeCaptions(){
        captionObserver?.disconnect();captionObserver=null;
        for(const [track,old]of hiddenNativeTracks){try{if(track.mode==='hidden')track.mode=old;}catch{}}
        hiddenNativeTracks.clear();
        for(const [node,old]of hiddenCaptionNodes){if(node.style.getPropertyValue('visibility')==='hidden'&&node.style.getPropertyPriority('visibility')==='important'){
            if(old.value)node.style.setProperty('visibility',old.value,old.priority);else node.style.removeProperty('visibility');
        }}
        hiddenCaptionNodes.clear();captionOwner=captionRoot=null;captionScanAt=0;
    }
    function suspendCaptionPresentation(){captionObserver?.disconnect();captionObserver=null;captionRoot=null;captionScanAt=0;}
    function syncNativeCaptions(){
        if(captionSyncing||document.hidden)return;
        const replace=!!video&&verified?.key===videoKey()&&segments.length>0&&!!overlay?.isConnected&&!!$('subVisible')?.checked;
        if(!replace){if(captionOwner||hiddenNativeTracks.size||hiddenCaptionNodes.size)restoreNativeCaptions();return;}
        captionSyncing=true;
        try{
            if(captionOwner!==video){restoreNativeCaptions();captionOwner=video;}
            const list=Array.from(video.textTracks||[]).filter(t=>['subtitles','captions'].includes(t.kind));
            for(const [track]of hiddenNativeTracks){if(!list.includes(track)||track.mode!=='hidden')hiddenNativeTracks.delete(track);}
            for(const track of list){if(track.mode==='showing'){hiddenNativeTracks.set(track,'showing');try{track.mode='hidden';}catch{hiddenNativeTracks.delete(track);}}}
            const now=performance.now();if(now<captionScanAt)return;captionScanAt=now+500;
            const scope=nativeCaptionScope(video);
            if(scope!==captionRoot){captionObserver?.disconnect();captionRoot=scope;
                if(scope&&typeof MutationObserver==='function'){captionObserver=new MutationObserver(()=>{captionScanAt=0;syncNativeCaptions();});captionObserver.observe(scope,{childList:true,subtree:true});}
            }
            if(!scope)return;
            for(const node of scope.querySelectorAll(captionRendererSelector)){
                if(node===overlay||node.contains(overlay)||node.contains(video))continue;
                if(!hiddenCaptionNodes.has(node))hiddenCaptionNodes.set(node,{value:node.style.getPropertyValue('visibility'),priority:node.style.getPropertyPriority('visibility')});
                node.style.setProperty('visibility','hidden','important');
            }
            for(const [node]of hiddenCaptionNodes){if(!node.isConnected)hiddenCaptionNodes.delete(node);}
        }finally{captionSyncing=false;}
    }
