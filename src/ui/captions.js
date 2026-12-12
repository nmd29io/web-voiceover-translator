    function refreshSubtitleApiOptions(change){
        const select=$('wvSubtitleProvider');if(!select)return;
        let selected=select.value;if(!select.options.length)try{selected=localStorage.getItem('wv-subtitle-api')||'';}catch{}
        const models=serviceProviders('subtitle').filter(p=>p.requests?.subtitle);
        select.replaceChildren(new Option('Không dùng',''),...models.map(p=>new Option(p.displayName,p.id)));
        select.value=models.some(p=>p.id===selected)?selected:'';
        if(selected!==select.value||(!change||change.changed.has(selected))&&(subtitleApiCache||subtitleApiController)){cancelSubtitleApi();if(typeof subtitleSourceMode!=='undefined'&&subtitleSourceMode==='api'&&typeof applySubtitleSource==='function')applySubtitleSource('api');}
    }
    function refreshTrackUI(){const sel=$('tracks'),old=sel.value;sel.replaceChildren(...tracks.map((t,i)=>new Option(trackLabel(t,i),String(i))));if([...sel.options].some(o=>o.value===old))sel.value=old;const track=tracks[Number(sel.value)];const lang=$('sourceLanguage');if(lang){const val=track?.overrideLang||'auto';lang.value=val;lang.disabled=!track;}const note=$('sourceLanguageInfo');if(note)note.textContent=track?'Ngôn ngữ: '+languageName(trackLanguage(track))+' ('+trackLanguage(track)+')'+(track.overrideLang?' · Thủ công':track.detectedLang?' · Nhận diện từ nội dung':''):'Chưa có phụ đề';}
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
    function applyOverlayStyle(){
        const cc=$('captionToggle');if(cc){cc.setAttribute('aria-pressed',String($('subVisible').checked));cc.title=$('subVisible').checked?'Ẩn phụ đề':'Hiện phụ đề';cc.setAttribute('aria-label',cc.title);}
        const style={fontFamily:$('subFont').value,fontWeight:$('subWeight').value,fontSize:$('subSize').value+'px',color:$('subColor').value,backgroundColor:$('subBg').value+Math.round(Number($('subOpacity').value)*2.55).toString(16).padStart(2,'0'),lineHeight:$('subSpacing').value,webkitTextStroke:$('subOutline').value+'px black',paintOrder:'stroke fill',width:$('subWidth').value+'%',left:'50%',transform:'translateX(-50%)',borderRadius:'4px',boxSizing:'border-box',padding:'3px 8px',whiteSpace:'pre-wrap',textAlign:'center'};
        if(overlay)Object.assign(overlay.style,style,{bottom:$('subBottom').value+'px',display:$('subVisible').checked&&overlay.textContent?'':'none'});
        const sample=$('captionSample');Object.assign(sample.style,style,{position:'absolute',bottom:'auto',top:'50%',transform:'translate(-50%,-50%)',maxHeight:'100%',overflow:'auto'});const original=segments[0]?.text||'Phụ đề gốc',translated=(sentences[0]&&translations.get(translationKey(sentences[0])))||'Bản dịch · '+languageName(targetLanguage());sample.textContent=($('subMode').value==='zh'?original:$('subMode').value==='both'?original+'\n'+translated:translated).slice(0,220);sample.hidden=!$('subVisible').checked;
        syncNativeCaptions();
    }
