    // All translation models, including defaults, use the shared service registry.
    const customFor=id=>{const p=serviceProviderFor(id);return p?.kind==='translation'?p:null;};
    const usesChat=id=>{const p=customFor(id);return !!p&&p.type!=='stv';};
    function installCustomProviderEditor(){installServiceManager();}
    function requestCustomChat(p,input,callback,options={}){
        return requestServiceTextCallback(p,input,(err,text,raw,diagnostics={})=>{
            callback(err,text,raw,{provider:p.id,contextSent:false,...diagnostics});
        },options);
    }
