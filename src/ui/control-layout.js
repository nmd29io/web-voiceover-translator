    // Universal launcher. Preserve the live settings controls and handlers.
    function installControlLayout(position){
        const section=root.querySelector('section'),bar=root.querySelector('header'),body=$('body');
        const pane=n=>root.querySelector('[data-pane="'+n+'"]');
        const label=id=>$(id).closest('label')||$(id);
        const make=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
        const paths={audio:'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',source:'M4 5h16v14H4zM10 10a2 2 0 1 0 0 4m8-4a2 2 0 1 0 0 4',translate:'M3 5h12M9 2v3m3 0q-1 9-9 12M5 7q3 7 10 10m0 4 4-10 4 10m-7-3h6',engine:'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zm-6 8a6 6 0 0 0 12 0m-6 6v4m-3 0h6',font:'M3 5h18M12 5v15M8 20h8',sync:'M4 7h16l-4-4M20 17H4l4 4',merge:'M4 5h5l9 14m-14 0h5L18 5m-5 0h5v5m-5 9h5v-5',buffer:'M3 4h18v5H3zM3 15h18v5H3z',debug:'M8 8h8v10H8zM4 9l4 2m8 0 4-2M4 16h4m8 0h4M9 8V5m6 3V5',volume:'M3 9v6h4l5 4V5L7 9H3zm13-1q6 4 0 8',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',close:'m6 6 12 12M18 6 6 18',check:'m5 12 4 4L19 6'};
        const svg=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
        const pages=[['source','Nguồn phụ đề','source'],['translate','Dịch thuật','translate'],['engine','Giọng đọc','engine'],['font','Hiển thị phụ đề','font'],['sync','Đồng bộ TTS','sync'],['merge','Xử lý phụ đề','merge'],['volume','Âm lượng TTS','volume'],['buffer','Buffer','buffer'],['debug','Debug','debug']];
        const style=make('style');style.textContent=":host{color-scheme:dark}\nsection,section.collapsed{position:relative;display:block;width:max-content;max-width:none;max-height:none;padding:0;overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;color:#f4f4f4;font:13px/1.4 Arial,sans-serif}\nsection>header{position:static;display:flex;min-height:0;padding:0;margin:0;gap:0;background:transparent;touch-action:none;user-select:none}\n.wvLauncher{display:grid;place-items:center;position:relative;width:40px;height:40px;padding:0;margin:0;border:1px solid #ffffff20;border-radius:50%;background:#181818dc;color:#f4f4f4;box-shadow:0 2px 8px #0004;cursor:pointer;touch-action:none;backdrop-filter:blur(10px)}\n.wvLauncher:hover,.wvLauncher[aria-expanded=true]{background:#363636ed}\n.wvLauncher svg{width:23px;height:23px}.wvDot{position:absolute;right:5px;bottom:5px;width:6px;height:6px;border-radius:50%;background:#777;box-shadow:0 0 0 2px #181818}\n.wvLauncher[data-active=true] .wvDot{background:#8adbb2}.wvLauncher[data-active=false] svg{opacity:.65}\n.wvLauncher svg,.wvMenuPanel svg{stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}\n.wvMenuPanel{position:absolute;z-index:5;display:flex;flex-direction:column;box-sizing:border-box;width:290px;overflow:hidden;background:#222222f2;color:#f5f5f5;border:1px solid #ffffff15;border-radius:12px;box-shadow:0 6px 24px #0007;backdrop-filter:blur(14px);font:13px/1.45 Arial,sans-serif;overscroll-behavior:contain}\n.wvMenuHead{flex:none;display:flex;align-items:center;gap:8px;min-height:38px;padding:5px 8px;border-bottom:1px solid #ffffff15;box-sizing:border-box}\n.wvMenuHead b{min-width:0;flex:1;font-size:13px;font-weight:600}\n.wvMenuHead button{display:grid;place-items:center;flex:none;width:28px;height:28px;margin:0;padding:4px;border:0;background:transparent;color:inherit;border-radius:50%}\n.wvMenuHead button:hover{background:#ffffff18}.wvMenuHead svg{width:17px;height:17px}\n.wvMenuScroll{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#666 transparent;padding:4px 0}\n.wvHome,.wvChoices{padding:0 4px}.wvMenuRow{display:flex;align-items:center;width:100%;min-height:36px;box-sizing:border-box;gap:9px;padding:8px;margin:0;border:0;border-radius:5px;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}\n.wvMenuRow:hover,.wvMenuRow:focus-visible{background:#ffffff14}.wvMenuRow .wvLabel{flex:1;min-width:0}.wvMenuRow .wvValue{max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#bdbdbd;font-size:11px;flex:none}\n.wvMenuRow svg{width:17px;height:17px;flex:none;vertical-align:middle}.wvMenuRow .wvArrow svg{width:13px;height:13px;color:#bdbdbd}\n.wvSwitch{width:33px;height:18px;border-radius:20px;background:#666;position:relative;flex:none}.wvSwitch:after{content:\"\";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#eee;transition:transform .15s}\n.wvMenuRow[aria-checked=true] .wvSwitch{background:#e8e8e8}.wvMenuRow[aria-checked=true] .wvSwitch:after{transform:translateX(15px);background:#292929}\n.wvPage{padding:5px 10px 9px;min-width:0;overflow-wrap:anywhere}.wvPage .tabpane{overflow:visible}.wvPage .group,.wvPage details{background:transparent;border:0;border-radius:0;border-bottom:1px solid #ffffff13;padding:7px 0;margin:3px 0}\n.wvPage .group>b,.wvPage summary,.wvPage .sectionTitle{font-size:12px;color:#e4e4e4}.wvPage label{margin:6px 0}.wvPage small{color:#aaa}\n.wvPage button:not(.wvMenuRow){border:0;background:#ffffff12;color:#eee;border-radius:6px;min-height:30px;padding:5px 9px;margin:3px 2px}\n.wvPage button:not(.wvMenuRow):hover{background:#ffffff26}\n.wvPage select,.wvPage input:not([type=checkbox]):not([type=range]):not([type=color]),.wvPage textarea{background:#333;color:#eee;border:1px solid #ffffff20;border-radius:6px;min-height:30px;padding:5px 7px}\n.wvPage input[type=range]{accent-color:#ddd;width:100%;max-width:none}.wvPage input[type=checkbox]{accent-color:#ddd;width:16px;height:16px}\n.wvPage .metric,.wvPage .metric.wide{background:#ffffff08;border:0;border-radius:6px}.wvPage .meter i{background:#bbb}.wvPage #status{color:#ddd;border:0;padding:4px 0;max-height:none}\n.wvPage #volumeControls{display:block}.wvPage #volumeControls label{margin:8px 0}\n.wvPage .wvChoiceSource{display:none!important}.wvPage .wvChoiceLink{padding:8px 4px}.wvPage .wvChoiceLink:disabled{opacity:.4}\n.wvMenuFoot{flex:none;padding:5px 9px;border-top:1px solid #ffffff13;color:#999;font-size:10px}\n@media (pointer:coarse){.wvLauncher{width:42px;height:42px}.wvMenuRow{min-height:40px}.wvMenuHead button{width:34px;height:34px}}";root.append(style);
        const stash=make('div');stash.hidden=true;section.append(stash);stash.append($('ttsToggle'),$('collapse'),$('videoControls'));
        bar.replaceChildren();
        const launch=make('button','wvLauncher');launch.type='button';launch.title='Cài đặt thuyết minh';launch.setAttribute('aria-label',launch.title);launch.setAttribute('aria-expanded','false');launch.innerHTML=svg('audio');launch.append(make('span','wvDot'));bar.append(launch);
        const panel=make('div','wvMenuPanel');panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Cài đặt thuyết minh');section.append(panel);
        const head=make('div','wvMenuHead'),back=make('button'),title=make('b','','Web Voice-over'),closeButton=make('button');back.type=closeButton.type='button';back.innerHTML=svg('left');closeButton.innerHTML=svg('close');back.setAttribute('aria-label','Quay lại');closeButton.setAttribute('aria-label','Đóng');head.append(back,title,closeButton);panel.append(head);
        const scroll=make('div','wvMenuScroll'),home=make('div','wvHome'),choices=make('div','wvChoices');panel.append(scroll);scroll.append(home,choices);
        panel.append(make('div','wvMenuFoot','Web Voice-over v'+VERSION+' · '+siteAdapter.id));
        const contents={};
        function content(id,nodes){const p=make('div','wvPage');p.hidden=true;p.append(...nodes);scroll.append(p);contents[id]=p;}
        const syncGroups=[label('minRate').closest('.group'),label('adaptiveRate').closest('.group'),$('sync')].filter(Boolean);
        content('sync',[...new Set(syncGroups)]);content('merge',[label('mergeCue').closest('.group'),label('skipMusic').closest('details')].filter(Boolean));
        pane(0).prepend($('status'));$('status').style.maxHeight='none';$('status').style.overflow='visible';
        if(siteAdapter.id!=='bilibili')label('api').hidden=true;
        label('subVisible').hidden=false;
        for(const [id,n] of [['source',0],['translate',1],['engine',2],['buffer',3],['debug',4],['font',5]]){const p=pane(n);p.hidden=false;content(id,[p]);}
        content('volume',[$('volumeControls')]);body.hidden=true;
        let page='home',choice=null,choiceSignature='',isOpen=false;
        const rows=new Map(),links=[];
        function row(parent,text,icon,fn,suffix=true){
            const b=make('button','wvMenuRow');b.type='button';const pic=make('span');if(icon)pic.innerHTML=svg(icon);else pic.style.width='17px';b.append(pic,make('span','wvLabel',text));const value=make('span','wvValue');b.append(value);if(suffix){const a=make('span','wvArrow');a.innerHTML=svg('right');b.append(a);}b.onclick=fn;parent.append(b);return {b,value,pic};
        }
        const tts=row(home,'Thuyết minh TTS','audio',()=>{$('ttsToggle').click();refresh();},false);tts.value.remove();tts.b.setAttribute('role','switch');tts.b.append(make('span','wvSwitch'));
        for(const [id,text,icon] of pages)rows.set(id,row(home,text,icon,()=>show(id)));
        const selectNames={tracks:'Phụ đề',engine:'Engine TTS',edgeVoice:'Giọng đọc',voices:'Giọng đọc',primaryProvider:'Provider chính',fallbackProvider:'Provider dự phòng',subFont:'Font',subWeight:'Kiểu chữ',subMode:'Ngôn ngữ phụ đề',contextStyle:'Phong cách dịch'};
        for(const [id,name] of Object.entries(selectNames)){const el=$(id);if(!el||!el.closest('.wvPage'))continue;const container=make('div');el.after(container);const l=row(container,name,null,()=>showChoice(el,name));l.b.classList.add('wvChoiceLink');el.classList.add('wvChoiceSource');links.push({el,container,...l});}
        function status(id){switch(id){
            case 'source':return $('tracks').selectedOptions[0]?.textContent||'Chưa có';
            case 'translate':return $('translate').checked?($('primaryProvider').selectedOptions[0]?.textContent||'Bật'):'Tắt';
            case 'engine':return ($('engine').value==='edge'?$('edgeVoice'):$('engine').value==='system'?$('voices'):$('engine')).selectedOptions[0]?.textContent||$('engine').selectedOptions[0]?.textContent||'';
            case 'font':return $('subVisible').checked?'Bật':'Tắt';
            case 'sync':return $('adaptiveRate').checked?'Auto':'Tắt';
            case 'merge':return $('mergeCue').checked?'Bật':'Tắt';
            case 'volume':return $('ttsVolumeOut').textContent;
            default:return '';
        }}
        function place(){
            if(!isOpen)return;const b=position.viewport(),r=launch.getBoundingClientRect();if(b.width<1||b.height<1)return;
            const pad=4,w=Math.min(290,Math.max(1,b.width-pad*2)),above=r.top-b.top-6,below=b.top+b.height-r.bottom-6,up=above>=below;
            panel.style.width=w+'px';panel.style.left=Math.max(b.left+pad,Math.min(b.left+b.width-w-pad,r.right-w))-r.left+'px';
            panel.style.top=up?'auto':'calc(100% + 6px)';panel.style.bottom=up?'calc(100% + 6px)':'auto';
            panel.style.maxHeight=Math.max(1,(up?above:below)-pad)+'px';
        }
        function drawChoices(){
            if(!choice)return;const el=choice.el,signature=JSON.stringify([...el.options].map(o=>[o.value,o.textContent,o.disabled,o.selected]));if(signature===choiceSignature)return;choiceSignature=signature;choices.replaceChildren();
            for(const opt of el.options){const value=opt.value,l=row(choices,opt.textContent,opt.selected?'check':null,()=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));show(page);},false);l.b.disabled=opt.disabled;l.b.setAttribute('aria-pressed',String(opt.selected));}
        }
        function show(id){page=id;choice=null;choiceSignature='';home.hidden=id!=='home';choices.hidden=true;back.hidden=id==='home';for(const [key,p] of Object.entries(contents))p.hidden=key!==id;title.textContent=id==='home'?'Web Voice-over':pages.find(x=>x[0]===id)?.[1]||'Cài đặt';scroll.scrollTop=0;if(id==='buffer'||id==='debug')renderMetrics();if(id==='debug')renderInspector();refresh();}
        function showChoice(el,name){choice={el,name};choiceSignature='';home.hidden=true;for(const p of Object.values(contents))p.hidden=true;choices.hidden=false;back.hidden=false;title.textContent=name;drawChoices();scroll.scrollTop=0;place();}
        function close(){isOpen=false;panel.hidden=true;launch.setAttribute('aria-expanded','false');choice=null;}
        function open(id='home'){isOpen=true;panel.hidden=false;launch.setAttribute('aria-expanded','true');show(id);}
        function refresh(){
            launch.dataset.active=String(enabled);tts.b.setAttribute('aria-checked',String(enabled));for(const [id,r] of rows){const value=status(id);if(r.value.textContent!==value)r.value.textContent=value;}
            for(const l of links){l.container.hidden=l.el.hidden||l.el.style.display==='none';l.b.disabled=l.el.disabled;const v=l.el.selectedOptions[0]?.textContent||'Chưa chọn';if(l.value.textContent!==v)l.value.textContent=v;}
            if(choice)drawChoices();place();
        }
        launch.onclick=()=>{if(isOpen)close();else open();};back.onclick=()=>show(choice?page:'home');closeButton.onclick=close;
        document.addEventListener('pointerdown',e=>{if(isOpen&&!e.composedPath().includes(root.host))close();},true);
        document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen){if(choice)show(page);else if(page!=='home')show('home');else close();e.stopPropagation();}},true);
        refresh();setInterval(refresh,500);
        return {open,close,refresh,busy:()=>isOpen};
    }
