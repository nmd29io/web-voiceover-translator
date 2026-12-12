    // The media engine owns one watchdog. UI work is optional and never gates playback.
    // Media/request callbacks wake it immediately; this timer only recovers missed events.
    let runtimeUI=null,runtimeTimer=null,runtimeTimerAt=0,runtimeRunning=false,runtimeSuspended=false;
    let runtimeNextBind=0,runtimeNextDiscovery=0,runtimeNextLayout=0,runtimeNextRender=0;
    let runtimeResizeObserver=null,runtimeObservedVideo=null,runtimeWasFrozen=false,runtimeResumePoint=null;
    let tickQueued=false,runtimeLastErrorAt=-Infinity;
    function wake(){if(tickQueued)return;tickQueued=true;queueMicrotask(()=>{tickQueued=false;if(typeof runtimeRunning!=='undefined'&&runtimeRunning)runRuntimeCycle();else tick();});}
    function uiVisible(){return document.hidden!==true&&!!root&&!root.host?.hidden&&!!runtimeUI?.layout?.busy();}
    function uiPageVisible(id){
        if(!uiVisible())return false;
        const page=runtimeUI.layout.currentPage?.()||'';
        return (Array.isArray(id)?id:[id]).some(name=>page===name||page.startsWith(name+'-'));
    }
    function runtimeDelay(){
        if(!video||video.ended)return document.hidden?5000:1500;
        if(video.paused)return document.hidden?5000:1000;
        return document.hidden?500:250;
    }
    function scheduleRuntime(delay=runtimeDelay()){
        if(!runtimeRunning||runtimeSuspended)return;
        const due=performance.now()+Math.max(0,delay);
        if(runtimeTimer!==null&&runtimeTimerAt<=due)return;
        if(runtimeTimer!==null)clearTimeout(runtimeTimer);
        runtimeTimerAt=due;
        runtimeTimer=setTimeout(()=>{runtimeTimer=null;runtimeTimerAt=0;runRuntimeCycle();},Math.max(0,delay));
    }
    function runtimeGeometryChanged(){
        if(document.hidden||runtimeSuspended)return;
        runtimeNextLayout=0;scheduleRuntime(0);
    }
    function observeRuntimeVideo(){
        if(video===runtimeObservedVideo)return;
        runtimeResizeObserver?.disconnect();runtimeObservedVideo=video;
        if(!video||typeof ResizeObserver!=='function')return;
        runtimeResizeObserver??=new ResizeObserver(runtimeGeometryChanged);
        runtimeResizeObserver.observe(video);
    }
    function runRuntimeCycle(){
        if(!runtimeRunning||runtimeSuspended)return;
        try{
        const now=performance.now(),visible=document.hidden!==true,key=videoKey();
        if(key!==route){
            route=key;reset();siteAdapter.resetCapture(key);updateStatusByCapture();
            status('Video đã đổi; đang xác minh phụ đề…');
            clearTimeout(autoTimer);autoTimer=setTimeout(()=>{if(!runtimeSuspended&&videoKey()===key)analyze({automatic:true});},300);
            runtimeNextBind=runtimeNextDiscovery=0;
        }
        if(!video||!video.isConnected||now>=runtimeNextBind){
            runtimeNextBind=now+(visible?1000:5000);bind();observeRuntimeVideo();
        }
        if(now>=runtimeNextDiscovery){
            // Native track/network events still discover new subtitles immediately.
            // Stable hidden media need only a sparse fallback probe.
            runtimeNextDiscovery=now+(verified?(visible?5000:30000):(visible?1000:5000));
            refreshSubtitleDiscovery();
        }
        if(typeof asrDispatch==='function'&&typeof asrJob!=='undefined')asrDispatch(asrJob);
        tick();
        if(visible){
            if(now>=runtimeNextLayout){runtimeNextLayout=now+1000;runtimeUI?.mount?.();}
            if(uiVisible()&&now>=runtimeNextRender){
                runtimeNextRender=now+500;renderVolumes();renderVideoControls();runtimeUI.layout.refresh();renderMetrics();
            }
        }
        }catch(e){
            const now=performance.now();if(now-runtimeLastErrorAt>=5000){runtimeLastErrorAt=now;console.warn('[Web Voice-over] Runtime cycle failed',e?.name||'Error');}
        }finally{scheduleRuntime();}
    }
    function suspendRuntime(){
        if(runtimeSuspended)return;
        runtimeSuspended=true;runtimeWasFrozen=true;
        runtimeResumePoint={key:videoKey(),items:sentences,cursor,time:video?.currentTime||0};
        if(runtimeTimer!==null)clearTimeout(runtimeTimer);runtimeTimer=null;runtimeTimerAt=0;
        clearTimeout(autoTimer);if(typeof cancelAsr==='function')cancelAsr();pauseSubtitleDiscovery();suspendCaptionPresentation();
        if(typeof stopVoicePreviews==='function')stopVoicePreviews();
        if(typeof $==='function')$('wvServiceManager')?.stopTests?.();
        // Successful translation/audio cache entries survive a browser freeze/BFCache.
        // Abort pending work so thawing cannot play stale responses or dead queued jobs.
        invalidateTranslation();stop(false);
        runtimeResizeObserver?.disconnect();runtimeObservedVideo=null;
        runtimeUI?.layout?.close();
        if(decodeContext){const old=decodeContext;decodeContext=null;old.close?.().catch(()=>{});}
    }
    function resumeRuntime(){
        if(!runtimeRunning)return;
        runtimeSuspended=false;
        runtimeNextBind=runtimeNextDiscovery=runtimeNextLayout=runtimeNextRender=0;
        nextTranslation=nextAudio=nextCaption=nextMetrics=0;
        if(runtimeWasFrozen){
            runtimeWasFrozen=false;const previous=runtimeResumePoint;runtimeResumePoint=null;
            reposition();
            // A thaw is not a seek: never replay an already consumed utterance.
            // Actual seeking (including a loop/backward jump while frozen) resets this guard.
            if(previous&&previous.key===videoKey()&&previous.items===sentences&&(video?.currentTime||0)>=previous.time-.25)cursor=Math.max(cursor,previous.cursor);
        }
        resumeSubtitleDiscovery();scheduleRuntime(0);
    }
    function runtimeMediaSeeked(){runtimeResumePoint=null;}
    function runtimeVisibilityChanged(){
        if(document.hidden){
            // Hiding a page is not a stop command. Audio, translation and sync continue.
            suspendCaptionPresentation();if(typeof stopBufferPreview==='function')stopBufferPreview();
        }else{
            nextCaption=nextMetrics=0;runtimeNextBind=runtimeNextLayout=runtimeNextRender=0;
            runtimeNextDiscovery=0;
        }
        if(runtimeTimer!==null)clearTimeout(runtimeTimer);runtimeTimer=null;runtimeTimerAt=0;
        scheduleRuntime(0);
    }
    function installBackgroundRuntime(ui){
        if(runtimeRunning)return;
        runtimeUI=ui;runtimeRunning=true;
        document.addEventListener('visibilitychange',runtimeVisibilityChanged);
        document.addEventListener('freeze',suspendRuntime);
        document.addEventListener('resume',resumeRuntime);
        window.addEventListener('pagehide',suspendRuntime);
        window.addEventListener('pageshow',resumeRuntime);
        root.addEventListener('wv-ui-change',()=>{
            runtimeNextLayout=runtimeNextRender=nextMetrics=0;
            if(uiVisible()){renderVolumes();renderVideoControls();updateStatusByCapture();}
            scheduleRuntime(0);
        });
        scheduleRuntime(0);
    }
