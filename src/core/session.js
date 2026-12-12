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
    function renderMetrics(){if(typeof uiVisible==='function'&&!uiVisible())return;if(!verified){$('bufferDetail').textContent=$('audioStats').textContent='Chưa tải phụ đề';}else{if(!translationNeeded())$('bufferDetail').textContent=translationIdleLabel();if(!enabled)$('audioStats').textContent='TTS đang tắt';}for(const id of ['bufferDetail','audioStats','debug']){const target=$(id+'Cards'),raw=$(id).textContent;if(!target||target.closest('[hidden]'))continue;if(target.dataset.raw===raw)continue;target.dataset.raw=raw;target.replaceChildren();for(const part of raw.split(' | ')){if(id!=='debug'&&part==='Pending: 0')continue;if(!/^(Buffer|Cached|Batch|Single|Fallback|Audio buffer|Coverage|Missing translation|Missing audio|First missing|Ready|Missing|Pending|Provider|Dịch vụ|Chờ|Avg latency|Avg successful API latency|RTF|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Quá hạn|Đã đọc|Lỗi|Formats|Failed|Partial|Last batch error|Limit|RAM|Mode|Cửa sổ|Ngưỡng tải|Lỗi audio|Cue|Câu|Nhạc bỏ|Video):/.test(part)&&raw.includes(' | '))continue;if(id!=='debug'&&/^(Buffer|Audio buffer|Batch|Single|Fallback):/.test(part))continue;const n=part.indexOf(':');const card=document.createElement('div');card.className='metric';const label=document.createElement('span'),value=document.createElement('strong');label.textContent=n<0?'Trạng thái':id!=='debug'&&part.startsWith('Pending:')?'Đang tải':id==='audioStats'&&part.startsWith('Audio buffer:')?'Buffer':id==='audioStats'&&part.startsWith('RAM:')?'Cache audio':id==='bufferDetail'&&part.startsWith('Cached:')?'Đã dịch':part.slice(0,n);value.textContent=n<0?part:part.slice(n+1).trim();card.append(label,value);if(/^(Quá hạn|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Lỗi)$/.test(label.textContent)&&Number(value.textContent)>0)card.dataset.warning='true';const m=value.textContent.match(/^(\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?) cue$/);if(m){card.classList.add('wide');const bar=document.createElement('div'),fill=document.createElement('i');bar.className='meter';fill.style.width=clamp(Number(m[1])/Math.max(1,Number(m[2]))*100,0,100)+'%';bar.append(fill);card.append(bar);}target.append(card);}}}
    let nextTranslation=0,nextAudio=0,nextMetrics=0,nextCaption=0,nextBind=0;
    const bufferCapacity=start=>Math.min(bufferConfig.bufferMax,Math.max(0,sentences.length-start));
    let tickQueued=false;
    function wake(){if(tickQueued)return;tickQueued=true;queueMicrotask(()=>{tickQueued=false;if(typeof runtimeRunning!=='undefined'&&runtimeRunning)runRuntimeCycle();else tick();});}
