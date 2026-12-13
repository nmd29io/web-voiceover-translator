    // Read-only cache views. No API requests or scans when UI is closed.
    let bufferPreviewStopper=null;
    function stopBufferPreview(){bufferPreviewStopper?.();}
    function cacheCueState(c){
        const useTranslation=translationNeeded(),text=getSpeechText(c),translated=useTranslation?text:null;
        const cached=text?cachedAudioForCue(c,text):null;
        return {translated,text,ready:!useTranslation||!!translated,audio:cached?.audio||null,key:cached?.key||null};
    }
    function bufferSnapshot(){
        const useTranslation=translationNeeded(),hasAudio=enabled&&edgeEnabled();
        if(!verified||!video||!sentences.length)return {total:0,tr:0,au:0,useTranslation,hasAudio};
        const start=cueStart(video.currentTime),total=bufferCapacity(start);let tr=0,au=0,tGap=false,aGap=false;
        for(let i=start;i<start+total;i++){
            const s=cacheCueState(sentences[i]);if(!s.ready)tGap=true;if(!tGap)tr++;
            if(!s.ready||!s.audio)aGap=true;if(!aGap)au++;if(tGap&&aGap)break;
        }
        return {total,tr:useTranslation?tr:0,au:hasAudio?au:0,useTranslation,hasAudio};
    }
    function bufferReadyLabel(s){return !s.total?'0/0':s.hasAudio?s.au+'/'+s.total:s.useTranslation?s.tr+'/'+s.total:'Tắt';}
    function installBufferPreview(make,homeRow,buffer,content,openBuffer,openPreview){
        const style=make('style');style.textContent='.wvCacheBar{height:6px;background:#484848;border-radius:5px;overflow:hidden;display:flex;gap:0;margin:3px 0 6px}.wvCacheBar i{height:100%;display:block;flex:none}.wvCacheAudio{background:#66bb8a}.wvCacheText{background:#6299db}.wvCacheHome{margin:0 8px 5px;cursor:pointer}.wvCacheSummary{padding:6px;background:#ffffff08;border-radius:8px;margin:4px 0 8px}.wvCacheLine{display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:11px;color:#ccc}.wvCacheLegend{font-size:10px;color:#aaa;line-height:1.5}.wvTimelineTrack{position:relative;margin:10px 0 6px;height:18px}.wvTimelineTrack canvas{width:100%;height:12px;display:block;border-radius:3px;touch-action:pan-y}.wvTimelineCursor{position:absolute;width:2px;height:20px;top:-4px;background:#fff;pointer-events:none}.wvTimelinePreview{position:absolute;width:5px;height:5px;background:#e4bf75;border-radius:50%;top:13px;pointer-events:none}.wvPreviewItem{background:#ffffff09;border-radius:7px;padding:7px;margin:5px 0;overflow-wrap:anywhere}.wvPreviewItem small{margin:2px 0;color:#aaa}.wvPreviewItem p{margin:4px 0;white-space:pre-wrap;font-size:12px}.wvPreviewNav{display:flex;align-items:center;justify-content:space-between}.wvCacheHome:focus-visible{outline:2px solid #8ecfff}.wvLauncher{-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}';root.append(style);
        const write=(n,t)=>{if(n.textContent!==t)n.textContent=t;};
        const fmt=t=>{const s=Math.max(0,Math.floor(Number(t)||0));return(s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
        function bar(parent){const shell=make('div','wvCacheBar'),a=make('i','wvCacheAudio'),tr=make('i','wvCacheText');shell.append(a,tr);parent.append(shell);return {a,tr};}
        const homeWrap=make('div','wvCacheHome');homeWrap.tabIndex=0;homeWrap.setAttribute('role','button');homeWrap.setAttribute('aria-label','Mở Buffer');homeWrap.onclick=openBuffer;homeWrap.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openBuffer();}};homeRow.b.after(homeWrap);
        const homeBar=bar(homeWrap),asrHome=make('small','wvCacheLegend'),summary=make('div','wvCacheSummary'),label=make('div','wvCacheLine'),count=make('strong');label.append(make('span','','Buffer hiện tại'),count);summary.append(label);const mainBar=bar(summary),legend=make('div','wvCacheLegend'),readySeconds=make('div','wvCacheLine'),workState=make('small','wvCacheLegend');summary.append(readySeconds,legend,workState);const asrDetail=make('div','wvCacheLegend');summary.append(asrDetail);homeWrap.append(asrHome);
        const timeHeading=make('div','wvCacheLine'),timeNow=make('span'),durationLabel=make('span');timeHeading.append(timeNow,durationLabel);
        const track=make('div','wvTimelineTrack'),canvas=make('canvas'),marker=make('i','wvTimelineCursor'),previewMarker=make('i','wvTimelinePreview');canvas.width=720;canvas.height=12;canvas.setAttribute('aria-label','Bản đồ cache toàn video');track.append(canvas,marker,previewMarker);
        const range=make('input');range.type='range';range.min='0';range.step='0.1';range.setAttribute('aria-label','Vị trí xem cache');
        const rangeLabel=make('div','wvCacheLine'),rangeTime=make('span');rangeLabel.append(make('span','','Vị trí xem cache'),rangeTime);
        const timeline=make('div','wvCacheSummary'),scope=make('select'),follow=make('button','wvAction','Về vị trí đang phát');scope.add(new Option('Gần vị trí phát','near'));scope.add(new Option('Toàn video','all'));timeline.append(scope,timeHeading,track,make('div','wvCacheLegend','Xanh lá: audio · Xanh dương: bản dịch · Tím: phụ đề gốc · Vàng: đang xử lý · Xám: chưa xử lý · Tối: khoảng lặng đã biết'),rangeLabel,range,make('small','','Vạch trắng: đang phát. Chấm vàng: vị trí xem trước. Chỉ xem cache hiện có, không tua hay tải thêm.'),follow);
        const open=make('button','wvAction','Bản đồ và xem trước cache');open.type='button';open.onclick=openPreview;buffer.prepend(summary,open);
        const view=make('div'),mode=make('select'),filter=make('select'),previewTitle=make('small'),notice=make('small'),list=make('div'),nav=make('div','wvPreviewNav'),prev=make('button','','‹ Trước'),next=make('button','','Sau ›'),pageLabel=make('small');
        mode.setAttribute('aria-label','Loại preview');filter.setAttribute('aria-label','Trạng thái cache');
        for(const [name,value] of [['Tất cả','both'],['Bản dịch','translation'],['Audio','audio']])mode.add(new Option(name,value));
        for(const [name,value] of [['Tất cả trạng thái','all'],['Đã sẵn sàng','ready'],['Chưa sẵn sàng','missing']])filter.add(new Option(name,value));
        prev.type=next.type='button';nav.append(prev,pageLabel,next);view.append(timeline,mode,filter,previewTitle,notice,list,nav);content('buffer-preview',[view]);
        let previewAt=null,previewPage=0,media=null,items=null,timelineSignature='',lastDraw=0,previewSignature='',lastPreviewKey=null,previewAudio=null,previewUrl=null,previewButton=null;
        function stopPreview(){
            if(previewAudio){previewAudio.onended=previewAudio.onerror=null;previewAudio.pause();previewAudio.removeAttribute('src');previewAudio.load();previewAudio=null;}
            if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
            if(previewButton){previewButton.textContent='▶ Nghe';write(notice,'Đã dừng nghe thử');}previewButton=null;lastPreviewKey=null;
        }
        bufferPreviewStopper=stopPreview;
        function playPreview(c,button){
            if(!video||document.hidden)return;
            const state=cacheCueState(c);if(!state.audio){write(notice,'Audio không còn trong cache.');return;}
            if(lastPreviewKey===state.key){stopPreview();return;}
            stopVoicePreviews();$('wvServiceManager')?.stopTests?.();try{prepareTtsPreview();}catch(e){write(notice,e.message);return;}
            previewUrl=URL.createObjectURL(state.audio.blob);const p=new Audio(previewUrl);previewAudio=p;p.playbackRate=preferredSpeechRate();lastPreviewKey=state.key;previewButton=button;p.volume=ttsVolume;
            button.textContent='■ Dừng';write(notice,'Đang nghe audio cache · '+state.audio.duration.toFixed(1)+'s');
            const finish=message=>{if(previewAudio!==p)return;stopPreview();write(notice,message);};
            p.onended=()=>finish('Nghe thử hoàn tất');p.onerror=()=>finish('Không phát được audio cache');p.play().catch(()=>finish('Không phát được audio cache'));
        }
        function updateBar(target,s){const denom=Math.max(1,s.total),aw=s.au/denom*100+'%',tw=Math.max(0,s.tr-s.au)/denom*100+'%';if(target.a.style.width!==aw)target.a.style.width=aw;if(target.tr.style.width!==tw)target.tr.style.width=tw;}
        function selectTime(v){previewAt=clamp(Number(v)||0,0,Number.isFinite(video?.duration)?video.duration:Math.max(0,Number(v)||0));previewPage=0;previewSignature='';stopPreview();renderPosition();drawPreview(signature());}
        range.oninput=()=>selectTime(range.value);scope.onchange=()=>{previewAt=video?.currentTime||0;timelineSignature='';previewSignature='';renderPosition();drawTimeline(signature());drawPreview(signature());};follow.onclick=()=>selectTime(video?.currentTime||0);
        function bounds(){const d=video?.duration||0,t=video?.currentTime||0;if(scope.value==='all')return [0,d];const a=Math.max(0,Math.floor(t/60)*60-60);return [a,Math.min(d,a+300)];}
        // The range is the only position control; the canvas is a read-only overview.
        function renderPosition(){
            const d=video?.duration,t=video?.currentTime||0,finite=Number.isFinite(d)&&d>0;write(timeNow,fmt(t));write(durationLabel,finite?fmt(d):'Live / chưa rõ');range.disabled=!finite;track.hidden=!finite;
            const [a,b]=bounds(),span=Math.max(.001,b-a),chosen=clamp(previewAt??t,a,b);write(rangeTime,fmt(chosen));if(!finite)return;write(timeNow,fmt(a));write(durationLabel,fmt(b));range.min=String(a);range.max=String(b);if(root.activeElement!==range)range.value=String(chosen);marker.style.left=clamp((t-a)/span*100,0,100)+'%';previewMarker.style.left='calc('+clamp((chosen-a)/span*100,0,100)+'% - 2px)';
        }
        function drawTimeline(sig){
            const [start,end]=bounds(),d=end-start;sig+='|'+scope.value+'|'+start+'|'+end;if(!(d>0&&Number.isFinite(d))||sig===timelineSignature)return;
            const now=performance.now();if(timelineSignature&&now-lastDraw<1000)return;timelineSignature=sig;lastDraw=now;
            const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height,cached=new Uint8Array(w);
            const fill=(from,to,level)=>{const a=Math.max(0,Math.floor((from-start)/d*w)),b=Math.min(w,Math.ceil((to-start)/d*w));if(b>a)cached.fill(level,a,b);};
            if(subtitleSourceMode==='asr'){const asr=asrBufferSnapshot(),done=new Set(asr.done),inflight=new Set(asr.inflight);for(let i=0;i<asr.plan.length;i++){const part=asr.plan[i];if(done.has(i))fill(part.from/16000,part.to/16000,1);else if(inflight.has(i))fill(part.from/16000,part.to/16000,5);}}
            else if(verified&&sentences.length)fill(0,sentences.at(-1).end,1);
            for(const c of sentences){const a=Math.max(0,Math.floor((c.start-start)/d*w)),b=Math.min(w,Math.ceil((c.end-start)/d*w));if(a>=w||b<=a)continue;const s=cacheCueState(c),waiting=pending.has(translationKey(c))||s.text&&audioJobs.has(audioKey(c,s.text)),level=s.audio?4:waiting?5:s.translated?3:2;for(let x=a;x<b;x++)cached[x]=level;}
            const colors=['#484848','#252525','#a18acb','#6299db','#66bb8a','#d1ae61'];for(let a=0;a<w;){let b=a+1;while(b<w&&cached[b]===cached[a])b++;ctx.fillStyle=colors[cached[a]];ctx.fillRect(a,0,b-a,h);a=b;}
        }
        function drawPreview(signature){
            const [a,b]=bounds(),t=clamp(previewAt??video?.currentTime??0,a,b),start=cueStart(t),end=Math.min(sentences.length,start+bufferConfig.bufferMax);
            const sig=[signature,start,end,mode.value,filter.value,previewPage,!!video?.paused,enabled].join('|');if(sig===previewSignature)return;previewSignature=sig;
            const data=[];for(let i=start;i<end;i++){const c=sentences[i],s=cacheCueState(c),ready=mode.value==='audio'?!!s.audio:mode.value==='translation'?!!s.translated:(s.ready&&(!edgeEnabled()||!!s.audio));if(filter.value!=='all'&&(filter.value==='ready')!==ready)continue;data.push({c,s,i});}
            const pages=Math.max(1,Math.ceil(data.length/10));previewPage=Math.min(previewPage,pages-1);
            write(previewTitle,fmt(t)+' · '+data.length+' cue'+(!edgeEnabled()?' · Web Speech không có audio cache':''));
            if(!previewAudio)write(notice,enabled&&!video?.paused?'Tạm dừng video hoặc tắt TTS để nghe thử.':'Chỉ đọc cache hiện có; không gửi API.');
            list.replaceChildren();previewButton=null;
            for(const {c,s,i} of data.slice(previewPage*10,previewPage*10+10)){
                const item=make('div','wvPreviewItem'),head=make('div','wvCacheLine'),status=make('span','',s.audio?'Audio '+s.audio.duration.toFixed(1)+'s':s.translated?'Đã dịch':translationNeeded()?'Chưa dịch':'Câu gốc');head.append(make('span','','#'+(i+1)+' · '+fmt(c.start)+' – '+fmt(c.end)),status);item.append(head);
                if(mode.value!=='audio')item.append(make('small','',c.text));item.append(make('p','',mode.value==='audio'?(s.text||'Chưa có bản dịch'):(s.translated||(translationNeeded()?'Chưa có bản dịch':c.text))));if(mode.value==='both'&&s.audio&&s.text!==s.translated&&s.translated)item.append(make('small','','Audio đọc: '+s.text));
                if(mode.value!=='translation'){if(s.audio){const btn=make('button','',lastPreviewKey===s.key?'■ Dừng':'▶ Nghe');btn.type='button';btn.disabled=!video;btn.onclick=()=>playPreview(c,btn);if(lastPreviewKey===s.key)previewButton=btn;item.append(btn,make('small','',s.audio.voiceLabel||s.audio.modelName||s.audio.provider||'Audio cache'));}else item.append(make('small','',edgeEnabled()?'Chưa có audio':'Web Speech không lưu audio'));}
                list.append(item);
            }
            if(!data.length)list.append(make('small','','Không có cue phù hợp tại vị trí này.'));
            prev.disabled=previewPage===0;next.disabled=previewPage+1>=pages;write(pageLabel,(previewPage+1)+' / '+pages);
        }
        function signature(){return [translationCacheRevision,translationEpoch,translations.size,audioGenerated,audioCache.size,audioEpoch,audioJobs.size,pending.size,typeof asrJob!=='undefined'?asrJob?.parts?.size:0,typeof asrJob!=='undefined'?asrJob?.pending?.size:0,bufferConfig.bufferMax,translationNeeded(),ttsPrimary()?.id,ttsPrimary()?.voice,ttsPrimary()?.prompts?.tts,video?.duration,verified?.key,loadedTrackRevision,sentences.length].join('|');}
        mode.onchange=filter.onchange=()=>{previewPage=0;previewSignature='';stopPreview();drawPreview(signature());};
        prev.onclick=()=>{previewPage=Math.max(0,previewPage-1);previewSignature='';stopPreview();drawPreview(signature());};
        next.onclick=()=>{previewPage++;previewSignature='';stopPreview();drawPreview(signature());};
        return {openPreview(){if(previewAt===null)previewAt=video?.currentTime||0;previewPage=0;previewSignature='';},refresh(page){
            if(document.hidden)return;
            if(media!==video||items!==sentences){media=video;items=sentences;previewAt=null;previewPage=0;timelineSignature=previewSignature='';stopPreview();}
            if(page==='home'||page==='buffer'){
                const asr=subtitleSourceMode==='asr'?asrBufferSnapshot():null;
                asrHome.hidden=asrDetail.hidden=!asr;
                if(asr){const label='ASR trước: '+Math.floor(asr.ahead)+'/'+asr.target+'s · '+asr.pending+' job · '+asr.cues+' cue';write(asrHome,label);write(asrDetail,label+' · Tổng '+fmt(asr.covered)+'/'+fmt(asr.duration)+(asr.complete?' · Hoàn thành':asr.running?' · Đang nhận dạng':' · Đã dừng'));}
                const s=bufferSnapshot(),text=bufferReadyLabel(s);
                const ahead=readyAheadSnapshot(),seconds=Math.floor(ahead.playable);write(homeRow.value,(ahead.mode==='speech'?'Văn bản · ':'')+seconds+'s'+(s.total&&text!=='Tắt'?' · '+text:''));homeWrap.title='Thời gian video sẵn sàng liên tục từ vị trí đang phát';write(readySeconds,(ahead.mode==='speech'?'Văn bản sẵn sàng: ':ahead.mode==='audio'?'Audio sẵn sàng trước: ':'Phụ đề sẵn sàng trước: ')+seconds+' giây');write(workState,'Đang chạy: ASR '+(asr?.pending||0)+' · Dịch '+new Set(pending.values()).size+' · TTS '+audioJobs.size);updateBar(homeBar,s);updateBar(mainBar,s);write(count,text);
                write(legend,(s.useTranslation?'Bản dịch: '+s.tr+'/'+s.total:'Dịch thuật tắt')+' · '+(s.hasAudio?'Audio: '+s.au+'/'+s.total:enabled?(ahead.mode==='speech'?'Web Speech · văn bản':'Chưa chọn model TTS'):'TTS tắt'));
            }else if(page==='buffer-preview'){if(previewAt===null)previewAt=video?.currentTime||0;renderPosition();drawTimeline(signature());drawPreview(signature());}
        }};
    }
