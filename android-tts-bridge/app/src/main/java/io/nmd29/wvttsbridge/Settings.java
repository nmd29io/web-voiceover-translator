package io.nmd29.wvttsbridge;

import java.io.File;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class Settings {
    final String voice, model, prompt, provider;
    final boolean microsoft, translate, stvDoh;
    final int batch;

    static synchronized Settings load(File dir) throws Exception {
        return new Settings(read(dir));
    }

    private static JSONObject read(File dir) throws Exception {
        File file=new File(dir,"settings.json");
        if(!file.exists()){
            JSONObject defaults=new JSONObject().put("engine","android").put("voice","")
                .put("translate",true).put("model","Index-Translate-35B-A3B")
                .put("prompt","Translate each Chinese subtitle into natural Vietnamese.").put("batch",8);
            Files.write(file.toPath(),defaults.toString(2).getBytes(StandardCharsets.UTF_8));
        }
        if(file.length()>16384)throw new IllegalArgumentException("Settings too large");
        return new JSONObject(new String(Files.readAllBytes(file.toPath()),StandardCharsets.UTF_8));
    }

    Settings(JSONObject j)throws Exception {
        String engine=j.getString("engine");
        microsoft="microsoft".equals(engine);
        if(!microsoft&&!"android".equals(engine))throw new IllegalArgumentException("Invalid engine");
        voice=j.getString("voice").trim();
        if(voice.length()>200||microsoft&&!Natural.MALE.equals(voice)&&!Natural.FEMALE.equals(voice))
            throw new IllegalArgumentException("Invalid voice");
        if(!(j.get("translate") instanceof Boolean)||!(j.get("batch") instanceof Integer))
            throw new IllegalArgumentException("Invalid translation settings");
        translate=j.getBoolean("translate");
        provider=j.optString("provider","index");
        stvDoh=j.optBoolean("stvDoh",false);
        if(!"index".equals(provider)&&!"stv".equals(provider))throw new IllegalArgumentException("Invalid translation provider");
        batch=j.getInt("batch");
        model=j.getString("model").trim();
        prompt=j.getString("prompt").trim();
        if(batch<1||batch>8||model.isEmpty()||model.length()>100||prompt.isEmpty()||prompt.length()>2000)
            throw new IllegalArgumentException("Invalid translation settings");
    }

    static final String[] TRANSLATORS={"Index 35B","Index 9B","Sáng Tác Việt","Tắt dịch","Sáng Tác Việt · DNS Google (thử)"};
    static synchronized void select(File dir,int choice)throws Exception{
        JSONObject j=read(dir);
        if(choice<0||choice>=TRANSLATORS.length)throw new IllegalArgumentException();
        j.put("translate",choice!=3);
        if(choice!=3)j.put("provider",choice==2||choice==4?"stv":"index");
        j.put("stvDoh",choice==4);
        if(choice==0||choice==1)j.put("model",choice==0?"Index-Translate-35B-A3B":"Index-Translate-9B");
        new Settings(j);
        File tmp=new File(dir,"settings.tmp");
        Files.write(tmp.toPath(),j.toString(2).getBytes(StandardCharsets.UTF_8));
        Files.move(tmp.toPath(),new File(dir,"settings.json").toPath(),
            java.nio.file.StandardCopyOption.ATOMIC_MOVE,java.nio.file.StandardCopyOption.REPLACE_EXISTING);
    }
    int selection(){
        if(!translate)return 3;
        if("stv".equals(provider))return stvDoh?4:2;
        if("Index-Translate-9B".equals(model))return 1;
        return "Index-Translate-35B-A3B".equals(model)?0:-1;
    }
    String translationLabel(){int i=selection();return i>=0?TRANSLATORS[i]:model;}
    boolean same(Settings other){
        return other!=null&&microsoft==other.microsoft&&translate==other.translate&&batch==other.batch&&stvDoh==other.stvDoh
            &&voice.equals(other.voice)&&model.equals(other.model)&&prompt.equals(other.prompt)&&provider.equals(other.provider);
    }
    String language(String source){
        if("vi".equals(source))return "vi-VN";
        if(!"zh".equals(source))throw new IllegalArgumentException("Expected vi or zh");
        if(translate)return "vi-VN";
        if(microsoft)throw new IllegalArgumentException("Microsoft voice requires Vietnamese");
        return "zh-CN";
    }
}
