    // Models are supplied by the shared Service registry; old IDs survive migration.
    let ttsPreferences={};try{ttsPreferences=JSON.parse(localStorage.getItem('wv-tts-preferences')||'{}')||{};}catch{}
    const ttsPreferenceKey=(id,lang=voiceLanguage())=>JSON.stringify([id,lang]);
    const ttsPreference=(id,lang=voiceLanguage())=>ttsPreferences[ttsPreferenceKey(id,lang)]||{};
    function setTtsPreference(id,patch){const key=ttsPreferenceKey(id);ttsPreferences[key]={...ttsPreferences[key],...patch};try{localStorage.setItem('wv-tts-preferences',JSON.stringify(ttsPreferences));}catch{}}
    function ttsLanguageMatch(value,lang){const code=String(value||'').replace(/_/g,'-').toLowerCase(),wanted=String(lang).toLowerCase();return code===wanted||code.startsWith(wanted+'-')||(wanted==='zh-hant'&&/^zh-(tw|hk|mo)/.test(code));}
    function ttsVoiceId(p){return p?.type==='speech'&&p.voice==='default'?'':p?.voice||(p?.type==='edge'?$('edgeVoice').value:p?.type==='speech'?$('voices').value:'');}
    const speechWorkingVoices=new Map();
    const speechLocale=lang=>({vi:'vi-VN',zh:'zh-CN',en:'en-US'}[lang]||lang);
    function ttsSystemVoice(p){const available=Array.from(synth?.getVoices?.()||voices);const saved=!p?.voice?speechWorkingVoices.get(voiceLanguage()):undefined;return available.find(v=>v.voiceURI===saved)||available.find(v=>v.voiceURI===ttsVoiceId(p));}
    const edgeVoiceCatalog={vi:['vi-VN-HoaiMyNeural','vi-VN-NamMinhNeural'],en:['en-US-JennyNeural','en-US-GuyNeural'],zh:['zh-CN-XiaoxiaoNeural','zh-CN-YunxiNeural'],'zh-Hant':['zh-TW-HsiaoChenNeural','zh-TW-YunJheNeural'],ja:['ja-JP-NanamiNeural','ja-JP-KeitaNeural'],ko:['ko-KR-SunHiNeural','ko-KR-InJoonNeural'],th:['th-TH-PremwadeeNeural','th-TH-NiwatNeural'],id:['id-ID-GadisNeural','id-ID-ArdiNeural'],fr:['fr-FR-DeniseNeural','fr-FR-HenriNeural'],de:['de-DE-KatjaNeural','de-DE-ConradNeural'],es:['es-ES-ElviraNeural','es-ES-AlvaroNeural'],pt:['pt-BR-FranciscaNeural','pt-BR-AntonioNeural'],ru:['ru-RU-SvetlanaNeural','ru-RU-DmitryNeural'],ar:['ar-SA-ZariyahNeural','ar-SA-HamedNeural'],hi:['hi-IN-SwaraNeural','hi-IN-MadhurNeural'],it:['it-IT-ElsaNeural','it-IT-DiegoNeural'],tr:['tr-TR-EmelNeural','tr-TR-AhmetNeural']};
    function voiceLanguage(){const lang=$('translate').checked?targetLanguage():sourceLanguage();return lang==='und'?(normalizeLanguage(navigator.language)==='und'?'en':normalizeLanguage(navigator.language)):lang;}
    function voiceBase(){return voiceLanguage().split('-')[0];}
    function ttsVoiceLabel(p){
        if(!p)return 'Chưa chọn giọng';
        if(!p.voice)return 'Tự động';
        if(p.voice==='default')return 'Mặc định hệ thống';
        if(p.type==='speech')return ttsSystemVoice(p)?.name||p.voice;
        if(p.type==='edge')return p.voice.replace(/Neural$/,'').split('-').pop();
        return p.voice;
    }
