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
        const testBox=document.createElement('div');testBox.style.cssText='padding:6px;border:1px solid #555';const runButton=document.createElement('button'),exportButton=document.createElement('button'),testStatus=document.createElement('pre');runButton.textContent='Run provider tests';exportButton.textContent='Export report JSON';testStatus.style.whiteSpace='pre-wrap';testBox.append(runButton,exportButton,testStatus);$('inspectList').parentElement.append(testBox);
        let report=[];runButton.onclick=async()=>{runButton.disabled=true;report=[];try{for(const {id:p} of serviceProviders('translation')){const started=performance.now();const result=await new Promise(resolve=>providerBatch(p,[{contextIndex:1,text:'你是谁？'}],'Translate into Vietnamese. Return only dialogue: 你是谁？',(error,values)=>resolve({provider:p,error,values,ms:performance.now()-started})));report.push(result);testStatus.textContent=JSON.stringify(report,null,2);}}finally{runButton.disabled=false;}};
        exportButton.onclick=()=>download('bilibili-runtime-report.json',JSON.stringify({version:VERSION,tests:report,latencies:providerSamples,audio:{generated:audioGenerated,errors:audioErrors,underruns:audioUnderruns,bytes:audioBytes},skippedLate},null,2),false);
        installCustomProviderEditor();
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
