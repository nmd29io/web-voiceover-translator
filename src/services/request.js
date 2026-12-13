    // Shared API transport. Credentials stay in userscript storage and are never logged.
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
        if(typeof value==='string'){const token=value.match(/^\{\{([A-Za-z][A-Za-z0-9]*)\}\}$/);if(token&&Object.hasOwn(vars,token[1]))return vars[token[1]];return value.replace(/\{\{([A-Za-z][A-Za-z0-9]*)\}\}/g,(all,key)=>Object.hasOwn(vars,key)?String(vars[key]):all);}
        if(Array.isArray(value))return value.map(x=>serviceTemplate(x,vars));
        if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,serviceTemplate(v,vars)]));return value;
    }
    function serviceJson(value,label){if(typeof value==='string'){try{return JSON.parse(value);}catch{throw Error(label+' không phải JSON hợp lệ');}}return value;}
    function serviceEndpoint(p,kind,vars={}){
        const raw=String(p.endpoint||'').trim();if(!raw)throw Error('Chưa nhập API endpoint');
        const interpolated=raw.replace(/\{\{([A-Za-z][A-Za-z0-9]*)\}\}/g,(all,k)=>Object.hasOwn(vars,k)?encodeURIComponent(String(vars[k]??'')):all);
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
    function serviceAudioFilename(context){
        const audio=context.audioFile,mime=String(audio?.type||'').split(';')[0].toLowerCase(),ext=({'audio/mpeg':'mp3','audio/mp3':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/mp4':'m4a','audio/aac':'aac','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac','audio/x-flac':'flac'})[mime]||'bin';
        const name=String(context.audioFilename||audio?.name||'').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f]/g,'').slice(0,200);
        return name||'audio.'+ext;
    }
    function serviceBuildRequest(p,kind,text,key='',context={}){
        try{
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
        if(kind==='ocr')throw Error('Runtime '+kind.toUpperCase()+' chưa được triển khai');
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
        else if(kind==='asr'){body={file:'{{audioFile}}',model:vars.model,response_format:'verbose_json'};}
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
        let data=method==='GET'?undefined:typeof body==='string'?body:JSON.stringify(body);
        if(kind==='asr'){
            if(method==='GET')throw Error('ASR yêu cầu upload POST/PUT/PATCH');
            const audio=context.audioFile,bodyType=spec?.bodyType||'multipart';if(!(audio instanceof Blob)||!audio.size)throw Error('Thiếu audio ASR');
            if(bodyType==='multipart'){const form=new FormData();for(const [k,v] of Object.entries(body||{})){if(v==='{{audioFile}}')form.append(k,audio,serviceAudioFilename(context));else if(v!==null&&v!==undefined)form.append(k,String(v));}if(!Object.values(body||{}).includes('{{audioFile}}'))throw Error('Multipart ASR thiếu {{audioFile}}');for(const k of Object.keys(headers))if(k.toLowerCase()==='content-type')delete headers[k];data=form;}
            else if(bodyType==='binary'){for(const k of Object.keys(headers))if(k.toLowerCase()==='content-type')delete headers[k];headers['Content-Type']=audio.type||'application/octet-stream';data=audio;}
            else{if(!context.audioBase64)throw Error('Thiếu audio base64');body=serviceTemplate(body,{audioBase64:context.audioBase64});data=JSON.stringify(body);}
        }
        return {url:serviceProxyUrl(p,endpoint),endpoint,method,headers,data,body,kind,responseType:p.responseType||'auto',responsePath:p.responsePath||''};
        }catch(error){error.code=error.code||'CONFIG_ERROR';error.retryable=false;error.requestSent=false;throw error;}
    }
    function serviceRequestPreview(p,kind,text,context={}){
        const request=serviceBuildRequest({...p,keyRequired:false},kind,text,serviceKeys(p)[0]||'',context);
        let body=request.body;
        if(kind==='asr'){
            const mode=p.requests?.asr?.bodyType||'multipart',audio=context.audioFile,metadata={filename:serviceAudioFilename(context),mime:audio?.type||'application/octet-stream',bytes:context.previewOnly?null:audio?.size};
            if(mode==='binary')body={upload:metadata};
            else if(mode==='multipart')body=Object.fromEntries(Object.entries(body||{}).map(([k,v])=>[k,v==='{{audioFile}}'?metadata:v]));
            else{const redactAudio=x=>typeof x==='string'?x.split('{{audioBase64}}').join('[audio base64]').split(context.audioBase64||'{{audioBase64}}').join('[audio base64]'):Array.isArray(x)?x.map(redactAudio):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,redactAudio(v)])):x;body=redactAudio(body);}
        }
        return serviceRedact({url:request.url,method:request.method,headers:request.headers,body,responseType:request.responseType,responsePath:request.responsePath},p);
    }
    function servicePath(object,path){
        if(!path)return object;const normalized=String(path).replace(/^\$\.?/,'').replace(/\[(\d+)\]/g,'.$1');
        if(!/^[A-Za-z0-9_$-]+(?:\.[A-Za-z0-9_$-]+)*$/.test(normalized))throw Error('Response path dùng dạng data.audio hoặc candidates[0].content.parts[0].inlineData.data');
        let value=object;for(const part of normalized.split('.')){if(['__proto__','constructor','prototype'].includes(part))throw Error('Response path không hợp lệ');if(value==null||!Object.hasOwn(value,part))return undefined;value=value[part];}return value;
    }
    function serviceParseJson(r,p,limit=serviceTextLimit){const raw=serviceResponseText(r,limit);let json;try{json=JSON.parse(raw);}catch{throw Error('API trả về dữ liệu không phải JSON');}if(json?.error)throw Error(serviceRedact(String(json.error.message||JSON.stringify(json.error)),p).slice(0,700));return {json,raw};}
    // Named HTTP requests share auth, timeouts, throttling and the normal HTTP transport.
    async function requestServiceData(p,kind,context,signal,{rawResponse=false}={}){
        if(!['subtitle','image','asr','voices','models','status'].includes(kind))throw Error('Request không trả dữ liệu kiểu này');
        const route={...p,id:['voices','models','status'].includes(kind)?(p.modelId||p.id)+'::'+kind:p.id,modelId:p.modelId||p.id};
        return serviceWithSlot(route,context.videoUrl||context.imageUrl||context.jobId||'',signal,async (key,charge)=>{
            const request=serviceBuildRequest(p,kind,context.prompt||'',key,context);request.traceId=charge?.traceId;
            const r=await serviceHttp(p,request,signal),raw=serviceResponseText(r);
            if(['text','srt','vtt'].includes(request.responseType)||request.responseType==='auto'&&!request.responsePath&&!/^\s*[\[{]/.test(raw)&&!/json/i.test(serviceContentType(r)))return raw;
            let json;
            try{({json}=serviceParseJson(r,p));}
            catch(error){error.requestSent=true;error.status=r.status;throw error;}
            if(rawResponse)return json;
            const result=request.responsePath?servicePath(json,request.responsePath):json;
            if(result===undefined)throw Error('Không tìm thấy dữ liệu theo response path');
            if(kind==='asr'&&!request.responsePath&&Array.isArray(json.segments))return json.segments;
            if(kind==='image'&&!request.responsePath){const text=json.choices?.[0]?.message?.content??json.text??json.translation;if(typeof text==='string')return text;}
            return result;
        },{traceId:context.traceId,poll:kind==='status',kind:kind==='status'?'asr':kind,name:kind==='status'?'Lấy kết quả ASR':kind==='asr'?'Gửi audio ASR':kind});
    }
    function serviceJobDelay(ms,signal){
        return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(serviceAbortError());let timer;
            const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(serviceAbortError());};
            timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
        });
    }
    async function servicePollWait(ms,signal,traceId){
        if(typeof tracePhase==='function')tracePhase(traceId,'poll');
        await serviceJobDelay(ms,signal);
        if(signal?.aborted)throw serviceAbortError();
    }
    // The caller owns this small serializable handle; a retry resumes GET after acceptance.
    // Never include audio, credentials or job IDs in telemetry.
    async function requestAsrResult(p,context,signal,report=()=>{},job={}){
        const q=p.polling,started=performance.now(),traceId=context.traceId;
        const problem=(message,code)=>Object.assign(Error(message),{code,retryable:false});
        if(signal?.aborted)throw serviceAbortError();
        if(job.ambiguous&&!job.jobId)throw problem('Chưa xác định server đã nhận audio; nhấn Thử lại để cho phép gửi lại, có thể tạo job trùng','ASR_JOB_UNKNOWN');
        if(job.terminal)throw problem(job.terminalMessage||'Job ASR đã thất bại; nhấn Thử lại hoặc đổi model','ASR_JOB_FAILED');
        if(job.expired)throw problem('Hết thời gian chờ job ASR; Thử lại sẽ tiếp tục lấy kết quả job đã nhận','ASR_JOB_TIMEOUT');
        const remember=async()=>{if(typeof job.onChange==='function')await job.onChange();};
        const ctrl=new AbortController(),abort=()=>ctrl.abort();signal?.addEventListener('abort',abort,{once:true});
        if(q&&!job.deadlineAt)job.deadlineAt=Date.now()+q.timeoutMs;
        let timedOut=false,submitting=false;
        const timer=q?setTimeout(()=>{timedOut=true;ctrl.abort();},Math.max(0,job.deadlineAt-Date.now())):null;
        try{
            if(q&&job.deadlineAt<=Date.now()){timedOut=true;throw problem('Hết thời gian chờ job ASR','ASR_JOB_TIMEOUT');}
            if(!job.jobId){
                job.submittedAt=Date.now();await remember();submitting=true;
                if(ctrl.signal.aborted)throw serviceAbortError();
                report('Gửi ASR · '+(p.requests?.asr?.bodyType||'multipart'));
                if(typeof tracePhase==='function')tracePhase(traceId,'execute');
                const raw=await requestServiceData(p,'asr',context,ctrl.signal,{rawResponse:true});submitting=false;
                if(!q){
                    if(raw&&typeof raw==='object'&&!Array.isArray(raw)&&raw.job_id!=null){
                        job.jobId=String(raw.job_id);job.acceptedAt=Date.now();await remember();
                        throw problem('ASR đã trả job_id; cần cấu hình requests.status và polling để lấy phụ đề','ASR_RESULT_INVALID');
                    }
                    const path=p.requests?.asr?.responsePath,data=path?servicePath(raw,path):raw?.segments??raw;
                    if(data===undefined)throw problem('Không tìm thấy dữ liệu ASR theo responsePath','ASR_RESULT_INVALID');
                    report('ASR đã nhận phản hồi · tổng '+((performance.now()-started)/1000).toFixed(2)+'s');return data;
                }
                const id=servicePath(raw,q.jobIdPath);
                if(!['string','number'].includes(typeof id)||!String(id).trim()||String(id).length>512){job.ambiguous=true;await remember();throw problem('ASR không trả job ID hợp lệ; kiểm tra jobIdPath trước khi gửi lại','ASR_JOB_UNKNOWN');}
                job.jobId=String(id);job.acceptedAt=Date.now();job.ambiguous=false;await remember();
                report('ASR đã nhận job · chờ và POST '+((performance.now()-started)/1000).toFixed(2)+'s · polling '+q.intervalMs+' ms');
            }else{
                if(!q)throw problem('Job ASR đã nhận; cần cấu hình polling để lấy kết quả','ASR_RESULT_INVALID');
                report('Tiếp tục lấy kết quả job ASR đã nhận');
            }
            let delay=Math.max(0,q.intervalMs-(job.acceptedAt?Math.max(0,Date.now()-job.acceptedAt):0));
            while(true){
                if(delay>0)await servicePollWait(delay,ctrl.signal,traceId);
                delay=q.intervalMs;
                let result;const pollStart=performance.now();
                try{if(typeof tracePhase==='function')tracePhase(traceId,'execute');result=await requestServiceData(p,'status',{jobId:job.jobId,traceId},ctrl.signal,{rawResponse:true});}
                catch(error){
                    if(error.code!=='SERVICE_COOLDOWN'||error.blocked)throw error;
                    report('Job ASR chờ dịch vụ; giữ job đã nhận');
                    await servicePollWait(Math.max(250,Math.min(30000,(error.retryAt||Date.now())-Date.now())),ctrl.signal,traceId);delay=0;continue;
                }
                const state=servicePath(result,q.statePath);
                if(state===undefined||state===null||typeof state==='object')throw problem('Không tìm thấy trạng thái job theo statePath','ASR_RESULT_INVALID');
                if(q.errorValues.includes(String(state))){
                    job.terminal=true;job.terminalMessage='Job ASR thất bại: '+serviceRedact(String(result?.message||result?.error||state),p).slice(0,500);await remember();
                    throw problem(job.terminalMessage,'ASR_JOB_FAILED');
                }
                if(q.doneValues.includes(String(state))){
                    const data=servicePath(result,q.resultPath||p.requests.status.responsePath||'');
                    if(data===undefined||data===null)throw problem('Job hoàn thành nhưng thiếu phụ đề theo resultPath','ASR_RESULT_INVALID');
                    report('Job ASR hoàn thành'+(job.acceptedAt?' · sau nhận job '+((Date.now()-job.acceptedAt)/1000).toFixed(2)+'s':'')+' · lần xử lý '+((performance.now()-started)/1000).toFixed(2)+'s');return data;
                }
                report('ASR đang xử lý · '+serviceRedact(String(state),p).slice(0,80)+' · chờ và GET '+((performance.now()-pollStart)/1000).toFixed(2)+'s');
            }
        }catch(error){
            if(submitting&&!job.jobId){
                if(error.requestSent===false||error.code==='SERVICE_COOLDOWN'||error.code==='REQUEST_SETUP'){job.submittedAt=0;job.deadlineAt=0;}
                else if(timedOut||error.name==='AbortError'||Number(error.status)>=500||Number(error.status)===408||
                    error.requestSent===true&&(!error.status||error.status<300)||
                    !Number(error.status)&&/timeout|network|hết thời|kết nối/i.test(error.message||''))job.ambiguous=true;
                else job.submittedAt=0;
                await remember();
            }
            if(timedOut){job.expired=!!job.jobId;await remember();if(!job.jobId&&!job.ambiguous)throw Object.assign(Error('Hết thời gian chờ dịch vụ trước khi gửi audio'),{code:'TIMEOUT',retryable:true,requestSent:false});throw problem(job.jobId?'Hết thời gian chờ job ASR; Thử lại sẽ tiếp tục lấy kết quả job đã nhận':'Hết thời gian chờ POST ASR; chưa rõ server đã nhận audio, nhấn Thử lại để cho phép gửi lại',job.jobId?'ASR_JOB_TIMEOUT':'ASR_JOB_UNKNOWN');}
            if(job.ambiguous&&error.name!=='AbortError')throw problem('Chưa xác định server đã nhận audio · '+serviceRedact(error.message||String(error),p)+' · Nhấn Thử lại để gửi lại, có thể tạo job trùng','ASR_JOB_UNKNOWN');
            throw error;
        }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    }
    function serviceInteractionParts(json){return (json.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[]);}
