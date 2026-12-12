    // Shared API transport. Credentials stay in userscript storage and are never logged.
    const serviceAudioLimit=32*1024*1024,serviceTextLimit=2*1024*1024;
    const serviceQueues=new Map(),serviceKeyCursor=new Map();
    function serviceKeys(p){return [...new Set((Array.isArray(p.apiKeys)?p.apiKeys:[p.apiKey]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))];}
    const serviceSensitiveKey=key=>/^(?:key|api[-_]?keys?|authorization|proxy-authorization|cookie|set-cookie|password|secret|token|signature|sig)$|(?:^|[-_])(?:api[-_]?key|token|secret|password|credential)$/i.test(key);
    function serviceRedact(value,p={}){
        const secrets=serviceKeys(p);
        let configured={};try{configured=typeof p.headers==='string'?JSON.parse(p.headers||'{}'):p.headers||{};}catch{}
        for(const [k,v] of Object.entries(configured))if(/authorization|api.?key|token|secret|cookie/i.test(k)&&typeof v==='string'&&!v.includes('{{'))secrets.push(v);
        const collect=(v,key='')=>{if(serviceSensitiveKey(key)&&typeof v==='string'&&v&&!v.includes('{{'))secrets.push(v);else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))collect(x,k);};
        try{collect(typeof p.template==='string'?JSON.parse(p.template||'{}'):p.template);}catch{}
        for(const spec of Object.values(p.requests||{})){try{collect(JSON.parse(spec.template||'{}'));}catch{}try{for(const [key,value] of new URL(spec.path,'https://placeholder.invalid').searchParams)if(serviceSensitiveKey(key)&&value&&!value.includes('{{'))secrets.push(value);}catch{}}
        for(const endpoint of [p.endpoint,p.proxy])try{for(const [key,value] of new URL(endpoint).searchParams)if(serviceSensitiveKey(key)&&value&&!value.includes('{{'))secrets.push(value);}catch{}
        const clean=s=>{let v=String(s);for(const secret of secrets)for(const needle of [secret,encodeURIComponent(secret)])if(needle)v=v.split(needle).join('[redacted]');return v.replace(/([?&](?:key|api_key|apikey|access_token|token|signature|sig)=)[^&#\s]*/gi,'$1[redacted]').replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+/gi,'$1[redacted]');};
        const walk=(v,key='')=>{if(serviceSensitiveKey(key))return '[redacted]';if(typeof v==='string')return clean(v);if(Array.isArray(v))return v.map(x=>walk(x));if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x,k)]));return v;};
        return walk(value);
    }
    function serviceUrl(value){const u=new URL(String(value).trim());if(u.username||u.password||u.hash)throw Error('URL không được chứa tài khoản hoặc fragment');if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error('Dùng HTTPS hoặc HTTP localhost');return u;}
    function serviceTemplate(value,vars){
        if(typeof value==='string'){const token=value.match(/^\{\{([A-Za-z]+)\}\}$/);if(token&&Object.hasOwn(vars,token[1]))return vars[token[1]];return value.replace(/\{\{([A-Za-z]+)\}\}/g,(all,key)=>Object.hasOwn(vars,key)?String(vars[key]):all);}
        if(Array.isArray(value))return value.map(x=>serviceTemplate(x,vars));
        if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,serviceTemplate(v,vars)]));return value;
    }
    function serviceJson(value,label){if(typeof value==='string'){try{return JSON.parse(value);}catch{throw Error(label+' không phải JSON hợp lệ');}}return value;}
    function serviceEndpoint(p,kind,vars={}){
        const raw=String(p.endpoint||'').trim();if(!raw)throw Error('Chưa nhập API endpoint');
        const interpolated=raw.replace(/\{\{([A-Za-z]+)\}\}/g,(all,k)=>Object.hasOwn(vars,k)?encodeURIComponent(String(vars[k]??'')):all);
        const u=serviceUrl(interpolated),type=p.type||'openai';
        let path=u.pathname.replace(/\/+$/,'');
        if(type==='openai'){
            const suffix=kind==='tts'?'/audio/speech':'/chat/completions';
            if(!path)path='/v1'+suffix;else if(/\/v\d+(?:beta\d*)?$/.test(path))path+=suffix;
        }else if(type==='gemini'&&!/:generateContent$|\/interactions$/.test(path)){
            const model=String(p.model||'').replace(/^models\//,'');if(!model)throw Error('Chưa nhập Gemini model');
            if(!path)path='/v1beta/models/'+encodeURIComponent(model)+':generateContent';
            else if(/\/v\d+(?:beta\d*)?$/.test(path))path+='/models/'+encodeURIComponent(model)+':generateContent';
            else if(path.endsWith('/models'))path+='/'+encodeURIComponent(model)+':generateContent';
            else if(/\/models\/[^/]+$/.test(path))path+=':generateContent';
        }
        u.pathname=path||'/';return u.href;
    }
    function serviceProxyUrl(p,url){if(!p.proxy)return url;if(!String(p.proxy).includes('{{url}}'))throw Error('Proxy cần chứa {{url}} để nhận URL đích');return serviceUrl(String(p.proxy).replace(/\{\{url\}\}/g,encodeURIComponent(url))).href;}
    function serviceLanguage(kind,p){if(p.language)return p.language;try{return kind==='tts'?voiceLanguage():targetLanguage();}catch{return 'vi';}}
    function isGemini38Tts(p){return p?.type==='gemini'&&/^gemini-3\.8-flash(?:-lite)?-tts$/.test(String(p.model||'').replace(/^models\//,''));}
    function serviceBuildRequest(p,kind,text,key='',context={}){
        const android=p.type==='android',aux=['voices','models','status'].includes(kind),extra=!['translation','tts'].includes(kind),spec=p.requests?.[kind];
        if(android){
            if(!['tts','voices'].includes(kind)||! /^[a-f0-9]{64}$/.test(key))throw Error('Android TTS Bridge cần token hợp lệ');
            p={...p,endpoint:'http://127.0.0.1:8765/'+(kind==='voices'?'voices':'tts'),method:kind==='voices'?'GET':'POST',headers:'',proxy:'',template:'',responseType:kind==='voices'?'json':'binary',responsePath:kind==='voices'?'voices':''};
        }else if(extra&&!['openai','gemini','http'].includes(p.type||'openai'))throw Error('Preset không hỗ trợ request này');
        if(extra&&!android&&!spec&&kind!=='image')throw Error('Chưa cấu hình request '+kind);
        if(spec&&!android){
            const base=serviceUrl(p.endpoint);
            if(spec.path){
                if(!/^\/(?!\/)/.test(spec.path)||/[\\#\r\n]/.test(spec.path))throw Error('Request path không hợp lệ');
                const endpoint=new URL(spec.path,base);if(endpoint.origin!==base.origin)throw Error('Request phải cùng máy chủ');
                // Preserve templates until after safe variable interpolation.
                p={...p,endpoint:base.origin+spec.path};
            }
            p={...p,method:spec.method||p.method,template:spec.template||(extra?'':p.template),responseType:spec.responseType||(extra?'auto':p.responseType),responsePath:spec.responsePath||(extra?'':p.responsePath)};
        }else if(extra&&!android)p={...p,template:'',responseType:'auto',responsePath:''};
        if(['asr','ocr'].includes(kind))throw Error('Runtime '+kind.toUpperCase()+' chưa được triển khai');
        if(p.keyRequired&&!key)throw Error('Dịch vụ yêu cầu API key');
        const type=p.type||'openai',vars={apiKey:key,model:p.model||'',text:String(text),voice:p.voice||'',language:serviceLanguage(kind,p),speed:Number(p.speed)||1,format:!p.format||p.format==='auto'?(p.type==='openai'||!p.type?'mp3':''):p.format};
        const gemini38=kind==='tts'&&isGemini38Tts(p);
        if(gemini38&&!vars.voice)vars.voice='Kore';
        Object.assign(vars,{videoUrl:String(context.videoUrl||''),videoId:String(context.videoId||''),cid:String(context.cid||''),sourceLanguage:String(context.sourceLanguage||''),targetLanguage:String(context.targetLanguage||vars.language),imageUrl:String(context.imageUrl||''),jobId:String(context.jobId||'')});
        vars.prompt=String(serviceTemplate(kind==='tts'?p.prompts?.tts||'':context.prompt||'',vars));
        const endpoint=serviceEndpoint(extra&&!android&&kind!=='image'||spec?.path&&!android?{...p,type:'http'}:p,kind,vars),interactions=/\/interactions(?:\?|$)/.test(endpoint);
        let body,headers={'Content-Type':'application/json'};
        if(key)headers[type==='gemini'?'x-goog-api-key':'Authorization']=type==='gemini'?key:'Bearer '+key;
        if(android){body=kind==='voices'?{}:{text:String(text),voice:p.voice||'',language:vars.language};}
        else if(kind==='subtitle'){body={url:vars.videoUrl,...(vars.videoId?{videoId:vars.videoId}:{}),...(vars.cid?{cid:vars.cid}:{})};}
        else if(aux){body=kind==='status'?{jobId:vars.jobId}:{};}
        else if(kind==='image'){
            if(!vars.imageUrl)throw Error('Thiếu URL hoặc data URL ảnh');
            if(type==='openai')body={model:p.model,messages:[{role:'user',content:[{type:'text',text:String(text)},{type:'image_url',image_url:{url:vars.imageUrl}}]}],stream:false};
            else if(!p.template)throw Error('Dịch ảnh với preset này cần JSON Body riêng');
        }else if(type==='stv'){
            headers['Content-Type']='application/x-www-form-urlencoded';body=new URLSearchParams({ajax:'trans',content:String(text)}).toString();
        }else if(type==='gemini'){
            if(interactions){
                body={model:p.model,input:[{type:'user_input',content:[{type:'text',text:String(text),...(kind==='tts'&&vars.prompt?{annotations:[{type:'speech_metadata',style:vars.prompt}]}:{})}]}]};
                if(kind==='tts'){body.response_format={type:'audio'};body.generation_config={speech_config:[{voice:vars.voice}]};if(gemini38)body.stream=false;}
            }else{
                const part={text:String(text)};if(kind==='tts'&&vars.prompt)part.speechMetadata={style:vars.prompt};
                body={contents:[{role:'user',parts:[part]}]};
                if(kind==='tts')body.generationConfig={responseModalities:['AUDIO'],speechConfig:{voiceConfig:gemini38||/^voice(?:key)?_/.test(p.voice||'')?{voice:vars.voice}:{prebuiltVoiceConfig:{voiceName:p.voice}}}};
                else if(p.reasoning)body.generationConfig={thinkingConfig:/^-?\d+$/.test(String(p.reasoning))?{thinkingBudget:Number(p.reasoning)}:{thinkingLevel:String(p.reasoning).toUpperCase()}};
            }
        }else if(type==='openai'){
            body=kind==='tts'?{model:p.model,input:String(text),voice:p.voice,response_format:vars.format,speed:vars.speed}:{model:p.model,messages:[{role:'user',content:String(text)}],stream:false};
            if(kind==='tts'&&vars.prompt)body.instructions=vars.prompt;
            if(kind!=='tts'&&p.reasoning)body.reasoning_effort=p.reasoning;
        }else body=kind==='tts'?{model:p.model,text:String(text),voice:p.voice,language:vars.language}:{model:p.model,text:String(text),language:vars.language};
        if(type==='gemini'&&kind==='tts'&&vars.format){
            const formats={mp3:['AUDIO_MP3','audio/mpeg'],opus:['AUDIO_OGG_OPUS','audio/ogg'],wav:['AUDIO_WAV','audio/wav'],pcm:['AUDIO_L16','audio/l16']},format=formats[vars.format];
            if(gemini38&&!['wav','pcm'].includes(vars.format)&&!p.template)throw Error('Gemini 3.8 TTS: chọn Tự động, WAV hoặc PCM');
            if(!format&&!p.template)throw Error('Gemini không có preset cho định dạng này; chọn Tự động hoặc dùng JSON Body');
            if(format){if(interactions)body.response_format={type:'audio',mime_type:format[1],sample_rate:Number(p.sampleRate)||24000};else body.generationConfig.responseFormat={audio:{mimeType:format[0],sampleRate:Number(p.sampleRate)||24000}};}
        }
        if(p.template&&String(p.template).trim())body=serviceTemplate(serviceJson(p.template,'JSON Body'),vars);
        const custom=serviceJson(p.headers||'{}','Headers');if(!custom||Array.isArray(custom)||typeof custom!=='object')throw Error('Headers phải là JSON object');
        for(const [k,v] of Object.entries(custom)){
            const previous=Object.keys(headers).find(x=>x.toLowerCase()===k.toLowerCase());if(previous)delete headers[previous];
            if(v!==null&&v!=='')headers[k]=String(serviceTemplate(v,vars));
        }
        const method=String(p.method||'POST').toUpperCase();if(!['GET','POST','PUT','PATCH','DELETE'].includes(method))throw Error('HTTP method không được hỗ trợ');
        const data=method==='GET'?undefined:typeof body==='string'?body:JSON.stringify(body);
        return {url:serviceProxyUrl(p,endpoint),endpoint,method,headers,data,body,kind,responseType:p.responseType||'auto',responsePath:p.responsePath||''};
    }
    function serviceRequestPreview(p,kind,text,context={}){const request=serviceBuildRequest({...p,keyRequired:false},kind,text,serviceKeys(p)[0]||'',context);return serviceRedact({url:request.url,method:request.method,headers:request.headers,body:request.body,responseType:request.responseType,responsePath:request.responsePath},p);}
    function serviceAbortError(){const e=Error('Aborted');e.name='AbortError';return e;}
    // Health belongs to a model/configuration and its credentials, not to a cue.
    // Transient outages share a model circuit so rotating keys cannot multiply retries.
    const serviceHealth=new Map();let serviceHealthVersion=0;
    function serviceHealthScope(p){return JSON.stringify([p.serviceId||'',p.id||'',p.revision||'',p.type||'',p.endpoint||'',p.model||'',p.method||'',p.headers||'',p.template||'',p.proxy||'',p.requests||{},serviceKeys(p)]);}
    function serviceHealthEntry(p,key=null){
        const scope=serviceHealthScope(p),id=scope+'|'+(key===null?'model':JSON.stringify(key));let entry=serviceHealth.get(id);
        if(!entry){entry={id,providerId:p.id,scope,failures:0,attempt:0,until:0,blocked:false,probe:false,version:0,lastUsed:Date.now()};serviceHealth.set(id,entry);
            // Keep current configuration and live probes; discard old configurations at a bounded size.
            if(serviceHealth.size>512)for(const [oldId,old] of serviceHealth){if(serviceHealth.size<=384)break;if(old.scope!==scope&&!old.probe)serviceHealth.delete(oldId);}
        }entry.lastUsed=Date.now();return entry;
    }
    function serviceHealthView(entry,now=Date.now()){
        if(entry.blocked)return {available:false,state:'blocked',retryAt:Infinity,blocked:true,probing:false};
        if(entry.probe)return {available:false,state:'probe',retryAt:now+1000,blocked:false,probing:true};
        if(entry.until>now)return {available:false,state:'cooldown',retryAt:entry.until,blocked:false,probing:false};
        return {available:true,state:entry.until?'probe':'ready',retryAt:now,blocked:false,probing:false};
    }
    function serviceHealthStatus(p){
        if(!p)return {available:false,state:'missing',retryAt:Infinity,retryAfterMs:Infinity,blocked:true,probing:false,label:'Chưa chọn dịch vụ'};
        const now=Date.now(),model=serviceHealthView(serviceHealthEntry(p),now),keys=serviceKeys(p),views=(keys.length?keys:['']).map(key=>serviceHealthView(serviceHealthEntry(p,key),now));
        let state=model;if(model.available){state=views.find(x=>x.available)||views.find(x=>x.probing)||views.reduce((a,b)=>a.retryAt<=b.retryAt?a:b);if(state.available&&model.state==='probe')state={...state,state:'probe'};}
        const retryAfterMs=Number.isFinite(state.retryAt)?Math.max(0,state.retryAt-now):Infinity;
        const label=state.blocked?'Tạm dừng: kiểm tra API key/quyền truy cập':state.probing?'Đang thử kết nối lại':!state.available?'Nghỉ '+Math.ceil(retryAfterMs/1000)+' giây':state.state==='probe'?'Sẵn sàng thử lại':'Sẵn sàng';
        return {...state,retryAfterMs,label};
    }
    function serviceProviderStatus(p){return p?(p.name||p.modelName||p.model||p.id)+' · '+serviceHealthStatus(p).label:'Chưa chọn dịch vụ';}
    function serviceHealthEpoch(){return serviceHealthVersion;}
    function resetServiceHealth(providerOrId){
        const id=typeof providerOrId==='string'?providerOrId:providerOrId?.id;
        for(const [key,entry] of serviceHealth)if(!id||entry.providerId===id){entry.version++;entry.probe=false;serviceHealth.delete(key);}serviceHealthVersion++;
    }
    function serviceUnavailableError(p){const health=serviceHealthStatus(p),error=Error(serviceProviderStatus(p));error.name='ServiceUnavailableError';error.code='SERVICE_COOLDOWN';error.retryAt=health.retryAt;error.retryAfterMs=health.retryAfterMs;error.blocked=health.blocked;return error;}
    function serviceHealthTake(p){
        if(!serviceHealthStatus(p).available)throw serviceUnavailableError(p);
        const model=serviceHealthEntry(p),keys=serviceKeys(p),candidates=keys.length?keys:[''],cursorId=p.serviceId||p.id||serviceHealthScope(p),cursor=serviceKeyCursor.get(cursorId)||0;
        let key,credential;
        for(let i=0;i<candidates.length;i++){const index=(cursor+i)%candidates.length,entry=serviceHealthEntry(p,candidates[index]);if(serviceHealthView(entry).available){key=candidates[index];credential=entry;serviceKeyCursor.set(cursorId,index+1);break;}}
        if(!credential)throw serviceUnavailableError(p);
        const token={model,credential,modelVersion:model.version,credentialVersion:credential.version,key};
        if(model.until)model.probe=true;if(credential.until)credential.probe=true;return token;
    }
    function serviceHealthOpen(entry,delay,blocked=false){entry.failures=0;entry.attempt++;entry.until=blocked?Infinity:Date.now()+Math.max(1000,delay);entry.blocked=blocked;entry.probe=false;entry.version++;}
    function serviceHealthFinish(token,error){
        if(!token)return;const current=(entry,version)=>serviceHealth.get(entry.id)===entry&&entry.version===version;
        const modelCurrent=current(token.model,token.modelVersion),keyCurrent=current(token.credential,token.credentialVersion);
        if(error?.name==='AbortError'){if(modelCurrent)token.model.probe=false;if(keyCurrent)token.credential.probe=false;return;}
        if(!error){for(const [entry,valid] of [[token.model,modelCurrent],[token.credential,keyCurrent]])if(valid){if(entry.until||entry.probe||entry.blocked)entry.version++;entry.failures=entry.attempt=entry.until=0;entry.blocked=entry.probe=false;}return;}
        const status=Number(error.status)||0;
        if(error.credentialError!==false&&(status===401||status===403||status===429)){
            if(keyCurrent)serviceHealthOpen(token.credential,status===429?(Number.isFinite(error.retryAfterMs)?error.retryAfterMs:60000):Infinity,status!==429);
            if(modelCurrent)token.model.probe=false;return;
        }
        if(keyCurrent)token.credential.probe=false;
        if(!modelCurrent)return;
        const entry=token.model;entry.failures++;
        if(entry.probe||entry.failures>=2||status===503&&Number.isFinite(error.retryAfterMs))serviceHealthOpen(entry,Math.max(Math.min(300000,30000*2**entry.attempt),Number.isFinite(error.retryAfterMs)?error.retryAfterMs:0));
    }
    function serviceWithSlot(p,text,signal,run){
        if(signal?.aborted)return Promise.reject(serviceAbortError());
        if(!serviceHealthStatus(p).available)return Promise.reject(serviceUnavailableError(p));
        const id=(p.serviceId||'')+'|'+(p.modelId||p.id),limits=p.limits||{},rpm=Math.max(0,Number(limits.rpm)||0),tpm=Math.max(0,Number(limits.tpm)||0),concurrency=Math.max(1,Number(limits.concurrency)||4),tokens=Math.max(1,Math.ceil(String(text).length/4));
        if(tpm&&tokens>tpm)return Promise.reject(Error('Nội dung vượt TPM đã đặt (ước lượng token); tăng giới hạn hoặc giảm batch'));
        let queue=serviceQueues.get(id);if(!queue){queue={active:0,jobs:[],history:[],timer:null};serviceQueues.set(id,queue);}
        return new Promise((resolve,reject)=>{
            const job={provider:p,started:false,signal,run,resolve,reject,rpm,tpm,concurrency,tokens,abort:null};
            job.abort=()=>{if(job.started)return;const index=queue.jobs.indexOf(job);if(index>=0)queue.jobs.splice(index,1);signal?.removeEventListener('abort',job.abort);reject(serviceAbortError());serviceDrain(queue);};
            signal?.addEventListener('abort',job.abort,{once:true});queue.jobs.push(job);serviceDrain(queue);
        });
    }
    function serviceDrain(queue){
        clearTimeout(queue.timer);queue.timer=null;
        const now=Date.now();queue.history=queue.history.filter(x=>now-x.time<60000);
        while(queue.jobs.length){
            const job=queue.jobs[0];if(job.signal?.aborted){queue.jobs.shift();job.signal.removeEventListener('abort',job.abort);job.reject(serviceAbortError());continue;}
            if(!serviceHealthStatus(job.provider).available){queue.jobs.shift();job.signal?.removeEventListener('abort',job.abort);job.reject(serviceUnavailableError(job.provider));continue;}
            if(queue.active>=job.concurrency)return;
            if(job.rpm&&queue.history.length>=job.rpm||job.tpm&&queue.history.reduce((n,x)=>n+x.tokens,0)+job.tokens>job.tpm){
                queue.timer=setTimeout(()=>serviceDrain(queue),Math.max(1,Math.min(60000,60001-(now-(queue.history[0]?.time||now)))));return;
            }
            queue.jobs.shift();job.started=true;queue.active++;job.signal?.removeEventListener('abort',job.abort);
            const charge={time:Date.now(),tokens:job.tokens};let token;
            try{token=serviceHealthTake(job.provider);}catch(error){queue.active--;job.reject(error);continue;}queue.history.push(charge);
            Promise.resolve().then(()=>{if(job.signal?.aborted)throw serviceAbortError();return job.run(token.key,charge);}).then(value=>{serviceHealthFinish(token);job.resolve(value);},error=>{serviceHealthFinish(token,error);job.reject(error);}).finally(()=>{queue.active--;serviceDrain(queue);});
        }
    }
    function serviceArrayBuffer(value){if(Object.prototype.toString.call(value)==='[object ArrayBuffer]')return value;if(ArrayBuffer.isView(value))return value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);return null;}
    function serviceResponseText(r,limit=serviceTextLimit){let text;try{text=r.responseText;}catch{}if(typeof text==='string'&&text)return text;const bytes=serviceArrayBuffer(r.response);if(bytes)return new TextDecoder().decode(bytes.slice(0,limit));return typeof r.response==='string'?r.response:'';}
    function serviceContentType(r){return String(r.responseHeaders||'').match(/^content-type:\s*([^\r\n]+)/im)?.[1]?.trim()||'';}
    function serviceFailure(r,p){const raw=serviceResponseText(r);let message=raw;try{const j=JSON.parse(raw);message=j.error?.message||j.error_description||j.message||raw;}catch{}return serviceRedact('HTTP '+r.status+(message?' · '+String(message).replace(/<[^>]+>/g,' ').replace(/\s+/g,' '):''),p).slice(0,700);}
    function serviceHttp(p,request,signal,binary=false){return new Promise((resolve,reject)=>{
        let req,done=false,timer;const timeout=Math.max(1000,Math.min(300000,Number(p.limits?.timeoutMs)||60000));
        const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(value);};
        const abort=()=>{finish(serviceAbortError());req?.abort?.();};if(signal?.aborted)return abort();signal?.addEventListener('abort',abort,{once:true});
        const expire=()=>{finish(Error('Timeout sau '+Math.round(timeout/1000)+' giây'));req?.abort?.();};timer=setTimeout(expire,timeout+1000);
        try{req=GM_xmlhttpRequest({method:request.method,url:request.url,headers:request.headers,data:request.data,anonymous:true,redirect:'error',responseType:binary?'arraybuffer':'text',timeout,
            onload:r=>{if(done)return;if(r.status<200||r.status>=300){const error=Error(serviceFailure(r,p));error.status=Number(r.status);error.credentialError=request.credentialError!==false;const retry=String(r.responseHeaders||'').match(/^retry-after:\s*([^\r\n]+)/im)?.[1]?.trim();if(retry){const seconds=Number(retry),date=Date.parse(retry);if(/^\d+$/.test(retry)&&Number.isFinite(seconds))error.retryAfterMs=seconds*1000;else if(/[A-Za-z]{3}/.test(retry)&&Number.isFinite(date))error.retryAfterMs=Math.max(0,date-Date.now());}return finish(error);}const bytes=serviceArrayBuffer(r.response);if(bytes?.byteLength>(binary?serviceAudioLimit*1.5:serviceTextLimit)||!binary&&serviceResponseText(r).length>serviceTextLimit)return finish(Error('Phản hồi quá lớn'));finish(null,r);},
            onerror:()=>finish(Error('Network error: kiểm tra endpoint, proxy và quyền kết nối của userscript')),ontimeout:expire,onabort:()=>finish(serviceAbortError())});}
        catch(e){finish(Error(serviceRedact(e.message||String(e),p)));}
    });}
    async function androidBridgeVoices(p,signal){
        const key=serviceKeys(p)[0]||'';if(!/^[a-f0-9]{64}$/.test(key))throw Error('Nhập token từ Android TTS Bridge');
        const request=serviceBuildRequest({...p,type:'android'},'voices','',key);
        const r=await serviceHttp({...p,limits:{timeoutMs:8000}},request,signal);
        const {json}=serviceParseJson(r,p);if(!Array.isArray(json.voices))throw Error('Bridge trả danh sách giọng không hợp lệ');
        return json.voices.filter(v=>v&&typeof v.id==='string'&&typeof v.lang==='string').slice(0,2000);
    }
    function servicePath(object,path){
        if(!path)return object;const normalized=String(path).replace(/^\$\.?/,'').replace(/\[(\d+)\]/g,'.$1');
        if(!/^[A-Za-z0-9_$-]+(?:\.[A-Za-z0-9_$-]+)*$/.test(normalized))throw Error('Response path dùng dạng data.audio hoặc candidates[0].content.parts[0].inlineData.data');
        let value=object;for(const part of normalized.split('.')){if(['__proto__','constructor','prototype'].includes(part))throw Error('Response path không hợp lệ');if(value==null||!Object.hasOwn(value,part))return undefined;value=value[part];}return value;
    }
    function serviceParseJson(r,p,limit=serviceTextLimit){const raw=serviceResponseText(r,limit);let json;try{json=JSON.parse(raw);}catch{throw Error('API trả về dữ liệu không phải JSON');}if(json?.error)throw Error(serviceRedact(String(json.error.message||JSON.stringify(json.error)),p).slice(0,700));return {json,raw};}
    // Named HTTP requests share auth, timeouts, throttling and the normal HTTP transport.
    async function requestServiceData(p,kind,context,signal){
        if(!['subtitle','image','voices','models','status'].includes(kind))throw Error('Request không trả dữ liệu kiểu này');
        const route={...p,id:['voices','models','status'].includes(kind)?(p.modelId||p.id)+'::'+kind:p.id,modelId:p.modelId||p.id};
        return serviceWithSlot(route,context.videoUrl||context.imageUrl||context.jobId||'',signal,async key=>{
            const request=serviceBuildRequest(p,kind,context.prompt||'',key,context),r=await serviceHttp(p,request,signal),raw=serviceResponseText(r);
            if(['text','srt','vtt'].includes(request.responseType)||request.responseType==='auto'&&!request.responsePath&&!/^\s*[\[{]/.test(raw)&&!/json/i.test(serviceContentType(r)))return raw;
            const {json}=serviceParseJson(r,p);
            const result=request.responsePath?servicePath(json,request.responsePath):json;
            if(result===undefined)throw Error('Không tìm thấy dữ liệu theo response path');
            if(kind==='image'&&!request.responsePath){const text=json.choices?.[0]?.message?.content??json.text??json.translation;if(typeof text==='string')return text;}
            return result;
        });
    }
    function serviceSubtitleCues(data,timeUnit='s'){
        let list=data;
        if(typeof list==='string'){
            const raw=list.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
            if(/X-TIMESTAMP-MAP|xywh=/i.test(raw))throw Error('Timeline phụ đề không được hỗ trợ');
            const stamp=v=>v.replace(',','.').split(':').reduce((n,x)=>n*60+Number(x),0);
            list=[];
            for(const block of raw.split(/\n[ \t]*\n/)){
                const lines=block.split('\n');if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0]))continue;
                const i=lines.findIndex(l=>/^\s*(?:\d+:)?\d{2}:\d{2}[.,]\d{3}\s*-->/.test(l));if(i<0)continue;
                const m=lines[i].match(/^\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(?:\s|$)/);if(m)list.push({start:stamp(m[1]),end:stamp(m[2]),text:lines.slice(i+1).join('\n')});
            }
            timeUnit='s';
        }else if(list&&typeof list==='object'&&!Array.isArray(list))list=list.cues||list.subtitles||list.body;
        if(!Array.isArray(list)||list.length>100000)throw Error('Phụ đề API cần mảng cue hợp lệ');
        const divisor=timeUnit==='ms'?1000:1;
        const cues=list.map((c,id)=>{
            const a=c?.start??c?.from,b=c?.end??c?.to,t=c?.text??c?.content;
            return {id,start:a==null||a===''?NaN:Number(a)/divisor,end:b==null||b===''?NaN:Number(b)/divisor,text:typeof t==='string'?t.replace(/<[^>]*>/g,'').trim():''};
        }).filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.text);
        if(!cues.length)throw Error('API không trả cue phụ đề hợp lệ');
        return cues.sort((a,b)=>a.start-b.start);
    }
    function serviceInteractionParts(json){return (json.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[]);}
    async function requestServiceText(p,input,signal,options={}){return serviceWithSlot(p,input,signal,async(key,charge)=>{
        const started=performance.now(),request=serviceBuildRequest(p,'translation',input,key),r=await serviceHttp(p,request,signal);let text,raw=serviceResponseText(r),usage;
        const mode=request.responseType==='auto'?(p.type==='stv'||p.type==='http'&&!/^\s*[{\[]/.test(raw)&&!/json/i.test(serviceContentType(r))?'text':'json'):request.responseType;
        if(mode==='text')text=raw;
        else{const parsed=serviceParseJson(r,p),j=parsed.json;usage=j.usage?.total_tokens||j.usageMetadata?.totalTokenCount;
            if(request.responsePath)text=servicePath(j,request.responsePath);
            else if(p.type==='gemini')text=j.candidates?.[0]?.content?.parts?.filter(x=>typeof x.text==='string'&&!x.thought).map(x=>x.text).join('')||serviceInteractionParts(j).filter(x=>x.type==='text').map(x=>x.text).join('');
            else text=j.choices?.[0]?.message?.content??j.text??j.translation;
            if(Array.isArray(text))text=text.filter(x=>x.type==='text'||x.type==='output_text').map(x=>x.text||'').join('');
        }
        if(typeof text!=='string'||!text.trim()||/<\/?(?:html|body|script)\b/i.test(text))throw Error('Không tìm thấy văn bản trong phản hồi; kiểm tra response path');
        if(Number.isFinite(usage)&&usage>0)charge.tokens=usage;
        const diagnostics={provider:p.id,latencyMs:Math.round(performance.now()-started),status:r.status,contextSent:false};
        if(options.details!==false){diagnostics.requestPayload=serviceRedact(request.data,p);diagnostics.endpoint=serviceRedact(request.endpoint,p);}
        const safeText=serviceRedact(text,p);try{options.validate?.(safeText,diagnostics);}catch(error){error.diagnostics=diagnostics;throw error;}
        return {text:safeText,raw:options.details===false?'':serviceRedact(raw,p),diagnostics};
    });}
    function requestServiceTextCallback(p,input,callback,options={}){const ctrl=new AbortController(),details=typeof debugCaptureEnabled==='function'&&debugCaptureEnabled();requestServiceText(p,input,ctrl.signal,{...options,details}).then(r=>{if(!ctrl.signal.aborted)callback(null,r.text,r.raw,r.diagnostics);},e=>{if(!ctrl.signal.aborted)callback(serviceRedact(e.message,p),null,'',{provider:p.id,contextSent:false,...e.diagnostics,status:e.status??e.diagnostics?.status,code:e.code,retryAt:e.retryAt,retryAfterMs:e.retryAfterMs});});return {abort(){ctrl.abort();}};}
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
    async function requestServiceAudio(p,text,signal){return serviceWithSlot(p,text,signal,async(key)=>{
        const request=serviceBuildRequest(p,'tts',text,key),r=await serviceHttp(p,request,signal,true);let mode=request.responseType,parsed;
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
                const audio=await serviceHttp(p,{url:serviceProxyUrl(p,url),method:'GET',headers:{},data:undefined,credentialError:false},signal,true),bytes=serviceArrayBuffer(audio.response);
                return serviceAudioBlob(bytes&&new Uint8Array(bytes),p,serviceContentType(audio)||p.audioMime||'');
            }
            const decoded=serviceBase64(value);mime=decoded.mime||mime||p.audioMime||'';
            return serviceAudioBlob(decoded.bytes,p,mime,p.format==='pcm'||!mime&&p.type==='gemini');
        }
        const bytes=serviceArrayBuffer(r.response),mime=serviceContentType(r)||p.audioMime||'';
        if(/json/.test(mime)){const {json}=serviceParseJson(r,p);throw Error(serviceRedact(json.message||'API trả JSON; chọn parser Base64 hoặc URL audio',p));}
        return serviceAudioBlob(bytes&&new Uint8Array(bytes),p,mime,mode==='pcm'||p.format==='pcm');
    });}
