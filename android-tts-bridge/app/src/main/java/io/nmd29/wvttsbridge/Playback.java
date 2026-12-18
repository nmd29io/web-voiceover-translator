package io.nmd29.wvttsbridge;

import java.util.*;
import java.util.concurrent.*;
import java.util.function.LongSupplier;
import org.json.*;

/** One active track. Only the render worker can block on network or TTS. */
final class Playback {
    interface Renderer { byte[] render(String source,JSONArray lines,java.util.function.Consumer<String> translated)throws Exception; }
    interface Captions {
        void show(String previous,String current,String original,String next,boolean inCue);
        default void transcript(String id,int count,int row,long revision){}
    }
    static final class Row {
        final double start;
        final String original,text;
        final boolean failed;
        Row(double start,String original,String text,boolean failed){this.start=start;this.original=original;this.text=text;this.failed=failed;}
    }
    private final Captions captions;
    private final java.util.function.Consumer<String> log;
    private double[] cueEnds;
    private String[] translated;
    private boolean visible;
    private void hide(){captions.show("","","","",false);captions.transcript(null,0,0,revision);}
    private String route="",sourceStatus="Chưa nhận video";
    private TrackInfo metadata;
    private long revision,command,lastPlayBlocked;
    private int pendingCue=-1;
    private boolean[] failed;
    private boolean renderBlocked;
    synchronized String sourceStatus(){return sourceStatus+(lines!=null&&!prepareAllowed&&seq>=0?"\nChưa nhận đồng bộ hiện tại":"");}
    private void clearTrack(){
        reset();id=null;lines=translated=null;starts=ends=cueEnds=null;failed=null;
        metadata=null;seq=-1;route="";playing=false;pendingCue=-1;renderBlocked=false;revision++;
    }
    synchronized JSONObject source(JSONObject request)throws Exception{
        String state=request.getString("state");
        if(state.equals("searching")){
            String next=TrackInfo.bounded(request.getString("route"),120);
            clearTrack();route=next;id=UUID.randomUUID().toString();
            sourceStatus="Đang tìm phụ đề · "+route;log.accept(sourceStatus);
            return new JSONObject().put("id",id);
        }
        if(!request.getString("id").equals(id))return new JSONObject();
        if(state.equals("close")){clearTrack();sourceStatus="Chưa nhận video";log.accept("Đóng video");}
        else if(lines==null){
            String label;
            switch(state){
                case "mismatch":label="Sai video / timeline";break;
                case "no-track":label="Chưa có phụ đề khả dụng";break;
                case "error":label="Lỗi lấy phụ đề";break;
                default:throw new IllegalArgumentException("Invalid source state");
            }
            sourceStatus=label+" · "+route+"\n"+TrackInfo.bounded(request.optString("message"),200);log.accept(sourceStatus);
        }
        return new JSONObject();
    }
    synchronized Row row(String session,int at){
        if(id==null||!id.equals(session)||lines==null||at<0||at>=lines.length)return null;
        return new Row(starts[at],lines[at],translated[at],failed[at]);
    }
    synchronized boolean seek(String session,int at){
        if(row(session,at)==null||!prepareAllowed||!visible||clock.getAsLong()-stamp>=LEASE)return false;
        pendingCue=at;command++;log.accept("Tua tới cue "+(at+1));return true;
    }
    private String line(int i){
        if(i<0||i>=lines.length)return "";
        return translated[i]==null?lines[i]:translated[i];
    }
    // Speech may use a gap, but subtitles keep the original end timestamp.
    private double caption(double t){
        if(!visible){hide();return Double.POSITIVE_INFINITY;}
        int i=Arrays.binarySearch(starts,t);
        if(i<0)i=-i-2;
        while(i+1<starts.length&&starts[i+1]<=t)i++;
        int row=Math.max(0,i);
        boolean inCue=playing&&i>=0&&t<cueEnds[i];
        captions.show(line(row-1),line(row),lines[row],line(row+1),inCue);
        captions.transcript(id,lines.length,row,revision);
        return inCue?Math.min(cueEnds[i],ends[i]):i+1<starts.length?starts[i+1]:Double.POSITIVE_INFINITY;
    }
    interface Output {
        void play(byte[] data,double secondsLeft,double rate)throws Exception;
        void pause();
        void resume(double secondsLeft,double rate);
        void stop();
    }
    private final Renderer renderer;
    private final Output output;
    private final LongSupplier clock;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService timer=Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> alarm;
    private final Map<Integer,byte[]> audio=new HashMap<>();
    private String id,source,error;
    private String[] lines;
    private double[] starts,ends;
    private double base,rate;
    private long stamp,seq,started;
    private int index,active=-1,building=-1,epoch,bytes;
    private boolean playing,busy,closed,prepareAllowed;
    private double average;
    private static final long LEASE=6500;

