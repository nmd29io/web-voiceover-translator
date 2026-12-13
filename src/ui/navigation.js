    // Universal launcher. Preserve the live settings controls and handlers.
    function installControlLayout(position){
        const section=root.querySelector('section'),bar=root.querySelector('header'),body=$('body');
        const pane=n=>root.querySelector('[data-pane="'+n+'"]');
        const label=id=>$(id)?.closest('label')||$(id);
        const make=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
        const paths={audio:'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',source:'M4 5h16v14H4zM10 10a2 2 0 1 0 0 4m8-4a2 2 0 1 0 0 4',translate:'M3 5h12M9 2v3m3 0q-1 9-9 12M5 7q3 7 10 10m0 4 4-10 4 10m-7-3h6',engine:'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zm-6 8a6 6 0 0 0 12 0m-6 6v4m-3 0h6',font:'M3 5h18M12 5v15M8 20h8',sync:'M4 7h16l-4-4M20 17H4l4 4',merge:'M4 5h5l9 14m-14 0h5L18 5m-5 0h5v5m-5 9h5v-5',buffer:'M3 4h18v5H3zM3 15h18v5H3z',logs:'M4 5h16M4 12h16M4 19h16M8 3v4M15 10v4M11 17v4',settings:'M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4m-8 2v4',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',close:'m6 6 12 12M18 6 6 18',check:'m5 12 4 4L19 6'};
        const svg=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
        const pages=[['source','Nguồn phụ đề','source'],['translate','Dịch thuật','translate'],['engine','Giọng đọc','engine'],['speed','Tốc độ và đồng bộ','sync'],['advanced','Cài đặt nâng cao','settings']];
        const style=make('style');style.textContent=":host{color-scheme:dark}\nsection,section.collapsed{position:relative;display:block;width:max-content;max-width:none;max-height:none;padding:0;overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;color:#f4f4f4;font:13px/1.4 Arial,sans-serif}\nsection>header{position:static;display:flex;min-height:0;padding:0;margin:0;gap:0;background:transparent;touch-action:none;user-select:none}\n.wvLauncher{display:grid;place-items:center;position:relative;width:40px;height:40px;padding:0;margin:0;border:1px solid #ffffff20;border-radius:50%;background:#181818dc;color:#f4f4f4;box-shadow:0 2px 8px #0004;cursor:pointer;touch-action:none;backdrop-filter:blur(10px)}\n.wvLauncher:hover,.wvLauncher[aria-expanded=true]{background:#363636ed}\n.wvLauncher svg{width:23px;height:23px}.wvDot{position:absolute;right:5px;bottom:5px;width:6px;height:6px;border-radius:50%;background:#777;box-shadow:0 0 0 2px #181818}\n.wvLauncher[data-active=true] .wvDot{background:#8adbb2}.wvLauncher[data-active=false] svg{opacity:.65}\n.wvLauncher svg,.wvMenuPanel svg{stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}\n.wvMenuPanel{position:absolute;z-index:5;display:flex;flex-direction:column;box-sizing:border-box;width:290px;overflow:hidden;background:#222222f2;color:#f5f5f5;border:1px solid #ffffff15;border-radius:12px;box-shadow:0 6px 24px #0007;backdrop-filter:blur(14px);font:13px/1.45 Arial,sans-serif;overscroll-behavior:contain}\n.wvMenuHead{flex:none;display:flex;align-items:center;gap:8px;min-height:38px;padding:5px 8px;border-bottom:1px solid #ffffff15;box-sizing:border-box}\n.wvMenuHead b{min-width:0;flex:1;font-size:13px;font-weight:600}\n.wvMenuHead button{display:grid;place-items:center;flex:none;width:28px;height:28px;margin:0;padding:4px;border:0;background:transparent;color:inherit;border-radius:50%}\n.wvMenuHead button:hover{background:#ffffff18}.wvMenuHead svg{width:17px;height:17px}\n.wvMenuScroll{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#666 transparent;padding:4px 0}\n.wvHome,.wvChoices{padding:0 4px}.wvMenuRow{display:flex;align-items:center;width:100%;min-height:36px;box-sizing:border-box;gap:9px;padding:8px;margin:0;border:0;border-radius:5px;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}\n.wvMenuRow:hover,.wvMenuRow:focus-visible{background:#ffffff14}.wvMenuRow .wvLabel{flex:1;min-width:0}.wvMenuRow .wvValue{max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#bdbdbd;font-size:11px;flex:none}\n.wvMenuRow svg{width:17px;height:17px;flex:none;vertical-align:middle}.wvMenuRow .wvArrow svg{width:13px;height:13px;color:#bdbdbd}\n.wvSwitch{width:33px;height:18px;border-radius:20px;background:#666;position:relative;flex:none}.wvSwitch:after{content:\"\";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#eee;transition:transform .15s}\n.wvMenuRow[aria-checked=true] .wvSwitch{background:#e8e8e8}.wvMenuRow[aria-checked=true] .wvSwitch:after{transform:translateX(15px);background:#292929}\n.wvPage{padding:5px 10px 9px;min-width:0;overflow-wrap:anywhere}.wvPage .tabpane{overflow:visible}.wvPage .group,.wvPage details{background:transparent;border:0;border-radius:0;border-bottom:1px solid #ffffff13;padding:7px 0;margin:3px 0}\n.wvPage .group>b,.wvPage summary,.wvPage .sectionTitle{font-size:12px;color:#e4e4e4}.wvPage label{margin:6px 0}.wvPage small{color:#aaa}\n.wvPage button:not(.wvMenuRow){border:0;background:#ffffff12;color:#eee;border-radius:6px;min-height:30px;padding:5px 9px;margin:3px 2px}\n.wvPage button:not(.wvMenuRow):hover{background:#ffffff26}\n.wvPage select,.wvPage input:not([type=checkbox]):not([type=range]):not([type=color]),.wvPage textarea{background:#333;color:#eee;border:1px solid #ffffff20;border-radius:6px;min-height:30px;padding:5px 7px}\n.wvPage input[type=range]{accent-color:#ddd;width:100%;max-width:none}.wvPage input[type=checkbox]{accent-color:#ddd;width:16px;height:16px}\n.wvPage .metric,.wvPage .metric.wide{background:#ffffff08;border:0;border-radius:6px}.wvPage .meter i{background:#bbb}.wvPage #status{color:#ddd;border:0;padding:4px 0;max-height:none}\n\n.wvPage .wvChoiceSource{display:none!important}.wvPage .wvChoiceLink{padding:8px 4px}.wvPage .wvChoiceLink:disabled{opacity:.4}\n.wvMenuFoot{flex:none;padding:5px 9px;border-top:1px solid #ffffff13;color:#999;font-size:10px}\n@media (pointer:coarse){.wvLauncher{width:42px;height:42px} .wvMenuRow{min-height:34px}.wvHome .wvMenuRow{padding-top:4px;padding-bottom:4px}.wvHome #videoControls{padding:4px 8px}.wvHome #videoTime{white-space:nowrap}.wvHome #videoRate{max-width:66px}.wvMenuHead button{width:34px;height:34px}}";style.textContent+="\n.wvMenuPanel{font-size:13px}.wvMenuRow{min-height:36px;padding:7px 8px}.wvMenuRow[aria-pressed=true]{background:#ffffff12}.wvMenuRow:disabled{opacity:.45;cursor:default}.wvMenuHead{background:#242424;min-height:40px}\n.wvMenuFoot{padding:4px 9px;font-size:10px}.wvPage{padding:5px 8px 8px}\n.wvPage .group,.wvPage details{margin:0;padding:5px 0;border:0}.wvPage .group:empty{display:none}.wvPage .group>b{display:block;margin:5px 3px;font-size:11px;color:#aaa;font-weight:500}\n.wvPage .wvField{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:34px;padding:3px 5px;margin:0;box-sizing:border-box}.wvField>span:first-child{flex:1;min-width:0}\n.wvPage .wvToggleField input[type=checkbox]{appearance:none;-webkit-appearance:none;position:relative;width:32px;height:18px;flex:none;margin:0;border:0;border-radius:20px;background:#666;cursor:pointer;vertical-align:middle}\n.wvPage .wvToggleField input[type=checkbox]:before{content:\"\";position:absolute;left:2px;top:2px;width:14px;height:14px;background:#eee;border-radius:50%;transition:transform .15s}\n.wvPage .wvToggleField input[type=checkbox]:checked{background:#ddd}.wvPage .wvToggleField input[type=checkbox]:checked:before{transform:translateX(14px);background:#292929}\n.wvPage .wvField input:disabled{opacity:.4;cursor:default}.wvPage .wvField input[type=number]{width:68px;max-width:42%;flex:none;text-align:right;height:28px;min-height:28px}.wvPage .wvField input[type=color]{width:38px;height:24px;flex:none;border:0;background:#444;border-radius:5px;padding:2px}\n.wvPage .wvSelectLabel{display:block;margin:0;padding:0}.wvPage .wvChoiceLink{min-height:34px;padding:6px 4px;gap:5px}.wvPage .wvChoiceLink>span:first-child{display:none}.wvPage .wvChoiceLink .wvValue{max-width:48%}\n.wvPage .rangeLabel,.wvPage .wvVolumeField{display:flex;flex-direction:column;padding:5px;margin:1px 0;gap:2px}.wvPage .rangeHead{font-size:12px}.wvPage input[type=range]{height:18px;max-width:none;margin:1px 0;padding:0}\n.wvPage #captionPreview{height:56px;background:#141414;margin:3px 0 6px}.wvPage .compactGrid,.wvPage .pair{display:block}.wvPage .compactGrid label{margin:0}\n.wvPage .wvDetailLink{border-top:1px solid #ffffff10;margin-top:3px}.wvPage .wvDetailLink>span:first-child{display:none}\n.wvPage .wvSourceSummary{padding:8px;background:#ffffff08;border-radius:8px;margin:2px 0 5px;overflow-wrap:anywhere}.wvSourceSummary b{display:block;font-size:13px}.wvSourceSummary small{font-size:11px;margin:2px 0}\n.wvPage .wvAction{width:100%;margin:4px 0!important}.wvPage #media{color:#ccc}.wvPage #status{color:#bdbdbd;font-size:11px}\n.wvPage .wvSection{display:block;color:#bdbdbd;font-size:11px;font-weight:500;margin:8px 5px 3px}.wvPage .metrics{display:flex;flex-direction:column;gap:2px;margin:3px 0 6px}\n.wvPage .metric{display:flex;justify-content:space-between;align-items:center;gap:6px;background:transparent;padding:4px 5px}.wvPage .metric span{margin:0;color:#aaa}.wvPage .metric strong{font-size:12px;font-weight:500;text-align:right}.wvPage .metric.wide{display:grid;grid-template-columns:1fr auto;padding:8px;background:#ffffff09}.wvPage .metric.wide strong{font-size:14px}.wvPage .metric.wide .meter{grid-column:1/-1;height:4px;background:#ffffff20;margin:3px 0 0}.wvPage .metric.wide span{display:inline}.wvPage .metric[data-warning=true] strong{color:#efb68a}\n.wvPage #inspectSummary,.wvPage #inspectDetail{background:#181818;max-height:none!important;overflow-wrap:anywhere;padding:5px;white-space:pre-wrap}\n.wvPage [data-pane=\"3\"] .compactGrid label{display:flex;grid-template-columns:none;gap:5px}.wvPage [data-pane=\"3\"] .compactGrid label span:first-child{flex:1}\n@media (pointer:coarse){.wvPage .wvField,.wvPage .wvChoiceLink{min-height:40px}.wvPage input[type=range]{height:24px}}\n";root.append(style);
        const polish=make('style');polish.textContent=`
            .wvTtsModelSettings{padding:7px 0;border-bottom:1px solid #ffffff18}.wvTtsModelSettings select,.wvTtsModelSettings textarea{width:100%;min-height:36px;box-sizing:border-box}.wvVolumeField input[type=range]{width:100%;max-width:none;touch-action:pan-y}.wvMenuRow{min-height:40px}.wvMenuHead button{width:36px;height:36px}.wvMenuPanel [hidden]{display:none!important}
            .wvMenuPanel{isolation:isolate}.wvMenuPanel[data-compact=true] .wvMenuFoot{display:none}.wvPage,.wvMenuScroll{scrollbar-gutter:stable}
            .wvPage textarea{min-height:92px;max-height:240px;resize:vertical;line-height:1.45;font:12px/1.45 ui-monospace,monospace}
            .wvPage input:not([type=checkbox]):not([type=range]):not([type=color]){min-width:0;box-sizing:border-box}
            .wvChoiceSearch{box-sizing:border-box;width:calc(100% - 8px);margin:5px 4px 7px;padding:7px 9px;border-radius:7px;min-height:34px}
            .wvChoices .wvMenuRow .wvLabel{white-space:normal;overflow-wrap:anywhere}.wvEmpty{padding:8px}
            .wvPage .wvTrackChoice{align-items:flex-start;flex-wrap:wrap}.wvPage .wvTrackChoice .wvLabel{flex-basis:100%;font-size:11px;color:#aaa}
            .wvPage .wvTrackChoice .wvValue{flex:1;max-width:none;white-space:normal;overflow-wrap:anywhere;color:#eee;text-align:left}
            .wvPage .wvTrackChoice .wvArrow{align-self:center}.wvSourceSummary b{font-size:12px}.wvSourceSummary small{margin:4px 0 0}
            .wvBufferSummary{border-top:1px solid #ffffff15;padding:7px 5px;font-size:11px;color:#aaa}
            #wvServiceManager{padding:0;min-width:0}#wvServiceManager input,#wvServiceManager select,#wvServiceManager textarea{max-width:100%}
            .wvMenuHead button:focus-visible,.wvMenuRow:focus-visible{outline:2px solid #8ecfff;outline-offset:-2px}
            .wvMenuPanel{touch-action:pan-y;max-width:calc(100vw - 16px)}.wvMenuScroll{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;touch-action:pan-y;min-height:0;-webkit-overflow-scrolling:touch}
            .wvMenuHead,.wvMenuActions,.wvMenuFoot{flex-shrink:0}.wvMenuHead b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
            .wvMenuActions{display:flex;flex-direction:column;background:#242424;border-top:1px solid #ffffff20;padding:5px 8px;overflow:hidden;overscroll-behavior:contain;touch-action:pan-y;box-sizing:border-box}
            .wvMenuActions .wvServiceStatus{flex:1 1 auto;min-height:0;font:11px/1.4 Arial;max-height:54px;overflow:auto;margin:2px 0 5px}
            .wvMenuActions .wvServiceActions{flex:0 0 auto;display:flex;gap:6px}.wvMenuActions button{flex:1;border:0;border-radius:6px;min-height:34px;background:#414141;color:#fff;margin:0;padding:6px 10px}
            .wvMenuActions button:first-child{background:#dedede;color:#181818}.wvMenuPanel textarea{max-width:100%;box-sizing:border-box}
            .wvMenuScroll>*{min-width:0}.wvAsrActions{display:grid;gap:6px;padding:4px}.wvAsrActions small{margin:0;overflow-wrap:anywhere}.wvAsrActions button{min-height:40px;margin:0}.wvAsrActions [hidden],.wvPage [hidden]{display:none!important}
            @media (pointer:coarse){.wvMenuActions button,.wvMenuScroll .wvAction,.wvMenuScroll .wvRow,.wvMenuHead button{min-height:44px}.wvMenuScroll input[type=number],.wvMenuScroll input[type=text],.wvMenuScroll input[type=url],.wvMenuScroll input[type=search],.wvMenuScroll textarea{font-size:16px}}
        `;root.append(polish);
        const stash=make('div');stash.hidden=true;section.append(stash);stash.append($('ttsToggle'),$('collapse'),$('videoControls'));
        bar.replaceChildren();
        const launch=make('button','wvLauncher');launch.type='button';launch.title='Cài đặt thuyết minh';launch.setAttribute('aria-label',launch.title);launch.setAttribute('aria-expanded','false');launch.innerHTML=svg('audio');launch.append(make('span','wvDot'));bar.append(launch);
        const panel=make('div','wvMenuPanel');panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Cài đặt thuyết minh');section.append(panel);
        const head=make('div','wvMenuHead'),back=make('button'),title=make('b','','Web Voice-over'),closeButton=make('button');back.type=closeButton.type='button';back.innerHTML=svg('left');closeButton.innerHTML=svg('close');back.setAttribute('aria-label','Quay lại');closeButton.setAttribute('aria-label','Đóng');head.append(back,title,closeButton);panel.append(head);
        const scroll=make('div','wvMenuScroll'),home=make('div','wvHome'),choices=make('div','wvChoices'),actionDock=make('div','wvMenuActions');actionDock.hidden=true;panel.append(scroll,actionDock);scroll.append(home,choices);
        panel.append(make('div','wvMenuFoot','Web Voice-over v'+VERSION+' · '+siteAdapter.id));
        const contents={};
        function content(id,nodes){const p=make('div','wvPage');p.hidden=true;p.append(...nodes);scroll.append(p);contents[id]=p;}
        const syncGroups=[label('minRate').closest('.group'),label('videoFloor').closest('.group'),$('sync')].filter(Boolean);
        const speedBox=make('div');content('speed',[speedBox]);
        pane(0).prepend($('status'));$('status').style.maxHeight='none';$('status').style.overflow='visible';
        if(siteAdapter.id!=='bilibili')label('api').hidden=true;
        label('subVisible').hidden=false;
        for(const [id,n] of [['source',0],['translate',1],['engine',2],['buffer',3],['logs',4],['font',5]]){const p=pane(n);p.hidden=false;content(id,[p]);}
        body.hidden=true;
        // Keep commonly used actions on the first page and move advanced settings to a page stack.
        const source=pane(0),caption=pane(5),translation=pane(1),enginePane=pane(2),buffer=pane(3),logs=pane(4);
        const detailsPages=[],parentPages=new Map(),pageNames=new Map(pages.map(([id,title])=>[id,title]));
        content('advanced',[]);
        for(const [id,title] of [['font','Caption'],['logs','Log dịch vụ']]){
            parentPages.set(id,'advanced');pageNames.set(id,title);detailsPages.push({id,title,parent:'advanced'});
        }
        function advanced(id,title,parent,nodes){
            const live=[...new Set(nodes.filter(Boolean))];if(!live.length)return;
            content(id,live);parentPages.set(id,parent);pageNames.set(id,title);detailsPages.push({id,title,parent});
        }
        function detachDetails(el){if(!el)return [];const kids=[...el.children].filter(e=>e.tagName!=='SUMMARY');el.remove();return kids;}
        pageNames.set('buffer','Buffer');
        const sourceSummary=make('div','wvSourceSummary'),sourceCount=make('b');sourceSummary.append(sourceCount);source.prepend(sourceSummary);
        $('load').classList.add('wvAction');
        const verifyBox=$('verified').closest('details');advanced('source-info','Thông tin nguồn','source',detachDetails(verifyBox));
        const context=$('contextAuto').closest('details'),prompt=$('promptSingle').closest('details');
        const providerGroup=$('wvServiceManager');
        advanced('translation-context','Ngữ cảnh dịch','translate',detachDetails(context));
        advanced('translation-prompt','Prompt dịch','translate',detachDetails(prompt));
        advanced('services','Dịch vụ và model','advanced',[providerGroup]);
        stash.append($('languageProviderNote'));
        stash.append($('translationStatus'));
        const mergeGroup=label('mergeCue').closest('.group'),musicDetails=$('skipMusic').closest('details'),fontDetails=$('subFont').closest('details');caption.append($('export'));
        advanced('caption-style','Kiểu chữ và nền','font',detachDetails(fontDetails));
        advanced('caption-process','Xử lý lời thoại','advanced',[mergeGroup,...detachDetails(musicDetails)]);
        const cfg=$('batchMax').closest('details');advanced('buffer-config','Cấu hình buffer','buffer',detachDetails(cfg));
        const logsUI=installLogUI($('wvServiceLogs'));
        for(const e of [buffer.querySelector('b'),...buffer.querySelectorAll(':scope > b')].filter(Boolean))e.classList.add('wvSection');
        // Retain access to video defaults without duplicating the player's own control bar.
        const videoRate=$('videoRate'),videoTime=$('videoTime');
        const playbackBar=$('videoControls');home.prepend(playbackBar);
        function speedSlider(id,text,min,max,step,value,handler){const l=make('label','wvVolumeField'),head=make('span','rangeHead'),out=make('output'),input=make('input');input.id=id;out.id=id+'Out';Object.assign(input,{type:'range',min,max,step,value});input.setAttribute('aria-label',text);head.append(make('span','',text),out);l.append(head,input);input.oninput=()=>{out.textContent=Number(input.value).toFixed(2)+'×';handler(Number(input.value));};out.textContent=Number(value).toFixed(2)+'×';speedBox.append(l);return input;}
        const videoSlider=speedSlider('wvVideoSpeed','Tốc độ video',.5,3,.05,preferredRate??baseVideoRate(),onUserVideoRate);
        let savedSpeech=1;try{const v=localStorage.getItem('wv-tts-preferred-rate');if(v!==null&&Number.isFinite(+v))savedSpeech=clamp(+v,.5,2);}catch{}
        const speechSlider=speedSlider('ttsPreferredRate','Tốc độ TTS ưu tiên',.5,2,.05,savedSpeech,v=>{try{localStorage.setItem('wv-tts-preferred-rate',String(v));}catch{}onSyncSettingsChange();});
        speedBox.append(...syncGroups);
        const resetSpeed=make('button','wvAction','Khôi phục mặc định');resetSpeed.onclick=()=>{videoSlider.value='1';videoSlider.oninput();speechSlider.value='1';speechSlider.oninput();$('minRate').value='.9';$('rate').value='1.5';for(const [id,v] of [['minRate',.9],['rate',1.5],['videoFloor',80],['syncOffset',0]]){$(id).value=v;$(id).dispatchEvent(new Event('change',{bubbles:true}));}};speedBox.append(resetSpeed);
        stash.append($('edgeVoice'),$('voices'),$('customTtsVoice'));
        const apiLabel=label('api');contents['source-info'].append(apiLabel,$('sourceLanguageInfo'));
        const subtitleApiLabel=make('label','','Model Subtitle API'),subtitleApiSelect=make('select');subtitleApiSelect.id='wvSubtitleProvider';subtitleApiLabel.append(subtitleApiSelect);
        const sourceMode=make('select');sourceMode.id='wvSubtitleSource';for(const [id,title] of [['soft','Softsub'],['api','Subtitle API'],['asr','ASR API']])sourceMode.add(new Option(title,id));sourceMode.value=subtitleSourceMode;
        const sourceLabel=make('label','','Loại nguồn');sourceLabel.append(sourceMode);source.prepend(sourceLabel);
        const asrMain=make('select');asrMain.id='wvAsrPrimary';
        const asrMainLabel=make('label','','Model ASR');asrMainLabel.append(asrMain);
        const asrStart=make('button','wvAction','Bắt đầu ASR'),asrCancel=make('button','wvAction','Dừng ASR'),asrStatus=make('small','','Chưa bắt đầu');
        asrStart.id='wvAsrStart';asrCancel.id='wvAsrCancel';asrStatus.id='wvAsrStatus';asrCancel.disabled=true;
        const asrActions=make('div','wvAsrActions'),sendNote=make('small'),sourceGroup=$('tracks').closest('.group');
        sourceGroup.querySelector('b')?.remove();
        sendNote.id='wvAsrConsent';asrStart.setAttribute('aria-describedby',sendNote.id);asrStatus.setAttribute('role','status');asrActions.append(sendNote,asrStart,asrCancel,asrStatus);
        sourceLabel.after(subtitleApiLabel,asrMainLabel,asrActions,sourceSummary,sourceGroup);
        contents['source-info'].prepend($('media'));
        const asrBufferStatus=make('small','','Chưa bắt đầu');asrBufferStatus.id='wvAsrBufferStatus';
        const asrLogLink=make('button','','Xem log ASR');asrLogLink.onclick=()=>{parentPages.set('logs','source');logsUI.filter('asr');show('logs');};asrActions.append(asrLogLink);
        const bufferLogLink=make('button','','Log và độ trễ dịch vụ');bufferLogLink.onclick=()=>{parentPages.set('logs','buffer');logsUI.filter('');show('logs');};buffer.prepend(asrBufferStatus,bufferLogLink);
        const asrConfig=make('label','','ASR: độ dài đoạn tối đa (giây)');const chunk=make('input');chunk.id='wvAsrChunk';Object.assign(chunk,{type:'number',min:5,max:120,step:5,value:asrChunkSeconds()});asrConfig.append(chunk);contents['buffer-config'].prepend(asrConfig);
        const aheadLabel=make('label','','ASR: buffer trước (giây)'),ahead=make('input'),parallelLabel=make('label','','ASR: job song song'),parallel=make('input');Object.assign(ahead,{type:'number',min:30,max:600,step:30,value:asrAheadSeconds()});Object.assign(parallel,{type:'number',min:1,max:8,step:1,value:asrParallel()});aheadLabel.append(ahead);parallelLabel.append(parallel);asrConfig.after(aheadLabel,parallelLabel);ahead.onchange=()=>{try{localStorage.setItem('wv-asr-ahead',String(Math.max(30,Math.min(600,Number(ahead.value)||180))));}catch{}ahead.value=asrAheadSeconds();asrDispatch(asrJob);};parallel.onchange=()=>{try{localStorage.setItem('wv-asr-parallel',String(Math.max(1,Math.min(8,Math.round(Number(parallel.value)||4)))));}catch{}parallel.value=asrParallel();asrDispatch(asrJob);};
        const vadLabel=make('label','','VAD: điểm cắt audio'),vadSelect=make('select');vadSelect.id='wvAsrVad';for(const [id,name] of [['off','Tắt · Đoạn cố định'],['rms','RMS · Khoảng lặng'],['silero','Silero VAD · WASM (thử nghiệm)']])vadSelect.add(new Option(name,id));vadSelect.value=asrVadMode();vadLabel.append(vadSelect);asrConfig.after(vadLabel);
        const vadNote=make('small','','DASH có chỉ mục tải theo vị trí phát. Nguồn giải mã toàn tệp giới hạn 10 phút. Đoạn đầu tối đa 6 giây. Job đã gửi giữ ranh giới cũ. Tăng số job dần sau thành công, luôn theo giới hạn model. Silero tải khi dùng; lỗi sẽ báo để bạn tự chọn lại. Audio gửi dạng WAV 16 kHz.');vadLabel.after(vadNote);
        vadSelect.onchange=()=>{try{localStorage.setItem('wv-asr-vad',vadSelect.value);}catch{}cancelAsr();asrReport('Đã đổi VAD; nhấn Bắt đầu để tạo phụ đề mới');};
        chunk.onchange=()=>{chunk.value=String(Math.max(5,Math.min(120,Number(chunk.value)||30)));try{localStorage.setItem('wv-asr-chunk',chunk.value);}catch{}cancelAsr();};
        refreshSubtitleApiOptions();refreshAsrOptions();
        function sourceFields(){
            const mode=subtitleSourceMode,asr=mode==='asr',api=mode==='api',running=!!asrJob;
            subtitleApiSelect.hidden=subtitleApiLabel.hidden=!api;
            asrMain.hidden=asrMainLabel.hidden=asrActions.hidden=!asr;
            sourceGroup.hidden=asr||api&&!subtitleApiSelect.value;
            $('tracks').hidden=mode!=='soft'||!tracks.length;
            $('load').hidden=asr||api&&!subtitleApiSelect.value;
            const action=api?'Tải lại phụ đề':'Quét lại phụ đề';
            if($('load').textContent!==action)$('load').textContent=action;
            $('status').hidden=asr;
            label('sourceLanguage').hidden=!tracks.length;
            sourceSummary.hidden=asr&&!segments.length;
            asrConfig.hidden=aheadLabel.hidden=parallelLabel.hidden=vadLabel.hidden=vadNote.hidden=asrBufferStatus.hidden=!asr;
            const track=asr?asrTrackFor(videoKey()):null;
            asrStart.hidden=running||!asrMain.value||!!track?.complete;
            asrStart.disabled=running||!asrMain.value;
            asrCancel.hidden=!running;asrCancel.disabled=!running||asrJob.controller.signal.aborted;
            sendNote.hidden=running||!!track?.complete;
            asrStatus.hidden=!asrMain.value||!running&&asrLastStatus==='Chưa bắt đầu';
            if(asr&&!running&&!track?.complete){
                const name=asrMain.selectedOptions[0]?.textContent;
                const note=asrMain.value?'Gửi audio tới '+name+' khi bắt đầu hoặc tiếp tục. Có thể phát sinh phí API.':'Chọn model ASR để bắt đầu.';
                if(sendNote.textContent!==note)sendNote.textContent=note;
                const text=track?.done?.length?'Tiếp tục ASR':'Bắt đầu ASR';
                if(asrStart.textContent!==text)asrStart.textContent=text;
            }
        }
        sourceMode.onchange=()=>{if(sourceMode.value!==subtitleSourceMode)applySubtitleSource(sourceMode.value);sourceFields();};
        asrStart.onclick=async()=>{const task=startAsr();sourceFields();try{await task;}finally{sourceFields();}};asrCancel.onclick=()=>{cancelAsr();sourceFields();};
        subtitleApiSelect.onchange=()=>{try{localStorage.setItem('wv-subtitle-api',subtitleApiSelect.value);}catch{}if(subtitleSourceMode==='api')applySubtitleSource('api');};
        asrMain.onchange=()=>{try{localStorage.setItem('wv-asr-primary',asrMain.value);}catch{}if(subtitleSourceMode==='asr')applySubtitleSource('asr');sourceFields();};
        sourceFields();
        const voiceGroup=enginePane.querySelector('.group>b');if(voiceGroup)voiceGroup.remove();
        for(const id of ['translate','mergeCue','skipMusic','showMusic','subVisible','api','contextAuto']){
            const el=$(id),l=label(id);if(!el||!l||l===el)continue;
            const text=[...l.childNodes].filter(n=>n!==el).map(n=>n.textContent).join('').trim();if(!text)continue;
            l.replaceChildren(make('span','',text),el);l.classList.add('wvField','wvToggleField');
        }
        for(const id of ['minRate','rate','videoFloor','syncOffset','mergeGap','mergeLength','subColor','subBg','batchMax','bufferMax']){
            const el=$(id),l=label(id);if(!el||!l||l===el)continue;const text=[...l.childNodes].filter(n=>n!==el).map(n=>n.textContent).join(' ').replace(/\s+/g,' ').trim();if(text){l.replaceChildren(make('span','',text),el);l.classList.add('wvField');}
        }
        enginePane.prepend(label('ttsVolume'));

        let page='home',choice=null,choiceSignature='',isOpen=false;const scrollPositions=new Map(),actionParents=new WeakMap();let dockedActions=null,dockedStatus=null;
        const rows=new Map(),links=[];
        function row(parent,text,icon,fn,suffix=true){
            const b=make('button','wvMenuRow');b.type='button';const pic=make('span');if(icon)pic.innerHTML=svg(icon);else pic.style.width='17px';b.append(pic,make('span','wvLabel',text));const value=make('span','wvValue');b.append(value);if(suffix){const a=make('span','wvArrow');a.innerHTML=svg('right');b.append(a);}b.onclick=fn;parent.append(b);return {b,value,pic};
        }
        const tts=row(home,'Thuyết minh TTS','audio',()=>{$('ttsToggle').click();refresh();},false);tts.b.setAttribute('role','switch');tts.b.append(make('span','wvSwitch'));
        const cc={b:$('captionToggle')};
        stash.append(label('subVisible'));
        for(const [id,text,icon] of pages)rows.set(id,row(home,text,icon,()=>show(id)));
        const bufferRow=row(home,'Buffer','buffer',()=>show('buffer'));playbackBar.after(bufferRow.b);
        const cacheUI=installBufferPreview(make,bufferRow,contents.buffer,content,()=>show('buffer'),()=>show('buffer-preview'));
        parentPages.set('buffer-preview','buffer');pageNames.set('buffer-preview','Xem trước cache');
        const issueViews=[['home',home,null],['buffer',buffer,null],['source',source,'source'],['translate',translation,'translation'],['engine',enginePane,'tts']].map(([page,parent,kind])=>({page,...installServiceProblems(parent,kind,k=>show(k==='translation'?'translate':k==='tts'?'engine':'source'),k=>{parentPages.set('logs',page);logsUI.filter(k==='subtitle'?'subtitle':k);show('logs');})}));

        for(const d of detailsPages){const l=row(contents[d.parent],d.title,null,()=>{parentPages.set(d.id,d.parent);if(d.id==='logs')logsUI.filter('');show(d.id);});l.b.classList.add('wvDetailLink');}

        for(const id of ['source','translate','engine'])row(contents[id],'Dịch vụ và model',null,()=>{parentPages.set('services',id);show('services');}).b.classList.add('wvDetailLink');

        const selectNames={wvAsrVad:'VAD',wvSubtitleSource:'Loại nguồn',wvSubtitleProvider:'Model Subtitle API',wvAsrPrimary:'Model ASR',sourceLanguage:'Ngôn ngữ nguồn',targetLanguage:'Dịch sang',videoRate:'Tốc độ mặc định',contextPrev:'Câu trước',contextNext:'Câu sau',tracks:'Phụ đề',engine:'Model TTS',edgeVoice:'Giọng Edge (tự động)',voices:'Giọng Web Speech (tự động)',primaryProvider:'Model dịch',subFont:'Font',subWeight:'Kiểu chữ',subMode:'Ngôn ngữ phụ đề',contextStyle:'Phong cách dịch'};
        for(const [id,name] of Object.entries(selectNames)){const el=$(id);if(!el||!el.closest('.wvPage'))continue;const container=make('div'),lab=el.closest('label');if(lab&&lab.contains(el)&&lab.querySelectorAll('input,select,textarea').length===1){lab.replaceChildren(el,container);lab.classList.add('wvSelectLabel');}else el.after(container);const l=row(container,name,null,()=>showChoice(el,name));l.b.classList.add('wvChoiceLink');if(id==='tracks')l.b.classList.add('wvTrackChoice');el.classList.add('wvChoiceSource');links.push({el,container,...l});}
        function ttsMenuVoiceLabel(){return ttsVoiceLabel(ttsPrimary());}
        function status(id){switch(id){
            case 'source':return ({soft:'Softsub',api:'Subtitle API',asr:'ASR API'})[subtitleSourceMode];
            case 'translate':return $('translate').checked?languageName(targetLanguage()):'Tắt';
            case 'engine':return ttsMenuVoiceLabel();
            case 'font':return $('subVisible').checked?'Bật':'Tắt';
            case 'sync':return 'Tự động';
            case 'merge':return $('mergeCue').checked?'Bật':'Tắt';
            case 'speed':return (preferredRate??baseVideoRate()).toFixed(2)+'× / '+preferredSpeechRate().toFixed(2)+'×';
            default:return '';
        }}
        function menuViewport(){const vv=window.visualViewport;return {left:vv?.offsetLeft||0,top:vv?.offsetTop||0,width:vv?.width||innerWidth,height:vv?.height||innerHeight};}
        function place(){
            if(!isOpen||document.hidden)return;
            const b=menuViewport(),media=position.viewport(),r=launch.getBoundingClientRect();if(b.width<1||b.height<1)return;
            const pad=8,compact=b.width<640||media.height<320,wide=['services','translation-prompt','logs'].includes(page)&&!choice;
            const w=Math.min(compact?420:page==='logs'?760:wide?440:340,Math.max(1,b.width-pad*2)),height=Math.max(1,b.height-pad*2);
            panel.style.width=w+'px';panel.style.maxHeight=height+'px';actionDock.style.maxHeight=Math.max(50,height*.35)+'px';panel.dataset.compact=String(b.height<320);panel.style.bottom='auto';
            panel.style.left=(clamp(r.right-w,b.left+pad,Math.max(b.left+pad,b.left+b.width-w-pad))-r.left)+'px';
            const actual=Math.min(height,panel.getBoundingClientRect().height),above=r.top-b.top-pad-6,below=b.top+b.height-r.bottom-pad-6;
            const preferred=above>=actual?r.top-actual-6:below>=actual?r.bottom+6:above>below?r.top-actual-6:r.bottom+6;
            panel.style.top=(clamp(preferred,b.top+pad,Math.max(b.top+pad,b.top+b.height-actual-pad))-r.top)+'px';
        }
        function syncFormActions(){
            const manager=$('wvServiceManager'),current=manager?.getFormControls?.()||{},actions=current.actions||null,statusNode=current.status||null;
            if(dockedActions!==actions){if(dockedActions)actionParents.get(dockedActions)?.append(dockedActions);dockedActions=actions;if(actions){if(!actionParents.has(actions))actionParents.set(actions,actions.parentElement);actionDock.append(actions);}}
            if(dockedStatus!==statusNode){if(dockedStatus)manager?.append(dockedStatus);dockedStatus=statusNode;if(statusNode)actionDock.prepend(statusNode);}
            actionDock.hidden=!isOpen||page!=='services'||!!choice||!actions;
        }
        function notifyView(){root.dispatchEvent(new CustomEvent('wv-ui-change',{detail:{page:choice?'choice:'+page:page,open:isOpen}}));}
        function rememberScroll(){scrollPositions.set(choice?'choice:'+choice.el.id:page,scroll.scrollTop);}
        const choiceSearch=make('input','wvChoiceSearch'),choiceList=make('div');
        choiceSearch.type='search';choiceSearch.placeholder='Tìm ngôn ngữ, giọng hoặc model…';choiceSearch.setAttribute('aria-label','Tìm lựa chọn');
        choices.append(choiceSearch,choiceList);
        const searchText=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
        choiceSearch.oninput=()=>{choiceSignature='';drawChoices();};
        function drawChoices(){
            if(!choice)return;const el=choice.el,options=[...el.options],query=searchText(choiceSearch.value);
            const signature=JSON.stringify([query,options.map(o=>[o.value,o.textContent,o.disabled,o.selected])]);if(signature===choiceSignature)return;
            choiceSignature=signature;choiceList.replaceChildren();choiceSearch.hidden=options.length<8;
            for(const opt of options){if(query&&!searchText(opt.textContent+' '+opt.value).includes(query))continue;
                const value=opt.value,l=row(choiceList,opt.textContent,opt.selected?'check':null,()=>{if(el.value===value&&[sourceMode,subtitleApiSelect,asrMain].includes(el)){show(page);return;}el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));show(page);},false);
                l.b.disabled=opt.disabled;l.b.setAttribute('aria-pressed',String(opt.selected));
            }
            if(!choiceList.childElementCount)choiceList.append(make('small','wvEmpty','Không có lựa chọn phù hợp'));
        }
        function show(id,remember=true){if(remember)rememberScroll();if(page==='buffer-preview'&&id!=='buffer-preview')stopBufferPreview();if(id==='buffer-preview'&&page!=='buffer-preview')cacheUI.openPreview();if(page==='services'&&id!=='services')$('wvServiceManager')?.resetView?.();page=id;choice=null;choiceSignature='';home.hidden=id!=='home';choices.hidden=true;back.hidden=id==='home';for(const [key,p] of Object.entries(contents))p.hidden=key!==id;title.textContent=id==='home'?'Web Voice-over':pageNames.get(id)||'Cài đặt';scroll.scrollTop=scrollPositions.get(id)||0;syncFormActions();if(id==='source')sourceFields();if(id==='buffer')renderMetrics();refresh();notifyView();}
        function showChoice(el,name){rememberScroll();choice={el,name};choiceSearch.value='';choiceSignature='';home.hidden=true;for(const p of Object.values(contents))p.hidden=true;choices.hidden=false;back.hidden=false;title.textContent=name;drawChoices();scroll.scrollTop=0;syncFormActions();place();notifyView();}
        function close(){if(!isOpen)return;stopBufferPreview();rememberScroll();const manager=$('wvServiceManager');manager?.resetView?.();stopVoicePreviews();const hadFocus=panel.contains(root.activeElement);isOpen=false;panel.hidden=true;launch.setAttribute('aria-expanded','false');choice=null;syncFormActions();if(hadFocus)launch.focus({preventScroll:true});notifyView();}
        function open(id='home'){isOpen=true;panel.hidden=false;launch.setAttribute('aria-expanded','true');show(id,false);}
        function refresh(){
            if(document.hidden)return;const state=!enabled?'Đã tắt':!verified?'Chờ phụ đề':video?.paused?'Tạm dừng':active?'Đang đọc':syncRecovery?'Đang tải':lastAudioError?'Lỗi TTS':'Sẵn sàng';launch.dataset.active=String(!!(enabled&&active&&!video?.paused));launch.title='Thuyết minh · '+state;tts.value.textContent=state;tts.b.setAttribute('aria-checked',String(enabled));if(!isOpen)return;sourceFields();cc.b.setAttribute('aria-checked',String($('subVisible').checked));sourceCount.textContent=subtitleSourceMode==='api'&&!subtitleApiSelect.value?'Chọn model Subtitle API':segments.length?segments.length.toLocaleString('vi-VN')+' cue · '+(verified?'Đã xác minh':'Chưa xác minh'):(busy?'Đang quét phụ đề…':'Chưa có phụ đề');for(const [id,r] of rows){if(id==='buffer')continue;const value=status(id);if(r.value.textContent!==value)r.value.textContent=value;}
            for(const l of links){l.container.hidden=l.el.hidden||l.el.style.display==='none';l.b.disabled=l.el.disabled;const v=l.el.selectedOptions[0]?.textContent||'Chưa chọn';if(l.value.textContent!==v)l.value.textContent=v;l.b.title=v;}
            if(!choice&&['home','buffer','buffer-preview'].includes(page))cacheUI.refresh(page);
            if(!choice&&page==='logs')logsUI.refresh();for(const view of issueViews)if(!choice&&(view.page===page||page==='home'&&view.page==='home'))view.refresh();
            if(page==='speed')renderVideoControls();if(page==='services'&&!choice)title.textContent=$('wvServiceManager')?.viewTitle?.()||'Dịch vụ và model';if(page==='translate'){const on=$('translate').checked;for(const l of links)if(['targetLanguage','primaryProvider','contextStyle'].includes(l.el.id))l.container.hidden=!on||l.el.hidden;for(const e of translation.querySelectorAll(':scope > .wvDetailLink'))e.hidden=!on;}if(choice)drawChoices();syncFormActions();place();
        }
        function navigateBack(){if(choice){show(page);return;}if(page==='services'&&$('wvServiceManager')?.closeActiveForm?.())return;if(page!=='home')show(parentPages.get(page)||'home');else close();}
        launch.onclick=()=>{if(isOpen)close();else open();};back.onclick=navigateBack;closeButton.onclick=close;
        document.addEventListener('pointerdown',e=>{if(isOpen&&!e.composedPath().includes(root.host))close();},true);
        document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen){navigateBack();e.stopPropagation();}},true);
        // Keep native vertical scrolling and text editing; only stop gestures reaching the player.
        for(const name of ['pointerdown','pointerup','touchstart','touchmove','touchend','wheel'])panel.addEventListener(name,e=>e.stopPropagation(),{passive:true});
        panel.addEventListener('input',refresh);panel.addEventListener('change',refresh);panel.addEventListener('toggle',refresh,true);
        let serviceListScroll=0,serviceFormOpen=false;
        root.addEventListener('wv-service-form',e=>{const editing=!!$('wvServiceManager')?.getFormControls?.().actions;if(!editing&&e.detail?.resetScroll){scroll.scrollTop=0;}else if(editing&&!serviceFormOpen){serviceListScroll=scroll.scrollTop;scroll.scrollTop=0;}else if(!editing&&serviceFormOpen){scroll.scrollTop=serviceListScroll;}else if(editing&&e.detail?.resetScroll)scroll.scrollTop=0;serviceFormOpen=editing;syncFormActions();if(page==='services')title.textContent=$('wvServiceManager')?.viewTitle?.()||'Dịch vụ và model';place();});
        refresh();
        return {open,close,refresh,busy:()=>isOpen,currentPage:()=>choice?'choice:'+page:page};
    }


