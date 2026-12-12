    const serviceKeyCursor=new Map();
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
