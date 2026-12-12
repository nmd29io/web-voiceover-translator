    async function androidBridgeVoices(p,signal){
        const key=serviceKeys(p)[0]||'';if(!/^[a-f0-9]{64}$/.test(key))throw Error('Nhập token từ Android TTS Bridge');
        const request=serviceBuildRequest({...p,type:'android'},'voices','',key);
        const r=await serviceHttp({...p,limits:{timeoutMs:8000}},request,signal);
        const {json}=serviceParseJson(r,p);if(!Array.isArray(json.voices))throw Error('Bridge trả danh sách giọng không hợp lệ');
        return json.voices.filter(v=>v&&typeof v.id==='string'&&typeof v.lang==='string').slice(0,2000);
    }
