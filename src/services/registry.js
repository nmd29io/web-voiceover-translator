    // Shared service/model registry. Credentials stay in userscript storage.
    const serviceStorageKey='wv-services-v2';
    const serviceListeners=new Set();
    let serviceRegistryIssue='',serviceMigrationSkipped=0,serviceRevision=Date.now();
    const serviceClone=value=>JSON.parse(JSON.stringify(value));
    const serviceId=prefix=>prefix+':'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
    const nextServiceRevision=()=>++serviceRevision;
    function serviceNumber(value,fallback,min,max){const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}
    function serviceRegistryJson(value,label){
        if(value==null||value==='')return '';
        let data;try{data=typeof value==='string'?JSON.parse(value):value;}catch{throw Error(label+' phải là JSON hợp lệ');}
        if(!data||typeof data!=='object'||Array.isArray(data))throw Error(label+' phải là JSON object');
        return JSON.stringify(data,null,2);
    }
    function serviceRegistryUrl(value){
        let url;try{url=new URL(String(value).replace(/\{\{(?:model|apiKey|language)\}\}/g,'value'));}catch{throw Error('API Endpoint hoặc proxy không phải URL hợp lệ');}
        if(url.username||url.password||url.hash)throw Error('URL không được chứa tài khoản hoặc fragment');
        if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error('Dùng HTTPS hoặc HTTP localhost');
        return url;
    }
    const servicePresetTransport={openai:'http',gemini:'http',http:'http',stv:'http',android:'http',edge:'websocket',speech:'local'};
    const serviceCapabilities=['translation','tts','subtitle','image','asr','ocr'];
    const serviceAuxiliary=['voices','models','status'];
    const serviceCapabilityLabel={translation:'Dịch văn bản',tts:'TTS',subtitle:'Lấy phụ đề',image:'Dịch ảnh',asr:'ASR',ocr:'OCR',voices:'Lấy giọng',models:'Lấy model',status:'Trạng thái tác vụ'};
    function serviceAllowedCapabilities(type){return ['edge','speech','android'].includes(type)?['tts']:type==='stv'?['translation']:serviceCapabilities;}
    function normalizeServiceRequests(source,type){
        if(source==null||source==='')return {};
        const raw=typeof source==='string'?JSON.parse(source):source;
        if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Request phải là JSON object');
        if(['edge','speech','android','stv'].includes(type))return {};
        const requests={};
        for(const [kind,entry] of Object.entries(raw)){
            if(![...serviceCapabilities,...serviceAuxiliary].includes(kind)||!entry||typeof entry!=='object'||Array.isArray(entry))throw Error('Request không hợp lệ: '+kind);
            const path=String(entry.path||'').trim(),method=String(entry.method||'').toUpperCase(),responseType=String(entry.responseType||'').trim(),timeUnit=entry.timeUnit==='ms'?'ms':'s';
            if(path&&(!/^\/(?!\/)/.test(path)||/[\\#\r\n]/.test(path)))throw Error('Request path phải bắt đầu bằng / và cùng máy chủ');
            if(method&&!['GET','POST','PUT','PATCH','DELETE'].includes(method))throw Error('HTTP method không được hỗ trợ');
            if(responseType&&!['auto','json','text','binary','base64','url','pcm','srt','vtt'].includes(responseType))throw Error('Kiểu phản hồi không hợp lệ');
            requests[kind]={path,method,template:serviceRegistryJson(entry.template,'JSON Body'),responseType,responsePath:String(entry.responsePath||'').trim(),timeUnit};
        }
        return requests;
    }
    function normalizeServiceModel(source,type){
        const kind=serviceCapabilities.includes(source.kind)?source.kind:'translation',limits=source.limits||{},prompts=source.prompts||{};
        if(['edge','speech','android'].includes(type)&&kind!=='tts')throw Error('Dịch vụ này chỉ hỗ trợ TTS');
        if(type==='stv'&&kind!=='translation')throw Error('Sáng Tác Việt chỉ hỗ trợ dịch thuật');
        const model={id:String(source.id||serviceId(kind==='tts'?'tts':'custom')),name:String(source.name||source.model||'Model').trim().slice(0,100),kind,model:String(source.model||'').trim().slice(0,250),voice:String(source.voice||'').trim().slice(0,200),format:['auto','mp3','wav','opus','pcm','aac','flac'].includes(source.format)?source.format:'auto',template:serviceRegistryJson(source.template,'JSON Body'),responseType:String(source.responseType||'auto'),responsePath:String(source.responsePath||'').trim(),audioMime:String(source.audioMime||''),sampleRate:serviceNumber(source.sampleRate,24000,8000,192000),channels:serviceNumber(source.channels,1,1,8),prompts:{single:String(prompts.single||''),batch:String(prompts.batch||''),tts:String(prompts.tts||'')},limits:{rpm:serviceNumber(limits.rpm,0,0,1000000),tpm:serviceNumber(limits.tpm,0,0,1000000000),concurrency:serviceNumber(limits.concurrency,2,1,32),timeoutMs:serviceNumber(limits.timeoutMs,30000,1000,300000)},supportsReasoning:!!source.supportsReasoning,reasoning:source.supportsReasoning?String(source.reasoning||'').trim():'',revision:source.revision||nextServiceRevision()};
        if(!model.name)throw Error('Nhập tên model');
        model.capabilities=[...new Set([kind,...(Array.isArray(source.capabilities)?source.capabilities:[])])];
        if(model.capabilities.some(c=>!serviceAllowedCapabilities(type).includes(c)))throw Error('Khả năng không tương thích với preset');
        model.requests=normalizeServiceRequests(source.requests,type);
        return model;
    }
    function normalizeServiceRecord(source){
        const requested=source.type||source.preset,type=Object.hasOwn(servicePresetTransport,requested)?requested:'openai';
        const keys=Array.isArray(source.apiKeys)?source.apiKeys:source.apiKey?[source.apiKey]:[];
        const record={id:String(source.id||serviceId('service')),name:String(source.name||'').trim().slice(0,100),type,endpoint:String(source.endpoint||'').trim(),apiKeys:[...new Set(keys.map(x=>String(x).trim()).filter(Boolean))],keyRequired:!!source.keyRequired,proxy:String(source.proxy||'').trim(),headers:serviceRegistryJson(source.headers,'Headers'),method:String(source.method||'POST').toUpperCase(),models:(source.models||[]).map(m=>normalizeServiceModel(m,type)),revision:source.revision||nextServiceRevision()};
        record.transport=servicePresetTransport[type];record.preset=type;
        if(record.id==='builtin:index'&&type==='openai'&&record.endpoint==='https://index-translate.bilibili.com/v1/chat/completions'){
            for(const m of record.models)if(m.kind==='translation'&&['Index-Translate-35B-A3B','Index-Translate-9B'].includes(m.model)){
                const original=(source.models||[]).find(x=>x.id===m.id);if(!Array.isArray(original?.capabilities))m.capabilities.push('image');
            }
        }
        if(!record.name)throw Error('Nhập tên dịch vụ');
        if(['edge','speech'].includes(type)){record.endpoint=record.proxy=record.headers='';record.apiKeys=[];record.keyRequired=false;return record;}
        if(type==='android'){
            record.endpoint='http://127.0.0.1:8765/tts';record.proxy=record.headers='';record.method='POST';record.keyRequired=true;record.apiKeys=record.apiKeys.slice(0,1);
            if(!/^[a-f0-9]{64}$/.test(record.apiKeys[0]||''))throw Error('Nhập token 64 ký tự từ Android TTS Bridge');
            for(const m of record.models){m.model='';m.format='wav';m.responseType='binary';m.template=m.responsePath=m.audioMime='';m.limits.concurrency=1;}
            return record;
        }
        if(!record.endpoint)throw Error('Nhập API Endpoint');
        serviceRegistryUrl(record.endpoint);
        if(record.proxy){if(!record.proxy.includes('{{url}}'))throw Error('Proxy cần chứa {{url}}');serviceRegistryUrl(record.proxy.replace(/\{\{url\}\}/g,encodeURIComponent('https://example.com/')));}
        if(!['POST','GET','PUT','PATCH','DELETE'].includes(record.method))throw Error('HTTP method không được hỗ trợ');
        for(const [key,value] of Object.entries(record.headers?JSON.parse(record.headers):{})){
            if(!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key))throw Error('Tên header không hợp lệ');
            if(value!==null&&!['string','number','boolean'].includes(typeof value))throw Error('Giá trị header phải là chuỗi hoặc null');
            if(/[\r\n]/.test(String(value)))throw Error('Header không được chứa ký tự xuống dòng');
        }
        return record;
    }
    // Opt-in template: no default credentials or automatic switch of active TTS.
    function gemini38TtsTemplate(){
        return {name:'Gemini 3.8 TTS',type:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/interactions',keyRequired:true,method:'POST',models:[
            {name:'Flash TTS',kind:'tts',model:'gemini-3.8-flash-tts',voice:'Kore',format:'auto',limits:{concurrency:2,timeoutMs:60000}},
            {name:'Flash-Lite TTS',kind:'tts',model:'gemini-3.8-flash-lite-tts',voice:'Kore',format:'auto',limits:{concurrency:2,timeoutMs:60000}}
        ]};
    }
    function nativeTtsRecords(){return [{id:'builtin:edge',name:'Microsoft Edge TTS',type:'edge',models:[{id:'edge',name:'Giọng theo ngôn ngữ',kind:'tts',limits:{timeoutMs:20000}}]},{id:'builtin:speech',name:'Web Speech',type:'speech',models:[{id:'system',name:'Giọng hệ thống',kind:'tts',limits:{timeoutMs:15000}}]}];}
    function defaultServiceRecords(){return [
        {id:'builtin:index',name:'Index Translate',type:'openai',endpoint:'https://index-translate.bilibili.com/v1/chat/completions',models:[{id:'index',name:'Index 35B',model:'Index-Translate-35B-A3B',kind:'translation'},{id:'index9',name:'Index 9B',model:'Index-Translate-9B',kind:'translation'}]},
        {id:'builtin:stv',name:'Sáng Tác Việt',type:'stv',endpoint:'https://sangtacviet.com/index.php?ngmar=trans&langhint=chinese',models:[{id:'stv',name:'Trung → Việt',kind:'translation',responseType:'auto',limits:{timeoutMs:10000}}]}
        ,...nativeTtsRecords()
    ];}
    function serviceMigrationNotice(){return serviceMigrationSkipped?serviceMigrationSkipped+' mục cấu hình cũ không hợp lệ chưa được chuyển đổi. Dữ liệu cũ vẫn được giữ để khôi phục.':'';}
    function migrateServiceRecords(){
        const records=defaultServiceRecords().map(normalizeServiceRecord),modelIds=new Set(records.flatMap(s=>s.models.map(m=>m.id)));
        for(const [key,kind] of [['wv-custom-providers-v1','translation'],['wv-tts-providers-v1','tts']]){
            let old;try{old=GM_getValue(key,[]);}catch{serviceMigrationSkipped++;continue;}
            if(!Array.isArray(old)){serviceMigrationSkipped++;continue;}
            for(const p of old){
                try{
                    if(!p||typeof p.id!=='string'||!p.id||typeof p.endpoint!=='string'||!p.endpoint.trim()||modelIds.has(p.id))throw Error('Invalid legacy entry');
                    const type=p.type==='gemini'?'gemini':p.type==='http'?'http':'openai';
                    const migrated=normalizeServiceRecord({id:'migrated:'+p.id,name:p.name||p.model||'Dịch vụ',type,endpoint:p.endpoint,apiKeys:p.apiKeys||[p.apiKey||''],keyRequired:!!p.keyRequired,proxy:p.proxy||'',headers:p.headers||'',method:p.method||'POST',revision:p.revision,models:[{...p,kind,name:p.model||p.name||'Model',responseType:p.responseType||'auto'}]});
                    records.push(migrated);modelIds.add(p.id);
                }catch{serviceMigrationSkipped++;}
            }
        }
        return records;
    }
    function validateServiceRecords(records){
        if(!Array.isArray(records))throw Error('Danh sách dịch vụ không hợp lệ');
        const next=records.map(normalizeServiceRecord),services=new Set(),models=new Set();
        for(const service of next){if(services.has(service.id))throw Error('ID dịch vụ bị trùng');services.add(service.id);for(const model of service.models){if(models.has(model.id))throw Error('ID model bị trùng');models.add(model.id);}}
        const routes=new Set();for(const service of next)for(const model of service.models)for(const kind of model.capabilities){const id=serviceRouteId(model,kind);if(routes.has(id))throw Error('ID tác vụ bị trùng');routes.add(id);}
        return next;
    }
    function serviceRouteId(model,kind){return kind===model.kind?model.id:model.id+'::'+kind;}
    let services=[];
    try{
        const saved=GM_getValue(serviceStorageKey,null);
        if(saved!==null){
            if(saved?.version!==2||!Array.isArray(saved.services))throw Error('Không đọc được cấu hình dịch vụ đã lưu');
            services=validateServiceRecords(saved.services);if(!saved.nativeTts){const ids=new Set(services.flatMap(s=>[s.id,...s.models.map(m=>m.id)]));services=validateServiceRecords([...services,...nativeTtsRecords().filter(s=>!ids.has(s.id)&&!s.models.some(m=>ids.has(m.id)))]);try{GM_setValue(serviceStorageKey,{...saved,services,nativeTts:true});}catch{}}serviceMigrationSkipped=serviceNumber(saved.migrationSkipped,0,0,1000000);serviceRegistryIssue=serviceMigrationNotice();
        }else{
            services=migrateServiceRecords();serviceRegistryIssue=serviceMigrationNotice();
            try{GM_setValue(serviceStorageKey,{version:2,services,nativeTts:true,migrationSkipped:serviceMigrationSkipped});}catch{serviceRegistryIssue=[serviceRegistryIssue,'Chưa lưu được cấu hình đã chuyển đổi; cấu hình cũ vẫn được giữ.'].filter(Boolean).join(' ');}
        }
    }catch(e){serviceRegistryIssue=e.message;}
    function serviceRecords(){return serviceClone(services);}
    function serviceModelLabel(service,model){return service.models?.length===1?service.name:model.name;}
    function flattenServiceModel(service,model,kind=model.kind){
        const label=serviceModelLabel(service,model);
        const peers=services.flatMap(s=>s.models.filter(m=>m.id!==model.id&&(m.capabilities||[m.kind]).includes(kind)&&serviceModelLabel(s,m)===label).map(m=>({service:s,model:m})));
        const qualified=label===service.name?label+' · '+(model.model||model.name):label+' · '+service.name;
        const duplicate=peers.some(({service:s,model:m})=>(label===s.name?label+' · '+(m.model||m.name):label+' · '+s.name)===qualified);
        return {...service,...model,...(kind!==model.kind?{template:'',responseType:'auto',responsePath:''}:{}),kind,id:serviceRouteId(model,kind),modelId:model.id,serviceId:service.id,serviceName:service.name,modelName:model.name,displayName:peers.length?qualified+(duplicate?' · '+model.id:''):label,name:service.name+' · '+model.name,apiKey:service.apiKeys?.[0]||'',revision:String(service.revision)+':'+String(model.revision),models:undefined};
    }
    function serviceProviders(kind){return services.flatMap(service=>service.models.filter(model=>!kind||(model.capabilities||[model.kind]).includes(kind)).map(model=>flattenServiceModel(service,model,kind||model.kind)));}
    function serviceProviderFor(id){
        if(!id)return undefined;
        for(const service of services)for(const model of service.models){
            if(model.id===id)return flattenServiceModel(service,model);
            for(const kind of model.capabilities||[])if(kind!==model.kind&&serviceRouteId(model,kind)===id)return flattenServiceModel(service,model,kind);
        }
        return undefined;
    }
    function onServiceRegistryChange(listener){serviceListeners.add(listener);return ()=>serviceListeners.delete(listener);}
    function saveServiceRecords(records){
        const next=validateServiceRecords(records);
        const routeVersions=records=>new Map(records.flatMap(s=>s.models.flatMap(m=>m.capabilities.map(k=>[serviceRouteId(m,k),String(s.revision)+':'+String(m.revision)]))));
        const before=routeVersions(services),after=routeVersions(next),changed=new Set([...before.keys(),...after.keys()].filter(id=>before.get(id)!==after.get(id)));
        GM_setValue(serviceStorageKey,{version:2,services:next,nativeTts:true,migrationSkipped:serviceMigrationSkipped});
        services=next;serviceRegistryIssue=serviceMigrationNotice();
        for(const listener of serviceListeners){try{listener({changed});}catch(e){console.warn('[Web Voice-over] Không cập nhật được giao diện dịch vụ:',e?.message||'Error');}}
    }


    // Compact editable JSON. The normalized registry remains the only runtime schema.
    // API keys and revision stamps are excluded; custom headers/templates may still contain credentials.
    function serviceConfigObject(record){
        const result={name:record.name,preset:record.type||record.preset};
        const json=v=>typeof v==='string'?JSON.parse(v):v;
        if(record.endpoint&&!['edge','speech','android'].includes(result.preset))result.endpoint=record.endpoint;
        if(record.keyRequired&&result.preset!=='android')result.keyRequired=true;
        if(record.method&&record.method!=='POST')result.method=record.method;
        if(record.proxy)result.proxy=record.proxy;
        if(record.headers)result.headers=json(record.headers);
        result.models=(record.models||[]).map(m=>{
            const a={};if(m.id)a.id=m.id;a.name=m.name;a.kind=m.kind;
            if(m.model)a.model=m.model;
            if(m.capabilities?.length>1)a.capabilities=m.capabilities;
            for(const k of ['voice','responsePath','audioMime','reasoning'])if(m[k])a[k]=m[k];
            if(m.format&&m.format!=='auto'&&result.preset!=='android')a.format=m.format;
            if(m.responseType&&m.responseType!=='auto'&&result.preset!=='android')a.responseType=m.responseType;
            if(m.template)a.template=json(m.template);
            if(m.sampleRate&&m.sampleRate!==24000)a.sampleRate=m.sampleRate;
            if(m.channels&&m.channels!==1)a.channels=m.channels;
            if(m.supportsReasoning)a.supportsReasoning=true;
            const prompts=Object.fromEntries(Object.entries(m.prompts||{}).filter(([,v])=>v));
            if(Object.keys(prompts).length)a.prompts=prompts;
            const defaults={rpm:0,tpm:0,concurrency:2,timeoutMs:30000};
            const limits=Object.fromEntries(Object.entries(m.limits||{}).filter(([k,v])=>v!==defaults[k]&&!(result.preset==='android'&&k==='concurrency'&&v===1)));
            if(Object.keys(limits).length)a.limits=limits;
            const requests={};
            for(const [k,v] of Object.entries(m.requests||{})){
                requests[k]={};
                for(const [key,value] of Object.entries(v))if(value&&!(key==='timeUnit'&&value==='s'))requests[k][key]=key==='template'?json(value):value;
            }
            if(Object.keys(requests).length)a.requests=requests;
            return a;
        });
        return result;
    }
    function serviceConfigText(record){return JSON.stringify(serviceConfigObject(record),null,2);}
    function serviceConfigDraft(text,previous,keys){
        let source;try{source=JSON.parse(text);}catch(e){throw Error('JSON không hợp lệ: '+e.message);}
        const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
        function fields(v,allowed,label){
            if(!object(v))throw Error(label+' phải là JSON object');
            for(const k of Object.keys(v))if(!allowed.includes(k))throw Error(label+': trường không được hỗ trợ '+k);
        }
        fields(source,['name','preset','type','transport','endpoint','keyRequired','method','proxy','headers','models'],'Dịch vụ');
        const type=source.preset||source.type;
        if(!Object.hasOwn(servicePresetTransport,type)||source.type&&source.preset&&source.type!==source.preset)throw Error('Preset không hợp lệ: openai, gemini, http, stv, android, edge, speech');
        if(source.transport&&source.transport!==servicePresetTransport[type])throw Error('Transport không tương thích với preset');
        if(typeof source.name!=='string'||!source.name.trim())throw Error('Nhập name của dịch vụ');
        if(!Array.isArray(source.models))throw Error('models phải là mảng');
        if(!source.models.length&&!previous)throw Error('Thêm ít nhất một model');
        if(source.models.length>100)throw Error('Tối đa 100 model mỗi dịch vụ');
        if(source.keyRequired!==undefined&&typeof source.keyRequired!=='boolean')throw Error('keyRequired phải là true hoặc false');
        if(source.method!==undefined&&!['GET','POST','PUT','PATCH','DELETE'].includes(source.method))throw Error('method không hợp lệ');
        const stringFields=(v,keys,label)=>{for(const k of keys)if(v[k]!==undefined&&typeof v[k]!=='string')throw Error(label+'.'+k+' phải là chuỗi');};
        const range=(v,k,min,max,label)=>{if(v[k]!==undefined&&(!Number.isInteger(v[k])||v[k]<min||v[k]>max))throw Error(label+'.'+k+' phải là số nguyên '+min+'–'+max);};
        stringFields(source,['name','preset','type','transport','endpoint','proxy','method'],'Dịch vụ');
        if(source.keyRequired&&!keys?.some(k=>String(k).trim())&&!['edge','speech'].includes(type))throw Error('Dịch vụ yêu cầu API key');
        const oldModels=new Map((previous?.models||[]).map(m=>[m.id,m]));
        const models=source.models.map((m,i)=>{
            const label='Model '+(i+1);
            fields(m,['id','name','kind','model','capabilities','voice','format','template','responseType','responsePath','audioMime','sampleRate','channels','prompts','limits','supportsReasoning','reasoning','requests'],label);
            if(m.id!==undefined&&(typeof m.id!=='string'||!m.id.trim()))throw Error(label+': id không hợp lệ');
            if(typeof m.name!=='string'||!m.name.trim())throw Error(label+': thiếu name');
            if(!serviceCapabilities.includes(m.kind))throw Error(label+': kind không hợp lệ');
            if(m.capabilities!==undefined&&(!Array.isArray(m.capabilities)||m.capabilities.some(c=>!serviceCapabilities.includes(c))))throw Error(label+': capabilities không hợp lệ');
            const old=oldModels.get(m.id);
            if(old&&old.kind!==m.kind)throw Error(label+': không đổi kind của ID đã có; tạo model mới để đổi chức năng chính');
            stringFields(m,['name','kind','model','voice','format','responseType','responsePath','audioMime','reasoning'],label);
            if(m.supportsReasoning!==undefined&&typeof m.supportsReasoning!=='boolean')throw Error(label+'.supportsReasoning phải là true hoặc false');
            range(m,'sampleRate',8000,192000,label);range(m,'channels',1,8,label);
            if(m.prompts!==undefined){fields(m.prompts,['single','batch','tts'],label+' prompts');stringFields(m.prompts,['single','batch','tts'],label+'.prompts');}
            if(m.limits!==undefined){fields(m.limits,['rpm','tpm','concurrency','timeoutMs'],label+' limits');for(const [k,min,max] of [['rpm',0,1000000],['tpm',0,1000000000],['concurrency',1,32],['timeoutMs',1000,300000]])range(m.limits,k,min,max,label+'.limits');}
            if(m.requests!==undefined){
                fields(m.requests,[...serviceCapabilities,...serviceAuxiliary],label+' requests');
                if(!['http','openai','gemini'].includes(type)&&Object.keys(m.requests).length)throw Error(label+': preset này không hỗ trợ request tùy chỉnh');
                for(const [k,v] of Object.entries(m.requests)){const at=label+'.requests.'+k;fields(v,['path','method','template','responseType','responsePath','timeUnit'],at);stringFields(v,['path','method','responseType','responsePath','timeUnit'],at);if(v.timeUnit!==undefined&&!['s','ms'].includes(v.timeUnit))throw Error(at+'.timeUnit phải là s hoặc ms');}
            }
            if(m.format!==undefined&&!['auto','mp3','wav','opus','pcm','aac','flac'].includes(m.format))throw Error(label+': format không hợp lệ');
            if(m.responseType!==undefined&&!['auto','json','text','binary','base64','url','pcm','srt','vtt'].includes(m.responseType))throw Error(label+': responseType không hợp lệ');
            const caps=[m.kind,...(m.capabilities||[])];
            if(caps.includes('subtitle')&&!m.requests?.subtitle)throw Error(label+': thiếu requests.subtitle');
            if(['openai','gemini'].includes(type)&&caps.some(c=>['translation','tts','image','asr','ocr'].includes(c))&&(typeof m.model!=='string'||!m.model.trim()))throw Error(label+': thiếu Model ID (model)');
            // New services pasted from another config receive fresh model IDs.
            const id=previous?m.id:undefined;
            const normalized=normalizeServiceModel({...m,id,revision:old?.revision||nextServiceRevision()},type);
            if(old&&JSON.stringify(normalized)!==JSON.stringify(old))normalized.revision=nextServiceRevision();
            return normalized;
        });
        const record=normalizeServiceRecord({...source,type,id:previous?.id||serviceId('service'),apiKeys:keys||[],models,revision:previous?.revision||nextServiceRevision()});
        // Model-only edits keep the connection revision, preserving unaffected model caches.
        if(previous){const connection=r=>{const {models,revision,...rest}=r;return JSON.stringify(rest);};if(connection(record)!==connection(previous))record.revision=nextServiceRevision();}
        return record;
    }
    // Shareable copy excludes literal configured keys and common credential fields.
    // Preserve template placeholders; the local editor itself is never modified.
    function serviceConfigShareText(text,keys=[]){
        let data;try{data=JSON.parse(text);}catch{throw Error('JSON không hợp lệ; sửa trước khi sao chép');}
        const secrets=keys.filter(Boolean);
        const clean=s=>{let result=s;for(const secret of secrets)for(const value of [secret,encodeURIComponent(secret)])if(value)result=result.split(value).join('[redacted]');
            return result.replace(/([?&](?:key|api_key|apikey|access_token|token|signature|sig)=)([^&#\s]+)/gi,(all,prefix,v)=>v.includes('{{')?all:prefix+'[redacted]').replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+/gi,'$1[redacted]');};
        function walk(v,key=''){
            if(typeof v==='string'){
                if(/authorization|api[-_]?key|token|secret|password|cookie|credential|signature/i.test(key)&&v&&!v.includes('{{'))return '[redacted]';
                return clean(v);
            }
            if(Array.isArray(v))return v.map(x=>walk(x,key));
            if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([k])=>!['apiKeys','apiKey'].includes(k)).map(([k,x])=>[k,walk(x,k)]));
            return v;
        }
        return JSON.stringify(walk(data),null,2);
    }
    function serviceConfigTemplate(preset){
        if(preset==='gemini')return gemini38TtsTemplate();
        if(preset==='edge')return {name:'Microsoft Edge TTS',type:'edge',models:[{name:'Mặc định',kind:'tts'}]};
        if(preset==='speech')return {name:'Web Speech',type:'speech',models:[{name:'Mặc định',kind:'tts'}]};
        if(preset==='android')return {name:'Android TTS Bridge',type:'android',models:[{name:'Mặc định',kind:'tts'}]};
        if(preset==='stv')return {name:'Sáng Tác Việt',type:'stv',endpoint:'https://sangtacviet.com/index.php?ngmar=trans&langhint=chinese',models:[{name:'Trung → Việt',kind:'translation'}]};
        if(preset==='subtitle')return {name:'Subtitle API',type:'http',endpoint:'https://api.example.com',models:[{name:'Phụ đề',kind:'subtitle',requests:{subtitle:{method:'GET',path:'/subtitles?url={{videoUrl}}',responseType:'json',responsePath:'data.cues'}}}]};
        if(preset==='http')return {name:'Custom HTTP',type:'http',endpoint:'https://api.example.com',models:[{name:'Model',kind:'translation',template:{text:'{{text}}'},responseType:'json',responsePath:'text'}]};
        return {name:'OpenAI-compatible',type:'openai',endpoint:'https://api.openai.com/v1',keyRequired:true,models:[{name:'Model',kind:'translation',model:'gpt-4o-mini'}]};
    }
