package io.nmd29.wvttsbridge;

import java.io.File;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class Settings {
    final String voice, model, prompt;
    final boolean microsoft, translate;
    final int batch;

    static Settings load(File dir) throws Exception {
        File file=new File(dir,"settings.json");
        if(!file.exists()){
            JSONObject defaults=new JSONObject().put("engine","android").put("voice","")
                .put("translate",true).put("model","Index-Translate-35B-A3B")
                .put("prompt","Translate each Chinese subtitle into natural Vietnamese.").put("batch",8);
            Files.write(file.toPath(),defaults.toString(2).getBytes(StandardCharsets.UTF_8));
        }
        if(file.length()>16384)throw new IllegalArgumentException("Settings too large");
        return new Settings(new JSONObject(new String(Files.readAllBytes(file.toPath()),StandardCharsets.UTF_8)));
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
        batch=j.getInt("batch");
        model=j.getString("model").trim();
        prompt=j.getString("prompt").trim();
        if(batch<1||batch>8||model.isEmpty()||model.length()>100||prompt.isEmpty()||prompt.length()>2000)
            throw new IllegalArgumentException("Invalid translation settings");
    }

    String language(String source){
        if("vi".equals(source))return "vi-VN";
        if(!"zh".equals(source))throw new IllegalArgumentException("Expected vi or zh");
        if(translate)return "vi-VN";
        if(microsoft)throw new IllegalArgumentException("Microsoft voice requires Vietnamese");
        return "zh-CN";
    }
}
