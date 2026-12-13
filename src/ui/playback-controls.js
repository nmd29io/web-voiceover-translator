    function installTtsVolume(){
        const input=$('ttsVolume'),out=$('ttsVolumeOut');
        input.value=String(Math.round(ttsVolume*100));out.textContent=input.value+'%';
        input.oninput=()=>{
            ttsVolume=clamp(Number(input.value)/100,0,1);out.textContent=input.value+'%';
            if(audioPlayer)audioPlayer.volume=ttsVolume;
            try{localStorage.setItem('bili-ai-tts-volume',String(ttsVolume));}catch{}
        };
    }
    function formatVideoTime(t){if(!Number.isFinite(t)||t<0)return '--:--';const n=Math.floor(t);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');}
    function renderVideoControls(){
        if(!$||!$('videoPlay')||(typeof uiVisible==='function'&&!uiVisible()))return;
        const p=$('videoPlay'),r=$('videoRate'),t=$('videoTime'),playing=!!video&&!video.paused&&!video.ended,rate=preferredRate??baseVideoRate();p.disabled=!video;r.disabled=!video;
        if(![...r.options].some(o=>Number(o.value)===rate))r.add(new Option(rate+'x',String(rate)));r.value=String(rate);const slider=$('wvVideoSpeed'),out=$('wvVideoSpeedOut');if(slider&&root.activeElement!==slider)slider.value=String(rate);if(out)out.textContent=rate.toFixed(2)+'×';
        const label=playing?'Pause':'Play';p.title=label;p.setAttribute('aria-label',label);p.textContent=playing?'Ⅱ':'▶';const time=formatVideoTime(video?.currentTime)+' / '+formatVideoTime(video?.duration);if(t.textContent!==time)t.textContent=time;
    }
