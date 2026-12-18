package io.nmd29.wvttsbridge;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.regex.*;
import java.util.concurrent.TimeUnit;
import org.json.*;
import okhttp3.*;

final class Softsub {
    private final OkHttpClient client;
    private final StvDns dns;
    static final class ConnectionFailure extends IOException{
        ConnectionFailure(String message,Throwable cause){super(message,cause);}
    }
    private final LinkedHashMap<String,String> cache=new LinkedHashMap<>(128,.75f,true);
    void stop(){client.dispatcher().cancelAll();client.connectionPool().evictAll();if(dns!=null)dns.close();}

    static String parse(String body) throws Exception {
        String out=new JSONObject(body).getJSONArray("choices").getJSONObject(0)
            .getJSONObject("message").getString("content").trim();
        if(out.isEmpty()||out.startsWith("{")||out.startsWith("```"))
            throw new IOException("Invalid translation");
        return out;
    }
    static JSONArray ordered(String response,int count)throws Exception{
        String[] lines=new String[count];
        Pattern pattern=Pattern.compile("^\\[(\\d+)\\]\\s*(.+)$");
        for(String row:response.split("\n")){
            if(row.trim().isEmpty())continue;
            Matcher m=pattern.matcher(row.trim());
            if(!m.matches())throw new IOException("Missing ID");
            int id=Integer.parseInt(m.group(1));
            if(id>=count||lines[id]!=null)throw new IOException("Invalid ID");
            lines[id]=m.group(2).trim();
        }
        JSONArray result=new JSONArray();
        for(String line:lines){
            if(line==null||line.isEmpty())throw new IOException("Missing cue");
            result.put(line);
        }
        return result;
    }
    final Settings settings;
    Softsub(Settings settings){
        this.settings=settings;
        dns="stv".equals(settings.provider)?new StvDns(settings.stvDoh):null;
        OkHttpClient.Builder builder=new OkHttpClient.Builder().callTimeout(15,TimeUnit.SECONDS)
            .followRedirects(false).retryOnConnectionFailure(false);
        if(dns!=null)builder.dns(dns);
        client=builder.build();
    }
    private final java.util.ArrayDeque<String[]> ahead=new java.util.ArrayDeque<>();

    String first(String source,JSONArray items)throws Exception{
        String language=settings.language(source);
        if(items.length()==0)throw new IllegalArgumentException("Empty list");
        String first=items.getString(0).trim();
        if(first.isEmpty()||first.length()>4000)throw new IllegalArgumentException("Invalid cue");
        if(!source.equals("zh")||language.equals("zh-CN")){ahead.clear();return first;}
        if(!ahead.isEmpty()&&ahead.peek()[0].equals(first))return ahead.remove()[1];
        ahead.clear();
        JSONArray input=new JSONArray();
        int remaining=4000;
        for(int i=0;i<Math.min(items.length(),settings.batch);i++){
            String line=items.getString(i).trim();
            remaining-=line.length()+5;
            if(remaining<0)break;
            input.put(line);
        }
        JSONArray output=batch(input);
        for(int i=1;i<input.length();i++)ahead.add(new String[]{input.getString(i),output.getString(i)});
        return output.getString(0);
    }

    static String parseStv(String body)throws IOException{
        String out=body.trim();
        if(out.isEmpty()||out.length()>4000||out.startsWith("<")||out.startsWith("{")||out.startsWith("[")&&!out.matches("(?s)^\\[\\d+\\].+"))
            throw new IOException("Invalid Sáng Tác Việt response");
        return out;
    }
    static Request stvRequest(String text){
        return new Request.Builder().url("https://sangtacviet.com/index.php?ngmar=trans&langhint=chinese")
            .post(new FormBody.Builder().add("ajax","trans").add("content",text).build()).build();
    }
    private Response execute(Request request)throws IOException{
        try{return client.newCall(request).execute();}
        catch(IOException e){throw new ConnectionFailure("Lỗi kết nối · "+(e.getMessage()==null?e.getClass().getSimpleName():e.getMessage()),e);}
    }

    synchronized JSONArray batch(JSONArray input)throws Exception{
        if(input.length()<1||input.length()>8)throw new IllegalArgumentException("Expected 1-8 cues");
        if(!settings.translate)return input;
        StringBuilder buf=new StringBuilder();
        for(int i=0;i<input.length();i++){
            String line=input.getString(i).replaceAll("\\s+"," ").trim();
            if(line.isEmpty())throw new IllegalArgumentException("Empty cue");
            buf.append("[").append(i).append("] ").append(line).append("\n");
        }
        String text=buf.toString();
        if(text.length()>4000)throw new IllegalArgumentException("Batch too large");
        
        String hit=cache.get(text);
        if(hit!=null)return ordered(hit,input.length());
        boolean stv="stv".equals(settings.provider);
        Request req;
        if(stv)req=stvRequest(text);
        else{
            JSONObject msg=new JSONObject().put("role","user").put("content",
                settings.prompt+" Return one [id] translation per line, preserve IDs.\n"+text);
            String body=new JSONObject().put("model",settings.model)
                .put("messages",new JSONArray().put(msg)).toString();
            req=new Request.Builder().url("https://index-translate.bilibili.com/v1/chat/completions")
                .post(RequestBody.create(MediaType.get("application/json; charset=utf-8"),body)).build();
        }
        try(Response res=execute(req)){
            if(!res.isSuccessful())throw new ConnectionFailure(settings.translationLabel()+" HTTP "+res.code(),null);
            if(res.body()==null||res.body().source().request(65537))throw new IOException("Invalid translation response");
            String value=stv?parseStv(res.body().string()):parse(res.body().string());
            if(value.length()>4000)throw new IOException("Translation too long");
            JSONArray result=ordered(value,input.length());
            cache.put(text,value);
            if(cache.size()>1024)cache.remove(cache.keySet().iterator().next());
            return result;
        }
    }
}
