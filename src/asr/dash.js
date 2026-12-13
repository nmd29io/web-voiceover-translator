    // Single-track, unencrypted AAC DASH. All byte intervals are half-open.
    function asrBoxes(bytes){
        const boxes=[],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
        for(let i=0;i<bytes.length;){
            const size=view.getUint32(i);
            if(size<8||i+size>bytes.length||boxes.length>=4096)throw Error('Cấu trúc hộp MP4 không hỗ trợ');
            const type=String.fromCharCode(...bytes.subarray(i+4,i+8));
            boxes.push({type,offset:i,bytes:bytes.subarray(i,i+size),view:new DataView(bytes.buffer,bytes.byteOffset+i,size)});
            i+=size;
        }
        return boxes;
    }
    function asrDashIndex(bytes,duration){
        const top=asrBoxes(bytes),sidx=top.find(b=>b.type==='sidx');
        if(!sidx||!top.some(b=>b.type==='moov'))throw Error('Thiếu moov hoặc SIDX');
        const v=sidx.view,version=v.getUint8(8),scale=v.getUint32(16);
        if(version>1||!scale)throw Error('SIDX không hợp lệ');
        let pos=20;
        const read=()=>{const n=version?Number(v.getBigUint64(pos)):v.getUint32(pos);pos+=version?8:4;return n;};
        const first=read(),skip=read(),count=v.getUint16(pos+2);pos+=4;
        let offset=sidx.offset+v.byteLength+skip,ticks=0;
        const refs=[];
        for(let i=0;i<count;i++,pos+=12){
            const size=v.getUint32(pos),length=v.getUint32(pos+4);
            if(!size||size>=0x80000000||!length||!Number.isSafeInteger(offset+size)||length/scale>60)throw Error('SIDX phân cấp hoặc đoạn DASH không hỗ trợ');
            const from=Math.round(ticks*16000/scale);ticks+=length;
            const to=Math.round(ticks*16000/scale);
            if(to<=from)throw Error('Thời lượng DASH không hợp lệ');
            refs.push({from,to,start:offset,end:offset+size});offset+=size;
        }
        if(!count||first/scale>0.25||Math.abs(ticks/scale-duration)>2)throw Error('Timeline audio DASH không khớp video');
        return {top,refs,samples:refs.at(-1).to};
    }
    // Remux complete samples into a short, self-contained M4A for decodeAudioData.
    // No AAC re-encoding and no dependence on browser support for standalone fragments.
    function asrDashM4a(top,data,absolute,expected){
        const fail=()=>{throw Error('DASH cần một track AAC rõ, với bảng mẫu và thời gian liên tục');};
        const one=(list,type)=>{const items=list.filter(b=>b.type===type);if(items.length!==1)fail();return items[0];};
        const children=(list,type)=>asrBoxes(one(list,type).bytes.subarray(8));
        const moov=children(top,'moov'),trak=children(moov,'trak'),mdia=children(trak,'mdia'),minf=children(mdia,'minf');
        const stsd=one(children(minf,'stbl'),'stsd'),trex=one(children(moov,'mvex'),'trex').view;
        if(stsd.view.getUint32(12)!==1||stsd.view.getUint32(20)!==0x6d703461)fail();
        const mvhd=one(moov,'mvhd'),mdhd=one(mdia,'mdhd'),tkhd=one(trak,'tkhd');
        const scale=b=>b.view.getUint32(b.view.getUint8(8)?28:20);
        const hz=scale(mdhd),movieHz=scale(mvhd);
        if(!hz||!movieHz)fail();
        const sizes=[],runs=[],payload=[],boxes=asrBoxes(data);
        let ticks=0,origin;
        for(const moof of boxes.filter(b=>b.type==='moof')){
            const traf=children(asrBoxes(moof.bytes.subarray(8)),'traf');
            const h=one(traf,'tfhd').view,flags=h.getUint32(8),d=one(traf,'tfdt').view;
            const time=d.getUint8(8)?Number(d.getBigUint64(12)):d.getUint32(12);
            origin??=time;
            if(!Number.isSafeInteger(time)||time!==origin+ticks||h.getUint32(12)!==trex.getUint32(12))fail();
            let i=16,base=moof.offset;
            if(flags&1){base=Number(h.getBigUint64(i))-absolute;i+=8;}
            if(flags&2){if(h.getUint32(i)!==1)fail();i+=4;}
            const duration=flags&8?h.getUint32(i):trex.getUint32(20);if(flags&8)i+=4;
            const size=flags&16?h.getUint32(i):trex.getUint32(24);
            const tr=one(traf,'trun').view,f=tr.getUint32(8),n=tr.getUint32(12);
            if(!(f&1)||!n||n>65536||f&0x800)fail();
            const start=base+tr.getInt32(16);
            let end=start,j=20+(f&4?4:0);
            for(let k=0;k<n;k++){
                const delta=f&256?tr.getUint32(j):duration;if(f&256)j+=4;
                const len=f&512?tr.getUint32(j):size;if(f&512)j+=4;
                if(f&1024)j+=4;
                if(!delta||!len||j>tr.byteLength||sizes.length>=65536)fail();
                sizes.push(len);end+=len;ticks+=delta;
                if(runs.at(-1)===delta)runs[runs.length-2]++;else runs.push(1,delta);
            }
            if(!boxes.some(b=>b.type==='mdat'&&start>=b.offset+8&&end<=b.offset+b.bytes.length))fail();
            payload.push(data.subarray(start,end));
        }
        if(!sizes.length||Math.abs(ticks/hz-expected/16000)>.08)fail();
        const words=values=>{const bytes=new Uint8Array(values.length*4),v=new DataView(bytes.buffer);values.forEach((x,i)=>v.setUint32(4*i,x));return bytes;};
        const box=(name,...parts)=>new Blob([words([8+parts.reduce((n,x)=>n+(x.size??x.byteLength),0)]),name,...parts]);
        const timed=(item,length)=>{
            const bytes=item.bytes.slice(),v=new DataView(bytes.buffer),wide=v.getUint8(8),at=(wide?32:24)+(item.type==='tkhd'?4:0);
            if(wide)v.setBigUint64(at,BigInt(length));else v.setUint32(at,length);
            return bytes;
        };
        const ftyp=one(top,'ftyp').bytes,movieTicks=Math.round(ticks*movieHz/hz);
        const tables=box('stbl',stsd.bytes,box('stts',words([0,runs.length/2,...runs])),
            box('stsc',words([0,1,1,sizes.length,1])),box('stsz',words([0,0,sizes.length,...sizes])),
            box('stco',words([0,1,ftyp.length+8])));
        const media=box('mdia',timed(mdhd,ticks),one(mdia,'hdlr').bytes,
            box('minf',one(minf,'smhd').bytes,one(minf,'dinf').bytes,tables));
        // Put moov first so non-seekable decoders can read the sample tables.
        const header=box('moov',timed(mvhd,movieTicks),box('trak',timed(tkhd,movieTicks),media));
        // stco is the final child of stbl/minf/mdia/trak/moov and has one offset.
        return new Blob([ftyp,header.slice(0,-4),words([ftyp.length+header.size+8]),
            box('mdat',...payload)],{type:'audio/mp4'});
    }
    async function asrDashRange(source,start,end,signal,parentId){
        if(!Number.isSafeInteger(end)||start<0||end<=start||end-start>ASR_MAX_BYTES)throw Error('Range DASH không hợp lệ hoặc vượt 64 MiB');
        let last;
        for(const url of source.urls){
            try{
                const r=await asrGmGet(url,signal,()=>{},{range:[start,end-1],returnMeta:true,referer:true,parentId,exactRange:true});
                asrCheck(signal);
                const m=r.headers.match(/^content-range:\s*bytes\s+(\d+)-(\d+)\/(\d+)\s*$/im);
                if(r.status!==206||!m||+m[1]!==start||+m[2]!==end-1||+m[3]<end||r.blob.size!==end-start||
                    !Number.isSafeInteger(+m[3])||source.total&&source.total!==+m[3])throw Error('CDN không trả đúng Range DASH');
                source.total=+m[3];
                return new Uint8Array(await r.blob.arrayBuffer());
            }catch(error){asrCheck(signal);last=error;}
        }
        throw last||Error('Không có CDN DASH');
    }
    async function asrDashOpen(source,duration,signal,parentId){
        const bytes=await asrDashRange(source,0,source.indexEnd,signal,parentId);
        asrCheck(signal);
        const index=asrDashIndex(bytes,duration);
        if(index.refs.at(-1).end>source.total)throw Error('SIDX vượt kích thước audio');
        return {source,...index};
    }
    async function asrDashWindow(reader,from,to,signal,report){
        const trace=typeof traceBegin==='function'?traceBegin({kind:'media',name:'DASH '+(from/16000).toFixed(1)+'–'+(to/16000).toFixed(1)+'s',phase:'request'}):null;
        try{
            const a=reader.refs.find(r=>r.to>from),b=reader.refs.find(r=>r.to>=to);
            if(!a||!b||b.end-a.start>ASR_MAX_BYTES||to<=from||to-from>120*16000)throw Error('Đoạn nằm ngoài timeline DASH');
            report('Tải DASH '+(from/16000).toFixed(1)+'–'+(to/16000).toFixed(1)+'s');
            const cached=reader.tail?.start===a.start?reader.tail:null;
            const start=cached?cached.end:a.start;
            const next=start<b.end?await asrDashRange(reader.source,start,b.end,signal,trace):null;
            asrCheck(signal);
            if(trace)tracePhase(trace,'local');
            const data=cached?new Uint8Array(await new Blob([cached.bytes,...(next?[next]:[])]).arrayBuffer()):next;
            reader.tail={start:b.start,end:b.end,bytes:data.slice(b.start-a.start)};
            const m4a=asrDashM4a(reader.top,data,a.start,b.to-a.from);
            if(trace)tracePhase(trace,'decode');
            const pcm=await asrDecodeAudio(m4a,signal);
            asrCheck(signal);
            if(Math.abs(pcm.length-(b.to-a.from))>1024)throw Error('Độ dài PCM không khớp với DASH');
            const output=new Float32Array(to-from);
            output.set(pcm.subarray(from-a.from,to-a.from));
            if(trace)traceEnd(trace,'success',{bytes:next?.length??0});
            return output;
        }catch(error){
            if(trace)traceEnd(trace,error.name==='AbortError'?'abort':'error',{error:error.message});
            throw error;
        }
    }
