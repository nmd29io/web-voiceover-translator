    // Models are supplied by the shared Service registry; old IDs survive migration.
    const ttsProvider=id=>{const p=serviceProviderFor(id);return p?.kind==='tts'?p:null;};
    const ttsPrimary=()=>ttsProvider($?.('engine')?.value);
    const ttsFallback=()=>{const p=$?.('speechFallback')?.checked?ttsProvider($?.('ttsFallbackProvider')?.value):null;return p&&p.id!==ttsPrimary()?.id?p:null;};
    const ttsIsAudio=p=>!!p&&p.type!=='speech';
    const currentTts=()=>{const p=ttsPrimary();return p&&!['speech','edge'].includes(p.type)?p:null;};
    function ttsVoiceId(p){return p?.type==='speech'&&p.voice==='default'?'':p?.voice||(p?.type==='edge'?$('edgeVoice').value:$('voices').value);}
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
    function refreshTtsVoiceUI(){refreshEdgeVoices();const p=ttsPrimary(),backup=ttsFallback(),edge=[p,backup].some(x=>x?.type==='edge'&&!x.voice),speech=[p,backup].some(x=>x?.type==='speech'&&!x.voice);$('edgeVoice').hidden=!edge;$('voices').hidden=!speech;const voice=$('customTtsVoice');if(voice){voice.hidden=!p?.voice;voice.textContent=p?.voice?'Giọng: '+p.voice:'';}const fallback=$('ttsFallbackProvider');if(fallback)fallback.hidden=!$('speechFallback').checked;if(p)$('voiceStatus').textContent=p.name+(p.voice?' · '+p.voice:'');else $('voiceStatus').textContent='Chưa chọn provider TTS';}
    function ttsTestText(){return ({vi:'Xin chào, đây là giọng đọc thử.',en:'Hello, this is a voice test.',zh:'你好，这是语音测试。','zh-Hant':'你好，這是語音測試。',ja:'こんにちは、音声テストです。',ko:'안녕하세요. 음성 테스트입니다.',fr:'Bonjour, ceci est un test vocal.',de:'Hallo, dies ist ein Sprachtest.',es:'Hola, esta es una prueba de voz.',th:'สวัสดี นี่คือการทดสอบเสียง',id:'Halo, ini tes suara.',pt:'Olá, este é um teste de voz.',ru:'Здравствуйте, это проверка голоса.',ar:'مرحبا، هذا اختبار صوتي.',hi:'नमस्ते, यह आवाज़ का परीक्षण है。',it:'Ciao, questa è una prova vocale.',tr:'Merhaba, bu bir ses testidir.'})[voiceLanguage()]||'123.';}
    let systemVoicePreview=null,systemVoiceRetry=null,voicePreviewStopper=null;
    function previewStatus(text){for(const id of ['voiceStatus','ttsTestStatus']){const node=$?.(id);if(node)node.textContent=text;}}
    function stopSystemVoicePreview(){
        if(systemVoiceRetry!==null){clearTimeout(systemVoiceRetry);systemVoiceRetry=null;}
        const preview=systemVoicePreview;if(!preview)return;
        systemVoicePreview=null;preview.onstart=preview.onend=preview.onerror=null;previewStatus('Đã dừng nghe thử');
        // SpeechSynthesis can only cancel the whole queue. Cancel only our test;
        // closing settings must never cancel an active narration utterance.
        if(!utterance)try{synth?.cancel();}catch{}
    }
    function stopVoicePreviews(){if(typeof stopBufferPreview==='function')stopBufferPreview();stopSystemVoicePreview();voicePreviewStopper?.();}
    function startSystemVoicePreview(provider=null,text=ttsTestText(),report=previewStatus,testLanguage=voiceLanguage()){
        if(enabled||active){report('Tắt TTS trước khi nghe thử');return;}
        stopSystemVoicePreview();
        if(!systemSpeechAvailable()){report('Web Speech không khả dụng');return;}
        const available=Array.from(synth?.getVoices?.()||voices),selected=provider?ttsSystemVoice(provider):available.find(v=>v.voiceURI===$('voices').value);
        const lang=selected?.lang||speechLocale(testLanguage),base=lang.toLowerCase().split('-')[0],candidates=[],seen=new Set(),failures=[];
        function add(voice,locale){const key=JSON.stringify([voice?.voiceURI||'',locale]);if(seen.has(key))return;seen.add(key);candidates.push({voice,locale});}
        add(selected,lang);
        add(undefined,lang);
        const local=available.find(v=>v.localService&&v.lang?.toLowerCase().split('-')[0]===base&&v.voiceURI!==selected?.voiceURI);
        if(local)add(local,local.lang);
        add(undefined,'');
        const describe=c=>c.voice?c.voice.name+' · '+c.voice.lang+' · '+(c.voice.localService?'Local':'Online'):(c.locale?'Mặc định · '+c.locale:'Mặc định trình duyệt · không ép ngôn ngữ');
        const recoverable=new Set(['synthesis-failed','synthesis-unavailable','voice-unavailable','language-unavailable','audio-busy','network']);
        function attempt(index){
            if(enabled||active||utterance){stopSystemVoicePreview();return;}
            const c=candidates[index],u=new pageWindow.SpeechSynthesisUtterance(text);let started=false;
            if(c.voice)u.voice=c.voice;if(c.locale)u.lang=c.locale;u.volume=ttsVolume;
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
        function stopTest(){stopSystemVoicePreview();testCtrl?.abort();testCtrl=null;if(testAudio){testAudio.onended=testAudio.onerror=null;testAudio.pause();testAudio.removeAttribute('src');testAudio.load();testAudio=null;}if(testUrl){URL.revokeObjectURL(testUrl);testUrl=null;}voiceTest.disabled=false;}
        voicePreviewStopper=stopTest;
        const fallback=$('ttsFallbackProvider');
        function options(initial=false){let selected=engine.value,backup=fallback.value;
            if(initial)try{selected=localStorage.getItem('bili-ai-engine')||selected;backup=localStorage.getItem('bili-ai-ttsFallbackProvider')??(['system','speech'].includes(selected)?'':'system');}catch{}
            if(selected==='speech')selected='system';
            const models=serviceProviders('tts');engine.replaceChildren(new Option('Chưa chọn',''),...models.map(p=>new Option(p.name,p.id)));
            engine.value=models.some(p=>p.id===selected)?selected:'';
            fallback.replaceChildren(new Option('Không chọn',''),...models.filter(p=>p.id!==engine.value).map(p=>new Option(p.name,p.id)));
            fallback.value=[...fallback.options].some(o=>o.value===backup)?backup:'';
            fallback.hidden=!$('speechFallback').checked;
        }
        function persist(){try{localStorage.setItem('bili-ai-engine',engine.value);localStorage.setItem('bili-ai-ttsFallbackProvider',fallback.value);}catch{}}
        function routingChanged(){stopTest();options();persist();edgeCooldownUntil=0;cancelAudioJobs();stop();reposition();loadVoices();wake();}
        voiceTest.textContent='Nghe thử';
        voiceTest.onclick=async()=>{
            stopTest();if(enabled||active){statusLine.textContent='Tắt TTS trước khi nghe thử';return;}
            const provider=ttsPrimary();if(!provider){statusLine.textContent='Chưa chọn provider TTS';return;}if(provider.type==='speech'){startSystemVoicePreview(provider);return;}
            const ctrl=new AbortController();testCtrl=ctrl;voiceTest.disabled=true;
            try{statusLine.textContent='Đang tạo audio...';const blob=await ttsProviderAudio(provider,ttsTestText(),ctrl.signal);
                if(ctrl.signal.aborted||testCtrl!==ctrl)return;testUrl=URL.createObjectURL(blob);const audio=new Audio(testUrl);testAudio=audio;audio.volume=ttsVolume;
                audio.onended=()=>{if(testCtrl!==ctrl||testAudio!==audio||ctrl.signal.aborted)return;statusLine.textContent='Nghe thử hoàn tất';stopTest();};audio.onerror=()=>{if(testCtrl!==ctrl||testAudio!==audio||ctrl.signal.aborted)return;statusLine.textContent='Không phát được audio; kiểm tra định dạng hoặc parser';stopTest();};
                await audio.play();if(!ctrl.signal.aborted&&testCtrl===ctrl&&testAudio===audio)statusLine.textContent='Đang đọc thử';
            }catch(e){if(!ctrl.signal.aborted&&testCtrl===ctrl){statusLine.textContent=serviceRedact(e.message,currentTts()||{});stopTest();}}
            finally{if(testCtrl===ctrl)voiceTest.disabled=false;}
        };
        engine.addEventListener('change',routingChanged);fallback.addEventListener('change',routingChanged);$('speechFallback').addEventListener('change',routingChanged);$('ttsToggle').addEventListener('click',stopTest);
        for(const id of ['voices','edgeVoice','sourceLanguage','targetLanguage'])$(id)?.addEventListener('change',stopTest);
        root.addEventListener('wv-ui-change',event=>{if(!event.detail?.open||event.detail.page!=='engine')stopTest();});
        document.addEventListener('freeze',stopTest);
        onServiceRegistryChange(routingChanged);
        window.addEventListener('pagehide',stopTest);options(true);refreshTtsVoiceUI();
    }
