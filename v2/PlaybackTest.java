package io.nmd29.wvttsbridge;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.nio.file.*;
import org.json.*;

class PlaybackTest implements Playback.Output {
    volatile String action="";
    public void pause(){action="paused";}
    public void stop(){action="stopped";}
    public void resume(double left,double rate){action="rate"+rate;}
    public void play(byte[] data,double left,double rate){action="play"+data[0];}
    static void check(boolean condition){if(!condition)throw new AssertionError();}
    static JSONObject state(String id,int seq,double t,boolean run)throws Exception{
        return new JSONObject().put("id",id).put("time",t).put("seq",seq).put("rate",1).put("playing",run).put("visible",true);
    }
    public static void main(String[] args)throws Exception{
        Path dir=Files.createTempDirectory("config");
        Settings defaults=Settings.load(dir.toFile());
        check(!defaults.microsoft&&defaults.language("zh").equals("vi-VN"));
        JSONObject cfg=new JSONObject(Files.readString(dir.resolve("settings.json")));
        check(new Settings(cfg.put("translate",false)).language("zh").equals("zh-CN"));
        Settings ms=new Settings(cfg.put("engine","microsoft").put("voice",Natural.MALE));
        check(ms.microsoft&&ms.language("vi").equals("vi-VN"));
        try{ms.language("zh");throw new AssertionError();}catch(IllegalArgumentException ok){}
        try{new Settings(cfg.put("voice","bad"));throw new AssertionError();}catch(IllegalArgumentException ok){}
        AtomicLong clock=new AtomicLong();
        PlaybackTest out=new PlaybackTest();
        CountDownLatch gate=new CountDownLatch(1),done=new CountDownLatch(2);
        AtomicReference<String> subtitle=new AtomicReference<>(""),transcript=new AtomicReference<>("");
        Playback p=new Playback((source,items,translated)->{
            gate.await();translated.accept("vi"+items.getString(0));done.countDown();return new byte[]{Byte.parseByte(items.getString(0))};
        },out,clock::get,(prev,current,original,next,inCue)->{transcript.set(current);subtitle.set(inCue?current:"");});
        try{
            JSONArray track=new JSONArray("[[0,1,'1'],[2,3,'2'],[12,13,'3']]");
            String id=p.load("vi",track);
            check(p.sync(state(id,1,0,true)).getInt("waiting")==0);
            check(subtitle.get().equals("1"));
            gate.countDown();check(done.await(2,TimeUnit.SECONDS));check(out.action.equals("play1"));
            check(subtitle.get().equals("vi1"));
            clock.set(1300);p.tick();check(out.action.equals("play1"));
            check(subtitle.get().isEmpty());check(transcript.get().equals("vi1"));
            p.sync(state(id,3,1.3,false));check(out.action.equals("paused"));
            p.sync(state(id,2,0,true));check(out.action.equals("paused"));
            p.sync(state(id,4,1.3,true).put("rate",2));check(out.action.equals("rate2.0"));
            clock.addAndGet(360);p.tick();check(out.action.equals("play2"));
            check(subtitle.get().equals("vi2"));
            p.sync(state(id,5,2.1,false));check(subtitle.get().isEmpty());check(transcript.get().equals("vi2"));
            p.sync(state(id,6,2.1,true).put("visible",false));check(subtitle.get().isEmpty());check(transcript.get().isEmpty());
            p.sync(state(id,7,2.1,true));check(subtitle.get().equals("vi2"));
            clock.addAndGet(6501);p.tick();check(out.action.equals("paused"));
            check(subtitle.get().isEmpty());
            check(transcript.get().isEmpty());
            p.sync(state(id,8,0,true).put("seek",true));
            p.load("vi",track);check(subtitle.get().isEmpty());check(out.action.equals("stopped"));
            try{p.sync(state(id,6,1,true));throw new AssertionError();}catch(IllegalArgumentException ok){}
            System.out.println("PASS settings, waiting, gap, pause, stale sync, speed, expiry, seek, replacement");
        }finally{p.close();}
        // Opening a paused video primes within the window without audio playback.
        AtomicLong prepared=new AtomicLong(),pausedClock=new AtomicLong();AtomicReference<String> text=new AtomicReference<>("");
        java.util.List<String> logs=new java.util.concurrent.CopyOnWriteArrayList<>();
        PlaybackTest paused=new PlaybackTest();
        Playback q=new Playback((source,items,translated)->{
            translated.accept("vi"+items.getString(0));
            prepared.incrementAndGet();return new byte[]{1};
        },paused,pausedClock::get,(prev,current,original,next,inCue)->text.set(current),logs::add);
        try{
            String id=q.load("zh",new JSONArray("[[1,2,'1'],[12,13,'2'],[20,21,'3']]"));
            q.sync(state(id,1,0,false));
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(2);
            while(logs.stream().filter(x->x.startsWith("Ready")).count()<2&&System.nanoTime()<deadline)Thread.sleep(5);
            check(prepared.get()==2);
            check(paused.action.equals("stopped"));
            check(text.get().equals("vi1"));
            q.sync(state(id,2,0,true));
            pausedClock.set(1000);q.tick();
            check(paused.action.equals("play1"));
            q.sync(new JSONObject().put("id",id).put("seq",3).put("close",true));
            check(text.get().isEmpty());
        }finally{q.close();}
        // Source reports and transcript commands are scoped to the same session.
        AtomicLong sourceClock=new AtomicLong();
        Playback r=new Playback((source,items,translated)->{translated.accept("vi");return new byte[]{1};},new PlaybackTest(),sourceClock::get,(a,b,c,d,e)->{});
        try{
            String route="/video/BV1o1rHBxEbe/?p=1";
            JSONObject searching=new JSONObject().put("state","searching").put("route",route);
            String old=r.source(searching).getString("id");
            check(r.sourceStatus().contains("Đang tìm"));
            r.source(new JSONObject().put("id",old).put("state","no-track").put("message","Empty"));
            check(r.sourceStatus().contains("Chưa có"));
            String id=r.source(searching).getString("id");
            r.source(new JSONObject().put("id",old).put("state","error").put("message","Old"));
            check(r.sourceStatus().contains("Đang tìm"));
            String digest="0123456789abcdef0123456789abcdef";
            JSONObject info=new JSONObject().put("bvid","BV1o1rHBxEbe").put("part",1).put("aid","12345").put("cid","67890")
                .put("duration",10).put("expected",10).put("title","Fixture").put("track","ai-zh")
                .put("method","dm").put("verification","url");
            JSONArray track=new JSONArray("[[0,1,'A'],[3,4,'B']]");
            for(String foreign:new String[]{"12345678901","999"}){
                try{r.load(id,"zh",track,info.put("objectPath","/bfs/ai_subtitle/prod/"+foreign+digest));throw new AssertionError();}
                catch(IllegalArgumentException expected){}
            }
            info.put("objectPath","/bfs/ai_subtitle/prod/1234567890"+digest);
            try{r.load(id,"zh",new JSONArray("[[0,99,'A']]"),info);throw new AssertionError();}catch(IllegalArgumentException expected){}
            check(r.load(id,"zh",track,info).equals(id));
            check(r.sourceStatus().contains("Khớp aid/cid"));
            r.sync(state(id,1,0,false));
            check(!r.seek(old,1));check(r.seek(id,1));
            JSONObject command=r.sync(state(id,2,0,false));check(command.getDouble("seekTo")==3);
            check(r.sync(state(id,3,0,false)).getLong("command")==command.getLong("command"));
            check(!r.sync(state(id,4,3,true).put("ack",command.getLong("command")).put("seek",true)).has("command"));
            check(r.row(id,1).original.equals("B"));
            r.source(new JSONObject().put("id",id).put("state","close"));check(r.row(id,1)==null);
            check(r.sourceStatus().contains("Chưa nhận"));
        }finally{r.close();}
        System.out.println("PASS source state, ID prefix rejection, timeline bounds, stale session, transcript seek ack");
        for(int i=0;i<100;i++)BridgeLog.add("row"+i);
        check(BridgeLog.snapshot().split("\\n").length==80);
        BridgeLog.clear();
        System.out.println("PASS paused prefetch, transcript persistence, hidden/closed cleanup, bounded logs");
    }
}
