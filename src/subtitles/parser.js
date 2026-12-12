    function serviceSubtitleCues(data,timeUnit='s'){
        let list=data;
        if(typeof list==='string'){
            const raw=list.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
            if(/X-TIMESTAMP-MAP|xywh=/i.test(raw))throw Error('Timeline phụ đề không được hỗ trợ');
            const stamp=v=>v.replace(',','.').split(':').reduce((n,x)=>n*60+Number(x),0);
            list=[];
            for(const block of raw.split(/\n[ \t]*\n/)){
                const lines=block.split('\n');if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0]))continue;
                const i=lines.findIndex(l=>/^\s*(?:\d+:)?\d{2}:\d{2}[.,]\d{3}\s*-->/.test(l));if(i<0)continue;
                const m=lines[i].match(/^\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(?:\s|$)/);if(m)list.push({start:stamp(m[1]),end:stamp(m[2]),text:lines.slice(i+1).join('\n')});
            }
            timeUnit='s';
        }else if(list&&typeof list==='object'&&!Array.isArray(list))list=list.cues||list.subtitles||list.body;
        if(!Array.isArray(list)||list.length>100000)throw Error('Phụ đề API cần mảng cue hợp lệ');
        const divisor=timeUnit==='ms'?1000:1;
        const cues=list.map((c,id)=>{
            const a=c?.start??c?.from,b=c?.end??c?.to,t=c?.text??c?.content;
            return {id,start:a==null||a===''?NaN:Number(a)/divisor,end:b==null||b===''?NaN:Number(b)/divisor,text:typeof t==='string'?t.replace(/<[^>]*>/g,'').trim():''};
        }).filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.text);
        if(!cues.length)throw Error('API không trả cue phụ đề hợp lệ');
        return cues.sort((a,b)=>a.start-b.start);
    }
