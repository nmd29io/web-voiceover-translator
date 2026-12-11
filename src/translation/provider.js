    const spokenKeys=new Set();
    let measuredAhead=0, readyCount=0, missingCount=0, bufferCues=0, ramHits=0, apiTranslated=0;
    function remember(k,v){translations.set(k,v);if(translations.size>10000)translations.delete(translations.keys().next().value);}
    let translationEpoch=0, translationError='';
    function invalidateTranslation(){translationEpoch++;bufferEnd=-1;retryCues.clear();keyMemo=new WeakMap();nextTranslation=nextAudio=nextMetrics=0;cancelAudioJobs();readyCount=missingCount=bufferCues=measuredAhead=0;for(const r of new Set(pending.values()))r.abort();pending.clear();translationError='';}
    const contextDefaults={auto:true,prev:5,next:3,style:'auto',};
    let contextConfig=structuredClone(contextDefaults);
    try{const saved=JSON.parse(localStorage.getItem('bili-ai-context-v042')||localStorage.getItem('bili-ai-context')||'null');if(saved)for(const k of Object.keys(contextDefaults))if(k in saved)contextConfig[k]=saved[k];if(!localStorage.getItem('bili-ai-context-v042'))Object.assign(contextConfig,{prev:5,next:3});}catch{}
    let batchRequests=0,singleRequests=0,batchFallbacks=0;
    function minRate(){return clamp(Number($('minRate').value)||.8,.5,2);}
    function maxRate(){return clamp(Number($('rate').value)||1.5,minRate(),2);}
    const promptDefaults={single:'Translate only target dialogue into natural Vietnamese. Use preferred terms and context.',batch:'Translate each TARGET line into concise, natural Vietnamese for dubbing. Preserve meaning, names, numbers, negation and preferred terminology. Use context only as reference.'};
    let prompts={...promptDefaults};try{const saved=JSON.parse(localStorage.getItem('bili-ai-prompts')||'{}');for(const k of Object.keys(promptDefaults))if(typeof saved[k]==='string')prompts[k]=saved[k];localStorage.setItem('bili-ai-prompts',JSON.stringify(prompts));}catch{}
    const inspector=[];
    function inspect(entry){inspector.unshift({time:new Date().toISOString(),...entry});if(inspector.length>100)inspector.pop();renderInspector();}
    function renderInspector(){if(!$ || !$('inspectList') || $('inspectList').closest('[hidden]'))return;const sel=$('inspectList'),old=sel.value;sel.replaceChildren();inspector.forEach((e,i)=>{const f=$('inspectFilter').value;if(f==='all'||(f==='error'&&e.status!=='OK')||f===e.type)sel.add(new Option(e.time.slice(11,19)+' | '+e.type+' | '+(e.provider||'')+' | '+e.status,String(i)));});if([...sel.options].some(o=>o.value===old))sel.value=old;else sel.selectedIndex=0;showInspection();}
    function showInspection(){const e=$('inspectList').selectedIndex<0?null:inspector[Number($('inspectList').value)];$('inspectDetail').textContent=e?JSON.stringify(e,null,2):'Chưa có request';const out=$('inspectSummary');out.replaceChildren();if(!e){out.textContent='Chưa có request';return;}const add=(parent,tag,text)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};add(out,'b',e.status+(e.latencyMs!=null?' · '+e.latencyMs+' ms':''));if(e.targets){add(out,'small',(e.parsed||[]).filter(Boolean).length+'/'+e.targets.length+' câu');e.targets.forEach((t,i)=>{const row=add(out,'div','');row.className='inspectRow';add(row,'small','#'+t.id+' · '+t.text);add(row,'div',e.parsed?.[i]||'Chưa có bản dịch');});}}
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
    function translationKey(c){const hit=keyMemo.get(c);if(hit!==undefined)return hit;const key=JSON.stringify([provider('primaryProvider'),provider('fallbackProvider'),$('fallbackEnabled').checked,DEFAULT_MODEL,customFor(provider('primaryProvider'))?.revision,customFor(provider('fallbackProvider'))?.revision,mediaInfo?.key,sourceLanguage(),targetLanguage(),c.contextIndex,c.text,(usesChat(provider('primaryProvider'))||($('fallbackEnabled').checked&&usesChat(provider('fallbackProvider'))))?[contextData([c]),prompts.single,prompts.batch]:null]);keyMemo.set(c,key);return key;}
    function translatedContext(c){return sentences.slice(Math.max(0,c.contextIndex-3),c.contextIndex).map(x=>({source:x.text,target:translations.get(translationKey(x))})).filter(x=>x.target);}
    function applyContext(){
        contextConfig={auto:$('contextAuto').checked,prev:Number($('contextPrev').value),next:Number($('contextNext').value),style:$('contextStyle').value};
        invalidateTranslation();stop();reposition();try{localStorage.setItem('bili-ai-context-v042',JSON.stringify(contextConfig));}catch{}$('contextStatus').textContent='Đã lưu context';
    }
    const providerSamples={};const retryCues=new Map();
    function sample(name,ms){const a=providerSamples[name]||(providerSamples[name]=[]);a.push(ms);if(a.length>500)a.shift();}
    function routeProviders(main,fallback,on){const requested=on&&main!==fallback?[main,fallback]:[main],available=requested.filter(p=>p!=='stv'||allowStv());return available.length?available:['index'];}
    function activeTranslationPrompt(template){const target=languageName(targetLanguage(),'en'),source=sourceLanguage()==='und'?'auto-detect the source language':languageName(sourceLanguage(),'en');return template.replace(/\{\{targetLanguage\}\}/g,target).replace(/\{\{sourceLanguage\}\}/g,source).replace(/\bVietnamese\b/gi,target)+'\nTranslate from '+source+' into '+target+' ('+targetLanguage()+'). Output in that target language.';}
    function requestProvider(p,input,callback){
        const custom=customFor(p);if(custom)return requestCustomChat(custom,input,callback);if(!['index','index9','stv'].includes(p)){callback('Unknown provider',null,'',{provider:p});return {abort(){}};}
        const index=isIndex(p),timeout=index?20000:3000,start=performance.now();
        const payload=index?JSON.stringify({model:modelFor(p),messages:[{role:'user',content:input}],stream:false}):new URLSearchParams({ajax:'trans',content:input}).toString();
        const diagnostics={provider:p,requestPayload:payload,contextSent:false};
        let done=false,req;
        const finish=(err,text=null,raw='')=>{if(done)return;done=true;clearTimeout(timer);diagnostics.latencyMs=Math.round(performance.now()-start);sample(p,diagnostics.latencyMs);callback(err,text,raw,diagnostics);};
        const timer=setTimeout(()=>{finish('Timeout');req?.abort?.();},timeout+1000);
        try{req=GM_xmlhttpRequest({method:'POST',url:index?DEFAULT_API_BASE+'/chat/completions':'https://sangtacviet.com/index.php?ngmar=trans&langhint=chinese',anonymous:true,headers:{'Content-Type':index?'application/json':'application/x-www-form-urlencoded'},data:payload,timeout,onload:r=>{
            const raw=String(r.responseText||'');if(r.status<200||r.status>=300)return finish('HTTP '+r.status,null,raw);
            let text;try{text=index?JSON.parse(raw).choices?.[0]?.message?.content:raw;if(typeof text!=='string'||!text.trim()||/<\/?(?:html|body|script)\b/i.test(text))throw Error('Invalid response');}catch(e){return finish(e.message,null,raw);}finish(null,text,raw);
        },onerror:()=>finish('Network error'),ontimeout:()=>finish('Timeout'),onabort:()=>finish('Aborted')});}catch(e){finish(String(e));}
        return {abort(){if(done)return;done=true;clearTimeout(timer);req?.abort?.();}};
    }
    function providerBatch(p,group,prompt,callback){
        const index=usesChat(p),input=index?prompt:group.map(c=>'['+c.contextIndex+'] '+c.text.replace(/\s+/g,' ')).join('\n');
        return requestProvider(p,input,(err,text,raw,d)=>{d.contextSent=index&&!!prompt?.includes('PREVIOUS CONTEXT (reference only):');let values=[];if(!err){try{values=index&&group.length===1?[cleanTranslation(text)]:parseBatch(text,group,d);if(!values.some(Boolean))err='No valid IDs';}catch(e){err=e.message;}}callback(err,values,raw,d);});
    }
    function translate(c,size=1){
        if(!c||!verified||verified.key!==videoKey()||new Set(pending.values()).size>=bufferConfig.translationParallel)return;
        const now=Date.now(),eligible=x=>{const k=translationKey(x);return !translations.has(k)&&!pending.has(k)&&(retryCues.get(k)||0)<=now;};if(!eligible(c))return;
        const group=sentences.slice(c.contextIndex,Math.max(c.contextIndex+1,sharedEnd(cueStart(video.currentTime)))).filter(eligible).slice(0,Math.min(size,bufferConfig.batchMax));if(!group.length)return;if(sameLanguage()){group.forEach(x=>remember(translationKey(x),x.text));nextAudio=nextTranslation=0;return;}
        const epoch=translationEpoch,route=videoKey(),keys=group.map(translationKey),job={abort:null};keys.forEach(k=>pending.set(k,job));
        const valid=()=>epoch===translationEpoch&&route===videoKey()&&verified?.key===route;let handles=[],closed=false;job.abort=()=>{closed=true;handles.forEach(h=>h.abort());};
        const providers=routeProviders(provider('primaryProvider'),provider('fallbackProvider'),$('fallbackEnabled').checked);let remaining=group.slice();
        const release=()=>{closed=true;handles.forEach(h=>h.abort());keys.forEach(k=>{if(pending.get(k)===job)pending.delete(k);if(!translations.has(k))retryCues.set(k,Date.now()+3000);});nextAudio=nextTranslation=0;wake();};
        const run=(i)=>{if(closed||!valid())return;if(!remaining.length||i>=providers.length){release();return;}const g=remaining.slice(),p=providers[i],multi=g.length>1;
            const prompt=usesChat(p)?(multi?activeTranslationPrompt(prompts.batch)+'\nReturn one [id] translation per line. No commentary.':activeTranslationPrompt(prompts.single)+'\nReturn only translated dialogue.')+'\n'+plainContext({...contextData(g),previousTranslated:translatedContext(g[0])})+'\nTARGET:\n'+(multi?g.map(x=>'['+x.contextIndex+'] '+x.text).join('\n'):g[0].text):null;
            if(i>0)batchFallbacks++;else if(multi)batchRequests++;else singleRequests++;
            const h=providerBatch(p,g,prompt,(err,values,raw,diagnostics)=>{if(closed||!valid())return;inspect({type:multi?'Batch':'Single',status:err|| (values.filter(Boolean).length===g.length?'OK':'Partial'),provider:p,video:route,latencyMs:diagnostics.latencyMs,prompt:usesChat(p)?prompt:null,requestPayload:diagnostics.requestPayload,contextSent:diagnostics.contextSent,response:raw,parsed:values,targets:g.map(x=>({id:x.contextIndex,text:x.text})),diagnostics});g.forEach((x,j)=>{const v=values[j],k=translationKey(x);if(v&&!translations.has(k)){remember(k,v);apiTranslated++;}});remaining=remaining.filter(x=>!translations.has(translationKey(x)));if(err)translationError=err;else translationError='';run(i+1);});handles.push(h);
        };run(0);
    }