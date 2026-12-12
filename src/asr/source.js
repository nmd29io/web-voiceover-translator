    // Preprocess only: never capture playback, microphone or a DRM stream.
    const ASR_MAX_BYTES=64*1024*1024,ASR_MAX_SECONDS=600,ASR_SAMPLE_RATE=16000;
    function asrCheck(signal){if(signal?.aborted){const e=Error('ASR đã hủy');e.name='AbortError';throw e;}}
    function asrDirectUrl(value){try{const u=new URL(value,location.href);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!/\.(m3u8|mpd)(?:$|\?)/i.test(u.pathname)?u.href:null;}catch{return null;}}
    function asrSourceKey(info){
        if(info.bvid&&info.cid)return JSON.stringify(['bilibili',info.bvid,String(info.cid)]);
        const src=asrDirectUrl(info.video?.currentSrc||info.video?.src||'');if(!src)throw Error('ASR chưa hỗ trợ blob, HLS/DASH tổng quát hoặc DRM');
        return JSON.stringify(['direct',src,info.duration]);
    }
    function asrGmGet(url,signal,progress,{json=false,referer=false,strict=false}={}){
        return new Promise((resolve,reject)=>{
            asrCheck(signal);let handle,settled=false;
            const finish=(err,value)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);err?reject(err):resolve(value);};
            const abort=()=>{finish(Object.assign(Error('ASR đã hủy'),{name:'AbortError'}));handle?.abort?.();};
            signal.addEventListener('abort',abort,{once:true});
            try{handle=GM_xmlhttpRequest({method:'GET',url,anonymous:true,...(strict?{redirect:'error'}:{}),responseType:json?'text':'arraybuffer',timeout:120000,headers:referer?{Referer:'https://www.bilibili.com/'}:{},
                onprogress:e=>{if(!json&&(e.loaded>ASR_MAX_BYTES||e.total>ASR_MAX_BYTES)){finish(Error('Audio vượt giới hạn 64 MiB'));handle?.abort?.();}else if(!json)progress(e.loaded,e.total);},
                onload:r=>{if(r.status!==200){finish(Error('Nguồn audio HTTP '+r.status));return;}try{if(json){finish(null,JSON.parse(r.responseText||r.response));return;}if(!r.response?.byteLength||r.response.byteLength>ASR_MAX_BYTES)throw Error('Audio rỗng hoặc vượt 64 MiB');finish(null,new Blob([r.response],{type:String(r.responseHeaders||'').match(/^content-type:\s*([^\r\n;]+)/im)?.[1]?.trim()||''}));}catch(e){finish(e);}},
                onerror:()=>finish(Error('Không tải được nguồn audio')),ontimeout:()=>finish(Error('Tải audio quá thời gian')),onabort:abort});}catch(e){finish(e);}
        });
    }
    async function asrResolveAudio(info,signal){
        if(!info.bvid||!info.cid){const url=asrDirectUrl(info.video?.currentSrc||info.video?.src||'');if(!url)throw Error('Không có URL media trực tiếp');return {url,bilibili:false};}
        const query=new URLSearchParams({bvid:info.bvid,cid:String(info.cid),fnval:'16',qn:'64'});
        const j=await asrGmGet('https://api.bilibili.com/x/player/playurl?'+query,signal,()=>{},{json:true});
        if(j.code!==0||!Array.isArray(j.data?.dash?.audio))throw Error('Bilibili không trả về DASH audio công khai');
        const items=j.data.dash.audio.filter(a=>a.baseUrl||a.base_url).sort((a,b)=>(Number(a.bandwidth)||0)-(Number(b.bandwidth)||0));
        for(const a of items){for(const raw of [a.baseUrl||a.base_url,...(a.backupUrl||a.backup_url||[])]){
            const url=asrDirectUrl(raw);if(url&&/(^|\.)(bilivideo\.com|bilivideo\.cn|hdslb\.com)$/.test(new URL(url).hostname))return {url,bilibili:true};
        }}
        throw Error('Không tìm thấy CDN audio Bilibili được hỗ trợ');
    }
    async function asrDownloadAudio(source,signal,progress){
        if(source.bilibili)return asrGmGet(source.url,signal,progress,{referer:true});
        const response=await fetch(source.url,{signal,credentials:'same-origin'});
        if(!response.ok)throw Error('Media HTTP '+response.status);
        const total=Number(response.headers.get('content-length'))||0;
        if(total>ASR_MAX_BYTES)throw Error('Media vượt giới hạn 64 MiB');
        if(!response.body)throw Error('Trình duyệt không hỗ trợ tải có giới hạn');
        const reader=response.body.getReader(),parts=[];let size=0;
        try{while(true){asrCheck(signal);const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>ASR_MAX_BYTES)throw Error('Media vượt giới hạn 64 MiB');parts.push(value);progress(size,total);}}
        finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
        if(!size)throw Error('Media rỗng');return new Blob(parts);
    }
    async function asrDecodeAudio(blob,signal){
        asrCheck(signal);const ctx=new AudioContext({sampleRate:ASR_SAMPLE_RATE});
        try{const data=await blob.arrayBuffer();asrCheck(signal);const audio=await ctx.decodeAudioData(data);asrCheck(signal);
            if(!Number.isFinite(audio.duration)||audio.duration>ASR_MAX_SECONDS+1)throw Error('Bản thử nghiệm chỉ hỗ trợ tối đa 10 phút');
            const pcm=new Float32Array(audio.length);for(let channel=0;channel<audio.numberOfChannels;channel++){const input=audio.getChannelData(channel);for(let i=0;i<pcm.length;i++)pcm[i]+=input[i]/audio.numberOfChannels;}
            if(audio.sampleRate!==ASR_SAMPLE_RATE)throw Error('Không giải mã được PCM 16 kHz');return pcm;
        }finally{await ctx.close().catch(()=>{});}
    }
    // Manual API test source: no cookies, provider headers, or media capture.
    function asrTestAudioInfo(value){
        const url=serviceUrl(value);if(url.protocol!=='https:')throw Error('URL audio thử cần HTTPS');
        const filename=decodeURIComponent(url.pathname.split('/').pop()||'audio').replace(/[\\/\x00-\x1f\x7f]/g,'_').slice(0,200);
        const ext=filename.split('.').pop().toLowerCase(),mime=({mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',opus:'audio/ogg',webm:'audio/webm',flac:'audio/flac'})[ext]||'';
        return {url:url.href,filename,mime};
    }
    async function asrTestAudio(value,signal,progress){
        const info=asrTestAudioInfo(value),blob=await asrGmGet(info.url,signal,progress,{strict:true});asrCheck(signal);
        const mime=blob.type.startsWith('audio/')?blob.type:(!blob.type||blob.type==='application/octet-stream')?info.mime:'';
        if(!mime)throw Error('URL không trả audio được hỗ trợ');
        return {blob:blob.type===mime?blob:new Blob([blob],{type:mime}),filename:info.filename};
    }