    Playback(Renderer renderer,Output output,LongSupplier clock,Captions captions){
        this(renderer,output,clock,captions,msg->{});
    }
    Playback(Renderer renderer,Output output,LongSupplier clock,Captions captions,java.util.function.Consumer<String> log){
        this.captions=captions;this.log=log;
        this.renderer=renderer;this.output=output;this.clock=clock;
    }

    synchronized String load(String language,JSONArray cues)throws Exception{
        return load(null,language,cues,null);
    }
    synchronized String load(String session,String language,JSONArray cues,JSONObject info)throws Exception{
        if(session!=null&&(!session.equals(id)||lines!=null))throw new IllegalArgumentException("Unknown session");
        TrackInfo next=info==null?null:new TrackInfo(info,route);
        int n=cues.length();
        if(n<1||n>50000||closed)throw new IllegalArgumentException("Invalid track");
        String[] text=new String[n];
        double[] a=new double[n],b=new double[n];
        for(int i=0;i<n;i++){
            JSONArray c=cues.getJSONArray(i);
            a[i]=c.getDouble(0);b[i]=c.getDouble(1);text[i]=c.getString(2).trim();
            if(!Double.isFinite(a[i])||!Double.isFinite(b[i])||a[i]<0||b[i]<=a[i]||
               i>0&&a[i]<a[i-1]||text[i].isEmpty()||text[i].length()>3995||next!=null&&b[i]>next.duration+2)
                throw new IllegalArgumentException("Invalid cue");

        }
        reset();cueEnds=b.clone();translated=new String[n];failed=new boolean[n];revision++;renderBlocked=false;pendingCue=-1;metadata=next;
        for(int i=1;i<n;i++)b[i-1]=a[i];
        source=language;lines=text;starts=a;ends=b;seq=-1;index=0;playing=false;
        log.accept("Track · "+language+" · "+n+" cue");
        sourceStatus=next==null?"Đã có phụ đề · "+n+" cue · "+language+" (chưa xác minh nguồn)":next.summary(language,n);
        return id=session==null?UUID.randomUUID().toString():session;
    }
    private void reset(){
        hide();prepareAllowed=false;epoch++;audio.clear();bytes=0;active=-1;error=null;building=-1;
        if(alarm!=null)alarm.cancel(false);
        output.stop();
    }
    private double time(long now){return base+(playing?(now-stamp)*rate/1000:0);}
    synchronized JSONObject sync(JSONObject state)throws Exception{
        if(closed||lines==null||!state.getString("id").equals(id))throw new IllegalArgumentException("Unknown session");
        long number=state.getLong("seq");
        JSONObject reply=new JSONObject();
        if(number<=seq)return reply;
        if(state.optBoolean("close")){log.accept("Đóng video");clearTrack();sourceStatus="Chưa nhận video";return reply;}
        if(pendingCue>=0&&state.optLong("ack",0)==command)pendingCue=-1;
        if(command>0&&state.optLong("playBlocked",0)==command&&lastPlayBlocked!=command){
            lastPlayBlocked=command;log.accept("Trình duyệt chưa cho tự phát · nhấn Play trên video");
        }
        double t=state.getDouble("time"),speed=state.getDouble("rate");
        boolean run=state.getBoolean("playing");
        if(!Double.isFinite(t)||t<0||!Double.isFinite(speed)||speed<=0||speed>16)
            throw new IllegalArgumentException("Invalid playback");
        long now=clock.getAsLong();
        boolean resetPosition=seq<0||state.optBoolean("seek")||Math.abs(t-time(now))>.65;
        if(resetPosition){
            reset();index=0;
            while(index<ends.length&&ends[index]<=t)index++;
        }
        boolean adjust=run&&(!playing||speed!=rate);
        visible=state.optBoolean("visible",false);
        if(resetPosition||run!=playing||speed!=rate)
            log.accept(String.format(Locale.ROOT,"Sync · %.2fs · %s · %.2fx",t,run?"Play":"Pause",speed));
        seq=number;base=t;stamp=now;rate=speed;playing=run;prepareAllowed=true;
        if(!run&&active>=0)output.pause();
        if(adjust&&active>=0&&ends[active]>t)output.resume((ends[active]-t)/rate,rate);
        tick();
        if(pendingCue>=0&&visible){
            reply.put("command",command).put("seekTo",starts[pendingCue]);
        }
        if(error!=null){reply.put("error",error);error=null;}
        if(index<lines.length&&building==index&&starts[index]<=t){
            reply.put("waiting",index);
            if(average>0)reply.put("etaMs",Math.max(0,Math.round(average-(now-started))));
        }
        return reply;
    }
    synchronized void tick(){
        if(alarm!=null)alarm.cancel(false);
        if(closed||id==null||!prepareAllowed||seq<0)return;
        long now=clock.getAsLong(),lease=LEASE-(now-stamp);
        if(lease<=0){if(playing)base=time(stamp+LEASE);playing=false;prepareAllowed=false;hide();output.pause();log.accept("Mất đồng bộ · tạm dừng");return;}
        double t=time(now);
        double boundary=caption(t);
        if(playing){
        if(active>=0&&ends[active]<=t){output.stop();active=-1;}
        while(index<lines.length&&ends[index]<=t)discard(index++);
        while(index<lines.length&&starts[index]<=t&&audio.containsKey(index)){
            byte[] data=discard(index);
            if(data.length>0){
                try{output.play(data,(ends[index]-t)/rate,rate);active=index;log.accept("Phát cue "+(index+1));}
                catch(Exception e){error="Audio playback failed";log.accept(error);output.stop();}
            }
            index++;
        }
        }
        int i=index;
        while(i<lines.length&&audio.containsKey(i))i++;
        if(!renderBlocked&&!busy&&i<lines.length&&starts[i]<=t+15&&bytes<16*1024*1024){
            JSONArray items=new JSONArray();
            for(int j=i;j<lines.length&&j<i+8&&starts[j]<=t+15;j++)items.put(lines[j]);
            final int at=i,version=epoch;
            String lang=source;
            building=i;started=now;busy=true;
            log.accept("Chuẩn bị cue "+(i+1)+" / "+lines.length);
            worker.execute(()->{
                byte[] result=null;String failure=null;boolean blockingFailure=false;
                try{result=renderer.render(lang,items,text->{
                    synchronized(Playback.this){
                        if(version!=epoch)return;
                        translated[at]=text;revision++;
                        long updated=clock.getAsLong();
                        if(prepareAllowed&&(!playing||updated-stamp<LEASE))caption(time(updated));
                    }
                });}
                catch(Exception e){failure=e.getMessage();blockingFailure=e instanceof Softsub.ConnectionFailure;}
                synchronized(Playback.this){
                    busy=false;building=-1;
                    if(version==epoch&&at>=index){
                        if(result==null){error=failure==null?"TTS failed":failure;failed[at]=true;revision++;log.accept("Lỗi cue "+(at+1)+" · "+error);result=new byte[0];
                            if(blockingFailure){renderBlocked=true;log.accept("Dừng chuẩn bị · tải lại video để thử kết nối");sourceStatus+=(sourceStatus.contains("Lỗi dịch")?"":"\nLỗi dịch · "+error);}
                        }
                        else{
                            long elapsed=clock.getAsLong()-started;
                            average=average==0?elapsed:.8*average+.2*elapsed;
                        }
                        audio.put(at,result);bytes+=result.length;
                        if(result.length>0)log.accept("Ready "+(at+1)+" · "+(clock.getAsLong()-started)+" ms · buffer "+audio.values().stream().filter(a->a.length>0).count()+" cue");
                    }
                    tick();
                }
            });
        }
        if(!playing){alarm=timer.schedule(this::tick,lease,TimeUnit.MILLISECONDS);return;}
        double next=active>=0?Math.min(boundary,ends[active]):boundary;
        if(index<lines.length)next=Math.min(next,starts[index]>t?starts[index]:ends[index]);
        if(!renderBlocked&&i<lines.length&&starts[i]>t+15)next=Math.min(next,starts[i]-15);
        long delay=Math.min(lease,Math.max(1,(long)Math.ceil((next-t)*1000/rate)));
        alarm=timer.schedule(this::tick,delay,TimeUnit.MILLISECONDS);
    }
    private byte[] discard(int i){
        byte[] data=audio.remove(i);if(data!=null)bytes-=data.length;return data;
    }
    synchronized void close(){closed=true;reset();timer.shutdownNow();worker.shutdownNow();}
}
