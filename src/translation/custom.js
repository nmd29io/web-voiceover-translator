    // Independent OpenAI-compatible provider registry. Credentials never enter page storage.
    const customStorageKey='wv-custom-providers-v1';
    let customProviders=[];
    try{const saved=GM_getValue(customStorageKey,[]);if(Array.isArray(saved))customProviders=saved.filter(p=>p&&typeof p.id==='string'&&p.id.startsWith('custom:')&&typeof p.name==='string'&&typeof p.endpoint==='string'&&typeof p.model==='string');}catch{}
    const customFor=id=>customProviders.find(p=>p.id===id);
    const usesChat=p=>isIndex(p)||!!customFor(p);
    function customEndpoint(value){
        const u=new URL(value.trim());
        if(u.username||u.password||u.hash)throw Error('URL không được chứa thông tin đăng nhập hoặc fragment');
        if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error('Dùng HTTPS hoặc HTTP localhost');
        u.pathname=u.pathname.replace(/\/+$/,'');
        if(!u.pathname.endsWith('/chat/completions'))u.pathname+=(u.pathname.endsWith('/v1')?'':'/v1')+'/chat/completions';
        return u.href;
    }
    function persistCustom(next){GM_setValue(customStorageKey,next);customProviders=next;}
    function installCustomProviderEditor(){
        const primary=$('primaryProvider'),fallback=$('fallbackProvider');
        const wrap=document.createElement('div');wrap.className='group';
        const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
        const heading=make('b','Provider tùy chỉnh'),list=make('div'),add=make('button','+ Thêm Provider'),form=make('div'),msg=make('small');
        wrap.append(heading,list,add,form,msg);fallback.closest('label').after(wrap);
        form.hidden=true;
        const fields={};
        for(const [k,title,type,placeholder] of [['name','Tên','text','Ollama'],['endpoint','API Endpoint','url','http://localhost:11434/v1'],['apiKey','API Key (tùy chọn)','password',''],['model','Model','text','qwen3:4b']]){
            const label=make('label',title),input=make('input');input.type=type;input.placeholder=placeholder;input.autocomplete='off';input.style.width='100%';label.append(input);form.append(label);fields[k]=input;
        }
        const save=make('button','Lưu'),cancel=make('button','Hủy'),test=make('button','Test API');form.append(save,cancel,test);let editId='',testSeq=0,testHandle=null;
        function stopTest(){testSeq++;testHandle?.abort();testHandle=null;test.disabled=false;}
        function readDraft(){const name=fields.name.value.trim(),model=fields.model.value.trim(),apiKey=fields.apiKey.value.trim();if(!name||!model)throw Error('Nhập tên và model');if(name.length>80||model.length>200)throw Error('Tên hoặc model quá dài');if(customProviders.some(p=>p.id!==editId&&p.name.toLowerCase()===name.toLowerCase()))throw Error('Tên đã tồn tại');return {id:editId||'custom:'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9),name,endpoint:customEndpoint(fields.endpoint.value),apiKey,model,revision:Date.now()};}
        function refreshOptions(initial=false){for(const sel of [primary,fallback]){const current=initial?localStorage.getItem('bili-ai-'+sel.id):sel.value;for(const o of [...sel.options])if(o.value.startsWith('custom:'))o.remove();for(const p of customProviders)sel.add(new Option(p.name,p.id));sel.value=[...sel.options].some(o=>o.value===current)?current:sel===primary?'index':'stv';try{localStorage.setItem('bili-ai-'+sel.id,sel.value);}catch{}}}
        function refreshList(){list.replaceChildren();for(const p of customProviders){const row=make('div');row.style.cssText='display:flex;gap:5px;align-items:center;flex-wrap:wrap';const name=make('span',p.name+' · '+p.model);name.style.flex='1';const edit=make('button','Sửa'),del=make('button','Xóa');edit.onclick=()=>open(p);del.onclick=()=>{if(!confirm('Xóa provider '+p.name+'?'))return;try{persistCustom(customProviders.filter(x=>x.id!==p.id));if(editId===p.id)close();refreshOptions();refreshList();invalidateTranslation();stop();reposition();wake();}catch{msg.textContent='Không lưu được provider';}};row.append(name,edit,del);list.append(row);}}
        function open(p){stopTest();editId=p?.id||'';for(const k of Object.keys(fields))fields[k].value=p?.[k]||'';form.hidden=false;msg.textContent='';}
        function close(){stopTest();form.hidden=true;editId='';for(const f of Object.values(fields))f.value='';}
        add.onclick=()=>open();cancel.onclick=close;
        save.onclick=()=>{try{const p=readDraft(),next=customProviders.filter(x=>x.id!==p.id);next.push(p);persistCustom(next);refreshOptions();refreshList();close();invalidateTranslation();stop();reposition();wake();msg.textContent='Đã lưu '+p.name;}catch(e){msg.textContent=e.message;}};
        test.onclick=()=>{try{const p=readDraft();stopTest();const seq=testSeq;test.disabled=true;msg.textContent='Đang kiểm tra...';testHandle=requestCustomChat(p,'Translate Hello into Vietnamese. Return only the translation.',(err,text)=>{if(seq!==testSeq)return;test.disabled=false;msg.textContent=err?'Lỗi: '+err:'OK: '+String(text).slice(0,100);});}catch(e){msg.textContent=e.message;}};
        refreshOptions(true);refreshList();
    }
    function requestCustomChat(p,input,callback){
        let done=false,req,timer;const start=performance.now();
        const finish=(err,text=null,raw='')=>{if(done)return;done=true;clearTimeout(timer);const d={provider:p.id,latencyMs:Math.round(performance.now()-start),contextSent:false};callback(err,text,raw,d);};
        const headers={'Content-Type':'application/json'};if(p.apiKey)headers.Authorization='Bearer '+p.apiKey;
        const payload=JSON.stringify({model:p.model,messages:[{role:'user',content:input}],stream:false});
        timer=setTimeout(()=>{finish('Timeout');req?.abort?.();},31000);
        try{req=GM_xmlhttpRequest({method:'POST',url:p.endpoint,anonymous:true,redirect:'error',headers,data:payload,timeout:30000,onload:r=>{if(r.status<200||r.status>=300)return finish('HTTP '+r.status);try{const text=JSON.parse(r.responseText).choices?.[0]?.message?.content;if(typeof text!=='string'||!text.trim())throw Error('Invalid response');finish(null,text,text);}catch{finish('Invalid response');}},onerror:()=>finish('Network error'),ontimeout:()=>finish('Timeout'),onabort:()=>finish('Aborted')});}catch{finish('Request failed');}
        return {abort(){if(done)return;done=true;clearTimeout(timer);req?.abort?.();}};
    }
