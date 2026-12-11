    // Flat control registry: move existing live DOM fields, never clone handlers.
    function installControlLayout(){
        const section=root.querySelector('section'),bar=root.querySelector('header'),body=$('body'),collapse=$('collapse');
        const pane=n=>root.querySelector('[data-pane="'+n+'"]');
        const label=id=>$(id).closest('label')||$(id);
        const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
        const iconPaths={play:'m8 5 12 7-12 7z',pause:'M9 5v14M15 5v14',cc:'M3 4h18v16H3zM10 9a3 3 0 1 0 0 6m8-6a3 3 0 1 0 0 6',speed:'M4 18a9 9 0 1 1 16 0zM12 14l5-5',volume:'M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-5 3v4',time:'M12 3a9 9 0 1 0 .01 0M12 6v6l4 2',tts:'M3 9v6h4l5 4V5L7 9H3zm13-1q6 4 0 8',mute:'M3 9v6h4l5 4V5L7 9H3zm13 0 6 6m0-6-6 6',source:'M5 3h10l4 4v14H5zM8 11h8M8 15h8',engine:'M3 11v2m4-6v10m5-14v18m5-14v10m4-6v2',translate:'M3 5h12M9 2v3m3 0q-1 9-9 12M5 7q3 7 10 10m0 4 4-10 4 10m-7-3h6',font:'M3 5h18M12 5v15M8 20h8',sync:'M4 7h16l-4-4M20 17H4l4 4',merge:'M4 5h5l9 14m-14 0h5L18 5m-5 0h5v5m-5 9h5v-5',buffer:'M3 4h18v5H3zM3 15h18v5H3z',debug:'M8 8h8v10H8zM4 9l4 2m8 0 4-2M4 16h4m8 0h4M9 8V5m6 3V5',settings:'M10 2h4l.7 3 2 .9 2.7-1.2 2 3.5-2.3 2v2.3l2.3 2-2 3.5-2.7-1.2-2 .9-.7 3h-4l-.7-3-2-.9-2.7 1.2-2-3.5 2.3-2v-2.3l-2.3-2 2-3.5 2.7 1.2 2-.9zM15 11.5a3 3 0 1 0-6 0 3 3 0 1 0 6 0',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',close:'m6 6 12 12M18 6 6 18',plus:'M12 5v14M5 12h14'};
        const svg=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+iconPaths[id]+'"/></svg>';
        const defs={play:'Phát video',cc:'Bật/tắt phụ đề',speed:'Tốc độ video',volume:'Âm lượng',time:'Thời gian video',tts:'Bật/tắt TTS',source:'Nguồn phụ đề',engine:'Giọng đọc',translate:'Dịch thuật',font:'Kiểu phụ đề',sync:'Đồng bộ TTS',merge:'Xử lý phụ đề',buffer:'Buffer',debug:'Debug'};
        const keys=Object.keys(defs),defaults={quick:['play','speed','time','volume','tts','cc'],grid:['source','font','merge','translate','engine','sync','buffer','debug'],hidden:[],cols:2,direction:'auto',uiHidden:false};
        const key='wv-control-layout-v1';
        let config=JSON.parse(JSON.stringify(defaults)),editing=false,activePanel='',drag=null,ghost=null,ignore=0;
        try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved){const seen=new Set();for(const zone of ['quick','grid','hidden'])config[zone]=(Array.isArray(saved[zone])?saved[zone]:defaults[zone]).filter(id=>keys.includes(id)&&!seen.has(id)&&(seen.add(id),true));for(const id of keys)if(!seen.has(id))config.grid.push(id);config.cols=Math.max(1,Math.min(6,Math.round(Number(saved.cols)||2)));config.direction=['auto','up','down'].includes(saved.direction)?saved.direction:'auto';config.uiHidden=saved.uiHidden===true;for(const [zone,legacy] of Object.entries({quick:['speed','volume','time','tts','play','cc'],grid:['source','engine','translate','font','sync','merge','buffer','debug']})){if(JSON.stringify(config[zone])===JSON.stringify(legacy))config[zone]=[...defaults[zone]];}}}catch{}
        const save=()=>{try{localStorage.setItem(key,JSON.stringify(config));}catch{}};
        const style=make('style');style.textContent=`
        section,section.collapsed{position:relative;width:max-content;max-width:calc(100vw - 16px);max-height:none;overflow:visible;padding:4px;box-sizing:border-box}header{gap:3px;justify-content:flex-start;flex-wrap:wrap;min-height:30px;touch-action:none}
        section.wvMinimized{padding:2px}section.wvMinimized header{min-height:0;padding:0}section.wvMinimized .wvVisibility{min-width:26px;height:26px;padding:2px}header .wvQuick{display:flex;flex:0 1 auto;flex-wrap:wrap;gap:3px;align-items:center;min-width:0;min-height:30px}
        .wvQuick button,.wvEdit,.wvVisibility,#collapse{margin:0;height:30px;min-width:30px;padding:3px 5px;background:#292d35;border:1px solid #414650;border-radius:5px;touch-action:none}
        .wvQuick button.on{background:#14566c;color:#c5f0ff}.wvQuick button[data-id=tts].on{background:#173d30;color:#65e6a5}
        .wvQuick svg,.wvTile svg,.wvEdit svg,.wvVisibility svg,.wvClose svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle;pointer-events:none}
        #body{position:absolute;z-index:4;width:min(420px,calc(100vw - 16px));box-sizing:border-box;overflow:auto;min-height:0;overscroll-behavior:contain;background:#191b20;border:1px solid #414650;border-radius:7px;padding:5px;box-shadow:0 4px 18px #0005}#body>*{flex:none}.wvGrid{display:grid;gap:3px;margin:3px 0;min-height:20px}
        .wvTile{position:relative;min-width:0;display:flex;align-items:center;justify-content:center;gap:5px;min-height:30px;padding:3px 5px;background:#292d35;border:1px solid #414650;border-radius:5px;cursor:pointer}
        .wvTile.vertical{flex-direction:column;gap:2px}.wvTile .wvName{font-size:11px;text-align:center;overflow:hidden;text-overflow:ellipsis;max-width:100%}.wvValue{color:#aab1bc;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
        .wvTile.selected{background:#14566c}.wvTile .wvHide{position:absolute;top:0;right:0;margin:0;padding:3px;border:0;background:transparent;color:#b9c2cf;line-height:1}.wvEditing .wvTile{padding-right:19px}.wvHide svg{width:12px;height:12px}
        .wvEditing .wvTile{touch-action:none;cursor:grab}.wvHidden{border:1px dashed #414650;border-radius:5px;padding:3px}.wvHidden .wvTile{opacity:.65;border-style:dashed}.wvHidden:empty{min-height:24px}
        .wvRow{display:flex;align-items:center;gap:5px;justify-content:space-between}.wvRow select{width:45px;margin:0}.wvRow button{margin:0}
        .wvPanel{position:fixed;z-index:2147483646;left:50%;top:50%;transform:translate(-50%,-50%);width:min(390px,calc(100vw - 24px));max-height:calc(100dvh - 24px);box-sizing:border-box;overflow:auto;overscroll-behavior:contain;background:#23272e;color:#e4e7ec;font:12px/1.35 Arial,sans-serif;border:1px solid #525b68;border-radius:8px;padding:8px;box-shadow:0 8px 35px #0009}.wvPanel>.wvRow{padding-bottom:5px;border-bottom:1px solid #414650;margin-bottom:5px}.wvPanel .wvContent{min-width:0}.wvPanel .tabpane{overflow:visible}.wvPanel .group{margin:3px 0}
        .wvFooter{color:#9ca5b3;font-size:10px;border-top:1px solid #383d46;padding-top:4px;margin-top:4px}
        .wvDrop{outline:2px solid #58bce3;outline-offset:-2px}.wvGhost{position:fixed;z-index:2147483647;pointer-events:none;background:#175b76;color:white;padding:7px;border-radius:5px}
        .wvStash[hidden],.wvContent[hidden]{display:none!important}.wvQuick button[data-id=time]{font-size:10px;white-space:nowrap}.wvPanel input[type=range]{max-width:none}
        `;root.append(style);
        const stash=make('div','wvStash');stash.hidden=true;body.append(stash);
        const quickBox=make('div','wvQuick');quickBox.dataset.zone='quick';
        const editButton=make('button','wvEdit');editButton.innerHTML=svg('settings');editButton.title='Tùy chỉnh Control';editButton.setAttribute('aria-label',editButton.title);
        bar.querySelector('b')?.remove();stash.append($('ttsToggle'),$('videoPlay'),$('captionToggle'),$('videoTime'));
        const visibility=make('button','wvVisibility');bar.prepend(quickBox,editButton);bar.append(visibility);
        const originalNav=root.querySelector('.tabbar');originalNav.hidden=true;
        const gridBox=make('div','wvGrid');gridBox.dataset.zone='grid';
        const hiddenBox=make('div','wvGrid wvHidden');hiddenBox.dataset.zone='hidden';
        const hiddenLabel=make('small','','Đã ẩn');
        const editor=make('div','wvRow');const heading=make('b','','Tùy chỉnh Control');const cols=make('select');cols.setAttribute('aria-label','Số cột');for(let n=1;n<=6;n++)cols.add(new Option(String(n),String(n)));const done=make('button','','Xong');const direction=make('select');direction.title='Hướng mở';direction.setAttribute('aria-label','Hướng mở');direction.style.width='58px';for(const [value,name] of [['auto','Auto'],['up','↑'],['down','↓']])direction.add(new Option(name,value));editor.append(heading,direction,cols,done);
        const resetRow=make('div','wvRow');const reset=make('button','','Mặc định'),hint=make('small','','Nhấn để ghim / bỏ ghim · Kéo để sắp xếp');resetRow.append(reset,hint);
        const panel=make('div','wvPanel'),panelHead=make('div','wvRow'),panelTitle=make('b'),close=make('button','wvClose');close.innerHTML=svg('close');close.title='Đóng';panelHead.append(panelTitle,close);panel.append(panelHead);
        const footer=make('div','wvFooter wvRow');footer.append(make('span','',siteAdapter.id),make('span','','Web Voice-over v'+VERSION));
        body.append(editor,gridBox,hiddenLabel,hiddenBox,resetRow,footer);root.append(panel);panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Cài đặt Control');panel.hidden=true;
        const contents={};
        function content(id,nodes){const p=make('div','wvContent');p.hidden=true;p.append(...nodes);panel.append(p);contents[id]=p;}
        // Split existing TTS and caption panes by moving their actual groups.
        const syncGroups=[label('minRate').closest('.group'),label('adaptiveRate').closest('.group'),$('sync')].filter(Boolean);
        const mergeGroup=label('mergeCue').closest('.group');
        const musicGroup=label('skipMusic').closest('details');
        content('sync',[...new Set(syncGroups)]);content('merge',[mergeGroup,musicGroup].filter(Boolean));
        $('status').style.maxHeight='none';$('status').style.overflow='visible';pane(0).prepend($('status'));
        for(const [id,n] of [['source',0],['translate',1],['engine',2],['buffer',3],['debug',4],['font',5]]){const p=pane(n);p.hidden=false;content(id,[p]);}
        content('speed',[$('videoRate')]);content('volume',[$('volumeControls')]);
        const seek=make('input');seek.type='range';seek.min='0';seek.step='0.1';seek.style.width='100%';seek.setAttribute('aria-label','Vị trí video');const seekText=make('small');content('time',[seekText,seek]);seek.oninput=()=>{if(video&&Number.isFinite(video.duration))video.currentTime=Number(seek.value);};
        $('videoControls').hidden=true;
        function status(id){switch(id){case'play':return $('videoPlay').getAttribute('aria-label')==='Pause'?'Đang phát':'Tạm dừng';case'cc':return $('subVisible').checked?'Bật':'Tắt';case'tts':return enabled?'Bật':'Tắt';case'speed':return $('videoRate').value+'×';case'time':return $('videoTime').textContent;case'volume':return $('videoVolumeOut').textContent+' / '+$('ttsVolumeOut').textContent;case'source':return $('tracks').selectedOptions[0]?.textContent||'Chưa có';case'engine':return $('engine').selectedOptions[0]?.textContent||'';case'translate':return $('translate').checked?$('primaryProvider').selectedOptions[0]?.textContent:'Tắt';case'font':return $('subSize').value+'px';case'sync':return $('adaptiveRate').checked?'Auto':'Tắt';case'merge':return $('mergeCue').checked?'Bật':'Tắt';default:return '';}}
        function pict(id){return svg(id==='play'&&$('videoPlay').getAttribute('aria-label')==='Pause'?'pause':id==='tts'&&!enabled?'mute':id);}
        function updateTile(el){const id=el.dataset.id,q=el.dataset.origin==='quick';const val=el.querySelector('.wvValue'),pic=el.querySelector('.wvPic');if(val){const t=status(id)||'';if(val.textContent!==t)val.textContent=t;}if(pic){const s=q&&(id==='speed'||id==='time')?status(id):pict(id);if(q&&(id==='speed'||id==='time')){if(pic.textContent!==s)pic.textContent=s;}else if(pic.dataset.last!==s){pic.innerHTML=s;pic.dataset.last=s;}}el.classList.toggle('on',id==='tts'&&enabled||id==='cc'&&$('subVisible').checked);}
        function tile(id,zone){const q=zone==='quick',e=make(q?'button':'div',q?'':'wvTile'+(config.cols>2?' vertical':''));e.dataset.id=id;e.dataset.origin=zone;e.title=defs[id];if(!q){e.tabIndex=0;e.setAttribute('role','button');e.setAttribute('aria-label',defs[id]);}const pic=make('span','wvPic');e.append(pic);if(!q){const name=make('div','wvName',defs[id]);if(!editing)name.append(make('div','wvValue'));e.append(name);if(editing&&zone==='grid'){const x=make('button','wvHide');x.innerHTML=svg('close');x.title='Ẩn';x.setAttribute('aria-label','Ẩn '+defs[id]);x.onclick=ev=>{ev.stopPropagation();move(id,'hidden');render();};e.append(x);}if(zone==='hidden')e.append(make('span','','+'));}e.onclick=()=>{if(performance.now()<ignore)return;if(editing){move(id,zone==='quick'||zone==='hidden'?'grid':'quick');render();}else activate(id);};e.onkeydown=ev=>{if(!q&&ev.target===e&&['Enter',' '].includes(ev.key)){ev.preventDefault();e.click();}};updateTile(e);return e;}
        function move(id,zone,target){if(target===id)return;for(const z of ['quick','grid','hidden'])config[z]=config[z].filter(x=>x!==id);const a=config[zone],i=a.indexOf(target);a.splice(i<0?a.length:i,0,id);save();}
        function activate(id){const direct={play:'videoPlay',cc:'captionToggle',tts:'ttsToggle'}[id];if(direct){$(direct).click();refresh();return;}if(!contents[id])return;activePanel=activePanel===id?'':id;render();}
        function placeGrid(){
            if(config.uiHidden)return;
            const r=section.getBoundingClientRect(),w=Math.min(420,innerWidth-16),above=r.top-8,below=innerHeight-r.bottom-8;
            const up=config.direction==='up'||(config.direction==='auto'&&above>=below);
            const available=Math.max(0,up?above:below);
            // Fall back to the opposite edge when the chosen side has no usable room.
            const actualUp=available<48&&(up?below:above)>available?!up:up;
            body.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))-r.left+'px';
            body.style.top=actualUp?'auto':'calc(100% + 4px)';
            body.style.bottom=actualUp?'calc(100% + 4px)':'auto';
            body.style.maxHeight=Math.max(24,(actualUp?above:below)-4)+'px';
            const arrow=body.hidden?actualUp:!actualUp;
            const d=arrow?'m6 15 6-6 6 6':'m6 9 6 6 6-6';
            const path=collapse.querySelector('path');if(path&&path.getAttribute('d')!==d)path.setAttribute('d',d);
            collapse.title=body.hidden?(actualUp?'Mở lên':'Mở xuống'):'Thu gọn';
            collapse.setAttribute('aria-label',collapse.title);
        }
        function refresh(){placeGrid();for(const e of [...quickBox.children,...gridBox.children])updateTile(e);if(activePanel==='time'){seekText.textContent=$('videoTime').textContent;seek.disabled=!video||!Number.isFinite(video.duration);if(!seek.disabled){seek.max=String(video.duration);if(root.activeElement!==seek)seek.value=String(video.currentTime);}}}
        function render(){section.classList.toggle('wvMinimized',config.uiHidden);quickBox.hidden=editButton.hidden=collapse.hidden=config.uiHidden;visibility.innerHTML=svg(config.uiHidden?'left':'right');visibility.title=config.uiHidden?'Hiện Quick Settings':'Ẩn giao diện';visibility.setAttribute('aria-label',visibility.title);if(config.uiHidden){body.hidden=true;panel.hidden=true;}else body.hidden=collapse.getAttribute('aria-expanded')!=='true';bar.dataset.editing=String(editing);section.classList.toggle('wvEditing',editing);editButton.classList.toggle('on',editing);quickBox.replaceChildren(...config.quick.map(id=>tile(id,'quick')));gridBox.style.gridTemplateColumns=hiddenBox.style.gridTemplateColumns='repeat('+config.cols+',minmax(0,1fr))';gridBox.replaceChildren(...config.grid.map(id=>tile(id,'grid')));hiddenBox.replaceChildren(...(editing?config.hidden.map(id=>tile(id,'hidden')):[]));editor.hidden=resetRow.hidden=!editing;hiddenLabel.hidden=hiddenBox.hidden=!editing;hiddenLabel.textContent='Đã ẩn ('+config.hidden.length+')';cols.value=String(config.cols);direction.value=config.direction;panel.hidden=config.uiHidden||editing||!activePanel;for(const [id,p] of Object.entries(contents))p.hidden=id!==activePanel||editing;panelTitle.textContent=defs[activePanel]||'';panel.setAttribute('aria-label',panelTitle.textContent||'Cài đặt Control');footer.hidden=editing;if(activePanel==='debug')renderInspector();if(activePanel==='buffer'||activePanel==='debug')renderMetrics();refresh();}
        visibility.onclick=()=>{config.uiHidden=!config.uiHidden;editing=false;activePanel='';save();render();const host=root.host,r=host.getBoundingClientRect();if(host.style.left!=='auto'&&host.style.left){host.style.left=Math.max(0,Math.min(innerWidth-r.width,r.left))+'px';host.style.top=Math.max(0,Math.min(innerHeight-r.height,r.top))+'px';}requestAnimationFrame(placeGrid);};
        editButton.onclick=()=>{if(body.hidden)collapse.click();editing=!editing;activePanel='';render();};
        done.onclick=()=>{editing=false;render();};close.onclick=()=>{activePanel='';render();};
        cols.onchange=()=>{config.cols=Number(cols.value);save();render();};direction.onchange=()=>{config.direction=direction.value;save();render();};reset.onclick=()=>{config=JSON.parse(JSON.stringify(defaults));save();render();};
        collapse.addEventListener('click',()=>{editing=false;activePanel='';render();});
        document.addEventListener('pointerdown',e=>{if(!activePanel||editing)return;const path=e.composedPath();if(path.includes(panel)||path.includes(section))return;activePanel='';render();},true);
        document.addEventListener('keydown',e=>{if(e.key==='Escape'&&activePanel){activePanel='';render();e.stopPropagation();}},true);
        window.addEventListener('resize',placeGrid);bar.addEventListener('pointermove',()=>requestAnimationFrame(placeGrid));
        // Pointer editing: one threshold distinguishes a tap from a drag, also on touch.
        section.addEventListener('pointerdown',e=>{if(!editing||!e.isPrimary||e.button!==0||e.target.closest('.wvHide'))return;const el=e.target.closest('[data-id][data-origin]');if(!el)return;drag={id:el.dataset.id,zone:el.dataset.origin,p:e.pointerId,x:e.clientX,y:e.clientY,moved:false,el};el.setPointerCapture(e.pointerId);});
        function hit(e){return root.elementFromPoint?.(e.clientX,e.clientY)||null;}
        section.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.p)return;if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;if(!drag.moved){drag.moved=true;ghost=make('div','wvGhost',defs[drag.id]);root.append(ghost);}ghost.style.left=e.clientX+8+'px';ghost.style.top=e.clientY+8+'px';root.querySelectorAll('.wvDrop').forEach(x=>x.classList.remove('wvDrop'));hit(e)?.closest('[data-id],[data-zone]')?.classList.add('wvDrop');e.preventDefault();});
        function end(e,cancel){if(!drag||drag.p!==e.pointerId)return;const d=drag;drag=null;if(d.moved&&!cancel){const at=hit(e),zone=at?.closest('[data-zone]')?.dataset.zone,target=at?.closest('[data-id]')?.dataset.id;if(zone)move(d.id,zone,target);}ghost?.remove();ghost=null;root.querySelectorAll('.wvDrop').forEach(x=>x.classList.remove('wvDrop'));if(d.moved){ignore=performance.now()+350;render();}}
        section.addEventListener('pointerup',e=>end(e,false));section.addEventListener('pointercancel',e=>end(e,true));
        // Initial state and live values remain synchronized with the original controls.
        render();setInterval(refresh,500);
    }
