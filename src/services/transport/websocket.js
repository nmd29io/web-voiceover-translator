    async function executeEdgeTts(p,text,signal){
        const lib=typeof EdgeTTS!=='undefined'?EdgeTTS:pageWindow.EdgeTTS;if(!lib)throw Error('EdgeTTS library unavailable');
        const voice=ttsVoiceId(p);if(!voice)throw Error('Chưa có giọng Edge cho ngôn ngữ này');
        const traceId=typeof traceBegin==='function'?traceBegin({kind:'tts',name:'Edge WebSocket',provider:p,scope:'request',phase:'websocket'}):null;
        try{const result=await new lib().generate(text,voice,{rate:'0%',outputFormat:'audio-24khz-48kbitrate-mono-mp3',signal});if(signal?.aborted)throw serviceAbortError();const blob=new Blob([result.audio],{type:'audio/mpeg'});if(typeof traceEnd==='function')traceEnd(traceId,'success',{bytes:blob.size});return blob;}
        catch(error){if(typeof traceEnd==='function')traceEnd(traceId,error.name==='AbortError'?'abort':'error',{error:typeof serviceRedact==='function'?serviceRedact(error.message||String(error),p):'Lỗi Edge TTS'});throw error;}
    }
