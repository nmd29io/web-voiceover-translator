    const serviceAudioLimit=32*1024*1024;
    function serviceBase64(value){
        if(typeof value!=='string'||!value.trim())throw Error('Response path không chứa Base64 audio');
        let mime='',encoded=value.trim();const data=encoded.match(/^data:([^;,]+);base64,([\s\S]*)$/i);if(data){mime=data[1];encoded=data[2];}
        encoded=encoded.replace(/\s/g,'');if(encoded.length>Math.ceil(serviceAudioLimit*4/3)+4)throw Error('Audio vượt 32 MB');
        if(!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)||encoded.length%4===1)throw Error('Base64 audio không hợp lệ');
        let decoded;try{decoded=atob(encoded);}catch{throw Error('Base64 audio không hợp lệ');}
        const bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);return {bytes,mime};
    }
    function serviceAudioSignature(bytes){const ascii=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));if(ascii(0,4)==='RIFF'&&ascii(8,12)==='WAVE')return 'audio/wav';if(ascii(0,4)==='OggS')return 'audio/ogg';if(ascii(0,4)==='fLaC')return 'audio/flac';if(ascii(0,3)==='ID3'||bytes[0]===255&&(bytes[1]&224)===224)return 'audio/mpeg';if(ascii(4,8)==='ftyp')return 'audio/mp4';return '';}
    function servicePcmWav(bytes,p,mime=''){
        const rate=Number(mime.match(/(?:rate|samplerate)=(\d+)/i)?.[1]||p.sampleRate||24000),channels=Number(mime.match(/channels=(\d+)/i)?.[1]||p.channels||1),bits=Number(p.pcmBits||16);
        if(bits!==16)throw Error('PCM hiện hỗ trợ 16-bit; chọn đúng định dạng audio');
        if(!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isInteger(channels)||channels<1||channels>8||bytes.length%(channels*2))throw Error('PCM sample rate, channels hoặc số byte không hợp lệ');
        const out=new Uint8Array(44+bytes.length),v=new DataView(out.buffer),write=(offset,value)=>{for(let i=0;i<value.length;i++)out[offset+i]=value.charCodeAt(i);};
        write(0,'RIFF');v.setUint32(4,36+bytes.length,true);write(8,'WAVE');write(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);write(36,'data');v.setUint32(40,bytes.length,true);out.set(bytes,44);
        if(p.pcmEndian==='big')for(let i=44;i<out.length;i+=2){const b=out[i];out[i]=out[i+1];out[i+1]=b;}
        return new Blob([out],{type:'audio/wav'});
    }
    function serviceAudioBlob(bytes,p,mime='',forcePcm=false){
        if(!bytes?.length||bytes.length>serviceAudioLimit)throw Error('Audio trống hoặc vượt 32 MB');
        const signature=serviceAudioSignature(bytes);if(signature)return new Blob([bytes],{type:signature});
        const prefix=new TextDecoder().decode(bytes.subarray(0,80)).trim();if(/^[{\[]\s*"|^<(!doctype|html|body|\?xml)/i.test(prefix)||/json|text\/|html/i.test(mime))throw Error('API trả về JSON/văn bản thay vì audio; kiểm tra parser và thông báo lỗi');
        if(forcePcm||/audio\/(?:l16|pcm|raw)|pcm_s16/i.test(mime))return servicePcmWav(bytes,p,mime);
        if(mime.toLowerCase().startsWith('audio/'))return new Blob([bytes],{type:mime.split(';')[0]});
        throw Error('Không nhận diện được audio; chọn Base64, URL hoặc PCM đúng với API');
    }
