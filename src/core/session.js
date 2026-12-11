    function status(t) { if ($) $('status').textContent = t; console.log('[Web Voice-over]', t); }
    function updateStatusByCapture() { if ($) $('capture').textContent = siteAdapter.capture(); }
    let speechDeadline=0;
    function stop(resume=true) { speechDeadline=0; clearAudioPlayer(); audioWait=0; utterance = null; active=null; synth?.cancel(); synth?.resume(); releaseHold(resume); }
    function reset() { verified=null; mediaInfo=null; if($) $('contextMeta').textContent=''; if($) $('verified').textContent="Chưa xác minh — TTS khóa"; invalidateTranslation(); ++generation; stop(false); segments = []; sentences=[]; cursor=0; skippedMusic=completed=errors=skippedLate=0; tracks = []; last = -1; busy = false; if ($) { $('tracks').replaceChildren();if($('sourceLanguage')){$('sourceLanguage').value='auto';$('sourceLanguage').disabled=true;}$('sourceLanguageInfo')&&($('sourceLanguageInfo').textContent='Chưa có phụ đề');  $('load').disabled = false; } if (overlay) overlay.textContent = ''; }
    function trackLanguage(t){return t?.overrideLang||t?.detectedLang||normalizeLanguage(t?.lan);}
    function trackLabel(t,i){const lang=trackLanguage(t),name=t.lan_doc||'Phụ đề '+(i+1);return name+' · '+languageName(lang)+' ('+lang+')'+(t.source?' · '+t.source:'');}
    function refreshTrackUI(){const sel=$('tracks'),old=sel.value;sel.replaceChildren(...tracks.map((t,i)=>new Option(trackLabel(t,i),String(i))));if([...sel.options].some(o=>o.value===old))sel.value=old;const track=tracks[Number(sel.value)];const lang=$('sourceLanguage');if(lang){const val=track?.overrideLang||'auto';lang.value=val;lang.disabled=!track;}const note=$('sourceLanguageInfo');if(note)note.textContent=track?'Ngôn ngữ: '+languageName(trackLanguage(track))+' ('+trackLanguage(track)+')'+(track.overrideLang?' · Thủ công':track.detectedLang?' · Nhận diện từ nội dung':''):'Chưa có phụ đề';}
    async function analyze() {
        if (busy) return;
        reset(); busy = true; $('load').disabled = true;
        const token = generation, key = videoKey();
        const valid = () => token === generation && key === videoKey();
        try {
            const info=await siteAdapter.getMedia(valid);
            if(!valid())return;
            $('contextMeta').textContent=[info.title,...info.tags].join(' | ');
            mediaInfo={...info, key}; $('media').textContent=siteAdapter.describe(info);
            status('Dang tim subtitle...');
            const found=await siteAdapter.getTracks(info,{key,valid,allowApi:$('api').checked});
            if(!valid())return;
            tracks=found.map(t=>({...t,lan:normalizeLanguage(t.lan)!=='und'?normalizeLanguage(t.lan):languageFromLabel(t.lan_doc)}));
            if (!tracks.length) throw Error('Không tìm thấy phụ đề có sẵn; hãy bật CC và thử lại.');
            refreshTrackUI();
            const preferred = tracks.findIndex(t=>/^(ai-zh|zh)/i.test(t.lan || ''));
            $('tracks').value = String(Math.max(0,preferred));
            await loadTrack(Number($('tracks').value));
        } catch(e) { if(valid()) status(e.message); }
        finally { if(key === videoKey() && (token===generation || token+1===generation)) { busy=false; $('load').disabled=false; } }
    }
    async function loadTrack(i) {
        const token=++generation, key=videoKey(); verified=null; $('verified').textContent="Đang xác minh — TTS khóa"; invalidateTranslation(); stop(); last=-1; segments=[]; sentences=[]; cursor=0;
        if (overlay) overlay.textContent='';
        try {
            status('Đang tải phụ đề...');
            const track=tracks[i], info=mediaInfo;
            if(!track || !info || info.key!==key)throw Error('Subtitle identity mismatch');
            const cues=await siteAdapter.getCues(track,info);
            if(token!==generation || key!==videoKey()) return;
            segments=cues.filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.end>s.start&&s.text).sort((a,b)=>a.start-b.start);
            const rawCount=segments.length;
            const duration=Number(info.duration);
            const limit=Number.isFinite(duration)&&duration>0?duration:Infinity;
            const outside=segments.filter(c=>c.end<=0||c.start>=limit||c.start< -2||c.end>limit+2).length;
            if(!rawCount || outside/rawCount>0.2){segments=[];throw Error(`Timeline không hợp lệ: ${outside}/${rawCount} cue ngoài phạm vi, video ${duration}s`);}
            segments=segments.filter(c=>c.end>0&&c.start<limit&&c.start>=-2&&c.end<=limit+2).map(c=>({...c,start:Math.max(0,c.start),end:Math.min(limit,c.end)})).filter(c=>c.end>c.start);
            if(!segments.length)throw Error('Timeline không hợp lệ: không còn cue hợp lệ');
            if(outside)console.warn('[Bilibili AI] Timeline: bỏ cue ngoài phạm vi',outside,rawCount,duration);
            if(trackLanguage(track)==='und'){const guess=inferSubtitleLanguage(segments);if(guess!=='und')track.detectedLang=guess;}refreshTrackUI();
            verified={key};
            $('verified').textContent=`Đã xác minh | ${track.source} | ${siteAdapter.id}`;
            loadVoices(); rebuildSpeech(); console.table(segments.slice(0,10));
        } catch(e) { if(token===generation) status(e.message); }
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
    function renderMetrics(){if(!verified||!enabled){$('bufferDetail').textContent=$('audioStats').textContent=!verified?'Chưa tải phụ đề':'TTS đang tắt';}for(const id of ['bufferDetail','audioStats','debug']){const target=$(id+'Cards'),raw=$(id).textContent;if(!target||target.closest('[hidden]'))continue;if(target.dataset.raw===raw)continue;target.dataset.raw=raw;target.replaceChildren();for(const part of raw.split(' | ')){if(id!=='debug'&&part==='Pending: 0')continue;if(!/^(Buffer|Audio buffer|Coverage|Missing translation|Missing audio|First missing|Ready|Missing|Pending|Avg latency|Avg successful API latency|RTF|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Quá hạn|Đã đọc|Lỗi|Formats|Failed|Partial|Last batch error|Limit|RAM|Mode|Cửa sổ|Ngưỡng tải|Lỗi audio|Cue|Câu|Nhạc bỏ|Video):/.test(part)&&raw.includes(' | '))continue;const n=part.indexOf(':');const card=document.createElement('div');card.className='metric';const label=document.createElement('span'),value=document.createElement('strong');label.textContent=n<0?'Trạng thái':id!=='debug'&&part.startsWith('Pending:')?'Đang tải':id==='audioStats'&&part.startsWith('Audio buffer:')?'Buffer':id==='audioStats'&&part.startsWith('RAM:')?'RAM audio':part.slice(0,n);value.textContent=n<0?part:part.slice(n+1).trim();card.append(label,value);if(/^(Quá hạn|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Lỗi)$/.test(label.textContent)&&Number(value.textContent)>0)card.dataset.warning='true';const m=value.textContent.match(/^(\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?) cue$/);if(m){card.classList.add('wide');const bar=document.createElement('div'),fill=document.createElement('i');bar.className='meter';fill.style.width=clamp(Number(m[1])/Math.max(1,Number(m[2]))*100,0,100)+'%';bar.append(fill);card.append(bar);}target.append(card);}}}
    let nextTranslation=0,nextAudio=0,nextMetrics=0,nextCaption=0,nextBind=0;
    const bufferCapacity=start=>Math.min(bufferConfig.bufferMax,Math.max(0,sentences.length-start));
    let tickQueued=false;
    function wake(){if(tickQueued)return;tickQueued=true;queueMicrotask(()=>{tickQueued=false;tick();});}