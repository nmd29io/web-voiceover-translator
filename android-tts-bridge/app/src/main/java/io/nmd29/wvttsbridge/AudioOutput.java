package io.nmd29.wvttsbridge;

import android.media.*;

final class AudioOutput implements Playback.Output {
    private MediaPlayer player;
    private boolean paused;
    private float volume=1f;
    synchronized void setVolume(float value){
        volume=Math.max(0f,Math.min(1f,value));
        if(player!=null)player.setVolume(volume,volume);
    }
    public synchronized void play(byte[] data,double left,double rate)throws Exception{
        stop();
        player=new MediaPlayer();
        player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        player.setDataSource(new MediaDataSource(){
            public long getSize(){return data.length;}
            public int readAt(long pos,byte[] out,int offset,int size){
                if(pos<0||pos>=data.length)return -1;
                int count=Math.min(size,data.length-(int)pos);
                System.arraycopy(data,(int)pos,out,offset,count);return count;
            }
            public void close(){}
        });
        player.prepare();
        player.setVolume(volume,volume);
        paused=true;
        resume(left,rate);
    }
    public synchronized void resume(double left,double rate){
        if(player==null||!paused&&!player.isPlaying())return;
        double duration=(player.getDuration()-player.getCurrentPosition())/1000.0;
        float speed=(float)Math.min(1.5,Math.max(Math.min(1.5,rate),duration/left));
        player.setPlaybackParams(new PlaybackParams().setSpeed(speed).setPitch(1f));
        player.start();paused=false;
    }
    public synchronized void pause(){
        if(player!=null&&player.isPlaying()){player.pause();paused=true;}
    }
    public synchronized void stop(){if(player!=null){player.release();player=null;}paused=false;}
}
