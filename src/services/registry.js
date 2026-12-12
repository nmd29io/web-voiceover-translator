    // Shared service/model registry. Credentials stay in userscript storage.
    const serviceStorageKey='wv-services-v2';
    const serviceListeners=new Set();
    let serviceRegistryIssue='',serviceMigrationSkipped=0,serviceRevision=Date.now();
    const serviceId=prefix=>prefix+':'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
    const nextServiceRevision=()=>++serviceRevision;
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
        // A saved edit is an explicit repair of these routes; stale permanent errors
        // must not survive the new configuration or affect untouched models.
        if(typeof resetServiceHealth==='function')for(const id of changed)resetServiceHealth(id);
        for(const listener of serviceListeners){try{listener({changed});}catch(e){console.warn('[Web Voice-over] Không cập nhật được giao diện dịch vụ:',e?.message||'Error');}}
    }


