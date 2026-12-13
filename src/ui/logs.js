    // One view of shared telemetry. Rendering only runs from the visible menu refresh.
    const logKindNames={asr:'ASR',translation:'Dịch',tts:'TTS',subtitle:'Subtitle API',media:'Media',local:'Local',playback:'Phát video',system:'Hệ thống',models:'Model',voices:'Giọng',status:'Trạng thái'};
    const logMetricNames={segment:'ASR trọn đoạn',resume:'Tiếp tục polling',firstCue:'Phụ đề đầu tiên',cachedCue:'Phụ đề từ cache',firstAudio:'Audio TTS đầu tiên'};
    const logPhaseNames={queue:'Hàng đợi',execute:'Thực thi',request:'Request',http:'Request',poll:'Chờ polling',polling:'Chờ polling',local:'Xử lý local',decode:'Giải mã',vad:'VAD',websocket:'WebSocket',working:'Đang xử lý'};
    function logDuration(ms){return Number.isFinite(ms)?ms<1000?Math.round(ms)+' ms':(ms/1000).toFixed(ms<10000?2:1)+' s':'—';}
    function logMatches(item,kind,state,query){return (!kind||item.kind===kind)&&(!state||(state==='active'?item.state==='running':state==='error'?item.state==='error'||item.level==='error':true))&&(!query||[item.name,item.service,item.model,item.message,item.method,item.path,logMetricNames[item.metric]].filter(Boolean).join(' ').toLocaleLowerCase().includes(query));}
    function selectedServiceForLog(kind){
        if(kind==='translation')return serviceProviderFor($('primaryProvider')?.value);
        if(kind==='tts')return ttsPrimary();
        if(kind==='asr')return subtitleSourceMode==='asr'?serviceProviderFor($('wvAsrPrimary')?.value):null;
        if(kind==='subtitle')return subtitleSourceMode==='api'?serviceProviderFor($('wvSubtitleProvider')?.value):null;
        return null;
    }
    function retrySelectedService(kind){
        if(kind==='asr')return retryAsr();
        if(kind==='translation')return retryTranslation();
        if(kind==='tts')return retryAudio();
        if(kind==='subtitle'){const p=selectedServiceForLog(kind);if(p)resetServiceHealth(p);cancelSubtitleApi();return analyze();}
    }
    function installServiceProblems(parent,kind,changeModel,openLog){
        const box=document.createElement('div');box.className='wvServiceProblems';box.hidden=true;parent.prepend(box);
        const cards=new Map(),kinds=kind==='source'?['asr','subtitle']:kind?[kind]:['asr','subtitle','translation','tts'];
        const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
        function refresh(){
            const problems=serviceProblemSnapshot(),visible=[];
            for(const k of kinds){const p=selectedServiceForLog(k);const problem=problems.find(x=>x.kind===k&&(p?x.providerId===p.id||k==='asr'&&x.providerId===(p.modelId||p.id)+'::status':!x.providerId));if(!problem)continue;visible.push(k);
                let card=cards.get(k);if(!card){
                    const wrap=document.createElement('div'),title=document.createElement('strong'),message=document.createElement('div'),state=document.createElement('small'),actions=document.createElement('div');
                    wrap.className='wvServiceProblem';message.setAttribute('role','status');
                    const action=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;actions.append(b);return b;};
                    const retry=action('Thử lại',()=>{retrySelectedService(k);refresh();});action('Đổi model',()=>changeModel(k));action('Xem log',()=>openLog(k));wrap.append(title,message,state,actions);box.append(wrap);card={wrap,title,message,state,retry};cards.set(k,card);
                }
                card.wrap.hidden=false;write(card.title,(logKindNames[k]||k)+' · '+(problem.model||problem.service||'Chưa chọn model'));write(card.message,problem.message);
                const remaining=Math.max(0,Math.ceil((problem.retryAt-Date.now())/1000));
                write(card.state,problem.blocked||problem.classification==='permanent'?'Cần thao tác của bạn':Number.isFinite(remaining)&&remaining>0?'Chờ dịch vụ '+remaining+' giây':'Đã gặp lỗi; xem log hoặc thử lại');
                card.retry.disabled=!p||problem.classification==='cooldown'&&Number.isFinite(remaining)&&remaining>0;
            }
            for(const [k,card] of cards)card.wrap.hidden=!visible.includes(k);box.hidden=!visible.length;
        }
        return {refresh};
    }
    function installLogUI(parent){
        const make=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
        const style=make('style');style.textContent=`
            .wvLogToolbar,.wvLogTabs,.wvLogActions{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:5px 0}.wvLogToolbar select{width:auto!important;flex:1;min-width:95px}.wvLogToolbar input{width:100%;box-sizing:border-box}.wvLogTabs button[aria-pressed=true]{background:#ddd!important;color:#171717!important}.wvLogCounts{font-size:11px;color:#bbb;margin:6px 0;min-height:16px}.wvLogTable{overflow:auto;max-height:370px;overscroll-behavior:contain;touch-action:pan-y}.wvTraceRow{display:grid;grid-template-columns:minmax(0,1.4fr) 50px minmax(0,1fr);gap:8px;align-items:center;min-width:0;padding:6px 2px;border-bottom:1px solid #ffffff12;font-size:11px}.wvTraceRow[data-child=true]{padding-left:14px}.wvTraceRow[data-error=true]{color:#ffaaaa}.wvTraceName{font:inherit!important;padding:2px!important;margin:0!important;min-height:24px!important;background:transparent!important;border:0!important;text-align:left;overflow-wrap:anywhere}.wvTraceName small{font-size:10px;margin:0;color:#999}.wvTraceDuration{font-variant-numeric:tabular-nums;text-align:right}.wvTraceTrack{height:16px;position:relative;background:repeating-linear-gradient(90deg,#ffffff07 0,#ffffff07 1px,transparent 1px,transparent 25%);overflow:hidden;border-radius:3px}.wvTracePhase{position:absolute;top:2px;height:12px;min-width:2px;border-radius:2px;background:#7e83c7}.wvTracePhase[data-phase=queue]{background:#8b919c}.wvTracePhase[data-phase=execute]{background:#657c8b}.wvTracePhase[data-phase=request],.wvTracePhase[data-phase=http]{background:#61a5e8}.wvTracePhase[data-phase=poll],.wvTracePhase[data-phase=polling]{background:#b48ce3}.wvTracePhase[data-phase=local],.wvTracePhase[data-phase=decode],.wvTracePhase[data-phase=vad]{background:#68bb99}.wvTracePhase[data-phase=websocket]{background:#e2b364}.wvTraceRow[data-running=true] .wvTraceTrack{outline:1px solid #ffffff25}.wvLogLegend{font-size:10px;color:#aaa;line-height:1.6}.wvLogAxis{display:flex;justify-content:space-between;font-size:10px;color:#aaa;margin:5px 0}.wvTraceDetail{font:11px/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;padding:8px;background:#ffffff08;border-radius:6px;max-height:260px;overflow:auto;user-select:text}.wvLogEvent{padding:7px 2px;border-bottom:1px solid #ffffff13;font-size:11px;overflow-wrap:anywhere}.wvLogEvent small{font-size:10px;margin:0}.wvLogEvent[data-error=true]{color:#ffaaaa}.wvLogStats table{width:100%;border-collapse:collapse;font-size:10px}.wvLogStats td,.wvLogStats th{padding:5px 3px;text-align:right;border-bottom:1px solid #ffffff13}.wvLogStats td:first-child,.wvLogStats th:first-child{text-align:left}.wvServiceProblem{padding:9px;background:#5b33332e;border:1px solid #c4826845;border-radius:8px;margin:6px 0;font-size:11px;overflow-wrap:anywhere}.wvServiceProblem strong{display:block;margin-bottom:4px}.wvServiceProblem small{margin:4px 0}.wvServiceProblem button{font-size:11px}.wvServiceProblems{margin:4px}.wvLogHelp{font-size:10px;color:#aaa}.wvTraceName small{display:block}.wvLogStats{overflow:auto}
            @media(pointer:coarse){.wvTraceName,.wvServiceProblem button,.wvLogToolbar select,.wvLogActions button,.wvLogTabs button{min-height:44px!important}}
            .wvLogEmpty{padding:14px 2px;color:#aaa;font-size:11px}
        `;root.append(style);
        const tabs=make('div','wvLogTabs'),waterfallButton=make('button','','Waterfall'),eventsButton=make('button','','Log');tabs.append(waterfallButton,eventsButton);
        const toolbar=make('div','wvLogToolbar'),kind=make('select'),state=make('select'),search=make('input');kind.setAttribute('aria-label','Lọc dịch vụ');state.setAttribute('aria-label','Lọc trạng thái');search.type='search';search.placeholder='Tìm dịch vụ, model hoặc tác vụ';search.setAttribute('aria-label',search.placeholder);
        kind.add(new Option('Tất cả dịch vụ',''));for(const [value,name] of Object.entries(logKindNames))kind.add(new Option(name,value));for(const [name,value] of [['Tất cả trạng thái',''],['Đang chạy','active'],['Lỗi','error']])state.add(new Option(name,value));toolbar.append(kind,state,search);
        const actions=make('div','wvLogActions'),record=make('button'),clear=make('button','','Xóa lịch sử'),json=make('button','','Xuất JSON'),chrome=make('button','','Chrome Trace'),zoom=make('select'),followLabel=make('label'),follow=make('input');
        zoom.setAttribute('aria-label','Khoảng thời gian Waterfall');for(const [name,value] of [['Vừa khung','fit'],['30 giây','30'],['2 phút','120'],['5 phút','300']])zoom.add(new Option(name,value));follow.type='checkbox';follow.checked=true;followLabel.append(follow,document.createTextNode(' Theo dõi'));actions.append(record,clear,json,chrome,zoom,followLabel);
        const counts=make('div','wvLogCounts'),stats=make('details','wvLogStats'),statsBody=make('div');stats.append(make('summary','','Độ trễ API và tác vụ trong phiên'),statsBody);
        const legend=make('div','wvLogLegend','Xám: hàng đợi · Xám xanh: tác vụ cha · Xanh dương: request · Tím: chờ polling · Xanh lá: local · Vàng: WebSocket'),axis=make('div','wvLogAxis'),fromLabel=make('span'),toLabel=make('span');axis.append(fromLabel,toLabel);
        const rows=make('div','wvLogTable'),events=make('div','wvLogTable'),detail=make('pre','wvTraceDetail');detail.hidden=true;
        const help=make('small','wvLogHelp','Request là thời gian từ lúc gửi đến khi nhận xong phản hồi. Chưa tách được upload, TTFB hay thời gian xử lý trên server. Bản xuất dùng mã model và lược bỏ đường dẫn, thông báo tự do cùng nội dung yêu cầu.');
        parent.append(tabs,toolbar,counts,stats,actions,legend,axis,rows,events,detail,help);
        let view='waterfall',selected='',eventSignature='',statsSignature='',frozenNow=null,currentChildren=new Map();const expanded=new Set(),rowNodes=new Map();
        const write=(n,t)=>{if(n.textContent!==t)n.textContent=t;};
        function showView(value){view=value;waterfallButton.setAttribute('aria-pressed',String(view==='waterfall'));eventsButton.setAttribute('aria-pressed',String(view==='log'));rows.hidden=legend.hidden=axis.hidden=zoom.hidden=view!=='waterfall';events.hidden=view!=='log';eventSignature='';refresh();}
        waterfallButton.onclick=()=>showView('waterfall');eventsButton.onclick=()=>showView('log');
        record.onclick=()=>{traceSetRecording(!traceSnapshot().recording);refresh();};clear.onclick=()=>{traceClear();selected='';eventSignature='';refresh();};json.onclick=()=>download('web-voiceover-log.json',traceExport('json'),false);chrome.onclick=()=>download('web-voiceover-trace.json',traceExport('chrome'),false);
        for(const input of [kind,state,zoom])input.onchange=()=>{eventSignature=statsSignature='';refresh();};search.oninput=()=>{eventSignature=statsSignature='';refresh();};follow.onchange=()=>{frozenNow=follow.checked?null:traceSnapshot().now;refresh();};stats.ontoggle=()=>{statsSignature='';if(stats.open)refresh();};
        function renderStats(){
            if(!stats.open)return;const q=search.value.trim().toLocaleLowerCase(),groups=perfSnapshot().groups.filter(g=>(g.scope==='request'||g.metric)&&logMatches(g,kind.value,'',q)&&(!state.value||(state.value==='active'?g.active:g.errors)));
            const sig=JSON.stringify(groups);if(sig===statsSignature)return;statsSignature=sig;statsBody.replaceChildren();
            statsBody.append(make('small','wvLogHelp','p50/p95 của các lượt thành công trong phiên. Phụ đề tính từ khi bắt đầu chuẩn bị audio. Audio TTS tính từ yêu cầu tạo âm thanh tới khi có bản đầu tiên trong cache. Vẫn đo khi tạm dừng ghi log.'));
            if(!groups.length){statsBody.append(make('div','wvLogEmpty','Chưa có số đo phù hợp.'));return;}
            const table=make('table'),head=make('tr');for(const name of ['Dịch vụ / model','Xong','Lỗi','p50','p95'])head.append(make('th','',name));table.append(head);
            for(const g of groups){const tr=make('tr');for(const t of [(logKindNames[g.kind]||g.kind)+' · '+(logMetricNames[g.metric]||g.method||'WS')+' '+(g.model||g.service),String(g.count),String(g.errors),logDuration(g.p50),logDuration(g.p95)])tr.append(make('td','',t));table.append(tr);}statsBody.append(table);
        }
        function renderDetail(span,now){
            detail.hidden=!span;if(!span)return;const phases=span.phases.map(p=>(logPhaseNames[p.name]||p.name)+': '+logDuration((p.end??now)-p.start));
            const text=[span.name,(span.service||'')+(span.model?' · '+span.model:''),'Trạng thái: '+span.state,(span.method||'')+' '+(span.path||''),span.status?'HTTP '+span.status:'','Tổng: '+logDuration(span.duration),...phases];
            if(Number.isFinite(span.bytes))text.push('Body nhận: '+span.bytes.toLocaleString('vi-VN')+' byte (không phải kích thước trên đường truyền)');
            if(Number.isFinite(span.sentBytes))text.push('Body gửi: '+span.sentBytes.toLocaleString('vi-VN')+' byte');
            if(span.audioSeconds>0&&span.state==='success')text.push('Audio: '+span.audioSeconds.toFixed(2)+' s · RTF lượt hoàn tất: '+(span.duration/1000/span.audioSeconds).toFixed(3));
            if(span.error)text.push('Lỗi: '+span.error);write(detail,text.filter(Boolean).join('\n'));
        }
        function renderSpans(snapshot,filtered){
            const now=frozenNow??snapshot.now,allIds=new Set(filtered.map(s=>s.id)),children=new Map();for(const span of filtered)if(span.parentId&&allIds.has(span.parentId)){const list=children.get(span.parentId)||[];list.push(span);children.set(span.parentId,list);}
            for(const id of expanded)if(!allIds.has(id))expanded.delete(id);
            currentChildren=children;const visible=[],append=span=>{visible.push(span);if(expanded.has(span.id)||state.value)for(const child of children.get(span.id)||[])append(child);};for(const span of filtered)if(!span.parentId||!allIds.has(span.parentId))append(span);
            const limit=250,list=visible.slice(-limit),min=Math.min(now,...filtered.map(s=>s.start)),end=Math.max(min+1000,...filtered.map(s=>s.end??now)),window=zoom.value==='fit'?Math.max(1000,end-min):Number(zoom.value)*1000,start=zoom.value==='fit'?min:Math.max(min,now-window),range=window;
            write(fromLabel,'+'+((start-min)/1000).toFixed(1)+' s');write(toLabel,'+'+((start+range-min)/1000).toFixed(1)+' s'+(visible.length>limit?' · '+limit+'/'+visible.length+' dòng':''));
            const liveIds=new Set(list.map(s=>s.id));for(const [id,n] of rowNodes)if(!liveIds.has(id)){n.wrap.remove();rowNodes.delete(id);}
            let previous=null;for(const span of list){let nodes=rowNodes.get(span.id);if(!nodes){const wrap=make('div','wvTraceRow'),name=make('button','wvTraceName'),title=make('span'),sub=make('small'),duration=make('div','wvTraceDuration'),track=make('div','wvTraceTrack');name.type='button';name.append(title,sub);wrap.append(name,duration,track);name.onclick=()=>{selected=span.id;if(currentChildren.has(span.id)){if(expanded.has(span.id))expanded.delete(span.id);else expanded.add(span.id);}refresh();};nodes={wrap,name,title,sub,duration,track};rowNodes.set(span.id,nodes);}
                if(previous?previous.nextSibling!==nodes.wrap:rows.firstChild!==nodes.wrap)rows.insertBefore(nodes.wrap,previous?previous.nextSibling:rows.firstChild);previous=nodes.wrap;
                nodes.wrap.dataset.child=String(!!span.parentId&&allIds.has(span.parentId));nodes.wrap.dataset.error=String(span.state==='error');nodes.wrap.dataset.running=String(span.state==='running');nodes.name.setAttribute('aria-pressed',String(selected===span.id));
                write(nodes.title,(children.has(span.id)?expanded.has(span.id)?'▾ ':'▸ ':'')+(span.name||span.method||logKindNames[span.kind]||span.kind));write(nodes.sub,(span.service||span.model||logKindNames[span.kind]||span.kind)+' · '+(span.state==='running'?(logPhaseNames[span.phase]||span.phase||'Đang chạy'):span.state==='success'?'Xong':span.state==='error'?'Lỗi':span.state==='abort'?'Đã hủy':'Đang chờ'));
                write(nodes.duration,logDuration(span.end!=null?span.duration:Math.max(0,now-span.start)));
                const geometry=[start,range,span.end??now,span.phase].join('|');
                if(nodes.geometry===geometry)continue;
                nodes.geometry=geometry;nodes.track.replaceChildren();for(const phase of span.phases){const a=Math.max(start,phase.start),b=Math.min(start+range,phase.end??now);if(b<a)continue;const bar=make('i','wvTracePhase');bar.dataset.phase=phase.name;bar.style.left=((a-start)/range*100)+'%';bar.style.width=Math.max(.2,(b-a)/range*100)+'%';bar.title=(logPhaseNames[phase.name]||phase.name)+' · '+logDuration((phase.end??now)-phase.start);nodes.track.append(bar);}
            }
            if(!list.length){if(!rows.querySelector('.wvLogEmpty'))rows.append(make('div','wvLogEmpty','Chưa có tác vụ phù hợp. Các tác vụ mới sẽ xuất hiện tại đây.'));}else rows.querySelector('.wvLogEmpty')?.remove();
            renderDetail(list.find(s=>s.id===selected),now);
        }
        function renderEvents(snapshot,filtered){
            const sig=JSON.stringify(filtered.map(e=>[e.id,e.count,e.message]));if(sig===eventSignature)return;eventSignature=sig;const oldTop=events.scrollTop,wasAtBottom=events.scrollHeight-events.scrollTop-events.clientHeight<32;events.replaceChildren();
            for(const event of filtered.slice(-250)){const row=make('div','wvLogEvent');row.dataset.error=String(event.level==='error');row.append(make('small','',(event.wallTime?new Date(event.wallTime).toLocaleTimeString('vi-VN',{hour12:false}):'+'+(event.time/1000).toFixed(1)+'s')+' · '+(logKindNames[event.kind]||event.kind)+(event.service?' · '+event.service:'')),make('div','',event.message+(event.count>1?' ×'+event.count:'')));events.append(row);}
            if(!filtered.length)events.append(make('div','wvLogEmpty','Chưa có sự kiện phù hợp.'));events.scrollTop=follow.checked&&wasAtBottom?events.scrollHeight:oldTop;
        }
        function refresh(){
            const snapshot=traceSnapshot(),query=search.value.trim().toLocaleLowerCase();write(record,snapshot.recording?'Tạm dừng ghi':'Tiếp tục ghi');record.setAttribute('aria-pressed',String(snapshot.recording));
            const filtered=snapshot.spans.filter(s=>logMatches(s,kind.value,state.value,query)),filteredEvents=snapshot.events.filter(e=>logMatches(e,kind.value,state.value,query));
            const active=filtered.filter(s=>s.state==='running').length,failed=filtered.filter(s=>s.state==='error').length;write(counts,view==='waterfall'?filtered.length+' tác vụ · '+active+' đang chạy · '+failed+' lỗi'+(!snapshot.recording?' · Đã tạm dừng ghi':''):filteredEvents.length+' sự kiện · '+filteredEvents.filter(e=>e.level==='error').length+' lỗi'+(!snapshot.recording?' · Đã tạm dừng ghi':''));
            renderStats();if(view==='waterfall')renderSpans(snapshot,filtered);else{detail.hidden=true;renderEvents(snapshot,filteredEvents);}
        }
        showView('waterfall');
        return {refresh,filter(value){kind.value=Object.hasOwn(logKindNames,value)?value:'';state.value='';search.value='';eventSignature=statsSignature='';}};
    }
