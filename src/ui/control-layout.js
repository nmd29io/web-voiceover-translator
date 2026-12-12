    // Universal launcher. Preserve the live settings controls and handlers.
    function installControlLayout(position){
        const section=root.querySelector('section'),bar=root.querySelector('header'),body=$('body');
        const pane=n=>root.querySelector('[data-pane="'+n+'"]');
        const label=id=>$(id)?.closest('label')||$(id);
        const make=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
        const paths={audio:'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',source:'M4 5h16v14H4zM10 10a2 2 0 1 0 0 4m8-4a2 2 0 1 0 0 4',translate:'M3 5h12M9 2v3m3 0q-1 9-9 12M5 7q3 7 10 10m0 4 4-10 4 10m-7-3h6',engine:'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zm-6 8a6 6 0 0 0 12 0m-6 6v4m-3 0h6',font:'M3 5h18M12 5v15M8 20h8',sync:'M4 7h16l-4-4M20 17H4l4 4',merge:'M4 5h5l9 14m-14 0h5L18 5m-5 0h5v5m-5 9h5v-5',buffer:'M3 4h18v5H3zM3 15h18v5H3z',debug:'M8 8h8v10H8zM4 9l4 2m8 0 4-2M4 16h4m8 0h4M9 8V5m6 3V5',volume:'M3 9v6h4l5 4V5L7 9H3zm13-1q6 4 0 8',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',close:'m6 6 12 12M18 6 6 18',check:'m5 12 4 4L19 6'};
        const svg=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
        const pages=[['source','Nguồn phụ đề','source'],['translate','Dịch thuật','translate'],['engine','Giọng đọc','engine'],['volume','Âm lượng','volume'],['speed','Tốc độ','sync'],['buffer','Buffer','buffer'],['advanced','Cài đặt nâng cao','sync']];
        const style=make('style');style.textContent=":host{color-scheme:dark}\nsection,section.collapsed{position:relative;display:block;width:max-content;max-width:none;max-height:none;padding:0;overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;color:#f4f4f4;font:13px/1.4 Arial,sans-serif}\nsection>header{position:static;display:flex;min-height:0;padding:0;margin:0;gap:0;background:transparent;touch-action:none;user-select:none}\n.wvLauncher{display:grid;place-items:center;position:relative;width:40px;height:40px;padding:0;margin:0;border:1px solid #ffffff20;border-radius:50%;background:#181818dc;color:#f4f4f4;box-shadow:0 2px 8px #0004;cursor:pointer;touch-action:none;backdrop-filter:blur(10px)}\n.wvLauncher:hover,.wvLauncher[aria-expanded=true]{background:#363636ed}\n.wvLauncher svg{width:23px;height:23px}.wvDot{position:absolute;right:5px;bottom:5px;width:6px;height:6px;border-radius:50%;background:#777;box-shadow:0 0 0 2px #181818}\n.wvLauncher[data-active=true] .wvDot{background:#8adbb2}.wvLauncher[data-active=false] svg{opacity:.65}\n.wvLauncher svg,.wvMenuPanel svg{stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}\n.wvMenuPanel{position:absolute;z-index:5;display:flex;flex-direction:column;box-sizing:border-box;width:290px;overflow:hidden;background:#222222f2;color:#f5f5f5;border:1px solid #ffffff15;border-radius:12px;box-shadow:0 6px 24px #0007;backdrop-filter:blur(14px);font:13px/1.45 Arial,sans-serif;overscroll-behavior:contain}\n.wvMenuHead{flex:none;display:flex;align-items:center;gap:8px;min-height:38px;padding:5px 8px;border-bottom:1px solid #ffffff15;box-sizing:border-box}\n.wvMenuHead b{min-width:0;flex:1;font-size:13px;font-weight:600}\n.wvMenuHead button{display:grid;place-items:center;flex:none;width:28px;height:28px;margin:0;padding:4px;border:0;background:transparent;color:inherit;border-radius:50%}\n.wvMenuHead button:hover{background:#ffffff18}.wvMenuHead svg{width:17px;height:17px}\n.wvMenuScroll{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#666 transparent;padding:4px 0}\n.wvHome,.wvChoices{padding:0 4px}.wvMenuRow{display:flex;align-items:center;width:100%;min-height:36px;box-sizing:border-box;gap:9px;padding:8px;margin:0;border:0;border-radius:5px;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}\n.wvMenuRow:hover,.wvMenuRow:focus-visible{background:#ffffff14}.wvMenuRow .wvLabel{flex:1;min-width:0}.wvMenuRow .wvValue{max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#bdbdbd;font-size:11px;flex:none}\n.wvMenuRow svg{width:17px;height:17px;flex:none;vertical-align:middle}.wvMenuRow .wvArrow svg{width:13px;height:13px;color:#bdbdbd}\n.wvSwitch{width:33px;height:18px;border-radius:20px;background:#666;position:relative;flex:none}.wvSwitch:after{content:\"\";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#eee;transition:transform .15s}\n.wvMenuRow[aria-checked=true] .wvSwitch{background:#e8e8e8}.wvMenuRow[aria-checked=true] .wvSwitch:after{transform:translateX(15px);background:#292929}\n.wvPage{padding:5px 10px 9px;min-width:0;overflow-wrap:anywhere}.wvPage .tabpane{overflow:visible}.wvPage .group,.wvPage details{background:transparent;border:0;border-radius:0;border-bottom:1px solid #ffffff13;padding:7px 0;margin:3px 0}\n.wvPage .group>b,.wvPage summary,.wvPage .sectionTitle{font-size:12px;color:#e4e4e4}.wvPage label{margin:6px 0}.wvPage small{color:#aaa}\n.wvPage button:not(.wvMenuRow){border:0;background:#ffffff12;color:#eee;border-radius:6px;min-height:30px;padding:5px 9px;margin:3px 2px}\n.wvPage button:not(.wvMenuRow):hover{background:#ffffff26}\n.wvPage select,.wvPage input:not([type=checkbox]):not([type=range]):not([type=color]),.wvPage textarea{background:#333;color:#eee;border:1px solid #ffffff20;border-radius:6px;min-height:30px;padding:5px 7px}\n.wvPage input[type=range]{accent-color:#ddd;width:100%;max-width:none}.wvPage input[type=checkbox]{accent-color:#ddd;width:16px;height:16px}\n.wvPage .metric,.wvPage .metric.wide{background:#ffffff08;border:0;border-radius:6px}.wvPage .meter i{background:#bbb}.wvPage #status{color:#ddd;border:0;padding:4px 0;max-height:none}\n.wvPage #volumeControls{display:block}.wvPage #volumeControls label{margin:8px 0}\n.wvPage .wvChoiceSource{display:none!important}.wvPage .wvChoiceLink{padding:8px 4px}.wvPage .wvChoiceLink:disabled{opacity:.4}\n.wvMenuFoot{flex:none;padding:5px 9px;border-top:1px solid #ffffff13;color:#999;font-size:10px}\n@media (pointer:coarse){.wvLauncher{width:42px;height:42px}.wvMenuRow{min-height:40px}.wvMenuHead button{width:34px;height:34px}}";style.textContent+="\n.wvMenuPanel{font-size:13px}.wvMenuRow{min-height:36px;padding:7px 8px}.wvMenuRow[aria-pressed=true]{background:#ffffff12}.wvMenuRow:disabled{opacity:.45;cursor:default}.wvMenuHead{background:#242424;min-height:40px}\n.wvMenuFoot{padding:4px 9px;font-size:10px}.wvPage{padding:5px 8px 8px}\n.wvPage .group,.wvPage details{margin:0;padding:5px 0;border:0}.wvPage .group:empty{display:none}.wvPage .group>b{display:block;margin:5px 3px;font-size:11px;color:#aaa;font-weight:500}\n.wvPage .wvField{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:34px;padding:3px 5px;margin:0;box-sizing:border-box}.wvField>span:first-child{flex:1;min-width:0}\n.wvPage .wvToggleField input[type=checkbox]{appearance:none;-webkit-appearance:none;position:relative;width:32px;height:18px;flex:none;margin:0;border:0;border-radius:20px;background:#666;cursor:pointer;vertical-align:middle}\n.wvPage .wvToggleField input[type=checkbox]:before{content:\"\";position:absolute;left:2px;top:2px;width:14px;height:14px;background:#eee;border-radius:50%;transition:transform .15s}\n.wvPage .wvToggleField input[type=checkbox]:checked{background:#ddd}.wvPage .wvToggleField input[type=checkbox]:checked:before{transform:translateX(14px);background:#292929}\n.wvPage .wvField input:disabled{opacity:.4;cursor:default}.wvPage .wvField input[type=number]{width:68px;max-width:42%;flex:none;text-align:right;height:28px;min-height:28px}.wvPage .wvField input[type=color]{width:38px;height:24px;flex:none;border:0;background:#444;border-radius:5px;padding:2px}\n.wvPage .wvSelectLabel{display:block;margin:0;padding:0}.wvPage .wvChoiceLink{min-height:34px;padding:6px 4px;gap:5px}.wvPage .wvChoiceLink>span:first-child{display:none}.wvPage .wvChoiceLink .wvValue{max-width:48%}\n.wvPage .rangeLabel,.wvPage .wvVolumeField{display:flex;flex-direction:column;padding:5px;margin:1px 0;gap:2px}.wvPage .rangeHead{font-size:12px}.wvPage input[type=range]{height:18px;max-width:none;margin:1px 0;padding:0}\n.wvPage #captionPreview{height:56px;background:#141414;margin:3px 0 6px}.wvPage .compactGrid,.wvPage .pair{display:block}.wvPage .compactGrid label{margin:0}\n.wvPage .wvDetailLink{border-top:1px solid #ffffff10;margin-top:3px}.wvPage .wvDetailLink>span:first-child{display:none}\n.wvPage .wvSourceSummary{padding:8px;background:#ffffff08;border-radius:8px;margin:2px 0 5px;overflow-wrap:anywhere}.wvSourceSummary b{display:block;font-size:13px}.wvSourceSummary small{font-size:11px;margin:2px 0}\n.wvPage .wvAction{width:100%;margin:4px 0!important}.wvPage #media{color:#ccc}.wvPage #status{color:#bdbdbd;font-size:11px}\n.wvPage .wvSection{display:block;color:#bdbdbd;font-size:11px;font-weight:500;margin:8px 5px 3px}.wvPage .metrics{display:flex;flex-direction:column;gap:2px;margin:3px 0 6px}\n.wvPage .metric{display:flex;justify-content:space-between;align-items:center;gap:6px;background:transparent;padding:4px 5px}.wvPage .metric span{margin:0;color:#aaa}.wvPage .metric strong{font-size:12px;font-weight:500;text-align:right}.wvPage .metric.wide{display:grid;grid-template-columns:1fr auto;padding:8px;background:#ffffff09}.wvPage .metric.wide strong{font-size:14px}.wvPage .metric.wide .meter{grid-column:1/-1;height:4px;background:#ffffff20;margin:3px 0 0}.wvPage .metric.wide span{display:inline}.wvPage .metric[data-warning=true] strong{color:#efb68a}\n.wvPage #inspectSummary,.wvPage #inspectDetail{background:#181818;max-height:none!important;overflow-wrap:anywhere;padding:5px;white-space:pre-wrap}\n.wvPage [data-pane=\"3\"] .compactGrid label{display:flex;grid-template-columns:none;gap:5px}.wvPage [data-pane=\"3\"] .compactGrid label span:first-child{flex:1}\n@media (pointer:coarse){.wvPage .wvField,.wvPage .wvChoiceLink{min-height:40px}.wvPage input[type=range]{height:24px}}\n";root.append(style);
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
            .wvMenuScroll>*{min-width:0}.wvMenuPanel #duckSettings{border-top:1px solid #ffffff12;margin-top:6px;padding-top:5px}
            @media (pointer:coarse){.wvMenuActions button{min-height:40px}.wvMenuScroll input[type=number],.wvMenuScroll input[type=text],.wvMenuScroll input[type=url],.wvMenuScroll input[type=search],.wvMenuScroll textarea{font-size:16px}}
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
        for(const [id,n] of [['source',0],['translate',1],['engine',2],['buffer',3],['debug',4],['font',5]]){const p=pane(n);p.hidden=false;content(id,[p]);}
                content('volume',[$('volumeControls'),$('duckControls')]);body.hidden=true;
        // Keep commonly used actions on the first page and move advanced settings to a page stack.
        const source=pane(0),caption=pane(5),translation=pane(1),enginePane=pane(2),buffer=pane(3),debug=pane(4);
        const detailsPages=[],parentPages=new Map(),pageNames=new Map(pages.map(([id,title])=>[id,title]));
        content('advanced',[]);
        for(const [id,title] of [['font','Cài đặt phụ đề'],['debug','Chẩn đoán']]){
            parentPages.set(id,'advanced');pageNames.set(id,title);detailsPages.push({id,title,parent:'advanced'});
        }
        function advanced(id,title,parent,nodes){
            const live=[...new Set(nodes.filter(Boolean))];if(!live.length)return;
            content(id,live);parentPages.set(id,parent);pageNames.set(id,title);detailsPages.push({id,title,parent});
        }
        function detachDetails(el){if(!el)return [];const kids=[...el.children].filter(e=>e.tagName!=='SUMMARY');el.remove();return kids;}
        const sourceSummary=make('div','wvSourceSummary'),sourceCount=make('b'),sourceTitle=make('small');sourceSummary.append(sourceCount,sourceTitle);source.prepend(sourceSummary);
        sourceTitle.append($('media'));$('load').classList.add('wvAction');$('load').textContent='Quét lại phụ đề';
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
        const inspector=$('inspectList').closest('details'),monitor=$('debugCards').closest('details');
        // Preserve the pane ancestor required by Core, but move each panel's actual contents.
        const monitorNodes=detachDetails(monitor);debug.prepend(...monitorNodes,$('sync'));
        advanced('debug-inspector','Translation Inspector','debug',detachDetails(inspector));
        const nestedInspector=$('inspectDetail').closest('details');advanced('debug-json','Prompt và JSON','debug-inspector',detachDetails(nestedInspector));
        for(const e of [buffer.querySelector('b'),...buffer.querySelectorAll(':scope > b'),debug.querySelector(':scope > b')].filter(Boolean))e.classList.add('wvSection');
        // Retain access to video defaults without duplicating the player's own control bar.
        const videoRate=$('videoRate'),videoTime=$('videoTime');
        stash.append(videoTime,videoRate);
        function speedSlider(id,text,min,max,step,value,handler){const l=make('label','wvVolumeField'),head=make('span','rangeHead'),out=make('output'),input=make('input');input.id=id;out.id=id+'Out';Object.assign(input,{type:'range',min,max,step,value});input.setAttribute('aria-label',text);head.append(make('span','',text),out);l.append(head,input);input.oninput=()=>{out.textContent=Number(input.value).toFixed(2)+'×';handler(Number(input.value));};out.textContent=Number(value).toFixed(2)+'×';speedBox.append(l);return input;}
        const videoSlider=speedSlider('wvVideoSpeed','Tốc độ video',.5,3,.05,preferredRate??baseVideoRate(),onUserVideoRate);
        let savedSpeech=1;try{const v=localStorage.getItem('wv-tts-preferred-rate');if(v!==null&&Number.isFinite(+v))savedSpeech=clamp(+v,.5,2);}catch{}
        const speechSlider=speedSlider('ttsPreferredRate','Tốc độ TTS ưu tiên',.5,2,.05,savedSpeech,v=>{try{localStorage.setItem('wv-tts-preferred-rate',String(v));}catch{}onSyncSettingsChange();});
        const syncDetails=make('details');syncDetails.append(make('summary','','Cài đặt đồng bộ'),...syncGroups.filter(x=>x!==$('sync')));speedBox.append(syncDetails);
        const resetSpeed=make('button','wvAction','Khôi phục mặc định');resetSpeed.onclick=()=>{videoSlider.value='1';videoSlider.oninput();speechSlider.value='1';speechSlider.oninput();$('minRate').value='.9';$('rate').value='1.5';for(const [id,v] of [['minRate',.9],['rate',1.5],['videoFloor',80],['syncOffset',0]]){$(id).value=v;$(id).dispatchEvent(new Event('change',{bubbles:true}));}};speedBox.append(resetSpeed);
        stash.append(label('speechFallback'),label('fallbackEnabled'),$('edgeVoice'),$('voices'),$('customTtsVoice'));
        const apiLabel=label('api');contents['source-info'].append(apiLabel,$('sourceLanguageInfo'));
        const subtitleApiLabel=make('label','','API phụ đề dự phòng'),subtitleApiSelect=make('select');subtitleApiSelect.id='wvSubtitleProvider';subtitleApiLabel.append(subtitleApiSelect);
        contents['source-info'].append(subtitleApiLabel,make('small','','Chỉ dùng khi không thấy softsub. Khi chọn API, URL trang video và các tham số nhận dạng video được gửi tới dịch vụ đã chọn. Không gửi cookie hoặc URL luồng media.'));
        refreshSubtitleApiOptions();
        subtitleApiSelect.onchange=()=>{try{localStorage.setItem('wv-subtitle-api',subtitleApiSelect.value);}catch{}cancelSubtitleApi();scheduleSubtitleDiscovery(100);};
        const duck=$('duckSettings'),duckDetails=make('details');duckDetails.append(make('summary','','Thời gian giảm âm'));for(const id of ['duckAttack','duckHold','duckRelease'])duckDetails.append(label(id));duck.append(duckDetails);const level=$('duckLevel');level.type='range';level.style.width='100%';level.style.maxWidth='none';level.addEventListener('input',()=>level.dispatchEvent(new Event('change',{bubbles:true})));
        const duckActual=make('small');duckActual.id='wvDuckActual';duck.prepend(duckActual);
        const voiceGroup=enginePane.querySelector('.group>b');if(voiceGroup)voiceGroup.remove();
        for(const id of ['translate','fallbackEnabled','speechFallback','duckEnabled','debugCapture','mergeCue','skipMusic','showMusic','subVisible','api','contextAuto']){
            const el=$(id),l=label(id);if(!el||!l||l===el)continue;
            const text=[...l.childNodes].filter(n=>n!==el).map(n=>n.textContent).join('').trim();if(!text)continue;
            l.replaceChildren(make('span','',text),el);l.classList.add('wvField','wvToggleField');
        }
        for(const id of ['minRate','rate','videoFloor','syncOffset','duckLevel','duckAttack','duckHold','duckRelease','mergeGap','mergeLength','subColor','subBg','batchMax','bufferMax']){
            const el=$(id),l=label(id);if(!el||!l||l===el)continue;const text=[...l.childNodes].filter(n=>n!==el).map(n=>n.textContent).join(' ').replace(/\s+/g,' ').trim();if(text){l.replaceChildren(make('span','',text),el);l.classList.add('wvField');}
        }
        for(const id of ['ttsVolume','videoVolume']){const l=label(id),input=$(id),out=$(id+'Out'),line=make('span','rangeHead');line.append(make('span','',id==='ttsVolume'?'Âm lượng TTS':'Âm lượng video'),out);l.replaceChildren(line,input);l.classList.add('wvVolumeField');}

        let page='home',choice=null,choiceSignature='',isOpen=false;const scrollPositions=new Map(),actionParents=new WeakMap();let dockedActions=null,dockedStatus=null;
        const rows=new Map(),links=[];
        function row(parent,text,icon,fn,suffix=true){
            const b=make('button','wvMenuRow');b.type='button';const pic=make('span');if(icon)pic.innerHTML=svg(icon);else pic.style.width='17px';b.append(pic,make('span','wvLabel',text));const value=make('span','wvValue');b.append(value);if(suffix){const a=make('span','wvArrow');a.innerHTML=svg('right');b.append(a);}b.onclick=fn;parent.append(b);return {b,value,pic};
        }
        const tts=row(home,'Thuyết minh TTS','audio',()=>{$('ttsToggle').click();refresh();},false);tts.b.setAttribute('role','switch');tts.b.append(make('span','wvSwitch'));
        const cc=row(home,'Hiện phụ đề','font',()=>{$('captionToggle').click();refresh();},false);cc.value.remove();cc.b.setAttribute('role','switch');cc.b.append(make('span','wvSwitch'));
        stash.append(label('subVisible'));
        for(const [id,text,icon] of pages)rows.set(id,row(home,text,icon,()=>show(id)));
        const cacheUI=installBufferPreview(make,rows.get('buffer'),contents.buffer,content,()=>show('buffer'),()=>show('buffer-preview'));
        parentPages.set('buffer-preview','buffer');pageNames.set('buffer-preview','Xem trước cache');
        for(const d of detailsPages){const l=row(contents[d.parent],d.title,null,()=>{if(d.id==='services')parentPages.set('services',d.parent);show(d.id);});l.b.classList.add('wvDetailLink');}

        const selectNames={sourceLanguage:'Ngôn ngữ nguồn',targetLanguage:'Dịch sang',videoRate:'Tốc độ mặc định',contextPrev:'Câu trước',contextNext:'Câu sau',tracks:'Phụ đề',engine:'Model chính',ttsFallbackProvider:'Model dự phòng',edgeVoice:'Giọng Edge (tự động)',voices:'Giọng Web Speech (tự động)',primaryProvider:'Model chính',fallbackProvider:'Model dự phòng',subFont:'Font',subWeight:'Kiểu chữ',subMode:'Ngôn ngữ phụ đề',contextStyle:'Phong cách dịch'};
        for(const [id,name] of Object.entries(selectNames)){const el=$(id);if(!el||!el.closest('.wvPage'))continue;const container=make('div'),lab=el.closest('label');if(lab&&lab.contains(el)&&lab.querySelectorAll('input,select,textarea').length===1){lab.replaceChildren(el,container);lab.classList.add('wvSelectLabel');}else el.after(container);const l=row(container,name,null,()=>showChoice(el,name));l.b.classList.add('wvChoiceLink');if(id==='tracks')l.b.classList.add('wvTrackChoice');el.classList.add('wvChoiceSource');links.push({el,container,...l});}
        function ttsMenuVoiceLabel(){return ttsVoiceLabel(ttsPrimary());}
        function status(id){switch(id){
            case 'source':{const t=tracks[$('tracks').selectedIndex];return t?languageName(trackLanguage(t)):'Chưa có';}
            case 'translate':return $('translate').checked?languageName(targetLanguage()):'Tắt';
            case 'engine':return ttsMenuVoiceLabel();
            case 'font':return $('subVisible').checked?'Bật':'Tắt';
            case 'sync':return 'Tự động';
            case 'merge':return $('mergeCue').checked?'Bật':'Tắt';
            case 'volume':return Math.round((videoVolume??video?.volume??1)*100)+'% / '+Math.round(ttsVolume*100)+'%';
            case 'speed':return (preferredRate??baseVideoRate()).toFixed(2)+'× / '+preferredSpeechRate().toFixed(2)+'×';
            default:return '';
        }}
        function menuViewport(){const vv=window.visualViewport;return {left:vv?.offsetLeft||0,top:vv?.offsetTop||0,width:vv?.width||innerWidth,height:vv?.height||innerHeight};}
        function place(){
            if(!isOpen||document.hidden)return;
            const b=menuViewport(),media=position.viewport(),r=launch.getBoundingClientRect();if(b.width<1||b.height<1)return;
            const pad=8,compact=b.width<640||media.height<320,wide=['services','translation-prompt','debug-json'].includes(page)&&!choice;
            const w=Math.min(compact?420:wide?420:330,Math.max(1,b.width-pad*2)),height=Math.max(1,b.height-pad*2);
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
                const value=opt.value,l=row(choiceList,opt.textContent,opt.selected?'check':null,()=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));show(page);},false);
                l.b.disabled=opt.disabled;l.b.setAttribute('aria-pressed',String(opt.selected));
            }
            if(!choiceList.childElementCount)choiceList.append(make('small','wvEmpty','Không có lựa chọn phù hợp'));
        }
        function show(id,remember=true){if(remember)rememberScroll();if(page==='buffer-preview'&&id!=='buffer-preview')stopBufferPreview();if(id==='buffer-preview'&&page!=='buffer-preview')cacheUI.openPreview();if(page==='services'&&id!=='services')$('wvServiceManager')?.resetView?.();page=id;choice=null;choiceSignature='';home.hidden=id!=='home';choices.hidden=true;back.hidden=id==='home';for(const [key,p] of Object.entries(contents))p.hidden=key!==id;title.textContent=id==='home'?'Web Voice-over':pageNames.get(id)||'Cài đặt';scroll.scrollTop=scrollPositions.get(id)||0;syncFormActions();if(id==='buffer'||id==='debug')renderMetrics();if(id==='debug-inspector')renderInspector();refresh();notifyView();}
        function showChoice(el,name){rememberScroll();choice={el,name};choiceSearch.value='';choiceSignature='';home.hidden=true;for(const p of Object.values(contents))p.hidden=true;choices.hidden=false;back.hidden=false;title.textContent=name;drawChoices();scroll.scrollTop=0;syncFormActions();place();notifyView();}
        function close(){if(!isOpen)return;stopBufferPreview();rememberScroll();const manager=$('wvServiceManager');manager?.resetView?.();stopVoicePreviews();const hadFocus=panel.contains(root.activeElement);isOpen=false;panel.hidden=true;launch.setAttribute('aria-expanded','false');choice=null;syncFormActions();if(hadFocus)launch.focus({preventScroll:true});notifyView();}
        function open(id='home'){isOpen=true;panel.hidden=false;launch.setAttribute('aria-expanded','true');show(id,false);}
        function refresh(){
            if(document.hidden)return;const state=!enabled?'Đã tắt':!verified?'Chờ phụ đề':video?.paused?'Tạm dừng':active?'Đang đọc':syncRecovery?'Đang tải':lastAudioError?'Lỗi TTS':'Sẵn sàng';launch.dataset.active=String(!!(enabled&&active&&!video?.paused));launch.title='Thuyết minh · '+state;tts.value.textContent=state;tts.b.setAttribute('aria-checked',String(enabled));if(!isOpen)return;cc.b.setAttribute('aria-checked',String($('subVisible').checked));sourceCount.textContent=segments.length?segments.length.toLocaleString('vi-VN')+' cue · '+(verified?'Đã xác minh':'Chưa xác minh'):(busy?'Đang quét phụ đề…':'Chưa có phụ đề');for(const [id,r] of rows){if(id==='buffer')continue;const value=status(id);if(r.value.textContent!==value)r.value.textContent=value;}
            for(const l of links){l.container.hidden=l.el.hidden||l.el.style.display==='none';l.b.disabled=l.el.disabled;const v=l.el.selectedOptions[0]?.textContent||'Chưa chọn';if(l.value.textContent!==v)l.value.textContent=v;l.b.title=v;}
            if(!choice&&['home','buffer','buffer-preview'].includes(page))cacheUI.refresh(page);
            if(page==='buffer'){const tr=translationNeeded(),main=tr?routeProviders(provider('primaryProvider'),provider('fallbackProvider'),$('fallbackEnabled').checked):[],ttsProviders=enabled?[ttsPrimary(),ttsFallback()].filter(Boolean):[];const retry=main.some(id=>!translationHealth(id).available)||ttsProviders.some(p=>p.type==='edge'?Date.now()<edgeCooldownUntil:p.type!=='speech'&&!serviceHealthStatus(p).available)||!!(tr&&translationError)||!!(enabled&&lastAudioError);$('providerHealth').hidden=!tr;if(tr)$('providerHealth').textContent=translationProviderStatus();$('retryProviders').hidden=!retry;}if(page==='volume')duckActual.textContent='Âm video khi đọc: '+Math.round((videoVolume??video?.volume??1)*Number(level.value))+'%';if(page==='speed')renderVideoControls();if(page==='services'&&!choice)title.textContent=$('wvServiceManager')?.viewTitle?.()||'Dịch vụ và model';if(page==='translate'){const on=$('translate').checked;for(const l of links)if(['targetLanguage','primaryProvider','fallbackProvider','contextStyle'].includes(l.el.id))l.container.hidden=!on||l.el.hidden;for(const e of translation.querySelectorAll(':scope > .wvDetailLink'))e.hidden=!on;}if(choice)drawChoices();syncFormActions();place();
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


    // Read-only cache views. No API requests or scans when UI is closed.
    let bufferPreviewStopper=null;
    function stopBufferPreview(){bufferPreviewStopper?.();}
    function cacheCueState(c){
        const useTranslation=translationNeeded(),translated=useTranslation?translations.get(translationKey(c)):null,text=useTranslation?translated:c.text;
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
        const homeBar=bar(homeWrap),summary=make('div','wvCacheSummary'),label=make('div','wvCacheLine'),count=make('strong');label.append(make('span','','Buffer hiện tại'),count);summary.append(label);const mainBar=bar(summary),legend=make('div','wvCacheLegend');summary.append(legend);
        const timeHeading=make('div','wvCacheLine'),timeNow=make('span'),durationLabel=make('span');timeHeading.append(timeNow,durationLabel);
        const track=make('div','wvTimelineTrack'),canvas=make('canvas'),marker=make('i','wvTimelineCursor'),previewMarker=make('i','wvTimelinePreview');canvas.width=720;canvas.height=12;canvas.setAttribute('aria-label','Bản đồ cache toàn video');track.append(canvas,marker,previewMarker);
        const range=make('input');range.type='range';range.min='0';range.step='0.1';range.setAttribute('aria-label','Vị trí xem cache');
        const rangeLabel=make('div','wvCacheLine'),rangeTime=make('span');rangeLabel.append(make('span','','Vị trí xem cache'),rangeTime);
        const timeline=make('div','wvCacheSummary'),scope=make('select'),follow=make('button','wvAction','Về vị trí đang phát');scope.add(new Option('Gần vị trí phát','near'));scope.add(new Option('Toàn video','all'));timeline.append(scope,timeHeading,track,make('div','wvCacheLegend','Xanh lá: audio · Xanh dương: bản dịch · Xám: chưa cache · Tối: không có lời thoại'),rangeLabel,range,make('small','','Vạch trắng: đang phát. Chấm vàng: vị trí xem trước. Chỉ xem cache hiện có, không tua hay tải thêm.'),follow);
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
            for(const c of sentences){const a=Math.max(0,Math.floor((c.start-start)/d*w)),b=Math.min(w,Math.ceil((c.end-start)/d*w));if(a>=w||b<=a)continue;const s=cacheCueState(c),level=s.audio?3:s.translated?2:1;for(let x=a;x<b;x++)if(level>cached[x])cached[x]=level;}
            const colors=['#252525','#484848','#6299db','#66bb8a'];for(let a=0;a<w;){let b=a+1;while(b<w&&cached[b]===cached[a])b++;ctx.fillStyle=colors[cached[a]];ctx.fillRect(a,0,b-a,h);a=b;}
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
        function signature(){return [translationCacheRevision,translationEpoch,translations.size,audioGenerated,audioCache.size,audioEpoch,bufferConfig.bufferMax,translationNeeded(),ttsPrimary()?.id,ttsPrimary()?.voice,ttsPrimary()?.prompts?.tts,ttsFallback()?.id,ttsFallback()?.voice,ttsFallback()?.prompts?.tts,video?.duration,verified?.key].join('|');}
        mode.onchange=filter.onchange=()=>{previewPage=0;previewSignature='';stopPreview();drawPreview(signature());};
        prev.onclick=()=>{previewPage=Math.max(0,previewPage-1);previewSignature='';stopPreview();drawPreview(signature());};
        next.onclick=()=>{previewPage++;previewSignature='';stopPreview();drawPreview(signature());};
        return {openPreview(){if(previewAt===null)previewAt=video?.currentTime||0;previewPage=0;previewSignature='';},refresh(page){
            if(document.hidden)return;
            if(media!==video||items!==sentences){media=video;items=sentences;previewAt=null;previewPage=0;timelineSignature=previewSignature='';stopPreview();}
            if(page==='home'||page==='buffer'){
                const s=bufferSnapshot(),text=bufferReadyLabel(s);
                write(homeRow.value,text);homeWrap.title='Số cue sẵn sàng liên tục / mục tiêu';updateBar(homeBar,s);updateBar(mainBar,s);write(count,text);
                write(legend,(s.useTranslation?'Bản dịch: '+s.tr+'/'+s.total:'Dịch thuật tắt')+' · '+(s.hasAudio?'Audio: '+s.au+'/'+s.total:enabled?'Web Speech / không có audio cache':'TTS tắt'));
            }else if(page==='buffer-preview'){if(previewAt===null)previewAt=video?.currentTime||0;renderPosition();drawTimeline(signature());drawPreview(signature());}
        }};
    }
