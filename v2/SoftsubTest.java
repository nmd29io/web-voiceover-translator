package io.nmd29.wvttsbridge;
import java.nio.file.*;
class SoftsubTest {
 public static void main(String[] args)throws Exception{
  if(!Softsub.ordered("[1] B\n[0] A",2).getString(0).equals("A"))throw new AssertionError();
  for(String bad:new String[]{"[0] A","[0] A\n[0] B","[2] C","no ID"}){
   try{Softsub.ordered(bad,2);throw new AssertionError();}catch(java.io.IOException expected){}
  }
  if(args.length>0)System.out.println(Softsub.ordered(Softsub.parse(Files.readString(Path.of(args[0]))),3));
  System.out.println("PASS batch order, missing, duplicate and invalid IDs");
 }
}
