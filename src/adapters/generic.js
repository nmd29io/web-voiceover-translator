    // Native HTML5 subtitles, including open shadow roots.
    const genericAdapter = (()=>{
        const ids=new WeakMap(); let serial=0, selected=null;
        function videos(root=document){const out=[...root.querySelectorAll('video')];for(const el of root.querySelectorAll('*'))if(el.shadowRoot)out.push(...videos(el.shadowRoot));return out;}
        function selectVideo(){
            const list=videos().filter(v=>v.isConnected);
            const score=v=>{const r=v.getBoundingClientRect();const area=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0))*Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));return area+(area&&!v.paused&&!v.ended?1e9:0);};
            list.sort((a,b)=>score(b)-score(a));
            if(selected&&list.includes(selected)&&!selected.paused&&!selected.ended&&score(selected)>0)return selected;
            selected=list.find(v=>score(v)>0)||null;return selected;
        }
        function identity(v){if(!v)return location.href+'|no-video';if(!ids.has(v))ids.set(v,++serial);return JSON.stringify([location.href,ids.get(v),v.currentSrc||v.src]);}
        const trackList=v=>Array.from(v?.textTracks||[]).filter(t=>['subtitles','captions'].includes(t.kind));
        const clean=c=>{if(typeof c.getCueAsHTML==='function')return c.getCueAsHTML().textContent.trim();return String(c.text||'').trim();};
        return {
            id:'html5',selectVideo,describe:info=>info.title+' | HTML5',capture:()=>trackList(selectVideo()).length+' native tracks',resetCapture:()=>{},key:()=>identity(selectVideo()),
            async getMedia(valid){const v=selectVideo();if(!v||!valid())throw Error('Không có video HTML5 đang hiển thị');return {key:identity(v),video:v,title:document.title,duration:v.duration,tags:[],description:''};},
            async getTracks(info,{valid}){for(let i=0;i<15&&!trackList(info.video).length;i++){if(!valid()||identity(selectVideo())!==info.key)throw Error('Stale media');await new Promise(r=>setTimeout(r,200));}if(!valid()||identity(selectVideo())!==info.key)throw Error('Stale media');return trackList(info.video).map(t=>({lan:t.language,lan_doc:t.label,source:'HTML5',native:t,identity:info.key}));},
            async getCues(track,info){if(track.identity!==info.key||identity(selectVideo())!==info.key||!trackList(info.video).includes(track.native))throw Error('Stale track');const t=track.native,old=t.mode;try{if(old==='disabled')t.mode='hidden';for(let i=0;i<60&&!t.cues?.length;i++){await new Promise(r=>setTimeout(r,100));if(identity(selectVideo())!==info.key)throw Error('Stale media');}if(identity(selectVideo())!==info.key||!trackList(info.video).includes(t))throw Error('Stale track');return Array.from(t.cues||[],(c,id)=>({id,start:c.startTime,end:c.endTime,text:clean(c)}));}finally{if(old==='disabled'&&t.mode==='hidden')t.mode=old;}}
        };
    })();
