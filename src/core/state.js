    // Vietnamese UI and timeline integration; subtitle core adapted from Tan-TanZi (MIT).
    let root, $, segments = [], tracks = [], voices = [], video, overlay;
    let generation = 0, enabled = false, last = -1, utterance = null;
    let route = videoKey(), busy = false, verified=null, mediaInfo=null, autoTimer=null;
    const synth = pageWindow.speechSynthesis;
    let sentences=[], cursor=0, active=null, hold=null, buffering=false, speedByVoice=new Map();