    async function executeEdgeTts(p,text,signal){
        const lib=typeof EdgeTTS!=='undefined'?EdgeTTS:pageWindow.EdgeTTS;if(!lib)throw Error('EdgeTTS library unavailable');
        const voice=ttsVoiceId(p);if(!voice)throw Error('Chưa có giọng Edge cho ngôn ngữ này');
        const result=await new lib().generate(text,voice,{rate:'0%',outputFormat:'audio-24khz-48kbitrate-mono-mp3',signal});
        return new Blob([result.audio],{type:'audio/mpeg'});
    }
