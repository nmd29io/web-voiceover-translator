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
    async function ttsProviderAudio(p,text,signal){
        if(p.type!=='edge')return customTtsAudio(p,text,signal);
        return executeEdgeTts(p,text,signal);
    }
    function ttsEndpoint(p){return serviceEndpoint(p,'tts');}
    function ttsTemplate(value,vars){return serviceTemplate(value,vars);}
    function customTtsAudio(p,text,signal){return requestServiceAudio(p,text,signal);}
