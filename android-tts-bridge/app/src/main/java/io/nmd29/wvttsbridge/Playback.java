package io.nmd29.wvttsbridge;

import java.util.*;
import java.util.concurrent.*;
import java.util.function.LongSupplier;
import org.json.*;

/** One active track. Only the render worker can block on network or TTS. */
final class Playback {
    interface Renderer { byte[] render(String source,JSONArray lines)throws Exception; }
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
    private boolean playing,busy,closed;
    private double average;
    private static final long LEASE=6500;

    Playback(Renderer renderer,Output output,LongSupplier clock){
        this.renderer=renderer;this.output=output;this.clock=clock;
    }

    synchronized String load(String language,JSONArray cues)throws Exception{
        int n=cues.length();
        if(n<1||n>50000||closed)throw new IllegalArgumentException("Invalid track");
        String[] text=new String[n];
        double[] a=new double[n],b=new double[n];
        for(int i=0;i<n;i++){
            JSONArray c=cues.getJSONArray(i);
            a[i]=c.getDouble(0);b[i]=c.getDouble(1);text[i]=c.getString(2).trim();
            if(!Double.isFinite(a[i])||!Double.isFinite(b[i])||a[i]<0||b[i]<=a[i]||
               i>0&&a[i]<a[i-1]||text[i].isEmpty()||text[i].length()>3995)
                throw new IllegalArgumentException("Invalid cue");
            if(i>0)b[i-1]=a[i];
        }
        reset();source=language;lines=text;starts=a;ends=b;seq=-1;index=0;playing=false;
        return id=UUID.randomUUID().toString();
    }
    private void reset(){
        epoch++;audio.clear();bytes=0;active=-1;error=null;building=-1;
        if(alarm!=null)alarm.cancel(false);
        output.stop();
    }
    private double time(long now){return base+(playing?(now-stamp)*rate/1000:0);}
    synchronized JSONObject sync(JSONObject state)throws Exception{
        if(closed||!state.getString("id").equals(id))throw new IllegalArgumentException("Unknown session");
        long number=state.getLong("seq");
        JSONObject reply=new JSONObject();
        if(number<=seq)return reply;
        if(state.optBoolean("close")){reset();id=null;lines=null;starts=ends=null;return reply;}
        double t=state.getDouble("time"),speed=state.getDouble("rate");
        boolean run=state.getBoolean("playing");
        if(!Double.isFinite(t)||t<0||!Double.isFinite(speed)||speed<=0||speed>16)
            throw new IllegalArgumentException("Invalid playback");
        long now=clock.getAsLong();
        if(seq<0||state.optBoolean("seek")||Math.abs(t-time(now))>.65){
            reset();index=0;
            while(index<ends.length&&ends[index]<=t)index++;
        }
        boolean adjust=run&&(!playing||speed!=rate);
        seq=number;base=t;stamp=now;rate=speed;playing=run;
        if(!run&&active>=0)output.pause();
        if(adjust&&active>=0&&ends[active]>t)output.resume((ends[active]-t)/rate,rate);
        tick();
        if(error!=null){reply.put("error",error);error=null;}
        if(index<lines.length&&building==index&&starts[index]<=t){
            reply.put("waiting",index);
            if(average>0)reply.put("etaMs",Math.max(0,Math.round(average-(now-started))));
        }
        return reply;
    }
    synchronized void tick(){
        if(alarm!=null)alarm.cancel(false);
        if(closed||id==null||!playing)return;
        long now=clock.getAsLong(),lease=LEASE-(now-stamp);
        if(lease<=0){base=time(stamp+LEASE);playing=false;output.pause();return;}
        double t=time(now);
        if(active>=0&&ends[active]<=t){output.stop();active=-1;}
        while(index<lines.length&&ends[index]<=t)discard(index++);
        while(index<lines.length&&starts[index]<=t&&audio.containsKey(index)){
            byte[] data=discard(index);
            if(data.length>0){
                try{output.play(data,(ends[index]-t)/rate,rate);active=index;}
                catch(Exception e){error="Audio playback failed";output.stop();}
            }
            index++;
        }
        int i=index;
        while(i<lines.length&&audio.containsKey(i))i++;
        if(!busy&&i<lines.length&&starts[i]<=t+15&&bytes<16*1024*1024){
            JSONArray items=new JSONArray();
            for(int j=i;j<lines.length&&j<i+8&&starts[j]<=t+15;j++)items.put(lines[j]);
            final int at=i,version=epoch;
            String lang=source;
            building=i;started=now;busy=true;
            worker.execute(()->{
                byte[] result=null;String failure=null;
                try{result=renderer.render(lang,items);}
                catch(Exception e){failure=e.getMessage();}
                synchronized(Playback.this){
                    busy=false;building=-1;
                    if(version==epoch&&at>=index){
                        if(result==null){error=failure==null?"TTS failed":failure;result=new byte[0];}
                        else{
                            long elapsed=clock.getAsLong()-started;
                            average=average==0?elapsed:.8*average+.2*elapsed;
                        }
                        audio.put(at,result);bytes+=result.length;
                    }
                    tick();
                }
            });
        }
        double next=active>=0?ends[active]:Double.POSITIVE_INFINITY;
        if(index<lines.length)next=Math.min(next,starts[index]>t?starts[index]:ends[index]);
        if(i<lines.length&&starts[i]>t+15)next=Math.min(next,starts[i]-15);
        long delay=Math.min(lease,Math.max(1,(long)Math.ceil((next-t)*1000/rate)));
        alarm=timer.schedule(this::tick,delay,TimeUnit.MILLISECONDS);
    }
    private byte[] discard(int i){
        byte[] data=audio.remove(i);if(data!=null)bytes-=data.length;return data;
    }
    synchronized void close(){closed=true;reset();timer.shutdownNow();worker.shutdownNow();}
}
