    let lastStatusLog='',lastStatusLogAt=0;
    function status(t) {
        if ($&&$('status')?.textContent!==t) $('status').textContent=t;
        if(typeof debugCaptureEnabled==='function'&&debugCaptureEnabled()&&(t!==lastStatusLog||Date.now()-lastStatusLogAt>5000)){
            lastStatusLog=t;lastStatusLogAt=Date.now();console.log('[Web Voice-over]',t);
        }
    }
    function updateStatusByCapture() { if(!$||(typeof uiVisible==='function'&&!uiVisible()))return;const text=siteAdapter.capture();if($('capture').textContent!==text)$('capture').textContent=text; }
    let speechDeadline=0;
    function stop(resume=true) { if(typeof ttsCueFallbacks!=='undefined')ttsCueFallbacks=new WeakSet(); if(typeof stopBufferPreview==='function')stopBufferPreview(); speechDeadline=0; clearAudioPlayer(); audioWait=0; utterance = null; active=null; synth?.cancel(); synth?.resume(); releaseHold(resume); if(typeof resetSyncPlayback==='function')resetSyncPlayback(); }
    let analysisSequence=0, subtitleLoadToken=0, selectedTrackId='', loadedTrackRevision='';
    function reset() {
        cancelSubtitleApi();
        restoreNativeCaptions();
        verified=null; mediaInfo=null; selectedTrackId=''; loadedTrackRevision=''; subtitleLoadToken=0; analysisSequence++;
        if($){$('contextMeta').textContent='';$('verified').textContent='Chưa xác minh — TTS khóa';}
        invalidateTranslation(); ++generation; stop(false); segments=[]; sentences=[]; cursor=0;
        skippedMusic=completed=errors=skippedLate=0; tracks=[]; last=-1; busy=false;
        if($){$('tracks').replaceChildren();if($('sourceLanguage')){$('sourceLanguage').value='auto';$('sourceLanguage').disabled=true;}
            if($('sourceLanguageInfo'))$('sourceLanguageInfo').textContent='Chưa có phụ đề';$('load').disabled=false;}
        if(overlay){overlay.textContent='';overlay.style.display='none';}
    }
    // External subtitle fallback is opt-in, per site, with one cached attempt per media/configuration.
    let subtitleApiController=null,subtitleApiCache=null,subtitleApiEpoch=0;
    function cancelSubtitleApi(){subtitleApiEpoch++;subtitleApiController?.abort();subtitleApiController=null;subtitleApiCache=null;}
    function subtitleApiContext(info){
        const url=new URL(location.href);url.hash='';url.username='';url.password='';
        // Only keep ordinary video identifiers; do not send arbitrary signed or session query parameters.
        for(const name of [...url.searchParams.keys()])if(!['v','p','t','id','video','video_id','bvid','aid','cid','episode','ep'].includes(name))url.searchParams.delete(name);
        // Never include a media URL or cookies automatically.
        return {videoUrl:url.href,videoId:info.bvid||info.aid||'',cid:info.cid||'',sourceLanguage:'',targetLanguage:targetLanguage()};
    }
    async function externalSubtitleTrack(info,key,valid,force=false){
        const id=$('wvSubtitleProvider')?.value,p=serviceProviderFor(id);
        if(!p||p.kind!=='subtitle'||!p.requests?.subtitle)return null;
        const signature=JSON.stringify([key,id,p.revision,targetLanguage()]);
        if(!force&&subtitleApiCache?.signature===signature){if(!subtitleApiCache.track&&subtitleApiCache.error)status(subtitleApiCache.error);return subtitleApiCache.track;}
        subtitleApiController?.abort();const ctrl=new AbortController(),epoch=++subtitleApiEpoch;subtitleApiController=ctrl;
        subtitleApiCache={signature,track:null};
        const current=()=>valid()&&epoch===subtitleApiEpoch&&!ctrl.signal.aborted&&$('wvSubtitleProvider')?.value===id;
        try{
            status('Đang lấy phụ đề qua '+p.displayName+'…');
            const data=await requestServiceData(p,'subtitle',subtitleApiContext(info),ctrl.signal);
            if(!current())return null;
            const cues=serviceSubtitleCues(data,p.requests.subtitle.timeUnit);
            let hash=2166136261;for(const cue of cues){const value=JSON.stringify([cue.start,cue.end,cue.text]);for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);}
            const track={uid:'external:'+id,revision:p.revision+':'+(hash>>>0).toString(36),identity:key,externalApi:true,lan:'und',lan_doc:p.displayName,source:'API phụ đề',cues};
            subtitleApiCache={signature,track};return track;
        }catch(e){if(current()){const error='API phụ đề: '+serviceRedact(e.message,p);subtitleApiCache={signature,track:null,error};status(error);}return null;}
        finally{if(subtitleApiController===ctrl)subtitleApiController=null;}
    }
    function refreshSubtitleApiOptions(change){
        const select=$('wvSubtitleProvider');if(!select)return;
        let selected=select.value;if(!select.options.length)try{selected=localStorage.getItem('wv-subtitle-api')||'';}catch{}
        const models=serviceProviders('subtitle').filter(p=>p.requests?.subtitle);
        select.replaceChildren(new Option('Không dùng',''),...models.map(p=>new Option(p.displayName,p.id)));
        select.value=models.some(p=>p.id===selected)?selected:'';
        if(selected!==select.value||(!change||change.changed.has(selected))&&(subtitleApiCache||subtitleApiController)){cancelSubtitleApi();if(typeof scheduleSubtitleDiscovery==='function')scheduleSubtitleDiscovery();}
    }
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
    function refreshTrackUI(){const sel=$('tracks'),old=sel.value;sel.replaceChildren(...tracks.map((t,i)=>new Option(trackLabel(t,i),String(i))));if([...sel.options].some(o=>o.value===old))sel.value=old;const track=tracks[Number(sel.value)];const lang=$('sourceLanguage');if(lang){const val=track?.overrideLang||'auto';lang.value=val;lang.disabled=!track;}const note=$('sourceLanguageInfo');if(note)note.textContent=track?'Ngôn ngữ: '+languageName(trackLanguage(track))+' ('+trackLanguage(track)+')'+(track.overrideLang?' · Thủ công':track.detectedLang?' · Nhận diện từ nội dung':''):'Chưa có phụ đề';}
    async function analyze(options={}) {
        if(busy||subtitleLoadToken)return false;
        const automatic=options?.automatic===true, key=videoKey();
        if(mediaInfo?.key!==key)reset();
        busy=true;$('load').disabled=true;const run=++analysisSequence,token=generation;
        const valid=()=>run===analysisSequence&&token===generation&&key===videoKey();
        try{
            const info=mediaInfo?.key===key?mediaInfo:await siteAdapter.getMedia(valid);
            if(!valid())return false;
            $('contextMeta').textContent=[info.title,...(info.tags||[])].join(' | ');
            mediaInfo={...info,key};$('media').textContent=siteAdapter.describe(info);
            if(!automatic||!verified)status('Đang tìm phụ đề...');
            let found=await siteAdapter.getTracks(info,{key,valid,allowApi:$('api').checked,automatic});
            if(!valid())return false;
            if(!found.length&&$('wvSubtitleProvider')?.value){
                const external=await externalSubtitleTrack(info,key,valid,!automatic);
                if(external)found=[external];
            }
            if(!valid())return false;
            const old=new Map(tracks.map(t=>[subtitleTrackKey(t),t]));
            const previous=selectedTrackId||subtitleTrackKey(tracks[Number($('tracks').value)]);
            const unique=new Map();
            for(const raw of found){const id=subtitleTrackKey(raw);if(unique.has(id))continue;const prior=old.get(id);unique.set(id,{...raw,lan:normalizeLanguage(raw.lan)!=='und'?normalizeLanguage(raw.lan):languageFromLabel(raw.lan_doc),...(prior?.overrideLang?{overrideLang:prior.overrideLang}:{}),...(prior?.detectedLang&&!raw.detectedLang?{detectedLang:prior.detectedLang}:{})});}
            tracks=[...unique.values()];refreshTrackUI();
            if(!tracks.length){
                if(verified){restoreNativeCaptions();verified=null;segments=[];sentences=[];selectedTrackId='';loadedTrackRevision='';invalidateTranslation();stop();if(overlay){overlay.textContent='';overlay.style.display='none';}}
                $('verified').textContent='Đang chờ phụ đề';
                if(!$('wvSubtitleProvider')?.value)status('Chưa thấy nguồn phụ đề. Đang tự theo dõi; một số trang chỉ tải nguồn sau khi bật CC.');
                return false;
            }
            const retained=tracks.findIndex(t=>subtitleTrackKey(t)===previous),index=retained>=0?retained:preferredSubtitleIndex(tracks);
            $('tracks').value=String(index);refreshTrackUI();
            const track=tracks[index];
            if(verified?.key===key&&selectedTrackId===subtitleTrackKey(track)&&loadedTrackRevision===subtitleTrackRevision(track)){updateStatusByCapture();return true;}
            return await loadTrack(index,{automatic:true});
        }catch(e){if(valid())status(e.message);return false;}
        finally{if(run===analysisSequence){busy=false;$('load').disabled=false;}}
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
            const cues=track.externalApi?(track.identity===key?track.cues:[]):await siteAdapter.getCues(track,info);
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
    function setTtsEnabled(value){
        if(value){if(typeof stopVoicePreviews==='function')stopVoicePreviews();$('wvServiceManager')?.stopTests?.();}
        enabled=!!value;$('ttsToggle').setAttribute('aria-checked',String(enabled));nextAudio=0;
        if(enabled){synth?.resume();loadVoices();reposition();wake();}
        else{cancelAudioJobs();stop();$('audioStats').textContent='TTS đang tắt';}
        renderMetrics();
    }
    function voiceLanguage(){const lang=$('translate').checked?targetLanguage():sourceLanguage();return lang==='und'?(normalizeLanguage(navigator.language)==='und'?'en':normalizeLanguage(navigator.language)):lang;}
    function voiceBase(){return voiceLanguage().split('-')[0];}
    function systemSpeechAvailable(){return !!synth && typeof pageWindow.SpeechSynthesisUtterance==='function';}
    function speechEngineLabel(){return $('engine').value==='speech'?'Web Speech':'System TTS (Web Speech)';}
    function loadVoices() {
        const lang=voiceLanguage(), select=$('voices');
        let old=null;try{old=localStorage.getItem('bili-ai-voice-'+lang);}catch{}
        voices=Array.from(synth?.getVoices?.()||[]);
        const matches=v=>normalizeLanguage(v.lang)===lang||(lang==='zh'&&v.lang.toLowerCase().startsWith('zh-cn'));
        voices.sort((a,b)=>Number(matches(b))-Number(matches(a))||Number(b.localService)-Number(a.localService));
        select.replaceChildren(new Option('Mặc định hệ thống ('+lang+')',''));
        voices.filter(matches).forEach(v=>select.add(new Option(v.name.replace(/^Microsoft\s+/i,'').replace(/\s+Online\s*\(Natural\)/i,'').replace(/\s+-\s+.*$/,'')+' ('+v.lang+')'+(v.localService?' · Local':''),v.voiceURI)));
        select.value=old!==null&&[...select.options].some(o=>o.value===old)?old:(voices.find(v=>matches(v)&&v.localService)?.voiceURI||voices.find(matches)?.voiceURI||'');
        select.disabled=!systemSpeechAvailable();
        $('voiceStatus').textContent=systemSpeechAvailable()?voices.length+' voices · '+voices.filter(matches).length+' ('+lang+')':'Trình duyệt không hỗ trợ Web Speech';
        if(systemSpeechAvailable()&&!voices.length)$('voiceStatus').textContent='Danh sách giọng trống; thử giọng mặc định '+lang;
        refreshTtsVoiceUI();
    }
    function renderMetrics(){if(typeof uiVisible==='function'&&!uiVisible())return;if(!verified){$('bufferDetail').textContent=$('audioStats').textContent='Chưa tải phụ đề';}else{if(!$('translate').checked)$('bufferDetail').textContent='Dịch thuật đang tắt';if(!enabled)$('audioStats').textContent='TTS đang tắt';}for(const id of ['bufferDetail','audioStats','debug']){const target=$(id+'Cards'),raw=$(id).textContent;if(!target||target.closest('[hidden]'))continue;if(target.dataset.raw===raw)continue;target.dataset.raw=raw;target.replaceChildren();for(const part of raw.split(' | ')){if(id!=='debug'&&part==='Pending: 0')continue;if(!/^(Buffer|Cached|Batch|Single|Fallback|Audio buffer|Coverage|Missing translation|Missing audio|First missing|Ready|Missing|Pending|Provider|Dịch vụ|Chờ|Avg latency|Avg successful API latency|RTF|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Quá hạn|Đã đọc|Lỗi|Formats|Failed|Partial|Last batch error|Limit|RAM|Mode|Cửa sổ|Ngưỡng tải|Lỗi audio|Cue|Câu|Nhạc bỏ|Video):/.test(part)&&raw.includes(' | '))continue;if(id!=='debug'&&/^(Buffer|Audio buffer|Batch|Single|Fallback):/.test(part))continue;const n=part.indexOf(':');const card=document.createElement('div');card.className='metric';const label=document.createElement('span'),value=document.createElement('strong');label.textContent=n<0?'Trạng thái':id!=='debug'&&part.startsWith('Pending:')?'Đang tải':id==='audioStats'&&part.startsWith('Audio buffer:')?'Buffer':id==='audioStats'&&part.startsWith('RAM:')?'Cache audio':id==='bufferDetail'&&part.startsWith('Cached:')?'Đã dịch':part.slice(0,n);value.textContent=n<0?part:part.slice(n+1).trim();card.append(label,value);if(/^(Quá hạn|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Lỗi)$/.test(label.textContent)&&Number(value.textContent)>0)card.dataset.warning='true';const m=value.textContent.match(/^(\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?) cue$/);if(m){card.classList.add('wide');const bar=document.createElement('div'),fill=document.createElement('i');bar.className='meter';fill.style.width=clamp(Number(m[1])/Math.max(1,Number(m[2]))*100,0,100)+'%';bar.append(fill);card.append(bar);}target.append(card);}}}
    let nextTranslation=0,nextAudio=0,nextMetrics=0,nextCaption=0,nextBind=0;
    const bufferCapacity=start=>Math.min(bufferConfig.bufferMax,Math.max(0,sentences.length-start));
    let tickQueued=false;
    function wake(){if(tickQueued)return;tickQueued=true;queueMicrotask(()=>{tickQueued=false;if(typeof runtimeRunning!=='undefined'&&runtimeRunning)runRuntimeCycle();else tick();});}
