    const serviceTextLimit=2*1024*1024;
    function serviceArrayBuffer(value){if(Object.prototype.toString.call(value)==='[object ArrayBuffer]')return value;if(ArrayBuffer.isView(value))return value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);return null;}
    function serviceResponseText(r,limit=serviceTextLimit){let text;try{text=r.responseText;}catch{}if(typeof text==='string'&&text)return text;const bytes=serviceArrayBuffer(r.response);if(bytes)return new TextDecoder().decode(bytes.slice(0,limit));return typeof r.response==='string'?r.response:'';}
    function serviceContentType(r){return String(r.responseHeaders||'').match(/^content-type:\s*([^\r\n]+)/im)?.[1]?.trim()||'';}
    function serviceFailure(r,p){const raw=serviceResponseText(r);let message=raw;try{const j=JSON.parse(raw);message=j.error?.message||j.error_description||j.message||raw;}catch{}return serviceRedact('HTTP '+r.status+(message?' · '+String(message).replace(/<[^>]+>/g,' ').replace(/\s+/g,' '):''),p).slice(0,700);}
    function serviceHttp(p,request,signal,binary=false){return new Promise((resolve,reject)=>{
        let req,done=false,timer;const timeout=Math.max(1000,Math.min(300000,Number(p.limits?.timeoutMs)||60000));
        const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(value);};
        const abort=()=>{finish(serviceAbortError());req?.abort?.();};if(signal?.aborted)return abort();signal?.addEventListener('abort',abort,{once:true});
        const expire=()=>{finish(Error('Timeout sau '+Math.round(timeout/1000)+' giây'));req?.abort?.();};timer=setTimeout(expire,timeout+1000);
        try{req=GM_xmlhttpRequest({method:request.method,url:request.url,headers:request.headers,data:request.data,anonymous:true,redirect:'error',responseType:binary?'arraybuffer':'text',timeout,
            onload:r=>{if(done)return;if(r.status<200||r.status>=300){const error=Error(serviceFailure(r,p));error.status=Number(r.status);error.credentialError=request.credentialError!==false;const retry=String(r.responseHeaders||'').match(/^retry-after:\s*([^\r\n]+)/im)?.[1]?.trim();if(retry){const seconds=Number(retry),date=Date.parse(retry);if(/^\d+$/.test(retry)&&Number.isFinite(seconds))error.retryAfterMs=seconds*1000;else if(/[A-Za-z]{3}/.test(retry)&&Number.isFinite(date))error.retryAfterMs=Math.max(0,date-Date.now());}return finish(error);}const bytes=serviceArrayBuffer(r.response);if(bytes?.byteLength>(binary?serviceAudioLimit*1.5:serviceTextLimit)||!binary&&serviceResponseText(r).length>serviceTextLimit)return finish(Error('Phản hồi quá lớn'));finish(null,r);},
            onerror:()=>finish(Error('Network error: kiểm tra endpoint, proxy và quyền kết nối của userscript')),ontimeout:expire,onabort:()=>finish(serviceAbortError())});}
        catch(e){finish(Error(serviceRedact(e.message||String(e),p)));}
    });}
