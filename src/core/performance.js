    // Runtime measurements are independent of the optional diagnostic history.
    const perfGroups=new Map(),perfActive=new Map();
    function perfClock(){return typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();}
    function perfGroupKey(meta){return JSON.stringify([meta.kind||'local',meta.service||'',meta.model||'',meta.scope||'operation',meta.method||'',meta.metric||'']);}
    function perfBegin(id,meta){
        if(!id)return;const key=perfGroupKey(meta);perfActive.set(id,{key,metric:meta.metric||'',method:meta.method||'',kind:meta.kind||'local',service:meta.service||'',model:meta.model||'',scope:meta.scope||'operation'});
        // Diagnostics never retain an unbounded set after a failed integration.
        if(perfActive.size>512)perfActive.delete(perfActive.keys().next().value);
    }
    function perfObserve(span){
        perfActive.delete(span.id);const key=perfGroupKey(span);let group=perfGroups.get(key);
        if(!group){group={metric:span.metric||'',method:span.method||'',kind:span.kind||'local',service:span.service||'',model:span.model||'',scope:span.scope||'operation',count:0,errors:0,aborts:0,deferred:0,total:0,samples:[],last:0};perfGroups.set(key,group);}
        const duration=Math.max(0,Number(span.duration)||0);group.last=Number(span.end)||perfClock();
        if(span.state==='success'){group.count++;group.total+=duration;group.samples.push(duration);if(group.samples.length>128)group.samples.shift();}
        else if(span.state==='error')group.errors++;else if(span.state==='abort')group.aborts++;else if(span.state==='deferred')group.deferred++;
        if(perfGroups.size>128)perfGroups.delete(perfGroups.keys().next().value);
    }
    function perfSnapshot(){
        const active=[...perfActive.values()],groups=[...perfGroups.entries()].map(([key,g])=>{
            const sorted=g.samples.slice().sort((a,b)=>a-b),percentile=q=>sorted.length?sorted[Math.max(0,Math.ceil(sorted.length*q)-1)]:null;
            return {metric:g.metric,method:g.method,kind:g.kind,service:g.service,model:g.model,scope:g.scope,count:g.count,errors:g.errors,aborts:g.aborts,deferred:g.deferred,mean:g.count?g.total/g.count:null,p50:percentile(.5),p95:percentile(.95),sampleCount:sorted.length,active:active.filter(x=>x.key===key).length,last:g.last};
        });
        for(const a of active)if(!groups.some(g=>perfGroupKey(g)===a.key))groups.push({metric:a.metric,method:a.method,kind:a.kind,service:a.service,model:a.model,scope:a.scope,count:0,errors:0,aborts:0,deferred:0,mean:null,p50:null,p95:null,sampleCount:0,active:active.filter(x=>x.key===a.key).length,last:0});
        return {groups,active:active.length,now:perfClock()};
    }
