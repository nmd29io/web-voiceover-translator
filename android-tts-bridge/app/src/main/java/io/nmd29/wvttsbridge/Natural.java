package io.nmd29.wvttsbridge;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import okhttp3.*;
import okio.ByteString;

/** Experimental Microsoft Read Aloud transport. One active turn per connection. */
final class Natural extends WebSocketListener implements Closeable {
    static final String FEMALE="vi-VN-HoaiMyNeural", MALE="vi-VN-NamMinhNeural";
    private static final String CLIENT="6A5AA1D4EAFF4E9FB37E23D68491D6F4";
    private final OkHttpClient http;
    private WebSocket socket;
    private boolean closed;
    private Turn current;
    private static final class Turn {
        final CountDownLatch done=new CountDownLatch(1);
        final ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        final String id=uuid();
        String error;
    }
    Natural(OkHttpClient http){this.http=http;}
    static String uuid(){return UUID.randomUUID().toString().replace("-","");}
    static String endpoint(long millis) throws Exception {
        long seconds=millis/1000+11644473600L;
        String material=Long.toString((seconds-seconds%300)*10000000L)+CLIENT;
        String digest=ByteString.of(MessageDigest.getInstance("SHA-256").digest(material.getBytes(StandardCharsets.US_ASCII))).hex().toUpperCase(Locale.ROOT);
        return "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken="+CLIENT+
            "&ConnectionId="+uuid()+"&Sec-MS-GEC="+digest+"&Sec-MS-GEC-Version=2-143.0.3650.75";
    }
    static String speech(String voice,String text){
        if(!MALE.equals(voice)&&!FEMALE.equals(voice))throw new IllegalArgumentException("Unsupported vi-VN voice");
        String body=text.replaceAll("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f]"," ").replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");
        return "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='vi-VN'><voice name='"+voice+"'><prosody rate='+0%' pitch='+0Hz' volume='+0%'>"+body+"</prosody></voice></speak>";
    }
    byte[] render(String voice,String text)throws Exception{
        String xml=speech(voice,text);
        Turn turn=new Turn();
        synchronized(this){
            if(closed||current!=null)throw new IOException("Natural unavailable");
            if(socket==null){
                Request r=new Request.Builder().url(endpoint(System.currentTimeMillis())).build();
                socket=http.newWebSocket(r,this);
                if(!socket.send("Path:speech.config\r\nContent-Type:application/json; charset=utf-8\r\n\r\n{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":false,\"wordBoundaryEnabled\":false},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}\r\n")){
                    reset("Natural connection failed");throw new IOException("Natural connection failed");
                }
            }
            current=turn;
            if(!socket.send("X-RequestId:"+turn.id+"\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n"+xml))reset("Natural write failed");
        }
        try{
            if(!turn.done.await(20,TimeUnit.SECONDS))throw new IOException("Natural timeout");
            if(turn.error!=null)throw new IOException(turn.error);
            return turn.bytes.toByteArray();
        }finally{synchronized(this){if(current==turn)reset("Natural interrupted");}}
    }
    static String field(String headers,String name){
        for(String line:headers.split("\r\n")){
            int p=line.indexOf(':');
            if(p>0&&name.equalsIgnoreCase(line.substring(0,p)))return line.substring(p+1).trim();
        }
        return "";
    }
    private boolean matches(String header){
        String id=field(header,"X-RequestId");
        return current!=null&&(id.isEmpty()||current.id.equalsIgnoreCase(id));
    }
    @Override public synchronized void onMessage(WebSocket ws,ByteString data){
        if(ws!=socket||current==null)return;
        if(data.size()<2){reset("Natural frame truncated");return;}
        int end=2+256*(data.getByte(0)&255)+(data.getByte(1)&255);
        if(end>data.size()){reset("Natural header truncated");return;}
        String h=data.substring(2,end).utf8();
        if(!matches(h)||!"audio".equals(field(h,"Path")))return;
        if(data.size()-end>8388608-current.bytes.size()){reset("Natural audio too large");return;}
        byte[] chunk=data.substring(end).toByteArray();
        current.bytes.write(chunk,0,chunk.length);
    }
    @Override public synchronized void onMessage(WebSocket ws,String data){
        if(ws!=socket||!matches(data)||!"turn.end".equals(field(data,"Path")))return;
        if(current.bytes.size()==0){reset("Natural empty response");return;}
        current.done.countDown();current=null;
    }
    private void reset(String reason){
        WebSocket old=socket;socket=null;
        if(current!=null){current.error=reason;current.done.countDown();current=null;}
        if(old!=null)old.cancel();
    }
    @Override public synchronized void onFailure(WebSocket ws,Throwable e,Response r){
        if(ws==socket)reset(r==null?"Natural "+e.getClass().getSimpleName():"Natural HTTP "+r.code());
    }
    @Override public synchronized void onClosing(WebSocket ws,int code,String reason){
        if(ws==socket)reset("Natural closed "+code);
    }
    @Override public synchronized void close(){closed=true;reset("Natural stopped");}
}
