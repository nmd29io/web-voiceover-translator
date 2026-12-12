    async function requestServiceText(p,input,signal,options={}){return serviceWithSlot(p,input,signal,async(key,charge)=>{
        const started=performance.now(),request=serviceBuildRequest(p,'translation',input,key);request.traceId=charge.traceId;
        const r=await serviceHttp(p,request,signal);let text,raw=serviceResponseText(r),usage;
        const mode=request.responseType==='auto'?(p.type==='stv'||p.type==='http'&&!/^\s*[{\[]/.test(raw)&&!/json/i.test(serviceContentType(r))?'text':'json'):request.responseType;
        if(mode==='text')text=raw;
        else{const parsed=serviceParseJson(r,p),j=parsed.json;usage=j.usage?.total_tokens||j.usageMetadata?.totalTokenCount;
            if(request.responsePath)text=servicePath(j,request.responsePath);
            else if(p.type==='gemini')text=j.candidates?.[0]?.content?.parts?.filter(x=>typeof x.text==='string'&&!x.thought).map(x=>x.text).join('')||serviceInteractionParts(j).filter(x=>x.type==='text').map(x=>x.text).join('');
            else text=j.choices?.[0]?.message?.content??j.text??j.translation;
            if(Array.isArray(text))text=text.filter(x=>x.type==='text'||x.type==='output_text').map(x=>x.text||'').join('');
        }
        if(typeof text!=='string'||!text.trim()||/<\/?(?:html|body|script)\b/i.test(text))throw Object.assign(Error('Không tìm thấy văn bản trong phản hồi; kiểm tra response path'),{code:'RESPONSE_SCHEMA',retryable:false});
        if(Number.isFinite(usage)&&usage>0)charge.tokens=usage;
        const diagnostics={provider:p.id,latencyMs:Math.round(performance.now()-started),status:r.status,contextSent:false};
        if(options.details!==false){diagnostics.requestPayload=serviceRedact(request.data,p);diagnostics.endpoint=serviceRedact(request.endpoint,p);}
        const safeText=serviceRedact(text,p);try{options.validate?.(safeText,diagnostics);}catch(error){error.diagnostics=diagnostics;throw error;}
        return {text:safeText,raw:options.details===false?'':serviceRedact(raw,p),diagnostics};
    },{kind:'translation',name:'Dịch '+(p.model||p.name||'')});}
    function requestServiceTextCallback(p,input,callback,options={}){
        const ctrl=new AbortController();
        requestServiceText(p,input,ctrl.signal,{...options,details:false}).then(r=>{if(!ctrl.signal.aborted)callback(null,r.text,'',r.diagnostics);},e=>{
            if(!ctrl.signal.aborted)callback(serviceRedact(e.message,p),null,'',{provider:p.id,contextSent:false,...e.diagnostics,name:e.name,status:e.status??e.diagnostics?.status,code:e.code,retryAt:e.retryAt,retryAfterMs:e.retryAfterMs,blocked:e.blocked,credentialError:e.credentialError,retryable:e.retryable});
        });return {abort(){ctrl.abort();}};
    }
