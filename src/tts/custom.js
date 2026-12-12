    // Models are supplied by the shared Service registry; old IDs survive migration.
    let ttsPreferences={};try{ttsPreferences=JSON.parse(localStorage.getItem('wv-tts-preferences')||'{}')||{};}catch{}
    const ttsPreferenceKey=(id,lang=voiceLanguage())=>JSON.stringify([id,lang]);
    const ttsPreference=(id,lang=voiceLanguage())=>ttsPreferences[ttsPreferenceKey(id,lang)]||{};
    function setTtsPreference(id,patch){const key=ttsPreferenceKey(id);ttsPreferences[key]={...ttsPreferences[key],...patch};try{localStorage.setItem('wv-tts-preferences',JSON.stringify(ttsPreferences));}catch{}}
    function ttsLanguageMatch(value,lang){const code=String(value||'').replace(/_/g,'-').toLowerCase(),wanted=String(lang).toLowerCase();return code===wanted||code.startsWith(wanted+'-')||(wanted==='zh-hant'&&/^zh-(tw|hk|mo)/.test(code));}
    function ttsEffectiveProvider(p){
        if(!p||p.kind!=='tts')return null;
        const lang=voiceLanguage(),pref=ttsPreference(p.id,lang);let voice=p.voice||'';
        if(p.type==='edge'&&!edgeVoiceCatalog[lang]?.includes(voice))voice=edgeVoiceCatalog[lang]?.includes($('edgeVoice').value)?$('edgeVoice').value:edgeVoiceCatalog[lang]?.[0]||'';
        if(p.type==='speech'&&voice!=='default'){const match=Array.from(synth?.getVoices?.()||voices).find(v=>v.voiceURI===voice&&ttsLanguageMatch(v.lang,lang));if(!match)voice=$('voices').value||'default';}
        if(p.type==='android'&&voice!=='default'&&/^[a-z]{2,3}[-_]/i.test(voice)&&!ttsLanguageMatch(voice,lang))voice='';
        if(Object.prototype.hasOwnProperty.call(pref,'voice'))voice=pref.voice;
        if(p.type==='edge'&&!voice)voice=edgeVoiceCatalog[lang]?.[0]||'';
        if(p.type==='speech'&&!voice)voice='default';
        if(p.type==='gemini'&&/^gemini-3\.8-flash(?:-lite)?-tts$/.test(String(p.model||'').replace(/^models\//,''))&&!voice)voice='Kore';
        return {...p,voice,prompts:{...p.prompts,...(typeof pref.style==='string'?{tts:pref.style}:{})}};
    }
    const ttsProvider=id=>ttsEffectiveProvider(serviceProviderFor(id));
    const ttsPrimary=()=>ttsProvider($?.('engine')?.value);
    const ttsFallback=()=>{const p=$?.('speechFallback')?.checked?ttsProvider($?.('ttsFallbackProvider')?.value):null;return p&&p.id!==ttsPrimary()?.id?p:null;};
    const ttsIsAudio=p=>!!p&&p.type!=='speech';
    const currentTts=()=>{const p=ttsPrimary();return p&&!['speech','edge'].includes(p.type)?p:null;};
    function ttsVoiceId(p){return p?.type==='speech'&&p.voice==='default'?'':p?.voice||(p?.type==='edge'?$('edgeVoice').value:p?.type==='speech'?$('voices').value:'');}
    const speechWorkingVoices=new Map();
    const speechLocale=lang=>({vi:'vi-VN',zh:'zh-CN',en:'en-US'}[lang]||lang);
    function ttsSystemVoice(p){const available=Array.from(synth?.getVoices?.()||voices);const saved=!p?.voice?speechWorkingVoices.get(voiceLanguage()):undefined;return available.find(v=>v.voiceURI===saved)||available.find(v=>v.voiceURI===ttsVoiceId(p));}
    async function ttsProviderAudio(p,text,signal){
        if(p.type!=='edge')return customTtsAudio(p,text,signal);
        const lib=typeof EdgeTTS!=='undefined'?EdgeTTS:pageWindow.EdgeTTS;if(!lib)throw Error('EdgeTTS library unavailable');
        const voice=ttsVoiceId(p);if(!voice)throw Error('Chưa có giọng Edge cho ngôn ngữ này');
        const result=await new lib().generate(text,voice,{rate:'0%',outputFormat:'audio-24khz-48kbitrate-mono-mp3',signal});
        return new Blob([result.audio],{type:'audio/mpeg'});
    }
    function ttsEndpoint(p){return serviceEndpoint(p,'tts');}
    function ttsTemplate(value,vars){return serviceTemplate(value,vars);}
    function customTtsAudio(p,text,signal){return requestServiceAudio(p,text,signal);}
    const edgeVoiceCatalog={vi:['vi-VN-HoaiMyNeural','vi-VN-NamMinhNeural'],en:['en-US-JennyNeural','en-US-GuyNeural'],zh:['zh-CN-XiaoxiaoNeural','zh-CN-YunxiNeural'],'zh-Hant':['zh-TW-HsiaoChenNeural','zh-TW-YunJheNeural'],ja:['ja-JP-NanamiNeural','ja-JP-KeitaNeural'],ko:['ko-KR-SunHiNeural','ko-KR-InJoonNeural'],th:['th-TH-PremwadeeNeural','th-TH-NiwatNeural'],id:['id-ID-GadisNeural','id-ID-ArdiNeural'],fr:['fr-FR-DeniseNeural','fr-FR-HenriNeural'],de:['de-DE-KatjaNeural','de-DE-ConradNeural'],es:['es-ES-ElviraNeural','es-ES-AlvaroNeural'],pt:['pt-BR-FranciscaNeural','pt-BR-AntonioNeural'],ru:['ru-RU-SvetlanaNeural','ru-RU-DmitryNeural'],ar:['ar-SA-ZariyahNeural','ar-SA-HamedNeural'],hi:['hi-IN-SwaraNeural','hi-IN-MadhurNeural'],it:['it-IT-ElsaNeural','it-IT-DiegoNeural'],tr:['tr-TR-EmelNeural','tr-TR-AhmetNeural']};
    function refreshEdgeVoices(){const lang=voiceLanguage(),sel=$('edgeVoice'),list=edgeVoiceCatalog[lang]||[];if(sel.dataset.language===lang)return;let saved;try{saved=localStorage.getItem('wv-edge-voice-'+lang)||(lang==='vi'?localStorage.getItem('bili-ai-edgeVoice'):null);}catch{}sel.replaceChildren(...list.map(v=>new Option(v.replace(/Neural$/,'').split('-').pop()+' · '+languageName(lang),v)));sel.dataset.language=lang;sel.value=list.includes(saved)?saved:list[0]||'';}
    function refreshTtsVoiceUI(){refreshEdgeVoices();const p=ttsPrimary(),backup=ttsFallback(),edge=[p,backup].some(x=>x?.type==='edge'&&!x.voice),speech=[p,backup].some(x=>x?.type==='speech'&&!x.voice);$('edgeVoice').hidden=!edge;$('voices').hidden=!speech;const voice=$('customTtsVoice');if(voice){voice.hidden=!p?.voice;voice.textContent=p?.voice?'Giọng: '+p.voice:'';}const fallback=$('ttsFallbackProvider');if(fallback)fallback.hidden=false;if(p)$('voiceStatus').textContent=ttsVoiceLabel(p);else $('voiceStatus').textContent='Chưa chọn model TTS';refreshTtsSettings?.();}
    function ttsTestText(){return ({vi:'Xin chào, đây là giọng đọc thử.',en:'Hello, this is a voice test.',zh:'你好，这是语音测试。','zh-Hant':'你好，這是語音測試。',ja:'こんにちは、音声テストです。',ko:'안녕하세요. 음성 테스트입니다.',fr:'Bonjour, ceci est un test vocal.',de:'Hallo, dies ist ein Sprachtest.',es:'Hola, esta es una prueba de voz.',th:'สวัสดี นี่คือการทดสอบเสียง',id:'Halo, ini tes suara.',pt:'Olá, este é um teste de voz.',ru:'Здравствуйте, это проверка голоса.',ar:'مرحبا، هذا اختبار صوتي.',hi:'नमस्ते, यह आवाज़ का परीक्षण है。',it:'Ciao, questa è una prova vocale.',tr:'Merhaba, bu bir ses testidir.'})[voiceLanguage()]||'123.';}
    let systemVoicePreview=null,systemVoiceRetry=null,voicePreviewStopper=null,refreshTtsSettings=null;
    function previewStatus(text){for(const id of ['voiceStatus','ttsTestStatus']){const node=$?.(id);if(node)node.textContent=text;}}
    function stopSystemVoicePreview(){
        if(systemVoiceRetry!==null){clearTimeout(systemVoiceRetry);systemVoiceRetry=null;}
        const preview=systemVoicePreview;if(!preview)return;
        systemVoicePreview=null;preview.onstart=preview.onend=preview.onerror=null;previewStatus('Đã dừng nghe thử');
        // SpeechSynthesis can only cancel the whole queue. Cancel only our test;
        // closing settings must never cancel an active narration utterance.
        if(!utterance)try{synth?.cancel();}catch{}
    }
    function ttsVoiceLabel(p){
        if(!p)return 'Chưa chọn giọng';
        if(!p.voice)return 'Tự động';
        if(p.voice==='default')return 'Mặc định hệ thống';
        if(p.type==='speech')return ttsSystemVoice(p)?.name||p.voice;
        if(p.type==='edge')return p.voice.replace(/Neural$/,'').split('-').pop();
        return p.voice;
    }
    // Keep the user's enabled setting unchanged. Pause the media before
    // canceling an in-flight utterance so narration cannot race the preview.
    function prepareTtsPreview(){
        if(video&&!video.paused){video.pause();if(!video.paused)throw Error('Không thể tạm dừng video');}
        if(active||utterance||audioPlayer){const interrupted=active,index=interrupted?sentences.indexOf(interrupted):-1;stop(false);if(index>=0&&video&&syncCueWindow(interrupted,index).deadline>video.currentTime)cursor=Math.min(cursor,index);}
    }
    function stopVoicePreviews(){if(typeof stopBufferPreview==='function')stopBufferPreview();stopSystemVoicePreview();voicePreviewStopper?.();}
    function startSystemVoicePreview(provider=null,text=ttsTestText(),report=previewStatus,testLanguage=voiceLanguage(),strict=false,allowPaused=false){
        if(active||utterance||enabled&&!allowPaused){report('Đang phát thuyết minh');return;}
        stopSystemVoicePreview();
        if(!systemSpeechAvailable()){report('Web Speech không khả dụng');return;}
        const available=Array.from(synth?.getVoices?.()||voices),selected=provider?ttsSystemVoice(provider):available.find(v=>v.voiceURI===$('voices').value);
        const lang=selected?.lang||speechLocale(testLanguage),base=lang.toLowerCase().split('-')[0],candidates=[],seen=new Set(),failures=[];
        function add(voice,locale){const key=JSON.stringify([voice?.voiceURI||'',locale]);if(seen.has(key))return;seen.add(key);candidates.push({voice,locale});}
        add(selected,lang);
        if(!strict)add(undefined,lang);
        const local=available.find(v=>v.localService&&v.lang?.toLowerCase().split('-')[0]===base&&v.voiceURI!==selected?.voiceURI);
        if(!strict&&local)add(local,local.lang);
        if(!strict)add(undefined,'');
        const describe=c=>c.voice?c.voice.name+' · '+c.voice.lang+' · '+(c.voice.localService?'Local':'Online'):(c.locale?'Mặc định · '+c.locale:'Mặc định trình duyệt · không ép ngôn ngữ');
        const recoverable=new Set(['synthesis-failed','synthesis-unavailable','voice-unavailable','language-unavailable','audio-busy','network']);
        function attempt(index){
            if(active||utterance||enabled&&!allowPaused){stopSystemVoicePreview();return;}
            const c=candidates[index],u=new pageWindow.SpeechSynthesisUtterance(text);let started=false;
            if(c.voice)u.voice=c.voice;if(c.locale)u.lang=c.locale;u.volume=ttsVolume;if(typeof preferredSpeechRate==='function')u.rate=preferredSpeechRate();
            systemVoicePreview=u;
            function finish(message){if(systemVoicePreview!==u)return;systemVoicePreview=null;u.onstart=u.onend=u.onerror=null;report(message);}
            function fail(error){
                if(systemVoicePreview!==u)return;
                failures.push(describe(c)+': '+error);
                if(!started&&recoverable.has(error)&&index+1<candidates.length){
                    u.onstart=u.onend=u.onerror=null;
                    report('Đang thử lại '+(index+2)+'/'+candidates.length+' · '+describe(candidates[index+1])+' · '+error);
                    try{synth.cancel();}catch{}
                    systemVoiceRetry=setTimeout(()=>{systemVoiceRetry=null;if(systemVoicePreview!==u)return;attempt(index+1);},220);
                    return;
                }
                finish('System TTS lỗi: '+failures.join(' | ')+' · '+available.length+' giọng khả dụng');
            }
            u.onstart=()=>{if(systemVoicePreview===u){started=true;report('Đang đọc thử · '+describe(c));}};
            u.onend=()=>{if(systemVoicePreview!==u)return;if(started&&provider&&!provider.voice&&c.voice&&testLanguage===voiceLanguage()&&c.voice.lang?.toLowerCase().split('-')[0]===speechLocale(voiceLanguage()).toLowerCase().split('-')[0])speechWorkingVoices.set(voiceLanguage(),c.voice.voiceURI);finish(index===0?'Nghe thử hoàn tất':'Nghe thử hoàn tất · '+describe(c)+(c.locale?'':' (chưa xác nhận đúng ngôn ngữ)'));};
            u.onerror=e=>fail(e.error);
            try{synth.resume();synth.speak(u);}catch(e){finish(e.message||String(e));}
        }
        attempt(0);
    }
    function installCustomTtsEditor(voiceTest){
        const engine=$('engine'),make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
        const voice=make('small');voice.id='customTtsVoice';engine.after(voice);
        const statusLine=make('small');statusLine.id='ttsTestStatus';statusLine.setAttribute('role','status');statusLine.setAttribute('aria-live','polite');voiceTest.after(statusLine);
        let testCtrl=null,testAudio=null,testUrl=null;
        function stopTest(){stopSystemVoicePreview();testCtrl?.abort();testCtrl=null;if(testAudio){testAudio.onended=testAudio.onerror=null;testAudio.pause();testAudio.removeAttribute('src');testAudio.load();testAudio=null;}if(testUrl){URL.revokeObjectURL(testUrl);testUrl=null;}voiceTest.disabled=false;if(typeof backupTest!=='undefined')backupTest.disabled=false;if(typeof stopButton!=='undefined')stopButton.hidden=true;}
        voicePreviewStopper=stopTest;
        const fallback=$('ttsFallbackProvider'),backupTest=make('button','Nghe thử dự phòng');backupTest.type='button';fallback.after(backupTest);const stopButton=make('button','Dừng nghe thử');voiceTest.after(stopButton);stopButton.hidden=true;stopButton.onclick=stopTest;
        function options(initial=false){let selected=engine.value,backup=fallback.value;
            if(initial)try{selected=localStorage.getItem('bili-ai-engine')||selected;backup=localStorage.getItem('bili-ai-ttsFallbackProvider')??(['system','speech'].includes(selected)?'':'system');}catch{}
            if(selected==='speech')selected='system';
            const models=serviceProviders('tts');engine.replaceChildren(new Option('Chưa chọn',''),...models.map(p=>new Option(p.displayName||p.modelName||p.name,p.id)));
            engine.value=models.some(p=>p.id===selected)?selected:'';
            fallback.replaceChildren(new Option('Không dùng',''),...models.filter(p=>p.id!==engine.value).map(p=>new Option(p.displayName||p.modelName||p.name,p.id)));
            fallback.value=$('speechFallback').checked&&[...fallback.options].some(o=>o.value===backup)?backup:'';
            fallback.hidden=false;
        }
        function persist(){try{localStorage.setItem('bili-ai-engine',engine.value);localStorage.setItem('bili-ai-ttsFallbackProvider',fallback.value);}catch{}}
        function routingChanged(){stopTest();options();persist();edgeCooldownUntil=0;cancelAudioJobs();stop();reposition();loadVoices();wake();}
        voiceTest.textContent='Nghe thử';
        async function previewModel(provider){
            stopTest();$('wvServiceManager')?.stopTests?.();
            if(!provider){statusLine.textContent='Chưa chọn model TTS';return;}let name=ttsVoiceLabel(provider);try{prepareTtsPreview();}catch(e){statusLine.textContent=e.message;return;}stopButton.hidden=false;if(provider.type==='speech'){startSystemVoicePreview(provider,ttsTestText(),message=>{statusLine.textContent=name+' · '+message;if(!message.startsWith('Đang'))stopButton.hidden=true;},voiceLanguage(),true,true);return;}
            const ctrl=new AbortController();testCtrl=ctrl;voiceTest.disabled=backupTest.disabled=true;
            try{statusLine.textContent=name+' · Đang tạo audio…';const blob=await ttsProviderAudio(provider,ttsTestText(),ctrl.signal);
                if(ctrl.signal.aborted||testCtrl!==ctrl)return;testUrl=URL.createObjectURL(blob);const audio=new Audio(testUrl);testAudio=audio;audio.volume=ttsVolume;audio.playbackRate=typeof preferredSpeechRate==='function'?preferredSpeechRate():1;
                audio.onended=()=>{if(testCtrl!==ctrl||testAudio!==audio||ctrl.signal.aborted)return;statusLine.textContent=name+' · Nghe thử hoàn tất';stopTest();};audio.onerror=()=>{if(testCtrl!==ctrl||testAudio!==audio||ctrl.signal.aborted)return;statusLine.textContent='Không phát được audio; kiểm tra định dạng hoặc parser';stopTest();};
                await audio.play();if(!ctrl.signal.aborted&&testCtrl===ctrl&&testAudio===audio)statusLine.textContent=name+' · Đang đọc thử';
            }catch(e){if(!ctrl.signal.aborted&&testCtrl===ctrl){statusLine.textContent=serviceRedact(e.message,provider);stopTest();}}
            finally{if(testCtrl===ctrl)voiceTest.disabled=backupTest.disabled=false;}
        }
        voiceTest.onclick=()=>previewModel(ttsPrimary());backupTest.onclick=()=>previewModel(ttsFallback());
        engine.addEventListener('change',routingChanged);fallback.addEventListener('change',()=>{const toggle=$('speechFallback');toggle.checked=!!fallback.value;try{localStorage.setItem('bili-ai-speechFallback',String(toggle.checked));}catch{}routingChanged();});$('speechFallback').addEventListener('change',routingChanged);$('ttsToggle').addEventListener('click',stopTest);
        for(const id of ['voices','edgeVoice','sourceLanguage','targetLanguage'])$(id)?.addEventListener('change',stopTest);
        root.addEventListener('wv-ui-change',event=>{if(!event.detail?.open||event.detail.page!=='engine')stopTest();});
        document.addEventListener('freeze',stopTest);
        onServiceRegistryChange(change=>{
            const before=[engine.value,fallback.value];options();persist();
            if(!change||before.some((id,i)=>change.changed.has(id)||id!==[engine.value,fallback.value][i])){routingChanged();return;}
            refreshTtsVoiceUI();
        });
        const catalogs=new Map(),pendingCatalogs=new Map();
        const languageNote=make('small');engine.before(languageNote);
        const geminiVoices='Zephyr Puck Charon Kore Fenrir Leda Orus Aoede Callirrhoe Autonoe Enceladus Iapetus Umbriel Algieba Despina Erinome Algenib Rasalgethi Laomedeia Achernar Alnilam Schedar Gacrux Pulcherrima Achird Zubenelgenubi Vindemiatrix Sadachbia Sadaltager Sulafat'.split(' ');
        const controls=[{select:engine,button:voiceTest,get:ttsPrimary},{select:fallback,button:backupTest,get:ttsFallback}].map(item=>{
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
        function applyPreference(p,patch){stopTest();setTtsPreference(p.id,patch);cancelAudioJobs();stop();reposition();nextAudio=0;updateSettings();wake();}
        for(const c of controls){c.customVoice.onchange=()=>{const p=c.get();if(isGemini38Tts(p))applyPreference(p,{voice:c.customVoice.value.trim()||'Kore'});};c.choice.onchange=()=>{const p=c.get();if(p)applyPreference(p,{voice:c.choice.value});};c.style.onchange=()=>{const p=c.get();if(p)applyPreference(p,{style:c.style.value});};c.reload.onclick=()=>{const p=c.get();if(p?.type==='android'){loadCatalog(p,true);updateSettings();}};c.select.addEventListener('change',()=>{updateSettings();const p=c.get();if(p?.type==='android')loadCatalog(p);});}
        root.addEventListener('wv-ui-change',e=>{if(e.detail?.open&&e.detail.page==='engine'){for(const c of controls){const p=c.get();if(p?.type==='android')loadCatalog(p);}updateSettings();}});
        window.addEventListener('pagehide',stopTest);options(true);refreshTtsVoiceUI();
    }
