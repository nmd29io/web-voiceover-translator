    function refreshEdgeVoices(){const lang=voiceLanguage(),sel=$('edgeVoice'),list=edgeVoiceCatalog[lang]||[];if(sel.dataset.language===lang)return;let saved;try{saved=localStorage.getItem('wv-edge-voice-'+lang)||(lang==='vi'?localStorage.getItem('bili-ai-edgeVoice'):null);}catch{}sel.replaceChildren(...list.map(v=>new Option(v.replace(/Neural$/,'').split('-').pop()+' · '+languageName(lang),v)));sel.dataset.language=lang;sel.value=list.includes(saved)?saved:list[0]||'';}
    function refreshTtsVoiceUI(){refreshEdgeVoices();const p=ttsPrimary();$('edgeVoice').hidden=!(p?.type==='edge'&&!p.voice);$('voices').hidden=!(p?.type==='speech'&&!p.voice);const voice=$('customTtsVoice');if(voice){voice.hidden=!p?.voice;voice.textContent=p?.voice?'Giọng: '+p.voice:'';}if(p)$('voiceStatus').textContent=ttsVoiceLabel(p);else $('voiceStatus').textContent='Chưa chọn model TTS';refreshTtsSettings?.();}
    function ttsTestText(){return ({vi:'Xin chào, đây là giọng đọc thử.',en:'Hello, this is a voice test.',zh:'你好，这是语音测试。','zh-Hant':'你好，這是語音測試。',ja:'こんにちは、音声テストです。',ko:'안녕하세요. 음성 테스트입니다.',fr:'Bonjour, ceci est un test vocal.',de:'Hallo, dies ist ein Sprachtest.',es:'Hola, esta es una prueba de voz.',th:'สวัสดี นี่คือการทดสอบเสียง',id:'Halo, ini tes suara.',pt:'Olá, este é um teste de voz.',ru:'Здравствуйте, это проверка голоса.',ar:'مرحبا، هذا اختبار صوتي.',hi:'नमस्ते, यह आवाज़ का परीक्षण है。',it:'Ciao, questa è una prova vocale.',tr:'Merhaba, bu bir ses testidir.'})[voiceLanguage()]||'123.';}
    let refreshTtsSettings=null;
    function previewStatus(text){for(const id of ['voiceStatus','ttsTestStatus']){const node=$?.(id);if(node)node.textContent=text;}}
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
    function installCustomTtsEditor(voiceTest){
        const engine=$('engine'),make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
        const voice=make('small');voice.id='customTtsVoice';engine.after(voice);
        const statusLine=make('small');statusLine.id='ttsTestStatus';statusLine.setAttribute('role','status');statusLine.setAttribute('aria-live','polite');voiceTest.after(statusLine);
        let testCtrl=null,testAudio=null,testUrl=null;
        function stopTest(){stopSystemVoicePreview();testCtrl?.abort();testCtrl=null;if(testAudio){testAudio.onended=testAudio.onerror=null;testAudio.pause();testAudio.removeAttribute('src');testAudio.load();testAudio=null;}if(testUrl){URL.revokeObjectURL(testUrl);testUrl=null;}voiceTest.disabled=false;if(typeof stopButton!=='undefined')stopButton.hidden=true;}
        voicePreviewStopper=stopTest;
        $('ttsVolume').addEventListener('input',()=>{if(testAudio)testAudio.volume=ttsVolume;});
        const stopButton=make('button','Dừng nghe thử');voiceTest.after(stopButton);stopButton.hidden=true;stopButton.onclick=stopTest;
        function options(initial=false){let selected=engine.value;
            if(initial)try{selected=localStorage.getItem('bili-ai-engine')||selected;}catch{}
            if(selected==='speech')selected='system';
            const models=serviceProviders('tts');engine.replaceChildren(new Option('Chưa chọn',''),...models.map(p=>new Option(p.displayName||p.modelName||p.name,p.id)));
            engine.value=models.some(p=>p.id===selected)?selected:'';
        }
        function persist(){try{localStorage.setItem('bili-ai-engine',engine.value);}catch{}}
        function routingChanged(){stopTest();options();persist();cancelAudioJobs();stop();reposition();loadVoices();retryAudio();wake();}
        voiceTest.textContent='Nghe thử';
        async function previewModel(provider){
            stopTest();$('wvServiceManager')?.stopTests?.();
            if(!provider){statusLine.textContent='Chưa chọn model TTS';return;}let name=ttsVoiceLabel(provider);try{prepareTtsPreview();}catch(e){statusLine.textContent=e.message;return;}stopButton.hidden=false;if(provider.type==='speech'){startSystemVoicePreview(provider,ttsTestText(),message=>{statusLine.textContent=name+' · '+message;if(!message.startsWith('Đang'))stopButton.hidden=true;},voiceLanguage(),true,true);return;}
            const ctrl=new AbortController();testCtrl=ctrl;voiceTest.disabled=true;
            try{statusLine.textContent=name+' · Đang tạo audio…';const blob=await ttsProviderAudio(provider,ttsTestText(),ctrl.signal);
                if(ctrl.signal.aborted||testCtrl!==ctrl)return;testUrl=URL.createObjectURL(blob);const audio=new Audio(testUrl);testAudio=audio;audio.volume=ttsVolume;audio.playbackRate=typeof preferredSpeechRate==='function'?preferredSpeechRate():1;
                audio.onended=()=>{if(testCtrl!==ctrl||testAudio!==audio||ctrl.signal.aborted)return;statusLine.textContent=name+' · Nghe thử hoàn tất';stopTest();};audio.onerror=()=>{if(testCtrl!==ctrl||testAudio!==audio||ctrl.signal.aborted)return;statusLine.textContent='Không phát được audio; kiểm tra định dạng hoặc parser';stopTest();};
                await audio.play();if(!ctrl.signal.aborted&&testCtrl===ctrl&&testAudio===audio)statusLine.textContent=name+' · Đang đọc thử';
            }catch(e){if(!ctrl.signal.aborted&&testCtrl===ctrl){statusLine.textContent=serviceRedact(e.message,provider);stopTest();}}
            finally{if(testCtrl===ctrl)voiceTest.disabled=false;}
        }
        voiceTest.onclick=()=>previewModel(ttsPrimary());
        engine.addEventListener('change',routingChanged);$('ttsToggle').addEventListener('click',stopTest);
        for(const id of ['voices','edgeVoice','sourceLanguage','targetLanguage'])$(id)?.addEventListener('change',stopTest);
        root.addEventListener('wv-ui-change',event=>{if(!event.detail?.open||event.detail.page!=='engine')stopTest();});
        document.addEventListener('freeze',stopTest);
        onServiceRegistryChange(change=>{
            const before=engine.value;options();persist();
            if(!change||change.changed.has(before)||before!==engine.value){routingChanged();return;}
            refreshTtsVoiceUI();
        });
        const catalogs=new Map(),pendingCatalogs=new Map();
        const languageNote=make('small');engine.before(languageNote);
        const geminiVoices='Zephyr Puck Charon Kore Fenrir Leda Orus Aoede Callirrhoe Autonoe Enceladus Iapetus Umbriel Algieba Despina Erinome Algenib Rasalgethi Laomedeia Achernar Alnilam Schedar Gacrux Pulcherrima Achird Zubenelgenubi Vindemiatrix Sadachbia Sadaltager Sulafat'.split(' ');
        const controls=[{select:engine,button:voiceTest,get:ttsPrimary}].map(item=>{
            const box=make('div');box.className='wvTtsModelSettings';const caption=make('small','Giọng đọc'),choice=make('select');choice.setAttribute('aria-label','Giọng đọc');const reload=make('button','Làm mới giọng Android');reload.type='button';const note=make('small'),styleLabel=make('small','Phong cách đọc'),style=make('textarea');style.rows=2;style.placeholder='Mặc định hoặc hướng dẫn cách đọc';const customVoice=make('input');customVoice.type='text';customVoice.placeholder='Voice ID từ AI Studio (tùy chọn)';customVoice.setAttribute('aria-label','Voice ID Gemini');customVoice.autocomplete='off';box.append(caption,choice,customVoice,reload,note,styleLabel,style);item.select.after(box);box.after(item.button);
            return {...item,box,caption,choice,customVoice,reload,note,styleLabel,style,signature:''};
        });
        function catalogKey(p){return p.serviceId+':'+p.revision.split(':')[0];}
        function loadCatalog(p,force=false){
            const key=catalogKey(p);if(pendingCatalogs.has(key)||!force&&catalogs.has(key))return;
            const controller=new AbortController();pendingCatalogs.set(key,controller);
            androidBridgeVoices(p,controller.signal).then(list=>{catalogs.set(key,{list});}).catch(e=>{catalogs.set(key,{list:[],error:serviceRedact(e.message,p)});}).finally(()=>{pendingCatalogs.delete(key);refreshTtsSettings?.();});
        }
        function updateSettings(){const lang=voiceLanguage();languageNote.textContent='Ngôn ngữ đọc: '+languageName(lang);
            for(const c of controls){const p=c.get();c.box.hidden=c.button.hidden=!p;if(!p)continue;c.button.textContent='Nghe thử '+ttsVoiceLabel(p);
                const gemini=isGemini38Tts(p),native=['edge','speech','android'].includes(p.type),customStyle=['openai','gemini','http'].includes(p.type);
                c.caption.hidden=c.choice.hidden=!native&&!gemini;c.customVoice.hidden=!gemini;c.reload.hidden=p.type!=='android';c.styleLabel.hidden=c.style.hidden=!customStyle;
                let list=[],note='';
                if(p.type==='edge')list=(edgeVoiceCatalog[lang]||[]).map(v=>[v,v.replace(/Neural$/,'').split('-').pop()]);
                if(p.type==='speech')list=Array.from(synth?.getVoices?.()||voices).filter(v=>ttsLanguageMatch(v.lang,lang)).map(v=>[v.voiceURI,v.name+(v.localService?' · Local':' · Online')]);
                if(p.type==='android'){const key=catalogKey(p),record=catalogs.get(key);list=(record?.list||[]).filter(v=>ttsLanguageMatch(v.lang,lang)).map(v=>[v.id,v.id+(v.network?' · Online':' · Local')]);if(pendingCatalogs.has(key))note='Đang tải giọng…';else if(record?.error)note=record.error;else if(!record)note='Chưa tải danh sách giọng';}
                if(gemini){list=geminiVoices.map(v=>[v,v]);if(p.voice&&!geminiVoices.includes(p.voice))list.unshift([p.voice,p.voice+' (Voice ID)']);const sig=JSON.stringify([p.id,lang,list,p.voice]);if(c.signature!==sig){c.signature=sig;c.choice.replaceChildren(...list.map(([v,n])=>new Option(n,v)));c.choice.value=p.voice||'Kore';}if(root.activeElement!==c.customVoice)c.customVoice.value=geminiVoices.includes(p.voice)?'':p.voice||'';note='Giọng có sẵn hoặc Voice ID từ Google AI Studio';}
                if(native&&!list.length&&!note)note='Không có giọng cụ thể cho ngôn ngữ này';
                if(native){const opts=[['','Tự động theo ngôn ngữ'],...(p.type==='edge'?[]:[['default','Mặc định hệ thống']]),...list];if(p.voice&&!opts.some(o=>o[0]===p.voice)&&!catalogs.get(p.type==='android'?catalogKey(p):'')?.list?.length)opts.push([p.voice,p.voice+' (đã lưu)']);const sig=JSON.stringify([p.id,lang,opts,p.voice]);if(c.signature!==sig){c.signature=sig;c.choice.replaceChildren(...opts.map(([v,n])=>new Option(n,v)));c.choice.value=opts.some(o=>o[0]===p.voice)?p.voice:'';}}
                c.note.textContent=note;c.note.hidden=!note;if(root.activeElement!==c.style)c.style.value=p.prompts?.tts||'';
            }
        }
        refreshTtsSettings=updateSettings;
        function applyPreference(p,patch){stopTest();setTtsPreference(p.id,patch);cancelAudioJobs();stop();reposition();retryAudio();updateSettings();wake();}
        for(const c of controls){c.customVoice.onchange=()=>{const p=c.get();if(isGemini38Tts(p))applyPreference(p,{voice:c.customVoice.value.trim()||'Kore'});};c.choice.onchange=()=>{const p=c.get();if(p)applyPreference(p,{voice:c.choice.value});};c.style.onchange=()=>{const p=c.get();if(p)applyPreference(p,{style:c.style.value});};c.reload.onclick=()=>{const p=c.get();if(p?.type==='android'){loadCatalog(p,true);updateSettings();}};c.select.addEventListener('change',()=>{updateSettings();const p=c.get();if(p?.type==='android')loadCatalog(p);});}
        root.addEventListener('wv-ui-change',e=>{if(e.detail?.open&&e.detail.page==='engine'){for(const c of controls){const p=c.get();if(p?.type==='android')loadCatalog(p);}updateSettings();}});
        window.addEventListener('pagehide',stopTest);options(true);refreshTtsVoiceUI();
    }
