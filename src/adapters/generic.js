    // Native HTML5 subtitles, including open shadow roots.
    const genericAdapter = (()=>{
        const ids=new WeakMap(),nativeIds=new WeakMap(),nativeRevisions=new WeakMap(),listeners=new Set(),nativeListeners=new Map();let serial=0,trackSerial=0,selected=null,watchedVideo=null,watchCleanup=[],lastNativeSignature='';
        const notify=()=>{for(const fn of listeners)try{fn();}catch{}};
        const fingerprint=value=>{let n=2166136261;for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);return (n>>>0).toString(36);};
        let videoCandidates=[],selectionDirty=true,nextSelectionScan=0,selectionLocation=location.href;
        const observedVideoRoots=new WeakSet();let videoTreeObserver=null;
        function observeVideoRoot(root){if(videoTreeObserver&&!observedVideoRoots.has(root)){observedVideoRoots.add(root);videoTreeObserver.observe(root,{childList:true,subtree:true});}}
        function videos(root=document){observeVideoRoot(root);const out=[...root.querySelectorAll('video')];for(const el of root.querySelectorAll('*'))if(el.shadowRoot)out.push(...videos(el.shadowRoot));return out;}
        if(typeof MutationObserver==='function'&&!['www.bilibili.com','m.bilibili.com'].includes(location.hostname)){
            videoTreeObserver=new MutationObserver(records=>{
                if(selected&&!selected.isConnected)selectionDirty=true;
                for(const record of records)for(const node of record.addedNodes){
                    if(node.nodeType!==1||node.id==='wv-overlay'||node.dataset?.wvCaption)continue;
                    if(node.matches?.('video')||node.shadowRoot||node.querySelector?.('video')){selectionDirty=true;break;}
                }
            });
            observeVideoRoot(document);
        }
        document.addEventListener?.('playing',e=>{if(e.target?.tagName==='VIDEO'&&e.target!==selected){selectionDirty=true;nextSelectionScan=0;}},true);
        document.addEventListener?.('visibilitychange',()=>{if(!document.hidden){selectionDirty=true;nextSelectionScan=0;}},true);
        let userSelected=null;
        function chooseFromGesture(e){
            if(document.hidden||!e.isTrusted||e.composedPath().some(n=>n?.id==='wv-overlay'))return;
            const path=e.composedPath();let candidate=path.find(n=>n?.tagName==='VIDEO');
            if(!candidate){const player=path.find(n=>n?.matches?.('.plyr,.video-js,.jwplayer,.shaka-video-container,.dplayer,.bpx-player-container,[data-player]'));const found=player?[...player.querySelectorAll('video')]:[];if(found.length===1)candidate=found[0];}
            if(!candidate||!candidate.isConnected||candidate===selected)return;
            userSelected=candidate;selectionDirty=true;nextSelectionScan=0;notify();if(typeof wake==='function')wake();
        }
        document.addEventListener?.('pointerdown',chooseFromGesture,{capture:true,passive:true});
        document.addEventListener?.('touchstart',chooseFromGesture,{capture:true,passive:true});
        function selectVideo(){
            // Preserve the current playing media when offscreen/locked. Never measure
            // layout or walk the document on every cue, request or timer callback.
            if(document.hidden&&selected?.isConnected&&!selected.ended)return selected;
            if(userSelected?.isConnected&&!document.hidden){selected=userSelected;userSelected=null;selectionLocation=location.href;selectionDirty=false;nextSelectionScan=performance.now()+2000;return selected;}
            userSelected=null;
            if(selected?.isConnected&&!selected.ended&&(!selected.paused||document.hidden)&&selectionLocation===location.href&&!selectionDirty)return selected;
            const now=performance.now();
            if(!selectionDirty&&now<nextSelectionScan&&selectionLocation===location.href&&(!selected||selected.isConnected))return selected;
            if(selectionLocation!==location.href)selectionDirty=true;
            if(selectionDirty||now>=nextSelectionScan)videoCandidates=videos();
            selectionDirty=false;selectionLocation=location.href;nextSelectionScan=now+(document.hidden?15000:2000);
            const list=videoCandidates.filter(v=>v.isConnected);
            if(document.hidden&&selected?.isConnected&&!selected.ended)return selected;
            const score=v=>{const r=v.getBoundingClientRect();const area=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0))*Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));return area+(area&&!v.paused&&!v.ended?1e9:0);};
            const ranked=list.map(v=>({v,score:score(v)})).sort((a,b)=>b.score-a.score);
            if(selected&&list.includes(selected)&&!selected.ended&&(!selected.paused||score(selected)>0))return selected;
            selected=ranked.find(item=>item.score>0)?.v||(selected?.isConnected?selected:null);return selected;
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
            const revision=fingerprint(text);if(network.get(url)?.revision===revision)return;
            network.set(url,{uid:'network:'+url,url,revision,lan,detectedLang:detectedLang==='und'?'':detectedLang,lan_doc:name||'Phụ đề '+format,source:'Network '+format,cues});
            while(network.size>MAX_TRACKS)network.delete(network.keys().next().value);notify();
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
        function nativeId(t){if(!nativeIds.has(t))nativeIds.set(t,++trackSerial);return 'native:'+nativeIds.get(t);}
        function nativeRevision(t){const list=t.cues;if(!list?.length)return t.mode==='disabled'?(nativeRevisions.get(t)||'0'):'0';const a=list[0],b=list[list.length-1],revision=list.length+'|'+a.startTime+'|'+b.startTime+'|'+b.endTime+'|'+fingerprint(String(a.text)+'|'+String(b.text));nativeRevisions.set(t,revision);return revision;}
        function nativeSignature(v){const els=Array.from(v?.querySelectorAll('track')||[]);return trackList(v).map(t=>nativeId(t)+'|'+t.language+'|'+t.label+'|'+(els.find(el=>el.track===t)?.src||'')+'|'+nativeRevision(t)).join('\n');}
        function poll(){
            const v=selectVideo();syncScope();
            if(v!==watchedVideo){for(const fn of watchCleanup)fn();watchCleanup=[];for(const [track,fn]of nativeListeners)track.removeEventListener?.('cuechange',fn);nativeListeners.clear();watchedVideo=v;lastNativeSignature='';
                const on=(target,event,fn,capture=false)=>{target?.addEventListener?.(event,fn,capture);watchCleanup.push(()=>target?.removeEventListener?.(event,fn,capture));};
                if(v){on(v,'load',poll,true);on(v.textTracks,'addtrack',poll);on(v.textTracks,'removetrack',poll);on(v.textTracks,'change',poll);on(v,'loadedmetadata',poll);on(v,'loadeddata',poll);on(v,'emptied',poll);}
            }
            const current=trackList(v);for(const [track,fn]of nativeListeners)if(!current.includes(track)){track.removeEventListener?.('cuechange',fn);nativeListeners.delete(track);}
            for(const track of current)if(!nativeListeners.has(track)){track.addEventListener?.('cuechange',poll);nativeListeners.set(track,poll);}
            const signature=nativeSignature(v);
            if(signature!==lastNativeSignature){lastNativeSignature=signature;notify();}
        }
        return {
            id:'html5',selectVideo,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},poll,
            describe:info=>info.title+' | Universal'+(window!==window.top?' · iframe':''),
            capture:()=>{syncScope();return trackList(selectVideo()).length+' native · '+network.size+' network tracks';},
            resetCapture:()=>{syncScope();lastNativeSignature='';},key:()=>identity(selectVideo()),
            async getMedia(valid){const v=selectVideo();if(!v||!valid())throw Error('Không có video HTML5 đang hiển thị');return {key:identity(v),video:v,title:document.title,duration:v.duration,tags:[],description:''};},
            async getTracks(info,{valid}){
                if(!valid()||identity(selectVideo())!==info.key)throw Error('Stale media');syncScope();poll();
                const elements=Array.from(info.video.querySelectorAll('track')),native=trackList(info.video).map(t=>{const el=elements.find(e=>e.track===t);return {uid:nativeId(t),revision:(el?.src||'')+'|'+nativeRevision(t),lan:normalizeLanguage(t.language)||'und',lan_doc:t.label||'Phụ đề HTML5',source:'HTML5',native:t,default:!!el?.default,url:el?.src||'',identity:info.key};});
                const urls=new Set(native.map(t=>t.url).filter(Boolean));
                return [...native,...Array.from(network.values()).filter(t=>!urls.has(t.url)).map(t=>({...t,identity:info.key}))];
            },
            async getCues(track,info){
                syncScope();if(track.cues){if(track.identity!==info.key||identity(selectVideo())!==info.key)throw Error('Stale network track');return track.cues;}
                if(track.identity!==info.key||identity(selectVideo())!==info.key||!trackList(info.video).includes(track.native))throw Error('Stale track');
                const t=track.native,old=t.mode;
                try{if(old==='disabled')t.mode='hidden';
                    for(let i=0;i<60&&!t.cues?.length;i++){await new Promise(r=>setTimeout(r,100));if(identity(selectVideo())!==info.key)throw Error('Stale media');}
                    if(identity(selectVideo())!==info.key||!trackList(info.video).includes(t))throw Error('Stale track');
                    track.revision=(track.url||'')+'|'+nativeRevision(t);return Array.from(t.cues||[],(c,id)=>({id,start:c.startTime,end:c.endTime,text:clean(c)}));
                }finally{if(old==='disabled'&&t.mode==='hidden')t.mode=old;}
            }
        };
    })();

