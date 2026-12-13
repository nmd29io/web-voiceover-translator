    // Preprocess only: never capture playback, microphone or a DRM stream.
    const ASR_MAX_BYTES=64*1024*1024,ASR_MAX_SECONDS=600,ASR_SAMPLE_RATE=16000;
    function asrCheck(signal){if(signal?.aborted){const e=Error('ASR đã hủy');e.name='AbortError';throw e;}}
    function asrDirectUrl(value){try{const u=new URL(value,location.href);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!/\.(m3u8|mpd)(?:$|\?)/i.test(u.pathname)?u.href:null;}catch{return null;}}
    function asrSourceKey(info){
        if(info.bvid&&info.cid)return JSON.stringify(['bilibili',info.bvid,String(info.cid)]);
        const src=asrDirectUrl(info.video?.currentSrc||info.video?.src||'');if(!src)throw Error('ASR chưa hỗ trợ blob, HLS/DASH tổng quát hoặc DRM');
        return JSON.stringify(['direct',src,info.duration]);
    }
    function asrGmGet(url,signal,progress,{json=false,referer=false,strict=false,range=null,returnMeta=false,parentId,exactRange=false}={}){
        return new Promise((resolve,reject)=>{
            asrCheck(signal);let handle,settled=false;
            const traceId=typeof traceBegin==='function'?traceBegin({kind:'media',scope:'request',parentId,name:json?'Lấy metadata audio':range?'Tải audio · Range':'Tải audio',method:'GET',phase:'request'}):null;
            const finish=(err,value)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);if(typeof traceEnd==='function')traceEnd(traceId,err?err.name==='AbortError'?'abort':'error':'success',{error:err?.message,status:err?.status||value?.status,bytes:value?.blob?.size||value?.size});err?reject(err):resolve(value);};
            const abort=()=>{finish(Object.assign(Error('ASR đã hủy'),{name:'AbortError'}));handle?.abort?.();};
            signal.addEventListener('abort',abort,{once:true});
            try{handle=GM_xmlhttpRequest({method:'GET',url,anonymous:true,...(strict?{redirect:'error'}:{}),responseType:json?'text':'arraybuffer',timeout:120000,headers:{...(referer?{Referer:'https://www.bilibili.com/'}:{}),...(range?{Range:'bytes='+range[0]+'-'+range[1],Accept:'*/*'}:{})},
                onprogress:e=>{if(exactRange&&range&&e.loaded>range[1]-range[0]+1){finish(Error('CDN bỏ qua Range DASH'));handle?.abort?.();return;}if(!json&&(e.loaded>ASR_MAX_BYTES||e.total>ASR_MAX_BYTES)){finish(Error('Audio vượt giới hạn 64 MiB'));handle?.abort?.();}else if(!json)progress(e.loaded,e.total);},
                onload:r=>{if(r.status!==200&&!(range&&r.status===206)){finish(Object.assign(Error('Nguồn audio HTTP '+r.status),{status:r.status}));return;}try{if(json){finish(null,JSON.parse(r.responseText||r.response));return;}if(!r.response?.byteLength||r.response.byteLength>ASR_MAX_BYTES)throw Error('Audio rỗng hoặc vượt 64 MiB');const blob=new Blob([r.response],{type:String(r.responseHeaders||'').match(/^content-type:\s*([^\r\n;]+)/im)?.[1]?.trim()||''});finish(null,returnMeta?{blob,status:r.status,headers:String(r.responseHeaders||'')}:blob);}catch(e){finish(e);}},
                onerror:()=>finish(Error('Không tải được nguồn audio')),ontimeout:()=>finish(Error('Tải audio quá thời gian')),onabort:abort});}catch(e){finish(e);}
        });
    }
    async function asrResolveAudio(info,signal,parentId){
        if(!info.bvid||!info.cid){const url=asrDirectUrl(info.video?.currentSrc||info.video?.src||'');if(!url)throw Error('Không có URL media trực tiếp');return {url,bilibili:false};}
        const query=new URLSearchParams({bvid:info.bvid,cid:String(info.cid),fnval:'16',qn:'64'});
        const j=await asrGmGet('https://api.bilibili.com/x/player/playurl?'+query,signal,()=>{},{json:true,parentId});
        if(j.code!==0||!Array.isArray(j.data?.dash?.audio))throw Error('Bilibili không trả về DASH audio công khai');
        const items=j.data.dash.audio.filter(a=>a.baseUrl||a.base_url).sort((a,b)=>(Number(a.bandwidth)||0)-(Number(b.bandwidth)||0));
        for(const a of items){const urls=[];for(const raw of [a.baseUrl||a.base_url,...(a.backupUrl||a.backup_url||[])]){
            const url=asrDirectUrl(raw);if(url&&/(^|\.)(bilivideo\.com|bilivideo\.cn|hdslb\.com)$/.test(new URL(url).hostname)&&!urls.includes(url))urls.push(url);
        }if(urls.length){
            const base=a.SegmentBase||a.segment_base||a.segmentBase;
            const range=String(base?.indexRange||base?.index_range||'').match(/^([0-9]+)-([0-9]+)$/);
            const indexEnd=range&&+range[1]<=+range[2]&&+range[2]<1048576?+range[2]+1:null;
            return {url:urls[0],urls,bilibili:true,indexEnd};
        }}
        throw Error('Không tìm thấy CDN audio Bilibili được hỗ trợ');
    }
    // Read normal DASH byte ranges; validate contiguous coverage before decoding.
    async function asrDownloadRanges(url,signal,progress,report=()=>{},get=asrGmGet,parentId){
        const parts=[],step=4*1024*1024;let offset=0,total=0,mime='';
        while(!total||offset<total){
            asrCheck(signal);const end=Math.min(offset+step-1,(total||ASR_MAX_BYTES)-1);
            const r=await get(url,signal,(n)=>progress(offset+n,total),{referer:true,range:[offset,end],returnMeta:true,parentId});asrCheck(signal);
            if(r.status===200){if(offset)throw Error('CDN trả HTTP 200 giữa luồng Range');if(r.blob.size>ASR_MAX_BYTES)throw Error('Audio vượt giới hạn 64 MiB');if(!r.blob.size)throw Error('Audio rỗng');report('CDN HTTP 200 · file đầy đủ');return r.blob;}
            const m=r.headers.match(/^content-range:\s*bytes\s+(\d+)-(\d+)\/(\d+)\s*$/im);
            if(!m)throw Error('CDN HTTP 206 thiếu Content-Range hợp lệ');
            const start=Number(m[1]),last=Number(m[2]),length=Number(m[3]);
            if(!Number.isSafeInteger(length)||length>ASR_MAX_BYTES)throw Error('Audio vượt giới hạn 64 MiB');
            if(start!==offset||last<start||last>end||last>=length||r.blob.size!==last-start+1||total&&total!==length)throw Error('CDN trả Range không liên tục hoặc sai kích thước');
            if(!total){total=length;mime=r.blob.type;report('CDN HTTP 206 · '+(total/1048576).toFixed(1)+' MiB');}
            parts.push(r.blob);offset=last+1;progress(offset,total);
        }
        return new Blob(parts,{type:mime});
    }
    async function asrDownloadAudio(source,signal,progress,report=()=>{},parentId){
        if(source.bilibili){
            const urls=source.urls||[source.url];let lastError;
            for(let i=0;i<urls.length;i++){asrCheck(signal);report('Tải DASH audio · CDN '+(i+1)+'/'+urls.length+' · Range 4 MiB');
                try{return await asrDownloadRanges(urls[i],signal,progress,report,asrGmGet,parentId);}
                catch(e){asrCheck(signal);lastError=e;report('CDN '+(i+1)+' lỗi: '+String(e.message||e));}}
            throw lastError||Error('Không tải được DASH audio');
        }
        const traceId=typeof traceBegin==='function'?traceBegin({kind:'media',scope:'request',parentId,name:'Tải audio trực tiếp',method:'GET',phase:'request'}):null;
        try{
        const response=await fetch(source.url,{signal,credentials:'same-origin'});
        if(!response.ok)throw Error('Media HTTP '+response.status);
        const total=Number(response.headers.get('content-length'))||0;
        if(total>ASR_MAX_BYTES)throw Error('Media vượt giới hạn 64 MiB');
        if(!response.body)throw Error('Trình duyệt không hỗ trợ tải có giới hạn');
        const reader=response.body.getReader(),parts=[];let size=0;
        try{while(true){asrCheck(signal);const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>ASR_MAX_BYTES)throw Error('Media vượt giới hạn 64 MiB');parts.push(value);progress(size,total);}}
        finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
        if(!size)throw Error('Media rỗng');if(typeof traceEnd==='function')traceEnd(traceId,'success',{status:response.status,bytes:size});return new Blob(parts);
        }catch(error){if(typeof traceEnd==='function')traceEnd(traceId,error.name==='AbortError'?'abort':'error',{error:error.message});throw error;}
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
