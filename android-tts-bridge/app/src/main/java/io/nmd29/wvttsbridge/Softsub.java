package io.nmd29.wvttsbridge;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.regex.*;
import java.util.concurrent.TimeUnit;
import org.json.*;
import okhttp3.*;

final class Softsub {
    private final OkHttpClient client=new OkHttpClient.Builder().callTimeout(15,TimeUnit.SECONDS)
            .followRedirects(false).retryOnConnectionFailure(false).build();
    private final LinkedHashMap<String,String> cache=new LinkedHashMap<>(128,.75f,true);
    void stop(){client.dispatcher().cancelAll();client.connectionPool().evictAll();}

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
    JSONArray batch(JSONArray input)throws Exception{
        if(input.length()<1||input.length()>8)throw new IllegalArgumentException("Expected 1-8 cues");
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
        JSONObject msg=new JSONObject().put("role","user").put("content",
            "Translate each Chinese subtitle into natural Vietnamese. Return one [id] translation per line, preserve IDs.\n"+text);
        String body=new JSONObject().put("model","Index-Translate-35B-A3B")
            .put("messages",new JSONArray().put(msg)).toString();
        Request req=new Request.Builder().url("https://index-translate.bilibili.com/v1/chat/completions")
            .post(RequestBody.create(MediaType.get("application/json; charset=utf-8"),body)).build();
        try(Response res=client.newCall(req).execute()){
            if(!res.isSuccessful())throw new IOException("Index HTTP "+res.code());
            if(res.body()==null||res.body().source().request(65537))throw new IOException("Invalid Index response");
            String value=parse(res.body().string());
            if(value.length()>4000)throw new IOException("Translation too long");
            JSONArray result=ordered(value,input.length());
            cache.put(text,value);
            if(cache.size()>1024)cache.remove(cache.keySet().iterator().next());
            return result;
        }
    }
}
