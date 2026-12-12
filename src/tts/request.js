    async function requestServiceAudio(p,text,signal){return serviceWithSlot(p,text,signal,async(key,charge)=>{
        const request=serviceBuildRequest(p,'tts',text,key);request.traceId=charge?.traceId;
        const r=await serviceHttp(p,request,signal,true);let mode=request.responseType,parsed;
        if(mode==='auto'){
            const mime=serviceContentType(r),bytes=serviceArrayBuffer(r.response),prefix=bytes?new TextDecoder().decode(bytes.slice(0,40)).trim():'';
            if(p.type==='gemini'||/json/i.test(mime)||/^[{\[]\s*"/.test(prefix)){
                parsed=serviceParseJson(r,p,serviceAudioLimit*1.5);const j=parsed.json,value=request.responsePath?servicePath(j,request.responsePath):j.url||j.audio?.url||j.data?.url||j.audio||j.data||(typeof j==='string'?j:undefined);
                mode=typeof value==='string'&&/^https?:\/\//.test(value)?'url':'base64';
            }else mode=p.format==='pcm'?'pcm':'binary';
        }
        if(mode==='base64'||mode==='url'){
            const {json}=parsed||serviceParseJson(r,p,serviceAudioLimit*1.5);let value,mime='';
            if(request.responsePath){value=servicePath(json,request.responsePath);const parentPath=request.responsePath.replace(/(?:\.[^.]+|\[\d+\])$/,'');const parent=parentPath!==request.responsePath?servicePath(json,parentPath):json;mime=parent?.mimeType||parent?.mime_type||parent?.mime||'';}
            else if(p.type==='gemini'){const audio=json.candidates?.[0]?.content?.parts?.map(x=>x.inlineData||x.inline_data).find(x=>x?.data)||serviceInteractionParts(json).filter(x=>x.type==='audio').at(-1)||json.output_audio;value=audio?.data;mime=audio?.mimeType||audio?.mime_type||'';}
            else value=mode==='url'?(json.url||json.audio?.url||json.data?.url||json.audio||json.data||(typeof json==='string'?json:undefined)):(json.audio?.data||json.data?.audio||json.audio||json.data||(typeof json==='string'?json:undefined));
            if(mode==='url'){
                if(typeof value!=='string'||!value)throw Error('Response path không chứa URL audio');const url=serviceUrl(value).href;
                // A returned CDN URL receives no provider credentials, even on a different origin.
                const audio=await serviceHttp(p,{url:serviceProxyUrl(p,url),method:'GET',headers:{},data:undefined,credentialError:false,traceId:charge?.traceId,kind:'tts'},signal,true),bytes=serviceArrayBuffer(audio.response);
                return serviceAudioBlob(bytes&&new Uint8Array(bytes),p,serviceContentType(audio)||p.audioMime||'');
            }
            const decoded=serviceBase64(value);mime=decoded.mime||mime||p.audioMime||'';
            return serviceAudioBlob(decoded.bytes,p,mime,p.format==='pcm'||!mime&&p.type==='gemini');
        }
        const bytes=serviceArrayBuffer(r.response),mime=serviceContentType(r)||p.audioMime||'';
        if(/json/.test(mime)){const {json}=serviceParseJson(r,p);throw Error(serviceRedact(json.message||'API trả JSON; chọn parser Base64 hoặc URL audio',p));}
        return serviceAudioBlob(bytes&&new Uint8Array(bytes),p,mime,mode==='pcm'||p.format==='pcm');
    },{kind:'tts',name:'Tạo audio '+(p.model||p.name||'')});}
