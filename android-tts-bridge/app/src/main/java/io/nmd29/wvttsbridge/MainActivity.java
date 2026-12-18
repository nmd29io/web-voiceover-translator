package io.nmd29.wvttsbridge;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.SeekBar;
import java.security.SecureRandom;

public final class MainActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView status,logView,subtitleStatus;
    private Button captions,translation;
    private final String[] modes={"Tắt","Phụ đề","Song ngữ","Bản chép lời"};
    private void updateMode(){
        int mode=getSharedPreferences("bridge",MODE_PRIVATE).getInt("captions",0);
        captions.setText("Lớp phủ · "+modes[mode]+(mode!=0&&!android.provider.Settings.canDrawOverlays(this)?" · Chưa cấp quyền":""));
    }
    private final Runnable refresh = new Runnable() {
        @Override public void run() { status.setText(BridgeService.status); subtitleStatus.setText(BridgeService.subtitleStatus()); String log=BridgeLog.snapshot(); if(!log.contentEquals(logView.getText()))logView.setText(log); handler.postDelayed(this, 800); }
    };
    static synchronized String token(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences("bridge", MODE_PRIVATE);
        String value = prefs.getString("token", "");
        if (value.matches("[a-f0-9]{64}")) return value;
        byte[] random = new byte[32]; new SecureRandom().nextBytes(random);
        StringBuilder out = new StringBuilder();
        for (byte b : random) out.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        value = out.toString(); prefs.edit().putString("token", value).apply(); return value;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout body = new LinearLayout(this); body.setOrientation(LinearLayout.VERTICAL);
        int pad = (int)(20 * getResources().getDisplayMetrics().density); body.setPadding(pad,pad,pad,pad);
        ScrollView scroll = new ScrollView(this); scroll.addView(body); setContentView(scroll);
        TextView title = new TextView(this); title.setText("Voice Bridge Overlay"); title.setTextSize(24); body.addView(title);
        status = new TextView(this); status.setTextSize(16); body.addView(status);
        subtitleStatus=new TextView(this);subtitleStatus.setTextSize(14);body.addView(subtitleStatus);
        translation=new Button(this);translation.setAllCaps(false);body.addView(translation);
        translation.setOnClickListener(v->{
            try{
                Settings config=Settings.load(getFilesDir());
                new android.app.AlertDialog.Builder(this).setTitle("Bộ dịch")
                    .setSingleChoiceItems(Settings.TRANSLATORS,config.selection(),(dialog,choice)->{
                        try{Settings.select(getFilesDir(),choice);updateTranslation();dialog.dismiss();}
                        catch(Exception e){Toast.makeText(this,"Không lưu được bộ dịch",Toast.LENGTH_SHORT).show();}
                    }).show();
            }catch(Exception e){Toast.makeText(this,"Lỗi settings.json",Toast.LENGTH_SHORT).show();}
        });
        captions=new Button(this);captions.setAllCaps(false);body.addView(captions);
        captions.setOnClickListener(v->new android.app.AlertDialog.Builder(this)
            .setTitle("Hiển thị trên video").setItems(modes,(dialog,mode)->{
                getSharedPreferences("bridge",MODE_PRIVATE).edit().putInt("captions",mode).apply();
                updateMode();
                if(mode!=0&&!android.provider.Settings.canDrawOverlays(this)){
                    try{startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        android.net.Uri.parse("package:"+getPackageName())));}
                    catch(android.content.ActivityNotFoundException e){
                        Toast.makeText(this,"Hãy cấp quyền hiển thị trên ứng dụng khác trong Cài đặt",Toast.LENGTH_LONG).show();
                    }
                }
            }).show());
        android.content.SharedPreferences prefs=getSharedPreferences("bridge",MODE_PRIVATE);
        TextView volume=new TextView(this);volume.setText("Âm lượng giọng đọc · "+prefs.getInt("voiceVolume",100)+"%");body.addView(volume);
        SeekBar slider=new SeekBar(this);slider.setMax(100);slider.setProgress(prefs.getInt("voiceVolume",100));body.addView(slider);
        slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onProgressChanged(SeekBar bar,int value,boolean user){
                volume.setText("Âm lượng giọng đọc · "+value+"%");
                if(user)prefs.edit().putInt("voiceVolume",value).apply();
            }
            public void onStartTrackingTouch(SeekBar bar){}
            public void onStopTrackingTouch(SeekBar bar){}
        });
        TextView result=new TextView(this);body.addView(result);
        button(body,"Thử bộ dịch",v->{
            v.setEnabled(false);result.setText("Đang thử bộ dịch…");
            new Thread(()->{
                String message,label="Bộ dịch";Softsub probe=null;
                try{
                    Settings cfg=Settings.load(getFilesDir());label=cfg.translationLabel();long start=android.os.SystemClock.elapsedRealtime();
                    probe=new Softsub(cfg);
                    org.json.JSONArray test=new org.json.JSONArray().put("你好").put("谢谢你");
                    org.json.JSONArray translated=probe.batch(test);
                    message=cfg.translationLabel()+" · "+translated.getString(0)+" / "+translated.getString(1)+" · "+(android.os.SystemClock.elapsedRealtime()-start)+" ms";
                }catch(Exception e){message=label+" · Lỗi dịch · "+e.getMessage();}
                finally{if(probe!=null)probe.stop();}
                String value=message;BridgeLog.add(value);
                runOnUiThread(()->{if(!isDestroyed()){v.setEnabled(true);result.setText(value);}});
            },"translation-preview").start();
        });
        button(body,"Thử Microsoft · Nam Minh",v->preview(Natural.MALE,result));
        button(body,"Thử Microsoft · Hoài My",v->preview(Natural.FEMALE,result));
        button(body,"Bật Bridge",v->{
            if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},1);
            try { startForegroundService(new Intent(this,BridgeService.class)); } catch(Exception e) { Toast.makeText(this,e.getMessage(),Toast.LENGTH_LONG).show(); }
        });
        button(body,"Dừng Bridge",v->stopService(new Intent(this,BridgeService.class)));
        button(body,"Sao chép token",v->{
            ClipData clip=ClipData.newPlainText("TTS Bridge token",token(this));
            if(Build.VERSION.SDK_INT>=33){android.os.PersistableBundle extra=new android.os.PersistableBundle();extra.putBoolean("android.content.extra.IS_SENSITIVE",true);clip.getDescription().setExtras(extra);}
            ((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(clip);
            Toast.makeText(this,"Đã sao chép token",Toast.LENGTH_SHORT).show();
        });
        button(body,"Cài đặt TTS Android",v->{
            try { startActivity(new Intent("com.android.settings.TTS_SETTINGS")); }
            catch(Exception e) { startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS)); }
        });
        TextView logTitle=new TextView(this);logTitle.setText("Log Bridge");logTitle.setTextSize(18);body.addView(logTitle);
        button(body,"Sao chép log",v->{
            ((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Voice Bridge log",BridgeLog.snapshot()));
            Toast.makeText(this,"Đã sao chép log",Toast.LENGTH_SHORT).show();
        });
        button(body,"Xóa log",v->{BridgeLog.clear();logView.setText("");});
        logView=new TextView(this);logView.setTextSize(12);logView.setTypeface(android.graphics.Typeface.MONOSPACE);
        logView.setTextIsSelectable(true);body.addView(logView);
    }
    private void updateTranslation(){
        try{translation.setText("Bộ dịch · "+Settings.load(getFilesDir()).translationLabel());}
        catch(Exception e){translation.setText("Bộ dịch · Lỗi settings.json");}
    }
    private android.media.MediaPlayer player;
    private volatile Natural test;
    private void preview(String voice, TextView result){
        if(test!=null)return;
        stopPreview();
        Natural client=new Natural(new okhttp3.OkHttpClient.Builder()
                .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build());
        test=client;
        result.setText("Đang tổng hợp qua Microsoft…");
        new Thread(()->{
            long start=android.os.SystemClock.elapsedRealtime();
            try {
                byte[] audio=client.render(voice,"Xin chào, đây là bản thử giọng đọc tiếng Việt.");
                long elapsed=android.os.SystemClock.elapsedRealtime()-start;
                runOnUiThread(()->{
                    if(test!=client)return;
                    test=null;
                    try{
                        java.io.File file=java.io.File.createTempFile("preview", ".mp3",getCacheDir());
                        try{
                            try(java.io.FileOutputStream out=new java.io.FileOutputStream(file)){out.write(audio);}
                            player=new android.media.MediaPlayer();
                            player.setDataSource(file.getAbsolutePath());
                            player.setOnCompletionListener(mp->stopPreview());
                            player.setOnErrorListener((mp,a,b)->{stopPreview();result.setText("Lỗi phát MP3");return true;});
                            player.setOnPreparedListener(mp->mp.start());
                            player.prepareAsync();
                            result.setText(voice+" · "+elapsed+" ms · "+audio.length+" byte");
                        }finally{file.delete();}
                    }catch(Exception e){stopPreview();result.setText("Không phát được MP3");}
                });
            }catch(Exception e){runOnUiThread(()->{
                if(test==client){test=null;result.setText("Lỗi: "+(e instanceof java.io.IOException?e.getMessage():e.getClass().getSimpleName()));}
            });}finally{client.close();}
        },"natural-preview").start();
    }
    private void stopPreview(){
        Natural old=test;test=null;if(old!=null)old.close();
        if(player!=null){player.release();player=null;}
    }
    @Override protected void onDestroy(){stopPreview();super.onDestroy();}
    private void button(LinearLayout body,String label,View.OnClickListener click) { Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setOnClickListener(click);body.addView(b); }
    @Override protected void onResume(){super.onResume();updateMode();updateTranslation();handler.post(refresh);}
    @Override protected void onPause(){handler.removeCallbacks(refresh);super.onPause();}
}
