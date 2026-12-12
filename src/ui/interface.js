    let uiStarted=false,initialVideoProbe=null,initialVideoObserver=null;
    function waitForInitialVideo(){
        if(initialVideoObserver)return;
        const cleanup=()=>{clearTimeout(initialVideoProbe);initialVideoProbe=null;initialVideoObserver?.disconnect();initialVideoObserver=null;document.removeEventListener('visibilitychange',onVisible);};
        const probe=()=>{initialVideoProbe=null;if(uiStarted){cleanup();return;}if(siteAdapter.selectVideo()){cleanup();init();return;}initialVideoProbe=setTimeout(probe,document.hidden?30000:10000);};
        const queue=()=>{clearTimeout(initialVideoProbe);initialVideoProbe=setTimeout(probe,300);};
        const onVisible=()=>{if(!document.hidden)queue();};
        initialVideoObserver=new MutationObserver(records=>{
            if(records.some(record=>[...record.addedNodes].some(node=>node.nodeType===1&&(node.matches?.('video')||node.shadowRoot||node.querySelector?.('video')))))queue();
        });
        initialVideoObserver.observe(document.documentElement,{childList:true,subtree:true});
        document.addEventListener('visibilitychange',onVisible);queue();
    }
    function init(){
        if(uiStarted)return;
        if(window!==window.top&&siteAdapter.id==='bilibili')return;
        if(window!==window.top&&(innerWidth<240||innerHeight<140))return;
        if(siteAdapter.id==='html5'&&!siteAdapter.selectVideo()){waitForInitialVideo();return;}
        if(root)return;
        const host=createOverlayHost();
        uiStarted=true;
        installPanelMarkup();
        const {voiceTest}=installSettingsControls();
        const panel=createPanelController(host);
        try{if(/Android/i.test(navigator.userAgent)&&localStorage.getItem('bili-ai-engine')===null)$('engine').value='system';}catch{}synth?.addEventListener?.('voiceschanged',loadVoices);loadVoices();setTimeout(loadVoices,1000);setTimeout(loadVoices,3000);updateStatusByCapture();
        installServiceManager();
        installCustomTtsEditor(voiceTest);
        const layout=installControlLayout({viewport:panel.viewport});
        panel.connectLayout(layout);
        bind();panel.mount();
        installSubtitleDiscovery();
        installBackgroundRuntime({layout,mount:panel.mount});
        autoTimer=setTimeout(analyze,800);
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
