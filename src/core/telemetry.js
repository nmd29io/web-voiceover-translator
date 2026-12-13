    // A bounded, payload-free diagnostic history. No timer or storage writes.
    const traceLimit=500,traceActiveLimit=256,traceActive=new Map();
    const traceSpans=[],traceEvents=[];let traceSequence=0,traceRecording=true,traceDropped=0;
    function traceClock(){return typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();}
    function traceSafePath(value,p={}){
        if(!value)return '';let raw=String(value),path='';
        try{const u=new URL(raw,'https://trace.invalid');path=u.pathname;}catch{return '[đường dẫn]';}
        // Prefer configured templates: a job or credential interpolated into the path is never retained.
        for(const spec of Object.values(p.requests||{}))if(spec?.path?.includes('{{')){
            const template=String(spec.path).split('?')[0],parts=template.split('/'),actual=path.split('/');
            if(parts.length===actual.length&&parts.every((part,i)=>part.includes('{{')||part===actual[i])){path=parts.map(part=>part.replace(/\{\{[^}]+\}\}/g,':value')).join('/');break;}
        }
        if(typeof serviceRedact==='function')path=serviceRedact(path,p);
        return path.replace(/[^/]*%3[fF][^/]*/g,':value').split('/').map(part=>part.length>64||/^[a-f\d-]{20,}$/i.test(part)?':value':part).join('/').slice(0,240);
    }
    function traceSafeText(value,p={},limit=500){
        let text=String(value??'');if(typeof serviceRedact==='function')text=String(serviceRedact(text,p));
        return text.replace(/https?:\/\/[^\s<>"']+/gi,url=>traceSafePath(url,p)).replace(/data:[^\s,]*;base64,[A-Za-z0-9+/=]+/gi,'[audio]').replace(/[A-Za-z0-9+/=_-]{160,}/g,'[dữ liệu]').replace(/\b(job[_\s-]?id|api[_\s-]?key|authorization|token|secret|password)["']?\s*[:=]\s*["']?[^\s,;"'}]+["']?/gi,'$1=[redacted]').replace(/\bBearer\s+[^\s,;]+/gi,'Bearer [redacted]').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').slice(0,limit);
    }
    function traceKind(value,p={}){const kind=String(value||p.kind||p.capability||'local');return ['asr','translation','tts','media','local','subtitle','voices','models','status','system','playback'].includes(kind)?kind:'local';}
    function traceMeta(meta={}){
        const p=meta.provider||{},result={};
        for(const field of ['name','service','model','error'])if(meta[field]!==undefined)result[field]=traceSafeText(meta[field],p,field==='error'?500:160);
        if(!result.service)result.service=traceSafeText(p.serviceName||p.name||p.serviceId||'',p,100);
        if(!result.model)result.model=traceSafeText(p.model||p.modelName||p.id||'',p,100);
        result.kind=traceKind(meta.kind,p);result.scope=['request','operation','job','local'].includes(meta.scope)?meta.scope:'operation';
        if(['segment','resume','firstCue','firstAudio','cachedCue'].includes(meta.metric))result.metric=meta.metric;
        if(meta.method)result.method=traceSafeText(meta.method,p,12).toUpperCase();
        if(meta.path||meta.url)result.path=traceSafePath(meta.path||meta.url,p);
        for(const field of ['status','bytes','sentBytes','audioSeconds'])if(meta[field]!=null&&meta[field]!==''&&Number.isFinite(Number(meta[field]))&&Number(meta[field])>=0)result[field]=Number(meta[field]);
        return result;
    }
    function traceBegin(meta={}){
        const parent=traceActive.get(meta.parentId);if(parent)meta={...meta,kind:meta.kind||parent.kind,service:meta.service||parent.service,model:meta.model||parent.model};
        const id='t'+(++traceSequence),start=traceClock(),safe=traceMeta(meta),phase=traceSafeText(meta.phase||'local',{},32);
        const span={id,parentId:typeof meta.parentId==='string'?meta.parentId:'',...safe,name:safe.name||safe.method||safe.kind,start,end:null,duration:null,state:'running',phase,phases:[{name:phase,start,end:null}],visible:traceRecording};
        traceActive.set(id,span);if(typeof perfBegin==='function')perfBegin(id,span);
        if(traceActive.size>traceActiveLimit){const oldest=traceActive.keys().next().value;traceEnd(oldest,'abort',{error:'Hết giới hạn tác vụ đang theo dõi'});traceDropped++;}
        return id;
    }
    function tracePhase(id,phase,meta={}){
        const span=traceActive.get(id);if(!span)return;const now=traceClock(),name=traceSafeText(phase,{},32);
        if(span.phase!==name){if(span.phases.length)span.phases.at(-1).end=now;span.phase=name;span.phases.push({name,start:now,end:null});if(span.phases.length>120)span.phases.splice(1,1);}
        const safe=traceMeta(meta);for(const key of ['method','path','status','bytes','sentBytes','audioSeconds','error'])if(safe[key]!==undefined)span[key]=safe[key];
    }
    function traceEnd(id,outcome='success',meta={}){
        const span=traceActive.get(id);if(!span)return;const now=traceClock();tracePhase(id,span.phase,meta);span.end=now;span.duration=Math.max(0,now-span.start);span.state=['success','error','abort','deferred'].includes(outcome)?outcome:'error';if(span.phases.length)span.phases.at(-1).end=now;traceActive.delete(id);
        if(typeof perfObserve==='function')perfObserve(span);
        if(span.visible){traceSpans.push(span);if(traceSpans.length>traceLimit){traceSpans.shift();traceDropped++;}}
    }
    function traceEvent(meta={}){
        if(!traceRecording)return;const p=meta.provider||{},safe=traceMeta(meta),message=traceSafeText(meta.message||meta.name||'',p),now=traceClock(),level=['error','warn','info'].includes(meta.level)?meta.level:'info',last=traceEvents.at(-1);
        if(last&&last.kind===safe.kind&&last.level===level&&last.message===message&&last.model===safe.model&&now-last.time<2000){last.count++;last.time=now;last.wallTime=Date.now();return last.id;}
        const event={id:'e'+(++traceSequence),time:now,wallTime:Date.now(),kind:safe.kind,level,message,service:safe.service,model:safe.model,parentId:typeof meta.parentId==='string'?meta.parentId:'',count:1};traceEvents.push(event);if(traceEvents.length>traceLimit){traceEvents.shift();traceDropped++;}return event.id;
    }
    function traceSnapshot(){
        const now=traceClock(),copy=span=>{const {visible,...safe}=span;return {...safe,duration:span.end===null?Math.max(0,now-span.start):span.duration,phases:span.phases.map(p=>({...p}))};};
        return {spans:[...traceSpans,...traceActive.values()].filter(span=>span.visible).map(copy).sort((a,b)=>a.start-b.start),events:traceEvents.map(event=>({...event})),now,recording:traceRecording,limit:traceLimit,dropped:traceDropped};
    }
    function traceClear(){traceSpans.length=0;traceEvents.length=0;traceDropped=0;}
    function traceSetRecording(value){traceRecording=!!value;return traceRecording;}
    function traceExport(format='json'){
        const snapshot=traceSnapshot();
        // Only structural fields leave the page. Provider names, paths and server messages
        // can contain arbitrary text, even after credential redaction.
        const models=new Map(),alias=item=>{
            const key=JSON.stringify([item.service,item.model]);
            if(!models.has(key))models.set(key,'M'+(models.size+1));
            item.model=models.get(key);delete item.service;
            if(!/^t[0-9]+$/.test(item.parentId))item.parentId='';
        };
        const labels=['Tới phụ đề đầu tiên','Tới audio TTS đầu tiên','Chuẩn bị audio ASR','Giải mã PCM 16 kHz','Tìm và tải audio nguồn','Gửi audio ASR','Lấy kết quả ASR','VAD silero','VAD rms','Chia đoạn ASR','Edge WebSocket'];
        const phaseName=name=>['local','execute','poll','request','websocket','queue','decode','vad'].includes(name)?name:'other';
        for(const span of snapshot.spans){
            alias(span);delete span.error;delete span.path;
            if(!['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].includes(span.method))delete span.method;
            if(!labels.includes(span.name)&&!/^Đoạn [0-9]+ · [0-9.]+–[0-9.]+s$/.test(span.name))span.name=span.method||span.kind+' '+span.scope;
            span.phase=phaseName(span.phase);for(const phase of span.phases)phase.name=phaseName(phase.name);
        }
        for(const event of snapshot.events){alias(event);event.message=event.kind+' '+event.level;}
        if(format!=='chrome')return JSON.stringify({version:1,clock:'performance.now (ms)',...snapshot},null,2);
        const traceEvents=[],kinds=[...new Set([...snapshot.spans,...snapshot.events].map(x=>x.kind))],thread=kind=>kinds.indexOf(kind)+1;
        for(const span of snapshot.spans){for(const phase of span.phases)traceEvents.push({name:span.name+' · '+phase.name,cat:span.kind,ph:'X',ts:phase.start*1000,dur:Math.max(0,(phase.end??snapshot.now)-phase.start)*1000,pid:1,tid:thread(span.kind),args:{state:span.state,service:span.service,model:span.model,method:span.method,path:span.path,status:span.status,parentId:span.parentId}});}
        for(const event of snapshot.events)traceEvents.push({name:event.message,cat:event.kind,ph:'i',s:'t',ts:event.time*1000,pid:1,tid:thread(event.kind),args:{level:event.level,count:event.count}});
        for(const kind of kinds)traceEvents.push({name:'thread_name',ph:'M',pid:1,tid:thread(kind),args:{name:kind}});
        return JSON.stringify({displayTimeUnit:'ms',traceEvents},null,2);
    }
