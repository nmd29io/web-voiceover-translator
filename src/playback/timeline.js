    const SYNC_MAX_GAP=2;
    let syncTimeline=null;
    const syncOffsetSeconds=()=>syncControl('syncOffset',0,-2000,2000)/1000;
    function syncEnsureTimeline(){
        const key=verified?.key||mediaInfo?.key||'';
        if(!syncTimeline||syncTimeline.video!==video||syncTimeline.cues!==sentences||syncTimeline.key!==key)syncTimeline={video,cues:sentences,key,time:video?.currentTime||0,consumed:0,seek:null,fresh:true};
        return syncTimeline;
    }
    function syncObserveTimeline(t){
        const timeline=syncEnsureTimeline();
        // timeupdate may arrive during a seek, after currentTime has already
        // changed. Keep the last ordinary sample as the direction anchor.
        if(video?.seeking||timeline.seek)return;
        timeline.time=t;timeline.consumed=Math.max(timeline.consumed,cursor);timeline.fresh=false;
    }
    function syncStartSeek(){
        const timeline=syncEnsureTimeline();
        if(!timeline.seek)timeline.seek={from:timeline.time,consumed:Math.max(timeline.consumed,cursor)};
    }
    function syncRepositionCursor(candidate){
        const timeline=syncEnsureTimeline(),t=video?.currentTime||0,seek=timeline.seek;
        const backwards=!!seek&&t<seek.from-.05;
        const consumed=seek?seek.consumed:Math.max(timeline.consumed,timeline.fresh?0:cursor);
        const position=backwards?candidate:Math.max(candidate,consumed);
        timeline.consumed=position;timeline.fresh=false;if(!seek)timeline.time=t;
        return position;
    }
    function syncEndSeek(){const timeline=syncEnsureTimeline();timeline.time=video?.currentTime||0;timeline.consumed=cursor;timeline.seek=null;}
    function syncCueIndex(c){return Number.isInteger(c.contextIndex)&&sentences[c.contextIndex]===c?c.contextIndex:sentences.indexOf(c);}
    function syncCueWindow(c,index=syncCueIndex(c)){
        const offset=syncOffsetSeconds(),start=Math.max(0,c.start+offset),end=Math.max(start+.05,c.end+offset);
        const next=index>=0?sentences[index+1]:null,nextStart=next?Math.max(0,next.start+offset):Infinity;
        const mediaEnd=Number.isFinite(video?.duration)?video.duration:Infinity;
        // Do not run into the following cue. Overlapping source cues have only
        // the time up to the next cue; the scheduler resolves expired ones.
        const deadline=Math.max(start+.05,Math.min(end+SYNC_MAX_GAP,nextStart,mediaEnd));
        return {start,end,deadline};
    }
