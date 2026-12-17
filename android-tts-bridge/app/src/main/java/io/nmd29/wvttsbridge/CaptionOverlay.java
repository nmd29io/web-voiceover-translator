package io.nmd29.wvttsbridge;

import android.content.*;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.text.TextUtils;
import java.util.Arrays;

final class CaptionOverlay implements Playback.Captions, SharedPreferences.OnSharedPreferenceChangeListener {
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Context context;
    private final WindowManager manager;
    private final SharedPreferences prefs;
    private final LinearLayout box;
    private final TextView top,center,bottom;
    private final WindowManager.LayoutParams params;
    private volatile String[] current={"","","","","false"};
    private volatile boolean closed;
    private final Runnable update=this::draw;
    private int dp(int value){return Math.round(value*context.getResources().getDisplayMetrics().density);}
    CaptionOverlay(Context context){
        this.context=context;
        prefs=context.getSharedPreferences("bridge",Context.MODE_PRIVATE);
        manager=context.getSystemService(WindowManager.class);
        box=new LinearLayout(context);
        box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);
        box.setPadding(dp(14),dp(7),dp(14),dp(7));
        GradientDrawable bg=new GradientDrawable();bg.setCornerRadius(dp(9));bg.setColor(0xeb10141c);
        box.setBackground(bg);
        top=row(14,0xffd5dbe4,1);center=row(19,0xffffffff,3);bottom=row(15,0xffd5dbe4,2);
        params=new WindowManager.LayoutParams(-2,-2,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
            PixelFormat.TRANSLUCENT);
        params.gravity=Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL;
        params.y=dp(64);params.horizontalMargin=.04f;params.alpha=.79f;
        prefs.registerOnSharedPreferenceChangeListener(this);
    }
    private TextView row(int size,int color,int max){
        TextView v=new TextView(context);v.setGravity(Gravity.CENTER);v.setTextSize(size);
        v.setTextColor(color);v.setMaxLines(max);v.setEllipsize(TextUtils.TruncateAt.END);
        v.setShadowLayer(3,0,1,0xff000000);box.addView(v);return v;
    }
    private void set(TextView view,String text){
        view.setVisibility(text.isEmpty()?View.GONE:View.VISIBLE);view.setText(text);
    }
    public void show(String prev,String line,String original,String next,boolean inCue){
        if(closed)return;
        String[] frame={prev,line,original,next,Boolean.toString(inCue)};
        if(Arrays.equals(current,frame))return;
        current=frame;
        main.removeCallbacks(update);main.post(update);
    }
    private void remove(){
        if(box.getParent()!=null)try{manager.removeViewImmediate(box);}catch(IllegalArgumentException ignored){}
    }
    private void draw(){
        int mode=prefs.getInt("captions",0);
        String[] frame=current;
        if(closed||mode==0||mode!=3&&!Boolean.parseBoolean(frame[4])||frame[1].isEmpty()||!android.provider.Settings.canDrawOverlays(context)){
            remove();return;
        }
        set(top,mode==3?frame[0]:"");
        set(center,frame[1]);
        set(bottom,mode==3?frame[3]:mode==2&&!frame[2].equals(frame[1])?frame[2]:"");
        if(box.getParent()==null)try{manager.addView(box,params);}
        catch(WindowManager.BadTokenException|WindowManager.InvalidDisplayException|SecurityException e){
            remove();
        }
    }
    public void onSharedPreferenceChanged(SharedPreferences p,String key){
        if("captions".equals(key))draw();
    }
    void close(){
        closed=true;prefs.unregisterOnSharedPreferenceChangeListener(this);main.removeCallbacks(update);remove();
    }
}
