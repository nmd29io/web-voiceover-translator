    const provider=id=>$(id)?.value||'';
    const isIndex=p=>serviceProviderFor(p)?.serviceId==='builtin:index';
    const modelFor=p=>serviceProviderFor(p)?.model||'';
    const translations = new Map(), pending = new Map();
