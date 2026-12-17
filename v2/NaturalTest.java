package io.nmd29.wvttsbridge;
import okhttp3.*;
import okio.ByteString;
import java.util.concurrent.*;
import java.util.Arrays;

public class NaturalTest extends OkHttpClient {
    int connections;
    public WebSocket newWebSocket(Request request, WebSocketListener listener) {
        connections++;
        return new WebSocket(){
            public Request request(){return request;}
            public long queueSize(){return 0;}
            public boolean send(ByteString bytes){throw new AssertionError();}
            public boolean send(String text){
                if(text.contains("Path:ssml")){
                    if(!text.contains("&amp;"))throw new AssertionError();
                    CompletableFuture.runAsync(()->{
                        listener.onMessage(this,ByteString.encodeUtf8("\u0000\nPath:audioabc"));
                        listener.onMessage(this,"Path:turn.end\r\n");
                    });
                }
                return true;
            }
            public boolean close(int code,String reason){return true;}
            public void cancel(){}
        };
    }
    public static void main(String[] args)throws Exception{
        NaturalTest http=new NaturalTest();
        try(Natural n=new Natural(http)){
            for(String voice:new String[]{Natural.MALE,Natural.FEMALE})
                if(!Arrays.equals(n.render(voice,"A & B"),new byte[]{97,98,99}))throw new AssertionError();
            if(http.connections!=1)throw new AssertionError();
            try{n.render("unknown","text");throw new AssertionError();}catch(IllegalArgumentException expected){}
        }
        System.out.println("PASS fake socket: both voices, escaping, binary frames, reuse, invalid voice");
    }
}
