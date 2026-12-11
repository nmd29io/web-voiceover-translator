    function status(t) { if ($) $('status').textContent = t; console.log('[Bilibili AI]', t); }
    function updateStatusByCapture() { if ($) $('capture').textContent = `Network: ${store.list.length} tracks`; }
    function stop(resume=true) { clearAudioPlayer(); audioWait=0; utterance = null; active=null; synth.cancel(); synth.resume(); releaseHold(resume); }
    function reset() { verified=null; mediaInfo=null; if($) $('contextMeta').textContent=''; if($) $('verified').textContent="Chưa xác minh — TTS khóa"; invalidateTranslation(); ++generation; stop(false); segments = []; sentences=[]; cursor=0; skippedMusic=completed=errors=skippedLate=0; tracks = []; last = -1; busy = false; if ($) { $('tracks').replaceChildren();  $('load').disabled = false; } if (overlay) overlay.textContent = ''; }
    async function analyze() {
        if (busy) return;
        reset(); busy = true; $('load').disabled = true;
        const token = generation, key = videoKey();
        const valid = () => token === generation && key === videoKey();
        try {
            const info=await siteAdapter.getMedia(valid);
            if(!valid())return;
            $('contextMeta').textContent=[info.title,...info.tags].join(' | ');
            mediaInfo=info; $('media').textContent = `${info.title} | ${info.bvid} | CID: ${info.cid} | P${info.p}`;
            if (!info.cid) throw Error('Chua co CID; hay phat video va thu lai.');
            status('Dang tim subtitle...');
            tracks=await siteAdapter.getTracks(info,{key,valid,allowApi:$('api').checked});
            if(!valid())return;
            if (!tracks.length) throw Error('Khong tim thay track. Bat CC, dang nhap va thu lai; API co the bi han che.');
            tracks.forEach((t,i)=>$('tracks').add(new Option(`${t.lan_doc || t.lan || 'Subtitle'} (${t.lan || '?'})`,i)));
            const preferred = tracks.findIndex(t=>/^(ai-zh|zh)/i.test(t.lan || ''));
            $('tracks').value = String(Math.max(0,preferred));
            await loadTrack(Number($('tracks').value));
        } catch(e) { if(valid()) status(e.message); }
        finally { if(key === videoKey()) { busy=false; $('load').disabled=false; } }
    }
    async function loadTrack(i) {
        const token=++generation, key=videoKey(); verified=null; $('verified').textContent="Đang xác minh — TTS khóa"; invalidateTranslation(); stop(); last=-1; segments=[]; sentences=[]; cursor=0;
        if (overlay) overlay.textContent='';
        try {
            status('Dang tai JSON...');
            const track=tracks[i], info=mediaInfo;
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
            verified={key,bvid:info.bvid,cid:info.cid};
            $('verified').textContent=`Đã khớp BVID/CID | ${track.source} | ${track.identity.bvid} / ${track.identity.cid}`;
            loadVoices(); rebuildSpeech(); console.table(segments.slice(0,10));
        } catch(e) { if(token===generation) status(e.message); }
    }
    function voiceLanguage(){
        if($('translate').checked)return 'vi';
        const lan=String(tracks[Number($('tracks').value)]?.lan||'zh').toLowerCase().replace(/^ai-/, '').replace(/_/g,'-');
        return lan.split('-')[0] || 'zh';
    }
    function loadVoices() {
        const lang=voiceLanguage(), old=localStorage.getItem('bili-ai-voice-'+lang)||$('voices').value;
        voices=synth.getVoices().filter(v=>v.lang.toLowerCase().split('-')[0]===lang);
        $('voices').replaceChildren();
        voices.forEach(v=>$('voices').add(new Option(`${v.name} (${v.lang})`,v.voiceURI)));
        $('voices').value=voices.find(v=>v.voiceURI===old)?.voiceURI || voices.find(v=>/natural/i.test(v.name))?.voiceURI || voices[0]?.voiceURI || '';
        if(!voices.length)$('voices').add(new Option(`Không có giọng ${lang}`,''));
        $('voices').disabled=!voices.length;
        $('voiceStatus').textContent=voices.length?`${voices.length} voices (${lang})`:`Không có giọng ${lang} — TTS khóa`;
    }
    function renderMetrics(){if(!enabled||!verified){$('bufferDetail').textContent=$('audioStats').textContent='Chưa bật TTS hoặc chưa tải phụ đề';}for(const id of ['bufferDetail','audioStats','debug']){const target=$(id+'Cards'),raw=$(id).textContent;if(target.closest('[data-pane]').hidden||$('body').hidden)continue;if(target.dataset.raw===raw)continue;target.dataset.raw=raw;target.replaceChildren();for(const part of raw.split(' | ')){if(id!=='debug'&&part==='Pending: 0')continue;if(!/^(Buffer|Audio buffer|Coverage|Missing translation|Missing audio|First missing|Ready|Missing|Pending|Avg latency|Avg successful API latency|RTF|Thiếu audio khi phát|Lỗi tạo audio|Lỗi phát TTS|Quá hạn|Đã đọc|Lỗi|Formats|Failed|Partial|Last batch error|Limit|RAM|Mode|Cửa sổ|Ngưỡng tải|Lỗi audio|Cue|Câu|Nhạc bỏ|Video):/.test(part)&&raw.includes(' | '))continue;const n=part.indexOf(':');const card=document.createElement('div');card.className='metric';const label=document.createElement('span'),value=document.createElement('strong');label.textContent=n<0?'Trạng thái':id!=='debug'&&part.startsWith('Pending:')?'Đang tải':id==='audioStats'&&part.startsWith('Audio buffer:')?'Buffer':id==='audioStats'&&part.startsWith('RAM:')?'RAM audio':part.slice(0,n);value.textContent=n<0?part:part.slice(n+1).trim();card.append(label,value);const m=value.textContent.match(/^(\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?) cue$/);if(m){card.classList.add('wide');const bar=document.createElement('div'),fill=document.createElement('i');bar.className='meter';fill.style.width=clamp(Number(m[1])/Math.max(1,Number(m[2]))*100,0,100)+'%';bar.append(fill);card.append(bar);}target.append(card);}}}
    let nextTranslation=0,nextAudio=0,nextMetrics=0,nextCaption=0,nextBind=0;
    const bufferCapacity=start=>Math.min(bufferConfig.bufferMax,Math.max(0,sentences.length-start));
    let tickQueued=false;
    function wake(){if(tickQueued)return;tickQueued=true;queueMicrotask(()=>{tickQueued=false;tick();});}