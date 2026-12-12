    // Two bounded slots per origin: original audio and resumable transcription.
    // IndexedDB failure must never prevent a manually requested transcription.
    async function asrCacheAccess(key,value){
        if(typeof indexedDB==='undefined')return null;
        let db;try{
            db=await new Promise((resolve,reject)=>{const req=indexedDB.open('wv-asr-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('slots');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('ASR cache blocked'));});
            return await new Promise((resolve,reject)=>{const write=value!==undefined,tx=db.transaction('slots',write?'readwrite':'readonly'),store=tx.objectStore('slots'),req=write?store.put(value,key):store.get(key);tx.oncomplete=()=>resolve(write?true:req.result||null);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
        }catch{return null;}finally{db?.close();}
    }
