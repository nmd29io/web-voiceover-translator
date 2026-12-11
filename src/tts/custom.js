    // Models are supplied by the shared Service registry; old IDs survive migration.
    const currentTts=()=>serviceProviderFor($?.('engine')?.value)?.kind==='tts'?serviceProviderFor($('engine').value):null;
    function ttsEndpoint(p){return serviceEndpoint(p,'tts');}
    function ttsTemplate(value,vars){return serviceTemplate(value,vars);}
    function customTtsAudio(p,text,signal){return requestServiceAudio(p,text,signal);}
    const edgeVoiceCatalog={vi:['vi-VN-HoaiMyNeural','vi-VN-NamMinhNeural'],en:['en-US-JennyNeural','en-US-GuyNeural'],zh:['zh-CN-XiaoxiaoNeural','zh-CN-YunxiNeural'],'zh-Hant':['zh-TW-HsiaoChenNeural','zh-TW-YunJheNeural'],ja:['ja-JP-NanamiNeural','ja-JP-KeitaNeural'],ko:['ko-KR-SunHiNeural','ko-KR-InJoonNeural'],th:['th-TH-PremwadeeNeural','th-TH-NiwatNeural'],id:['id-ID-GadisNeural','id-ID-ArdiNeural'],fr:['fr-FR-DeniseNeural','fr-FR-HenriNeural'],de:['de-DE-KatjaNeural','de-DE-ConradNeural'],es:['es-ES-ElviraNeural','es-ES-AlvaroNeural'],pt:['pt-BR-FranciscaNeural','pt-BR-AntonioNeural'],ru:['ru-RU-SvetlanaNeural','ru-RU-DmitryNeural'],ar:['ar-SA-ZariyahNeural','ar-SA-HamedNeural'],hi:['hi-IN-SwaraNeural','hi-IN-MadhurNeural'],it:['it-IT-ElsaNeural','it-IT-DiegoNeural'],tr:['tr-TR-EmelNeural','tr-TR-AhmetNeural']};
    function refreshEdgeVoices(){const lang=voiceLanguage(),sel=$('edgeVoice'),list=edgeVoiceCatalog[lang]||[];if(sel.dataset.language===lang)return;let saved;try{saved=localStorage.getItem('wv-edge-voice-'+lang)||(lang==='vi'?localStorage.getItem('bili-ai-edgeVoice'):null);}catch{}sel.replaceChildren(...list.map(v=>new Option(v.replace(/Neural$/,'').split('-').pop()+' · '+languageName(lang),v)));sel.dataset.language=lang;sel.value=list.includes(saved)?saved:list[0]||'';}
    function refreshTtsVoiceUI(){refreshEdgeVoices();const p=currentTts(),edge=$('engine').value==='edge'&&!!edgeVoiceCatalog[voiceLanguage()]?.length;$('edgeVoice').hidden=!edge;$('voices').hidden=!!p||edge;const voice=$('customTtsVoice');if(voice){voice.hidden=!p;voice.textContent=p?'Giọng: '+p.voice:'';}const fallback=$('speechFallback').closest('label');if(fallback)fallback.hidden=!p&&!edge;if(p)$('voiceStatus').textContent=p.name+' · '+p.voice+' · kiểm tra ngôn ngữ giọng API';else if($('engine').value==='edge'&&!edge)$('voiceStatus').textContent='Chưa có giọng Edge cho '+languageName(voiceLanguage())+' · dùng Web Speech';else if(edge)$('voiceStatus').textContent='Edge TTS · '+$('edgeVoice').selectedOptions[0]?.textContent;}
    function ttsTestText(){return ({vi:'Xin chào, đây là giọng đọc thử.',en:'Hello, this is a voice test.',zh:'你好，这是语音测试。','zh-Hant':'你好，這是語音測試。',ja:'こんにちは、音声テストです。',ko:'안녕하세요. 음성 테스트입니다.',fr:'Bonjour, ceci est un test vocal.',de:'Hallo, dies ist ein Sprachtest.',es:'Hola, esta es una prueba de voz.',th:'สวัสดี นี่คือการทดสอบเสียง',id:'Halo, ini tes suara.',pt:'Olá, este é um teste de voz.',ru:'Здравствуйте, это проверка голоса.',ar:'مرحبا، هذا اختبار صوتي.',hi:'नमस्ते, यह आवाज़ का परीक्षण है。',it:'Ciao, questa è una prova vocale.',tr:'Merhaba, bu bir ses testidir.'})[voiceLanguage()]||'123.';}
    function installCustomTtsEditor(voiceTest){
        const engine=$('engine'),make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
        const voice=make('small');voice.id='customTtsVoice';engine.after(voice);
        const statusLine=make('small');statusLine.id='ttsTestStatus';statusLine.setAttribute('role','status');statusLine.setAttribute('aria-live','polite');voiceTest.after(statusLine);
        let testCtrl=null,testAudio=null,testUrl=null;
        function stopTest(){testCtrl?.abort();testCtrl=null;if(testAudio){testAudio.onended=testAudio.onerror=null;testAudio.pause();testAudio.removeAttribute('src');testAudio.load();testAudio=null;}if(testUrl){URL.revokeObjectURL(testUrl);testUrl=null;}voiceTest.disabled=false;}
        function options(initial=false){let selected=engine.value;if(initial)try{selected=localStorage.getItem('bili-ai-engine')||selected;}catch{}
            for(const o of [...engine.options])if(!['system','speech','edge'].includes(o.value))o.remove();
            for(const p of serviceProviders('tts'))engine.add(new Option(p.name,p.id));
            engine.value=[...engine.options].some(o=>o.value===selected)?selected:'system';if(engine.value==='speech')engine.value='system';
        }
        const systemTest=voiceTest.onclick;voiceTest.textContent='Nghe thử';
        voiceTest.onclick=async()=>{
            stopTest();if(enabled||active){statusLine.textContent='Tắt TTS trước khi nghe thử';return;}
            if(!currentTts()&&!edgeEnabled()){statusLine.textContent='Đang nghe thử giọng hệ thống';systemTest();return;}
            const ctrl=new AbortController();testCtrl=ctrl;voiceTest.disabled=true;
            try{statusLine.textContent='Đang tạo audio...';let blob;const p=currentTts();
                if(p)blob=await customTtsAudio(p,ttsTestText(),ctrl.signal);
                else{const lib=typeof EdgeTTS!=='undefined'?EdgeTTS:pageWindow.EdgeTTS;if(!lib)throw Error('EdgeTTS library unavailable');const result=await new lib().generate(ttsTestText(),$('edgeVoice').value,{rate:'0%',outputFormat:'audio-24khz-48kbitrate-mono-mp3',signal:ctrl.signal});blob=new Blob([result.audio],{type:'audio/mpeg'});}
                if(ctrl.signal.aborted)return;testUrl=URL.createObjectURL(blob);testAudio=new Audio(testUrl);testAudio.volume=ttsVolume;
                testAudio.onended=()=>{statusLine.textContent='Nghe thử hoàn tất';stopTest();};testAudio.onerror=()=>{statusLine.textContent='Không phát được audio; kiểm tra định dạng hoặc parser';stopTest();};
                await testAudio.play();if(!ctrl.signal.aborted)statusLine.textContent='Đang đọc thử';
            }catch(e){if(!ctrl.signal.aborted){statusLine.textContent=serviceRedact(e.message,currentTts()||{});stopTest();}}
            finally{if(testCtrl===ctrl)voiceTest.disabled=false;}
        };
        engine.addEventListener('change',()=>{stopTest();statusLine.textContent='';});$('ttsToggle').addEventListener('click',stopTest);
        onServiceRegistryChange(()=>{stopTest();options();try{localStorage.setItem('bili-ai-engine',engine.value);}catch{}edgeCooldownUntil=0;cancelAudioJobs();stop();reposition();loadVoices();wake();});
        window.addEventListener('pagehide',stopTest);options(true);refreshTtsVoiceUI();
    }
