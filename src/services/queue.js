    const serviceQueues=new Map();
    function serviceAbortError(){const e=Error('Aborted');e.name='AbortError';e.requestSent=false;return e;}
    function serviceWithSlot(p,text,signal,run,options={}){
        if(signal?.aborted)return Promise.reject(serviceAbortError());
        if(!serviceHealthStatus(p).available)return Promise.reject(serviceUnavailableError(p));
        const id=(p.serviceId||'')+'|'+(p.modelId||p.id),limits=p.limits||{},rpm=Math.max(0,Number(limits.rpm)||0),tpm=Math.max(0,Number(limits.tpm)||0),concurrency=Math.max(1,Number(limits.concurrency)||4),tokens=Math.max(1,Math.ceil(String(text).length/4));
        if(tpm&&tokens>tpm)return Promise.reject(Object.assign(Error('Nội dung vượt TPM đã đặt (ước lượng token); tăng giới hạn hoặc giảm batch'),{code:'CONFIG_ERROR',retryable:false,requestSent:false}));
        let queue=serviceQueues.get(id);if(!queue){queue={active:0,jobs:[],history:[],timer:null};serviceQueues.set(id,queue);}
        return new Promise((resolve,reject)=>{
            const traceId=typeof traceBegin==='function'?traceBegin({kind:options.kind||p.kind,provider:p,name:options.name||'Tác vụ dịch vụ',scope:'operation',parentId:options.traceId,phase:'queue'}):null;
            const job={provider:p,started:false,signal,run,resolve,reject,rpm,tpm,concurrency,tokens,poll:options.poll===true,abort:null,traceId};
            job.abort=()=>{if(job.started)return;const index=queue.jobs.indexOf(job);if(index>=0)queue.jobs.splice(index,1);signal?.removeEventListener('abort',job.abort);serviceQueueTraceEnd(job,serviceAbortError());reject(serviceAbortError());serviceDrain(queue);};
            signal?.addEventListener('abort',job.abort,{once:true});queue.jobs.push(job);serviceDrain(queue);
        });
    }
    function serviceQueueTraceEnd(job,error){
        if(typeof traceEnd!=='function'||!job.traceId)return;const kind=error?serviceErrorKind(error):'';
        traceEnd(job.traceId,!error?'success':kind==='abort'?'abort':kind==='cooldown'?'deferred':'error',{error:error?serviceRedact(error.message||String(error),job.provider):undefined,status:error?.status});
    }
    function serviceDrain(queue){
        clearTimeout(queue.timer);queue.timer=null;
        const now=Date.now();queue.history=queue.history.filter(x=>now-x.time<60000);
        while(queue.jobs.length){
            // Give accepted jobs at most two consecutive passes over queued submissions.
            const first=queue.jobs[0];
            if(queue.active>=first.concurrency)return;
            const preferPoll=(queue.pollBurst||0)<2;
            const preferred=queue.jobs.findIndex(item=>item.poll===preferPoll);
            if(preferred>0)queue.jobs.unshift(queue.jobs.splice(preferred,1)[0]);
            const job=queue.jobs[0];if(job.signal?.aborted){queue.jobs.shift();job.signal.removeEventListener('abort',job.abort);serviceQueueTraceEnd(job,serviceAbortError());job.reject(serviceAbortError());continue;}
            if(!serviceHealthStatus(job.provider).available){queue.jobs.shift();job.signal?.removeEventListener('abort',job.abort);const error=serviceUnavailableError(job.provider);serviceQueueTraceEnd(job,error);job.reject(error);continue;}
            if(queue.active>=job.concurrency)return;
            if(job.rpm&&queue.history.length>=job.rpm||job.tpm&&queue.history.reduce((n,x)=>n+x.tokens,0)+job.tokens>job.tpm){
                queue.timer=setTimeout(()=>serviceDrain(queue),Math.max(1,Math.min(60000,60001-(now-(queue.history[0]?.time||now)))));return;
            }
            queue.jobs.shift();queue.pollBurst=job.poll?Math.min(2,(queue.pollBurst||0)+1):0;job.started=true;queue.active++;job.signal?.removeEventListener('abort',job.abort);
            const charge={time:Date.now(),tokens:job.tokens,traceId:job.traceId};let token;
            try{token=serviceHealthTake(job.provider);}catch(error){queue.active--;serviceQueueTraceEnd(job,error);job.reject(error);continue;}queue.history.push(charge);
            Promise.resolve().then(()=>{if(job.signal?.aborted)throw serviceAbortError();if(typeof tracePhase==='function')tracePhase(job.traceId,'execute');return job.run(token.key,charge);}).then(value=>{serviceHealthFinish(token);serviceQueueTraceEnd(job);job.resolve(value);},error=>{serviceHealthFinish(token,error);serviceQueueTraceEnd(job,error);job.reject(error);}).finally(()=>{queue.active--;serviceDrain(queue);});
        }
    }
