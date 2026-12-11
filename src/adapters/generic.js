    // Experimental native HTML5 adapter.
    const genericAdapter = (()=>{
        const ids=new WeakMap(); let serial=0;
        const selectVideo=()=>[...document.querySelectorAll('video')].sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0]||null;
        function identity(v){if(!v)return location.href+'|no-video';if(!ids.has(v))ids.set(v,++serial);return JSON.stringify([location.href,ids.get(v),v.currentSrc||v.src]);}
        return {
            id:'html5', selectVideo, describe:info=>`${info.title} | HTML5`, capture:()=> 'Native TextTrack', resetCapture:()=>{}, key:()=>identity(selectVideo()),
            async getMedia(valid){const v=selectVideo();if(!v||!valid())throw Error('No active video');return {key:identity(v),video:v,title:document.title,duration:v.duration,tags:[],description:''};},
            async getTracks(info,{valid}){if(!valid()||identity(selectVideo())!==info.key)throw Error('Stale media');return Array.from(info.video.textTracks).filter(t=>['subtitles','captions'].includes(t.kind)).map(t=>({lan:t.language,lan_doc:t.label,source:'HTML5',native:t,identity:info.key}));},
            async getCues(track,info){if(track.identity!==info.key||identity(selectVideo())!==info.key||!Array.from(info.video.textTracks).includes(track.native))throw Error('Stale track');const t=track.native,old=t.mode;try{if(old==='disabled')t.mode='hidden';for(let i=0;i<40&&!t.cues?.length;i++){await new Promise(r=>setTimeout(r,100));if(identity(selectVideo())!==info.key)throw Error('Stale media');}if(identity(selectVideo())!==info.key)throw Error('Stale media');return Array.from(t.cues||[],(c,id)=>({id,start:c.startTime,end:c.endTime,text:String(c.text||'').trim()}));}finally{if(old==='disabled'&&t.mode==='hidden')t.mode=old;}}
        };
    })();
