package io.nmd29.wvttsbridge;

import android.app.*;
import android.content.Intent;
import android.os.*;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

public final class BridgeService extends Service {
    private static final int PORT=8765, MAX_BODY=32768, MAX_AUDIO=8*1024*1024;
    static volatile String status="Đã dừng";
    private volatile boolean running,ready;
    private volatile ServerSocket server;
    private volatile Socket client;
    private volatile TextToSpeech engine;
    private volatile Pending pending;
    private Thread worker;
    private volatile Softsub softsub;
    private final Natural natural=new Natural(new okhttp3.OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build());
    private Playback playback;
    private static volatile Playback activePlayback;
    static String subtitleStatus(){Playback p=activePlayback;return p==null?"Chưa nhận video":p.sourceStatus();}
    private AudioOutput audioOutput;
    private android.content.SharedPreferences preferences;
    private final android.content.SharedPreferences.OnSharedPreferenceChangeListener volumeListener=(prefs,key)->{
        if("voiceVolume".equals(key)&&audioOutput!=null)audioOutput.setVolume(prefs.getInt(key,100)/100f);
    };
    private final CountDownLatch engineInit=new CountDownLatch(1);
    private CaptionOverlay overlay;
    private byte[] render(String language,JSONArray items,java.util.function.Consumer<String> translated)throws Exception{
        Softsub translator=softsub;
        Settings config=translator.settings;
        long start=SystemClock.elapsedRealtime();
        String text;
        String label="zh".equals(language)&&config.translate?config.translationLabel():"Không dịch";
        try{text=translator.first(language,items);}
        catch(Exception e){BridgeLog.add(label+" · lỗi · "+(SystemClock.elapsedRealtime()-start)+" ms");throw e;}
        BridgeLog.add(label+" · "+(SystemClock.elapsedRealtime()-start)+" ms");
        translated.accept(text);
        String provider=config.microsoft?"Microsoft":"Android TTS";
        start=SystemClock.elapsedRealtime();
        try{
            if(!config.microsoft&&!ready)engineInit.await(8,TimeUnit.SECONDS);
            if(!config.microsoft&&!ready)throw new IOException("Android TTS not ready");
            byte[] audio=config.microsoft?natural.render(config.voice,text):synthesize(text,config.voice,config.language(language));
            BridgeLog.add(provider+" · "+(SystemClock.elapsedRealtime()-start)+" ms · "+audio.length+" byte");
            return audio;
        }catch(Exception e){BridgeLog.add(provider+" · lỗi · "+(SystemClock.elapsedRealtime()-start)+" ms");throw e;}
    }
    private String secret;
    private static final class Pending {
        final String id=UUID.randomUUID().toString();
        final CountDownLatch done=new CountDownLatch(1);
        volatile boolean success;
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onCreate(){
        super.onCreate();
        overlay=new CaptionOverlay(this);
        BridgeLog.clear();BridgeLog.add("Bật Bridge");
        preferences=getSharedPreferences("bridge",MODE_PRIVATE);
        audioOutput=new AudioOutput();audioOutput.setVolume(preferences.getInt("voiceVolume",100)/100f);
        preferences.registerOnSharedPreferenceChangeListener(volumeListener);
        playback=new Playback(this::render,audioOutput,SystemClock::elapsedRealtime,overlay,BridgeLog::add);
        overlay.bind(playback);activePlayback=playback;
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("bridge","Voice Bridge Overlay",NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,BridgeService.class).setAction("STOP"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n=new Notification.Builder(this,"bridge").setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("Voice Bridge Overlay").setContentText("Đang phục vụ TTS trên localhost").setContentIntent(open).addAction(new Notification.Action.Builder(null,"Dừng",stop).build()).setOngoing(true).build();
        startForeground(1,n);
        secret=MainActivity.token(this);running=true;status="Đang khởi tạo TTS…";
        Handler main=new Handler(Looper.getMainLooper());
        engine=new TextToSpeech(getApplicationContext(),result->main.post(()->{
            if(!running||engine==null)return;
            if(status.equals("Lỗi settings.json"))return;
            if(result!=TextToSpeech.SUCCESS){status="Android TTS lỗi · vẫn có thể thử Microsoft";BridgeLog.add(status);engineInit.countDown();return;}
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                @Override public void onStart(String id){}
                @Override public void onDone(String id){complete(id,true);}
                @Override public void onError(String id){complete(id,false);}
                @Override public void onError(String id,int code){complete(id,false);}
            });
            ready=true;engineInit.countDown();if(!status.equals("Lỗi settings.json"))status="Đang chạy · "+engine.getDefaultEngine();BridgeLog.add(status);
        }));
        worker=new Thread(this::serve,"wv-tts-http");worker.start();
    }
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent!=null&&"STOP".equals(intent.getAction()))stopSelf();
        return START_NOT_STICKY;
    }
    private void complete(String id,boolean success){Pending p=pending;if(p!=null&&p.id.equals(id)){p.success=success;p.done.countDown();}}
    private void serve(){
        try{softsub=new Softsub(Settings.load(getFilesDir()));}
        catch(Exception e){status="Lỗi settings.json";BridgeLog.add(status);return;}
        try(ServerSocket listener=new ServerSocket()){
            listener.setReuseAddress(true);listener.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"),PORT),8);
            server=listener;if(!running)return;BridgeLog.add("Listening · 127.0.0.1:"+PORT);
            while(running){
                try(Socket s=listener.accept()){
                    client=s;s.setSoTimeout(5000);handle(s);
                }catch(IOException e){if(!running)break;}finally{client=null;}
            }
        }catch(IOException e){if(running){status="Không mở được localhost:"+PORT;new Handler(Looper.getMainLooper()).post(this::stopSelf);}}
    }
    private static String line(InputStream in,int max)throws IOException{
        ByteArrayOutputStream b=new ByteArrayOutputStream();
        while(b.size()<max){int c=in.read();if(c<0){if(b.size()==0)return null;throw new EOFException();}if(c==10){byte[] a=b.toByteArray();int len=a.length;if(len>0&&a[len-1]==13)len--;return new String(a,0,len,StandardCharsets.US_ASCII);}b.write(c);}
        throw new IOException("Header too long");
    }
    private static byte[] readBody(InputStream in,int length)throws IOException{
        byte[] a=new byte[length];int at=0;
        while(at<length){int n=in.read(a,at,length-at);if(n<0)throw new EOFException();at+=n;}
        return a;
    }
    private void handle(Socket socket)throws IOException{
        InputStream in=new BufferedInputStream(socket.getInputStream());OutputStream out=socket.getOutputStream();
        try {
            String first=line(in,2048);if(first==null)return;
            String[] request=first.split(" ");if(request.length!=3||!request[2].startsWith("HTTP/1.")){error(out,400,"Bad request");return;}
            Map<String,String> headers=new HashMap<>();int total=0;
            for(int i=0;i<64;i++){String l=line(in,4096);if(l==null)throw new EOFException();if(l.isEmpty())break;total+=l.length();if(total>16384||i==63)throw new IOException("Headers too large");int p=l.indexOf(':');if(p<=0)throw new IOException("Invalid header");String name=l.substring(0,p).trim().toLowerCase(Locale.ROOT);if(headers.put(name,l.substring(p+1).trim())!=null)throw new IOException("Duplicate header");}
            String host=headers.getOrDefault("host","");
            if(!host.equals("127.0.0.1:"+PORT)){error(out,400,"Loopback host required");return;}
            String auth=headers.getOrDefault("authorization","");
            if(!MessageDigest.isEqual(auth.getBytes(StandardCharsets.UTF_8),("Bearer "+secret).getBytes(StandardCharsets.UTF_8))){error(out,401,"Invalid token");return;}
            if(headers.containsKey("transfer-encoding")){error(out,400,"Chunked requests unsupported");return;}
            boolean sourceRequest="POST".equals(request[0])&&"/source".equals(request[1]);
            boolean track="POST".equals(request[0])&&"/track".equals(request[1]);
            boolean sync="POST".equals(request[0])&&"/sync".equals(request[1]);
            boolean online="POST".equals(request[0])&&"/natural".equals(request[1]);
            boolean translate="POST".equals(request[0])&&"/translate".equals(request[1]);
            if(!running||(!sourceRequest&&!track&&!sync&&!online&&!translate&&(!ready||engine==null))){error(out,503,"TTS engine not ready");return;}
            if("GET".equals(request[0])&&"/voices".equals(request[1])){respond(out,200,"application/json",voices().toString().getBytes(StandardCharsets.UTF_8));return;}
            if(!sourceRequest&&!track&&!sync&&!online&&!translate&&(!"POST".equals(request[0])||!"/tts".equals(request[1]))){error(out,404,"Not found");return;}
            if(!headers.getOrDefault("content-type","").toLowerCase(Locale.ROOT).startsWith("application/json")){error(out,400,"JSON required");return;}
            int length=Integer.parseInt(headers.getOrDefault("content-length","0"));
            if(length<=0||length>(track?8*1024*1024:MAX_BODY)){error(out,413,"Invalid body length");return;}
            JSONObject json=new JSONObject(new String(readBody(in,length),StandardCharsets.UTF_8));
            String text=json.optString("text",""),voice=json.optString("voice",""),language=json.optString("language","");
            if(sourceRequest){
                JSONObject reply=playback.source(json);
                respond(out,200,"application/json",reply.toString().getBytes(StandardCharsets.UTF_8));return;
            }
            if(track||sync){
                JSONObject reply;
                if(track){
                    String source=json.getString("source");
                    Settings config=Settings.load(getFilesDir());
                    config.language(source);
                    synchronized(playback){
                        reply=new JSONObject().put("id",playback.load(json.has("id")?json.getString("id"):null,source,json.getJSONArray("cues"),json.optJSONObject("metadata")));
                        if(!config.same(softsub.settings)){
                            Softsub old=softsub;softsub=new Softsub(config);old.stop();
                            BridgeLog.add("Bộ dịch · "+config.translationLabel());
                        }
                    }
                }else reply=playback.sync(json);
                respond(out,200,"application/json",reply.toString().getBytes(StandardCharsets.UTF_8));return;
            }
            if(translate){
                JSONArray translated;
                try{translated=softsub.batch(json.getJSONArray("items"));}
                catch(Exception ex){error(out,502,softsub.settings.translationLabel()+" translation failed");return;}
                respond(out,200,"application/json; charset=utf-8",new JSONObject().put("items",translated).toString().getBytes(StandardCharsets.UTF_8));
                return;
            }
            if(text.trim().isEmpty()||text.length()>TextToSpeech.getMaxSpeechInputLength()||voice.length()>200||language.length()>32){error(out,400,"Invalid synthesis request");return;}
            if(online){
                if(!language.equals("vi-VN")){error(out,400,"Expected vi-VN");return;}
                byte[] mp3;
                try {mp3=natural.render(voice,text);}
                catch(IOException e){error(out,502,e.getMessage());return;}
                respond(out,200,"audio/mpeg",mp3);return;
            }
            byte[] audio=synthesize(text,voice,language);respond(out,200,"audio/wav",audio);
        }catch(IllegalArgumentException e){error(out,400,e.getMessage()==null?"Invalid request":e.getMessage());}
        catch(org.json.JSONException e){error(out,400,"Invalid JSON");}
        catch(Exception e){error(out,503,e.getMessage()==null?"Synthesis failed":e.getMessage());}
    }
    private JSONObject voices()throws Exception{
        TextToSpeech t=engine;Set<Voice> set=t.getVoices();if(set==null)throw new IOException("No voices from engine");
        JSONArray result=new JSONArray();
        List<Voice> ordered=new ArrayList<>(set);ordered.sort(Comparator.comparing(Voice::getName));
        for(Voice v:ordered){JSONObject item=new JSONObject();item.put("id",v.getName());item.put("lang",v.getLocale().toLanguageTag());item.put("network",v.isNetworkConnectionRequired());item.put("quality",v.getQuality());result.put(item);}
        JSONObject json=new JSONObject();json.put("engine",t.getDefaultEngine());json.put("voices",result);return json;
    }
    private synchronized byte[] synthesize(String text,String id,String language)throws Exception{
        TextToSpeech t=engine;if(t==null||!running)throw new IOException("TTS not ready");
        if("default".equals(id)){Voice v=t.getDefaultVoice();if(v==null||t.setVoice(v)!=TextToSpeech.SUCCESS)throw new IllegalArgumentException("Default voice unavailable");}
        else if(!id.isEmpty()){
            Set<Voice> available=t.getVoices();Voice selected=null;if(available!=null)for(Voice v:available)if(id.equals(v.getName())){selected=v;break;}
            if(selected==null||t.setVoice(selected)!=TextToSpeech.SUCCESS)throw new IllegalArgumentException("Voice unavailable: "+id);
        }else{
            Locale locale=Locale.forLanguageTag(language.replace('_','-'));
            if("vi".equals(locale.getLanguage())&&locale.getCountry().isEmpty())locale=Locale.forLanguageTag("vi-VN");
            if("zh".equals(locale.getLanguage())&&locale.getCountry().isEmpty())locale=Locale.forLanguageTag("zh-CN");
            if(locale.getLanguage().isEmpty()||t.setLanguage(locale)<0)throw new IllegalArgumentException("Language unavailable");
        }
        t.setSpeechRate(1f);t.setPitch(1f);
        File file=File.createTempFile("tts-",".wav",getCacheDir());Pending p=new Pending();pending=p;
        try{
            if(t.synthesizeToFile(text,new Bundle(),file,p.id)!=TextToSpeech.SUCCESS)throw new IOException("Engine refused synthesis");
            if(!p.done.await(20,TimeUnit.SECONDS)){t.stop();throw new IOException("Synthesis timeout");}
            if(!p.success||!running)throw new IOException("Engine synthesis failed");
            long length=file.length();if(length<44||length>MAX_AUDIO)throw new IOException("Invalid WAV size");
            byte[] bytes;try(InputStream input=new FileInputStream(file)){bytes=readBody(input,(int)length);}
            if(bytes[0]!='R'||bytes[1]!='I'||bytes[2]!='F'||bytes[3]!='F'||bytes[8]!='W'||bytes[9]!='A'||bytes[10]!='V'||bytes[11]!='E')throw new IOException("Engine did not return WAV");
            return bytes;
        }finally{pending=null;file.delete();}
    }
    private static void error(OutputStream out,int code,String message)throws IOException{
        JSONObject json=new JSONObject();try{json.put("message",message);}catch(Exception ignored){}
        respond(out,code,"application/json",json.toString().getBytes(StandardCharsets.UTF_8));
    }
    private static void respond(OutputStream out,int code,String mime,byte[] data)throws IOException{
        String header="HTTP/1.1 "+code+(code==200?" OK":" Error")+"\r\nContent-Type: "+mime+"\r\nContent-Length: "+data.length+"\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\r\n";
        out.write(header.getBytes(StandardCharsets.US_ASCII));out.write(data);out.flush();
    }
    @Override public void onDestroy(){
        running=ready=false;engineInit.countDown();if(preferences!=null)preferences.unregisterOnSharedPreferenceChangeListener(volumeListener);activePlayback=null;playback.close();BridgeLog.add("Dừng Bridge");overlay.close();natural.close();if(softsub!=null)softsub.stop();status="Đã dừng";
        try{if(server!=null)server.close();}catch(IOException ignored){}
        try{if(client!=null)client.close();}catch(IOException ignored){}
        Pending p=pending;if(p!=null)p.done.countDown();
        TextToSpeech t=engine;engine=null;if(t!=null){t.stop();t.shutdown();}
        if(worker!=null)worker.interrupt();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();
    }
}
