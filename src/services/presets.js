    const servicePresetTransport={openai:'http',gemini:'http',http:'http',stv:'http',android:'http',edge:'websocket',speech:'local'};
    const serviceCapabilities=['translation','tts','subtitle','image','asr','ocr'];
    const serviceAuxiliary=['voices','models','status'];
    const serviceCapabilityLabel={translation:'Dịch văn bản',tts:'TTS',subtitle:'Lấy phụ đề',image:'Dịch ảnh',asr:'ASR',ocr:'OCR',voices:'Lấy giọng',models:'Lấy model',status:'Trạng thái tác vụ'};
    function serviceAllowedCapabilities(type){return ['edge','speech','android'].includes(type)?['tts']:type==='stv'?['translation']:serviceCapabilities;}
    // Opt-in template: no default credentials or automatic switch of active TTS.
    function gemini38TtsTemplate(){
        return {name:'Gemini 3.8 TTS',type:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/interactions',keyRequired:true,method:'POST',models:[
            {name:'Flash TTS',kind:'tts',model:'gemini-3.8-flash-tts',voice:'Kore',format:'auto',limits:{concurrency:2,timeoutMs:60000}},
            {name:'Flash-Lite TTS',kind:'tts',model:'gemini-3.8-flash-lite-tts',voice:'Kore',format:'auto',limits:{concurrency:2,timeoutMs:60000}}
        ]};
    }
    function nativeTtsRecords(){return [{id:'builtin:edge',name:'Microsoft Edge TTS',type:'edge',models:[{id:'edge',name:'Giọng theo ngôn ngữ',kind:'tts',limits:{timeoutMs:20000}}]},{id:'builtin:speech',name:'Web Speech',type:'speech',models:[{id:'system',name:'Giọng hệ thống',kind:'tts',limits:{timeoutMs:15000}}]}];}
    function defaultServiceRecords(){return [
        {id:'builtin:index',name:'Index Translate',type:'openai',endpoint:'https://index-translate.bilibili.com/v1/chat/completions',models:[{id:'index',name:'Index 35B',model:'Index-Translate-35B-A3B',kind:'translation'},{id:'index9',name:'Index 9B',model:'Index-Translate-9B',kind:'translation'}]},
        {id:'builtin:stv',name:'Sáng Tác Việt',type:'stv',endpoint:'https://sangtacviet.com/index.php?ngmar=trans&langhint=chinese',models:[{id:'stv',name:'Trung → Việt',kind:'translation',responseType:'auto',limits:{timeoutMs:10000}}]}
        ,...nativeTtsRecords()
    ];}
