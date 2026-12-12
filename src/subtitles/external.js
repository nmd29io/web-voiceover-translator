    // Explicit Subtitle API source: one selected model and one cached attempt per media/configuration.
    let subtitleApiController=null,subtitleApiCache=null,subtitleApiEpoch=0;
    function cancelSubtitleApi(){subtitleApiEpoch++;subtitleApiController?.abort();subtitleApiController=null;subtitleApiCache=null;}
    function subtitleApiContext(info){
        const url=new URL(location.href);url.hash='';url.username='';url.password='';
        // Only keep ordinary video identifiers; do not send arbitrary signed or session query parameters.
        for(const name of [...url.searchParams.keys()])if(!['v','p','t','id','video','video_id','bvid','aid','cid','episode','ep'].includes(name))url.searchParams.delete(name);
        // Never include a media URL or cookies automatically.
        return {videoUrl:url.href,videoId:info.bvid||info.aid||'',cid:info.cid||'',sourceLanguage:'',targetLanguage:targetLanguage()};
    }
    async function externalSubtitleTrack(info,key,valid,force=false){
        const id=$('wvSubtitleProvider')?.value,p=serviceProviderFor(id);
        if(!p||p.kind!=='subtitle'||!p.requests?.subtitle)return null;
        const signature=JSON.stringify([key,id,p.revision,targetLanguage()]);
        if(!force&&subtitleApiCache?.signature===signature){if(!subtitleApiCache.track&&subtitleApiCache.error)status(subtitleApiCache.error);return subtitleApiCache.track;}
        subtitleApiController?.abort();const ctrl=new AbortController(),epoch=++subtitleApiEpoch;subtitleApiController=ctrl;
        subtitleApiCache={signature,track:null};
        const current=()=>valid()&&epoch===subtitleApiEpoch&&!ctrl.signal.aborted&&$('wvSubtitleProvider')?.value===id;
        try{
            status('Đang lấy phụ đề qua '+p.displayName+'…');
            const data=await requestServiceData(p,'subtitle',subtitleApiContext(info),ctrl.signal);
            if(!current())return null;
            const cues=serviceSubtitleCues(data,p.requests.subtitle.timeUnit,p.requests.subtitle.cueFields);
            let hash=2166136261;for(const cue of cues){const value=JSON.stringify([cue.start,cue.end,cue.text]);for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);}
            const track={uid:'external:'+id,revision:p.revision+':'+(hash>>>0).toString(36),identity:key,externalApi:true,lan:'und',lan_doc:p.displayName,source:'API phụ đề',cues};
            subtitleApiCache={signature,track};if(typeof serviceProblemClear==='function')serviceProblemClear('subtitle',p);return track;
        }catch(e){if(current()){const error='API phụ đề: '+serviceRedact(e.message,p);subtitleApiCache={signature,track:null,error};if(typeof serviceProblem==='function')serviceProblem('subtitle',p,e);if(typeof traceEvent==='function')traceEvent({kind:'subtitle',level:'error',provider:p,message:error});status(error);}return null;}
        finally{if(subtitleApiController===ctrl)subtitleApiController=null;}
    }
