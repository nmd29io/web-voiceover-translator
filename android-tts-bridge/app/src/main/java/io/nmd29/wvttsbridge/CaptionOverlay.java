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
    private final TextView top,center,bottom,follow;
    private final ListView transcript;
    private final BaseAdapter adapter;
    private Playback playback;
    private static final class Frame {
        final String id;final int count,row;final long revision;
        Frame(String id,int count,int row,long revision){this.id=id;this.count=count;this.row=row;this.revision=revision;}
    }
    private volatile Frame listFrame=new Frame(null,0,0,0);
    private Frame drawn=new Frame(null,0,0,0);
    private boolean autoFollow=true;
    void bind(Playback p){playback=p;}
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
        follow=new TextView(context);follow.setTextSize(12);follow.setTextColor(0xffbbded2);
        follow.setGravity(Gravity.CENTER);follow.setPadding(0,dp(4),0,dp(4));
        follow.setText("Bản chép lời · Theo câu đang phát");
        box.addView(follow);
        transcript=new ListView(context);
        follow.setOnClickListener(v->{autoFollow=true;transcript.setSelection(listFrame.row);});transcript.setDividerHeight(dp(1));
        transcript.setVerticalScrollBarEnabled(true);
        box.addView(transcript,new LinearLayout.LayoutParams(-1,dp(180)));
        adapter=new BaseAdapter(){
            public int getCount(){return drawn.count;}
            public Object getItem(int position){return playback==null?null:playback.row(drawn.id,position);}
            public long getItemId(int position){return position;}
            public View getView(int position,View convert,android.view.ViewGroup parent){
                TextView view=convert instanceof TextView?(TextView)convert:new TextView(context);
                view.setTextSize(16);view.setPadding(dp(4),dp(8),dp(4),dp(8));
                Playback.Row row=(Playback.Row)getItem(position);
                if(row==null){view.setText("");return view;}
                int t=(int)row.start;
                String stamp=String.format(java.util.Locale.ROOT,"%d:%02d",t/60,t%60);
                String text=row.text!=null?row.text:row.original;
                view.setText(stamp+"  "+text+(row.failed?"  · Lỗi":""));
                view.setTextColor(position==drawn.row?0xffc4ffe3:0xffe1e4eb);
                view.setBackgroundColor(position==drawn.row?0xff25433e:0x00000000);
                return view;
            }
        };
        transcript.setAdapter(adapter);
        transcript.setOnScrollListener(new AbsListView.OnScrollListener(){
            public void onScrollStateChanged(AbsListView list,int state){if(state==SCROLL_STATE_TOUCH_SCROLL)autoFollow=false;}
            public void onScroll(AbsListView list,int first,int count,int total){}
        });
        transcript.setOnItemClickListener((parent,view,position,item)->{
            if(playback!=null&&playback.seek(drawn.id,position)){
                autoFollow=true;
                follow.setText("Đang tua tới câu "+(position+1));
            }
        });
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
    public void transcript(String id,int count,int row,long revision){
        Frame old=listFrame;
        if(java.util.Objects.equals(old.id,id)&&old.count==count&&old.row==row&&old.revision==revision)return;
        listFrame=new Frame(id,count,row,revision);
        main.removeCallbacks(update);main.post(update);
    }
    private void remove(){
        if(box.getParent()!=null)try{manager.removeViewImmediate(box);}catch(IllegalArgumentException ignored){}
    }
    private void draw(){
        int mode=prefs.getInt("captions",0);
        String[] frame=current;
        Frame next=listFrame;
        if(closed||mode==0||(mode==3?next.id==null:!Boolean.parseBoolean(frame[4])||frame[1].isEmpty())||!android.provider.Settings.canDrawOverlays(context)){
            remove();return;
        }
        boolean list=mode==3;
        follow.setVisibility(list?View.VISIBLE:View.GONE);
        transcript.setVisibility(list?View.VISIBLE:View.GONE);
        set(top,"");set(center,list?"":frame[1]);
        set(bottom,!list&&mode==2&&!frame[2].equals(frame[1])?frame[2]:"");
        int flags=WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|(list?WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL:WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
        int width=list?Math.min(dp(520),context.getResources().getDisplayMetrics().widthPixels-dp(24)):-2;
        boolean layout=params.flags!=flags||params.width!=width;
        params.flags=flags;params.width=width;
        if(list){
            boolean changed=!java.util.Objects.equals(next.id,drawn.id);
            boolean moved=next.row!=drawn.row;
            boolean refresh=changed||moved||next.revision!=drawn.revision||next.count!=drawn.count;
            drawn=next;
            if(changed)autoFollow=true;
            if(refresh){
                adapter.notifyDataSetChanged();
                if(autoFollow&&(changed||moved))transcript.setSelection(Math.max(0,next.row-1));
                follow.setText("Bản chép lời · "+(next.row+1)+"/"+next.count+" · Theo câu");
            }
        }
        if(box.getParent()==null)try{manager.addView(box,params);}
        catch(WindowManager.BadTokenException|WindowManager.InvalidDisplayException|SecurityException e){
            remove();
        }
        else if(layout)try{manager.updateViewLayout(box,params);}catch(IllegalArgumentException e){remove();}
    }
    public void onSharedPreferenceChanged(SharedPreferences p,String key){
        if("captions".equals(key))draw();
    }
    void close(){
        closed=true;prefs.unregisterOnSharedPreferenceChangeListener(this);main.removeCallbacks(update);remove();
    }
}
