    const spokenKeys=new Set();
    let measuredAhead=0, readyCount=0, missingCount=0, bufferCues=0, ramHits=0, apiTranslated=0;
    let translationCacheRevision=0;
    function remember(k,v){translationCacheRevision++;translations.set(k,v);if(translations.size>10000)translations.delete(translations.keys().next().value);}
    let translationEpoch=0, translationError='',translationActualProvider='',translationRetryUntil=0;
    function invalidateTranslation(){translationEpoch++;bufferEnd=-1;retryCues.clear();translationRetryUntil=0;translationActualProvider='';keyMemo=new WeakMap();nextTranslation=nextAudio=nextMetrics=0;cancelAudioJobs();readyCount=missingCount=bufferCues=measuredAhead=0;for(const r of new Set(pending.values()))r.abort();pending.clear();translationError='';}
    const contextDefaults={auto:true,prev:5,next:3,style:'auto',};
    let contextConfig=structuredClone(contextDefaults);
    try{const saved=JSON.parse(localStorage.getItem('bili-ai-context-v042')||localStorage.getItem('bili-ai-context')||'null');if(saved)for(const k of Object.keys(contextDefaults))if(k in saved)contextConfig[k]=saved[k];if(!localStorage.getItem('bili-ai-context-v042'))Object.assign(contextConfig,{prev:5,next:3});}catch{}
    let batchRequests=0,singleRequests=0;
    function minRate(){return clamp(Number($('minRate').value)||.9,.5,2);}
    function maxRate(){return clamp(Number($('rate').value)||1.5,minRate(),2);}
    const promptDefaults={single:'Translate only target dialogue into natural Vietnamese. Use preferred terms and context.',batch:'Translate each TARGET line into concise, natural Vietnamese for dubbing. Preserve meaning, names, numbers, negation and preferred terminology. Use context only as reference.'};
    let prompts={...promptDefaults};try{const saved=JSON.parse(localStorage.getItem('bili-ai-prompts')||'{}');for(const k of Object.keys(promptDefaults))if(typeof saved[k]==='string')prompts[k]=saved[k];localStorage.setItem('bili-ai-prompts',JSON.stringify(prompts));}catch{}
    function cleanTranslation(v){if(typeof v!=='string')return null;v=v.trim();if(!v)return null;try{const x=JSON.parse(v);if(typeof x==='string')v=x.trim();else return null;}catch{}if(!v||/[\[\{]\s*["']?\d+["']?\s*[\]:：]|["']\s*:\s*["']|^\s*[\[\{]|```|^\s*\d+\s*[:：.]\s/.test(v)||/[\]}]\s*,?\s*$/.test(v))return null;return v;}
    const formatCounts={Tagged:0,JSON:0,NDJSON:0,Invalid:0};
    function parseBatch(raw,group,diagnostics={}){
        const allowed=new Set(group.map(x=>x.contextIndex)),map=new Map(),seen=new Set();
        const put=(id,text)=>{if(!/^\d+$/.test(String(id)))return;id=Number(id);if(!allowed.has(id)){(diagnostics.unexpected??=[]).push(id);return;}if(seen.has(id)){(diagnostics.duplicate??=[]).push(id);map.delete(id);return;}seen.add(id);const v=cleanTranslation(text);if(v)map.set(id,v);else (diagnostics.invalid??=[]).push(id);};
        const accept=x=>{if(Array.isArray(x)){for(const v of x)accept(v);}else if(x&&typeof x==='object'){if(Object.hasOwn(x,'id'))put(x.id,x.text??x.translation);else for(const [id,v] of Object.entries(x))put(id,typeof v==='object'&&v?v.text??v.translation:v);}};
        const clean=raw.trim().replace(/^```(?:json|text|ndjson)?\s*\n/i,'').replace(/\n\s*```$/,'');
        let format='Invalid',obj,parsed=false;try{obj=JSON.parse(clean);parsed=true;}catch{}
        if(parsed){format='JSON';accept(obj);}
        else if(clean.startsWith('{')){
            // Scan complete top-level objects, respecting quoted braces and escapes.
            let depth=0,start=-1,quoted=false,escape=false,bad=false;const objects=[];
            for(let i=0;i<clean.length;i++){const ch=clean[i];if(depth===0){if(/\s/.test(ch))continue;if(ch!=='{'){bad=true;break;}start=i;depth=1;continue;}if(quoted){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')quoted=false;continue;}if(ch==='"')quoted=true;else if(ch==='{')depth++;else if(ch==='}'&&--depth===0){try{objects.push(JSON.parse(clean.slice(start,i+1)));}catch{bad=true;break;}}}
            if(!bad&&depth===0&&objects.length){format='NDJSON';objects.forEach(accept);}
        }else{
            let id=null,lines=[];const flush=()=>{if(id!==null)put(id,lines.join('\n'));};
            for(const line of clean.split(/\r?\n/)){const m=line.match(/^\s*(?:\[(\d+)\]\s*[:：]?|(\d+)\s*[:：])\s*(.*)$/);if(m){flush();id=Number(m[1]??m[2]);lines=[m[3]];}else if(id!==null)lines.push(line);}flush();if(seen.size)format='Tagged';
        }
        diagnostics.format=map.size?format:'Invalid';formatCounts[diagnostics.format]++;
        diagnostics.missing=group.filter(x=>!map.has(x.contextIndex)).map(x=>x.contextIndex);return group.map(x=>map.get(x.contextIndex)??null);
    }
    function plainContext(data){
        const styleHints={xianxia:'Use natural Vietnamese fantasy terminology and appropriate kinship titles; avoid modern slang.',wuxia:'Use Vietnamese martial-arts terminology and appropriate forms of address.',historical:'Use period-appropriate Vietnamese forms of address; avoid modern slang.',modern:'Use natural contemporary Vietnamese.',technical:'Preserve technical terminology.',literal:'Stay close to the source.',auto:'Match the setting and character relationships.'};
        const m=data.metadata||{};return ['STYLE: '+data.style+' — '+(styleHints[data.style]||styleHints.auto).replace(/Vietnamese/g,languageName(targetLanguage(),'en')),'TITLE: '+(m.title||''),'TAGS: '+(m.tags||[]).join(', '),'DESCRIPTION: '+(m.description||''),'PREVIOUS CONTEXT (reference only):',...(data.previous||[]),'PREVIOUS TRANSLATIONS (reference only):',...(data.previousTranslated||[]).map(x=>x.source+' => '+x.target),'NEXT CONTEXT (reference only):',...(data.next||[])].join('\n');
    }
    function contextData(group){
        const cfg=contextConfig,i=group[0].contextIndex,j=group[group.length-1].contextIndex;
        const before=sentences.slice(Math.max(0,i-cfg.prev),i);
        const previous=before.map(x=>x.text), next=sentences.slice(j+1,j+1+cfg.next).map(x=>x.text);
        const metadata=cfg.auto?{title:mediaInfo?.title||'',tags:mediaInfo?.tags||[],description:(mediaInfo?.description||'').slice(0,600)}:{};
        return {metadata,previous,next,style:cfg.style};
    }
    let keyMemo=new WeakMap();
    function translationKey(c){
        const hit=keyMemo.get(c);if(hit!==undefined)return hit;
        const selected=provider('primaryProvider'),p=customFor(selected);
        const key=JSON.stringify([selected,p?.revision,p?.model,mediaInfo?.key,typeof selectedTrackId==="string"?selectedTrackId:null,sourceLanguage(),targetLanguage(),c.contextIndex,c.start,c.end,c.text,usesChat(selected)?[contextData([c]),prompts.single,prompts.batch]:null]);
        keyMemo.set(c,key);return key;
    }
    function translatedContext(c){return sentences.slice(Math.max(0,c.contextIndex-3),c.contextIndex).map(x=>({source:x.text,target:translations.get(translationKey(x))})).filter(x=>x.target);}
    function applyContext(){
        contextConfig={auto:$('contextAuto').checked,prev:Number($('contextPrev').value),next:Number($('contextNext').value),style:$('contextStyle').value};
        invalidateTranslation();stop();reposition();retryTranslation();retryAudio();try{localStorage.setItem('bili-ai-context-v042',JSON.stringify(contextConfig));}catch{}$('contextStatus').textContent='Đã lưu context';
    }
    const retryCues=new Map();
    function translationHealth(id){return typeof serviceHealthStatus==='function'?serviceHealthStatus(customFor(id)):{available:true,retryAt:Date.now(),label:'Sẵn sàng'};}
    function translationProviderStatus(){
        if(!translationNeeded())return translationIdleLabel();
        const id=provider('primaryProvider'),p=customFor(id),health=translationHealth(id);
        return (p?'Dịch vụ: '+p.name:'Chưa chọn dịch vụ dịch')+(p&&!health.available?' · '+health.label:'')+(translationError?' · '+translationError:'');
    }
    function retryTranslation(){
        const p=customFor(provider('primaryProvider'));
        if(p&&typeof resetServiceHealth==='function')resetServiceHealth(p);
        if(typeof serviceProblemClear==='function')serviceProblemClear('translation',p);
        for(const [key,failure] of retryCues)if(!failure.providerId||failure.providerId===p?.id)retryCues.delete(key);translationRetryUntil=0;translationError='';nextTranslation=nextAudio=0;wake();
    }
    function activeTranslationPrompt(template){const target=languageName(targetLanguage(),'en'),source=sourceLanguage()==='und'?'auto-detect the source language':languageName(sourceLanguage(),'en');return template.replace(/\{\{targetLanguage\}\}/g,target).replace(/\{\{sourceLanguage\}\}/g,source).replace(/\bVietnamese\b/gi,target)+'\nTranslate from '+source+' into '+target+' ('+targetLanguage()+'). Output in that target language.';}
    function requestProvider(p,input,callback,options={}){
        const custom=customFor(p);if(!custom){callback('Model dịch đã bị xóa hoặc chưa được chọn',null,'',{provider:p,code:'CONFIG_ERROR',retryable:false});return {abort(){}};}
        return requestCustomChat(custom,input,callback,options);
    }
    function providerBatch(p,group,prompt,callback){
        const index=usesChat(p),input=index?prompt:group.map(c=>'['+c.contextIndex+'] '+c.text.replace(/\s+/g,' ')).join('\n');let parsed=false,values=[];
        const validate=(text,d)=>{d.contextSent=index&&!!prompt?.includes('PREVIOUS CONTEXT (reference only):');values=index&&group.length===1?[cleanTranslation(text)]:parseBatch(text,group,d);parsed=true;if(!values.some(Boolean))throw Object.assign(Error('Phản hồi dịch không có câu hoặc ID hợp lệ'),{code:'RESPONSE_SCHEMA',retryable:false});};
        return requestProvider(p,input,(err,text,raw,d)=>{if(!err&&!parsed)try{validate(text,d);}catch(e){err=e.message;Object.assign(d,{code:e.code,retryable:e.retryable});}callback(err,values,raw,d);},{validate});
    }
    function translate(c,size=1){
        if(!c||!verified||verified.key!==videoKey()||sameLanguage()||new Set(pending.values()).size>=bufferConfig.translationParallel)return;
        const now=Date.now();if(now<translationRetryUntil)return;
        const eligible=x=>{const k=translationKey(x);return !translations.has(k)&&!pending.has(k)&&(retryCues.get(k)?.until||0)<=now;};if(!eligible(c))return;
        const group=sentences.slice(c.contextIndex,Math.max(c.contextIndex+1,sharedEnd(cueStart(video.currentTime)))).filter(eligible).slice(0,Math.min(size,bufferConfig.batchMax));if(!group.length)return;
        const id=provider('primaryProvider'),p=customFor(id),health=translationHealth(id);
        if(!p||p.type==='stv'&&!allowStv()){
            translationError=!p?'Chưa có model dịch. Chọn model trong Dịch vụ và model.':'Model đã chọn chỉ hỗ trợ Trung → Việt. Hãy đổi model.';
            const error=Object.assign(Error(translationError),{code:'CONFIG_ERROR',retryable:false});
            for(const x of group)retryCues.set(translationKey(x),{count:0,until:Infinity,providerId:id});
            if(typeof serviceProblem==='function')serviceProblem('translation',p,error);return;
        }
        if(!health.available){translationRetryUntil=health.retryAt;return;}
        const epoch=translationEpoch,route=videoKey(),keys=group.map(translationKey),job={abort:null};keys.forEach(k=>pending.set(k,job));
        const valid=()=>epoch===translationEpoch&&route===videoKey()&&verified?.key===route;let handle=null,closed=false;
        job.abort=()=>{closed=true;handle?.abort();};
        const multi=group.length>1,modelPrompts=p.prompts||{};
        const prompt=usesChat(id)?(multi?activeTranslationPrompt(modelPrompts.batch||prompts.batch)+'\nReturn one [id] translation per line. No commentary.':activeTranslationPrompt(modelPrompts.single||prompts.single)+'\nReturn only translated dialogue.')+'\n'+plainContext({...contextData(group),previousTranslated:translatedContext(group[0])})+'\nTARGET:\n'+(multi?group.map(x=>'['+x.contextIndex+'] '+x.text).join('\n'):group[0].text):null;
        if(multi)batchRequests++;else singleRequests++;
        handle=providerBatch(id,group,prompt,(err,values,raw,diagnostics={})=>{
            if(closed||!valid())return;closed=true;
            group.forEach((x,j)=>{const v=values[j],k=keys[j];if(v&&!translations.has(k)){remember(k,v);apiTranslated++;translationActualProvider=id;retryCues.delete(k);}});
            const missing=keys.filter(k=>!translations.has(k));
            let error=err?Object.assign(Error(String(err)),diagnostics):missing.length?Object.assign(Error('Phản hồi thiếu '+missing.length+'/'+group.length+' câu; hãy thử lại các câu còn thiếu'),{code:'RESPONSE_SCHEMA',retryable:false}):null;
            if(error){
                const kind=typeof serviceErrorKind==='function'?serviceErrorKind(error,p):error.name==='AbortError'?'abort':error.code==='SERVICE_COOLDOWN'?'cooldown':error.retryable===false?'permanent':'transient';
                const currentHealth=translationHealth(id);
                if(kind!=='abort'){
                    translationError=serviceRedact(error.message,p);
                    for(const k of missing){const prior=retryCues.get(k),count=(prior?.count||0)+(error.code==='SERVICE_COOLDOWN'?0:1);
                        const until=kind==='permanent'||kind==='cooldown'&&error.blocked||count>=3?Infinity:Math.max(Date.now()+1000,(Number(error.retryAt)||0),Number.isFinite(error.retryAfterMs)?Date.now()+error.retryAfterMs:0,!currentHealth.available?currentHealth.retryAt:0,kind==='cooldown'?0:Date.now()+Math.min(30000,2000*2**Math.max(0,count-1)));
                        retryCues.set(k,{count,until,providerId:id});
                    }
                    if(!currentHealth.available)translationRetryUntil=currentHealth.retryAt;
                    if(typeof serviceProblem==='function')serviceProblem('translation',p,missing.some(k=>(retryCues.get(k)?.count||0)>=3)?Object.assign(Error(translationError+' · Đã thử 3 lần'),error,{exhausted:true,retryable:false,code:'RETRY_EXHAUSTED'}):error);
                    if((kind==='cooldown'||typeof serviceProblem!=='function')&&typeof traceEvent==='function')traceEvent({kind:'translation',level:kind==='cooldown'?'info':'error',message:translationError,provider:p});
                }
            }else{
                translationRetryUntil=0;
                if(![...retryCues.values()].some(f=>f.providerId===id&&f.count>0)){translationError='';if(typeof serviceProblemClear==='function')serviceProblemClear('translation',p);}
                if(typeof traceEvent==='function')traceEvent({kind:'translation',level:'info',message:'Đã dịch '+group.length+' câu',provider:p});
            }
            keys.forEach(k=>{if(pending.get(k)===job)pending.delete(k);});nextAudio=nextTranslation=0;wake();
        });
    }
