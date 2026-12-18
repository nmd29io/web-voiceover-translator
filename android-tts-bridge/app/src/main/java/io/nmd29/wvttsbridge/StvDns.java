package io.nmd29.wvttsbridge;

import java.net.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import okhttp3.*;
import org.json.*;

/** Isolated opt-in experiment for STV; normal Android DNS remains the default. */
final class StvDns implements Dns {
    private final boolean https;
    private final OkHttpClient resolver;
    private List<InetAddress> cached;
    private long expires;
    StvDns(boolean https){
        this.https=https;
        resolver=https?new OkHttpClient.Builder().callTimeout(8,TimeUnit.SECONDS)
            .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build():null;
    }
    static boolean publicAddress(InetAddress a){
        return !a.isAnyLocalAddress()&&!a.isLoopbackAddress()&&!a.isLinkLocalAddress()&&!a.isSiteLocalAddress()&&!a.isMulticastAddress();
    }
    @Override public synchronized List<InetAddress> lookup(String host)throws UnknownHostException{
        if(!"sangtacviet.com".equalsIgnoreCase(host))return Dns.SYSTEM.lookup(host);
        if(!https){
            List<InetAddress> result=new ArrayList<>();
            for(InetAddress a:Dns.SYSTEM.lookup(host))if(publicAddress(a))result.add(a);
            if(result.isEmpty())throw new UnknownHostException("Sáng Tác Việt: DNS hệ thống trả IP nội bộ (127.0.0.1...)");
            return result;
        }
        long now=System.nanoTime();
        if(cached!=null&&now<expires)return cached;
        Request req=new Request.Builder().url("https://dns.google/resolve?name=sangtacviet.com&type=A").build();
        try(Response response=resolver.newCall(req).execute()){
            if(!response.isSuccessful()||response.body()==null||response.body().source().request(16385))throw new UnknownHostException("DNS HTTPS HTTP "+response.code());
            JSONObject json=new JSONObject(response.body().string());
            if(json.getInt("Status")!=0)throw new UnknownHostException("DNS HTTPS status "+json.getInt("Status"));
            List<InetAddress> addresses=new ArrayList<>();
            long ttl=300;
            JSONArray answers=json.optJSONArray("Answer");
            if(answers!=null)for(int i=0;i<answers.length();i++){
                JSONObject a=answers.getJSONObject(i);
                if(a.optInt("type")!=1)continue;
                String ip=a.optString("data");
                if(!ip.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}"))continue;
                InetAddress address=InetAddress.getByName(ip);
                if(publicAddress(address)){addresses.add(address);ttl=Math.min(ttl,a.optLong("TTL",30));}
            }
            if(addresses.isEmpty())throw new UnknownHostException("DNS HTTPS không trả IP công khai");
            cached=Collections.unmodifiableList(addresses);expires=now+TimeUnit.SECONDS.toNanos(Math.max(0,ttl));
            return cached;
        }catch(Exception e){
            UnknownHostException failure=new UnknownHostException("Sáng Tác Việt: DNS HTTPS · "+(e.getMessage()==null?e.getClass().getSimpleName():e.getMessage()));
            failure.initCause(e);throw failure;
        }
    }
    void close(){if(resolver!=null){resolver.dispatcher().cancelAll();resolver.connectionPool().evictAll();}}
}
