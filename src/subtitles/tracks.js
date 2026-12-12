    function trackLanguage(t){return t?.overrideLang||t?.detectedLang||normalizeLanguage(t?.lan);}
    function trackLabel(t,i){const lang=trackLanguage(t),name=t.lan_doc||'Phụ đề '+(i+1);return name+' · '+languageName(lang)+' ('+lang+')'+(t.source?' · '+t.source:'');}
    function subtitleTrackKey(t){return t?.uid||t?.subtitle_url||String(t?.id??'')+'|'+(t?.source||'')+'|'+(t?.lan||'')+'|'+(t?.lan_doc||'');}
    function subtitleTrackRevision(t){return String(t?.revision??'');}
    function preferredSubtitleIndex(items){
        let preferred='';try{preferred=localStorage.getItem('wv-source-language-preference')||'';}catch{}
        let best=0,score=-1;
        items.forEach((t,i)=>{const lang=trackLanguage(t),n=(preferred&&lang===preferred?1000:0)+(t.native?.mode==='showing'?200:0)+(t.default?100:0)+(siteAdapter.id==='bilibili'&&/^zh/.test(lang)?20:0);if(n>score){best=i;score=n;}});
        return best;
    }
    async function loadTrack(i,options={}) {
        const track=tracks[i],key=videoKey();
        if(!track)return false;
        if(subtitleLoadToken&&selectedTrackId===subtitleTrackKey(track)&&mediaInfo?.key===key)return false;
        $('tracks').value=String(i);selectedTrackId=subtitleTrackKey(track);
        if(options.automatic!==true){const lang=trackLanguage(track);if(lang!=='und')try{localStorage.setItem('wv-source-language-preference',lang);}catch{}}
        const token=++generation;subtitleLoadToken=token;restoreNativeCaptions();verified=null;$('verified').textContent='Đang xác minh — TTS khóa';
        invalidateTranslation();stop();last=-1;segments=[];sentences=[];cursor=0;
        if(overlay){overlay.textContent='';overlay.style.display='none';}
        try{
            status('Đang tải phụ đề...');const info=mediaInfo;
            if(!info||info.key!==key)throw Error('Subtitle identity mismatch');
            const cues=(track.externalApi||track.generatedAsr)?(track.identity===key?track.cues:[]):await siteAdapter.getCues(track,info);
            if(token!==generation||key!==videoKey())return false;
            segments=cues.filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.end>s.start&&s.text).sort((a,b)=>a.start-b.start);
            const rawCount=segments.length,duration=Number(info.duration),limit=Number.isFinite(duration)&&duration>0?duration:Infinity;
            const outside=segments.filter(c=>c.end<=0||c.start>=limit||c.start< -2||c.end>limit+2).length;
            if(!rawCount||outside/rawCount>0.2){segments=[];throw Error(`Timeline không hợp lệ: ${outside}/${rawCount} cue ngoài phạm vi, video ${duration}s`);}
            segments=segments.filter(c=>c.end>0&&c.start<limit&&c.start>=-2&&c.end<=limit+2).map(c=>({...c,start:Math.max(0,c.start),end:Math.min(limit,c.end)})).filter(c=>c.end>c.start);
            if(!segments.length)throw Error('Timeline không hợp lệ: không còn cue hợp lệ');
            if(trackLanguage(track)==='und'){const guess=inferSubtitleLanguage(segments);if(guess!=='und')track.detectedLang=guess;}
            refreshTrackUI();loadedTrackRevision=subtitleTrackRevision(track);verified={key,trackId:selectedTrackId};
            $('verified').textContent=`Đã xác minh | ${track.source} | ${siteAdapter.id}`;
            loadVoices();rebuildSpeech();nextTranslation=nextAudio=nextCaption=0;syncNativeCaptions();wake();return true;
        }catch(e){if(token===generation){status(e.message);$('verified').textContent='Chưa tải được phụ đề';}return false;}
        finally{if(subtitleLoadToken===token)subtitleLoadToken=0;}
    }
