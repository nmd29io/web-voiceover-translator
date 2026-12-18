package io.nmd29.wvttsbridge;
import java.nio.file.*;
class SoftsubTest {
 public static void main(String[] args)throws Exception{
  if(!Softsub.ordered("[1] B\n[0] A",2).getString(0).equals("A"))throw new AssertionError();
  for(String bad:new String[]{"[0] A","[0] A\n[0] B","[2] C","no ID"}){
   try{Softsub.ordered(bad,2);throw new AssertionError();}catch(java.io.IOException expected){}
  }
  Path dir=Files.createTempDirectory("translation-config");
  Settings original=Settings.load(dir.toFile());
  if(original.selection()!=0)throw new AssertionError();
  for(int i=0;i<Settings.TRANSLATORS.length;i++){
   Settings.select(dir.toFile(),i);
   Settings cfg=Settings.load(dir.toFile());
   if(cfg.selection()!=i||!cfg.voice.equals(original.voice)||!cfg.prompt.equals(original.prompt)||cfg.batch!=original.batch)throw new AssertionError();
  }
  Settings.select(dir.toFile(),0);
  if(!Settings.load(dir.toFile()).same(original))throw new AssertionError();
  okhttp3.Request request=Softsub.stvRequest("你好 & 谢谢");
  okhttp3.FormBody form=(okhttp3.FormBody)request.body();
  if(!request.method().equals("POST")||!form.value(0).equals("trans")||!form.value(1).equals("你好 & 谢谢"))throw new AssertionError();
  if(!Softsub.parseStv(" Chào bạn.\n").equals("Chào bạn."))throw new AssertionError();
  for(String bad:new String[]{"","<html>error</html>","{}","[]"}){
   try{Softsub.parseStv(bad);throw new AssertionError();}catch(java.io.IOException expected){}
  }
  if(!Softsub.ordered(Softsub.parseStv("[0] Ngươi hảo\n\t[1] Cám ơn ngươi\n"),2).getString(1).equals("Cám ơn ngươi"))throw new AssertionError();
  if(!request.url().host().equals("sangtacviet.app"))throw new AssertionError();
  org.json.JSONObject old=new org.json.JSONObject(Files.readString(dir.resolve("settings.json"))).put("provider","stv").put("stvDoh",true);
  if(new Settings(old).selection()!=2)throw new AssertionError();
  System.out.println("PASS translator preference migration, STV form and response validation");
  if(args.length>0)System.out.println(Softsub.ordered(Softsub.parse(Files.readString(Path.of(args[0]))),3));
  System.out.println("PASS batch order, missing, duplicate and invalid IDs");
 }
}
