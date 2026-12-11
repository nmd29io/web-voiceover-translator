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

        // Capture only subtitle-shaped responses already requested by the page.
        const network=new Map(), MAX=5*1024*1024, MAX_TRACKS=24;
        let scope=location.href, boundKey=null, epoch=0;
        function syncScope(){if(scope!==location.href){scope=location.href;network.clear();boundKey=null;epoch++;}const v=selectVideo();if(v){const k=identity(v);if(boundKey&&boundKey!==k){network.clear();epoch++;}boundKey=k;}return epoch;}
        function candidate(url,type=''){return !/thumbnail|storyboard|sprite|thumb\.vtt|preview\.vtt/i.test(url)&&(/\.(vtt|srt)(?:[?#]|$)|subtitle|caption|timedtext|[?&](?:fmt|format)=(?:vtt|srt)/i.test(url)||/text\/vtt|subrip/i.test(type));}
        function parseTimedText(raw){
            const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
            if(/xywh=/i.test(text)||/X-TIMESTAMP-MAP/i.test(text))return [];
            const stamp=v=>{const a=v.replace(',','.').split(':').map(Number);return a.reduce((n,x)=>n*60+x,0);};
            const cues=[];
            for(const block of text.split(/\n[ \t]*\n/)){
                const lines=block.split('\n');if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0]))continue;
                const i=lines.findIndex(l=>/^\s*(?:\d+:)?\d{2}:\d{2}[.,]\d{3}\s*-->/.test(l));
                if(i<0)continue;
                const match=lines[i].match(/^\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(?:\s|$)/);
                if(!match)continue;
                const start=stamp(match[1]),end=stamp(match[2]);
                const body=lines.slice(i+1).join('\n').replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&nbsp;':' ','&lrm;':'','&rlm;':''})[x]).trim();
                if(Number.isFinite(start)&&Number.isFinite(end)&&end>start&&body)cues.push({id:cues.length,start,end,text:body});
            }
            return cues;
        }
        function accept(url,text,ticket){
            if(ticket!==syncScope()||typeof text!=='string'||text.length>MAX)return;
            const cues=parseTimedText(text);if(!cues.length)return;
            let name='',lan='und';try{
                const u=new URL(url,location.href),part=decodeURIComponent(u.pathname.split('/').pop()||'').replace(/\.(srt|vtt)$/i,'');
                const hint=u.searchParams.get('lang')||u.searchParams.get('language')||u.searchParams.get('locale')||u.searchParams.get('srclang')||'';
                name=u.searchParams.get('label')||u.searchParams.get('name')||part;
                lan=languageFromLabel(hint)||'und';if(lan==='und')lan=languageFromLabel(name);
                if(lan==='und'){for(const token of part.split(/[._ -]/).reverse()){const x=normalizeLanguage(token);if(x!=='und'){lan=x;break;}}}
                if(!name||/^[\da-f-]{12,}$/i.test(name)||/^(subtitle|subtitles|caption|captions|track)$/i.test(name))name='';
            }catch{}
            const format=text.trimStart().startsWith('WEBVTT')?'VTT':'SRT';
            const detectedLang=lan==='und'?inferSubtitleLanguage(cues):'und';
            network.set(url,{lan,detectedLang:detectedLang==='und'?'':detectedLang,lan_doc:name||'Phụ đề '+format,source:'Network '+format,cues});
            while(network.size>MAX_TRACKS)network.delete(network.keys().next().value);
        }
        if(!['www.bilibili.com','m.bilibili.com'].includes(location.hostname)){
            const fetch0=pageWindow.fetch;
            if(typeof fetch0==='function')pageWindow.fetch=function(...args){
                const ticket=syncScope();
                return fetch0.apply(this,args).then(res=>{
                    try{const url=res.url||args[0]?.url||String(args[0]),type=res.headers.get('content-type')||'';
                    if(res.ok&&candidate(url,type)&&Number(res.headers.get('content-length')||0)<=MAX){
                        const reader=res.clone().body?.getReader();
                        if(reader)(async()=>{let size=0,text='';const decoder=new TextDecoder();try{while(true){const {done,value}=await reader.read();if(done){accept(url,text+decoder.decode(),ticket);break;}size+=value.byteLength;if(size>MAX||ticket!==epoch){reader.cancel().catch(()=>{});break;}text+=decoder.decode(value,{stream:true});}}finally{reader.releaseLock();}})().catch(()=>{});
                    }}catch{}return res;
                });
            };
            const X=pageWindow.XMLHttpRequest,open=X?.prototype.open,send=X?.prototype.send,urls=new WeakMap();
            if(open&&send){X.prototype.open=function(method,url,...args){urls.set(this,String(url));return open.call(this,method,url,...args);};X.prototype.send=function(...args){const ticket=syncScope();this.addEventListener('load',async()=>{try{const url=this.responseURL||urls.get(this),type=this.getResponseHeader('content-type')||'';if(this.status<200||this.status>=300||!candidate(url,type))return;let text='';if(!this.responseType||this.responseType==='text')text=this.responseText;else if(this.responseType==='arraybuffer'&&this.response?.byteLength<=MAX)text=new TextDecoder().decode(this.response);else if(this.responseType==='blob'&&this.response?.size<=MAX)text=await this.response.text();accept(url,text,ticket);}catch{}},{once:true});return send.apply(this,args);};}
        }
        const trackList=v=>Array.from(v?.textTracks||[]).filter(t=>['subtitles','captions'].includes(t.kind));
        const clean=c=>{if(typeof c.getCueAsHTML==='function')return c.getCueAsHTML().textContent.trim();return String(c.text||'').trim();};
        return {
            id:'html5',selectVideo,describe:info=>info.title+' | Universal'+(window!==window.top?' · iframe':''),capture:()=>{syncScope();return trackList(selectVideo()).length+' native · '+network.size+' network tracks';},resetCapture:()=>syncScope(),key:()=>identity(selectVideo()),
            async getMedia(valid){const v=selectVideo();if(!v||!valid())throw Error('Không có video HTML5 đang hiển thị');return {key:identity(v),video:v,title:document.title,duration:v.duration,tags:[],description:''};},
            async getTracks(info,{valid}){for(let i=0;i<15&&!trackList(info.video).length&&!network.size;i++){if(!valid()||identity(selectVideo())!==info.key)throw Error('Stale media');await new Promise(r=>setTimeout(r,200));}if(!valid()||identity(selectVideo())!==info.key)throw Error('Stale media');syncScope();return [...trackList(info.video).map(t=>({lan:normalizeLanguage(t.language)||'und',lan_doc:t.label||'Phụ đề HTML5',source:'HTML5',native:t,identity:info.key})),...Array.from(network.values(),t=>({...t,identity:info.key}))];},
            async getCues(track,info){syncScope();if(track.cues){if(track.identity!==info.key||identity(selectVideo())!==info.key)throw Error('Stale network track');return track.cues;}if(track.identity!==info.key||identity(selectVideo())!==info.key||!trackList(info.video).includes(track.native))throw Error('Stale track');const t=track.native,old=t.mode;try{if(old==='disabled')t.mode='hidden';for(let i=0;i<60&&!t.cues?.length;i++){await new Promise(r=>setTimeout(r,100));if(identity(selectVideo())!==info.key)throw Error('Stale media');}if(identity(selectVideo())!==info.key||!trackList(info.video).includes(t))throw Error('Stale track');return Array.from(t.cues||[],(c,id)=>({id,start:c.startTime,end:c.endTime,text:clean(c)}));}finally{if(old==='disabled'&&t.mode==='hidden')t.mode=old;}}
        };
    })();
