    function bind(){
        const v=siteAdapter.selectVideo();if(v===video)return;
        restoreNativeCaptions();
        if(video)Object.entries(events).forEach(([k,f])=>video.removeEventListener(k,f));
        stopVoicePreviews();$('wvServiceManager')?.stopTests?.();stop(false);last=-1;video=v;buffering=false;reposition();
        if(overlay)overlay.remove();overlay=null;
        if(!v){renderVideoControls();renderVolumes();onSubtitleVideoChanged();return;}
        if(preferredRate!==null)v.playbackRate=preferredRate;
        if(videoVolume!==null){try{v.volume=videoVolume;}catch{}}
        renderVideoControls();renderVolumes();Object.entries(events).forEach(([k,f])=>v.addEventListener(k,f));
        const parent=v.closest('.bpx-player-container')||v.parentElement||v.getRootNode().host;
        if(parent){
            overlay=document.createElement('div');overlay.dataset.wvCaption='true';
            overlay.style.cssText='position:absolute;bottom:65px;left:5%;width:90%;text-align:center;color:white;font:600 16px Arial;line-height:1.35;overflow-wrap:anywhere;white-space:pre-wrap;text-shadow:0 2px 4px black;pointer-events:none;z-index:999';
            if(getComputedStyle(parent).position==='static')parent.style.position='relative';
            parent.append(overlay);applyOverlayStyle();
        }
        onSubtitleVideoChanged();
    }
