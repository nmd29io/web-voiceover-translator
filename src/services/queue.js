    const serviceQueues=new Map();
    function serviceAbortError(){const e=Error('Aborted');e.name='AbortError';return e;}
    function serviceWithSlot(p,text,signal,run){
        if(signal?.aborted)return Promise.reject(serviceAbortError());
        if(!serviceHealthStatus(p).available)return Promise.reject(serviceUnavailableError(p));
        const id=(p.serviceId||'')+'|'+(p.modelId||p.id),limits=p.limits||{},rpm=Math.max(0,Number(limits.rpm)||0),tpm=Math.max(0,Number(limits.tpm)||0),concurrency=Math.max(1,Number(limits.concurrency)||4),tokens=Math.max(1,Math.ceil(String(text).length/4));
        if(tpm&&tokens>tpm)return Promise.reject(Error('Nội dung vượt TPM đã đặt (ước lượng token); tăng giới hạn hoặc giảm batch'));
        let queue=serviceQueues.get(id);if(!queue){queue={active:0,jobs:[],history:[],timer:null};serviceQueues.set(id,queue);}
        return new Promise((resolve,reject)=>{
            const job={provider:p,started:false,signal,run,resolve,reject,rpm,tpm,concurrency,tokens,abort:null};
            job.abort=()=>{if(job.started)return;const index=queue.jobs.indexOf(job);if(index>=0)queue.jobs.splice(index,1);signal?.removeEventListener('abort',job.abort);reject(serviceAbortError());serviceDrain(queue);};
            signal?.addEventListener('abort',job.abort,{once:true});queue.jobs.push(job);serviceDrain(queue);
        });
    }
    function serviceDrain(queue){
        clearTimeout(queue.timer);queue.timer=null;
        const now=Date.now();queue.history=queue.history.filter(x=>now-x.time<60000);
        while(queue.jobs.length){
            const job=queue.jobs[0];if(job.signal?.aborted){queue.jobs.shift();job.signal.removeEventListener('abort',job.abort);job.reject(serviceAbortError());continue;}
            if(!serviceHealthStatus(job.provider).available){queue.jobs.shift();job.signal?.removeEventListener('abort',job.abort);job.reject(serviceUnavailableError(job.provider));continue;}
            if(queue.active>=job.concurrency)return;
            if(job.rpm&&queue.history.length>=job.rpm||job.tpm&&queue.history.reduce((n,x)=>n+x.tokens,0)+job.tokens>job.tpm){
                queue.timer=setTimeout(()=>serviceDrain(queue),Math.max(1,Math.min(60000,60001-(now-(queue.history[0]?.time||now)))));return;
            }
            queue.jobs.shift();job.started=true;queue.active++;job.signal?.removeEventListener('abort',job.abort);
            const charge={time:Date.now(),tokens:job.tokens};let token;
            try{token=serviceHealthTake(job.provider);}catch(error){queue.active--;job.reject(error);continue;}queue.history.push(charge);
            Promise.resolve().then(()=>{if(job.signal?.aborted)throw serviceAbortError();return job.run(token.key,charge);}).then(value=>{serviceHealthFinish(token);job.resolve(value);},error=>{serviceHealthFinish(token,error);job.reject(error);}).finally(()=>{queue.active--;serviceDrain(queue);});
        }
    }
