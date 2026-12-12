    function refreshTranslationServiceOptions(initial=false){
        const models=serviceProviders('translation');
        for(const id of ['primaryProvider','fallbackProvider']){
            const select=$(id);if(!select)continue;let selected=select.value;
            if(initial)try{selected=localStorage.getItem('bili-ai-'+id)||selected;}catch{}
            if(selected==='vp')selected='stv';
            select.replaceChildren(...(id==='fallbackProvider'?[new Option('Không dùng','')]:[]),...models.map(p=>new Option(p.displayName||p.modelName||p.name,p.id)));
            if(!models.length)select.add(new Option('Chưa có model dịch',''));
            select.value=id==='fallbackProvider'&&!$('fallbackEnabled').checked?'':models.some(p=>p.id===selected)?selected:id==='fallbackProvider'?'':models[0]?.id||'';
            select.disabled=!models.length;
            try{localStorage.setItem('bili-ai-'+id,select.value);}catch{}
        }
    }
    function installServiceManager(){
        if($('wvServiceManager'))return;
        const make=(tag,text='',cls='')=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;};
        const wrap=make('div','','group wvServiceManager');wrap.id='wvServiceManager';
        const intro=make('small','Dùng chung kết nối và API key cho các model, mỗi model có thể hỗ trợ nhiều chức năng.'),list=make('div','','wvServiceList'),add=make('button','+ Thêm dịch vụ'),serviceForm=make('div','','wvServiceForm'),modelForm=make('div','','wvServiceForm'),statusLine=make('small','','wvServiceStatus');
        statusLine.id='serviceManagerStatus';statusLine.setAttribute('role','status');serviceForm.hidden=modelForm.hidden=true;
        wrap.append(intro,list,add,serviceForm,modelForm,statusLine);$('fallbackProvider').closest('label').after(wrap);
        const style=make('style');style.textContent='.wvServiceManager{min-width:0}.wvServiceManager [hidden]{display:none!important}.wvServiceMenu{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.wvServiceMenuActions{display:flex;gap:4px;flex-wrap:wrap}.wvServiceMenuToggle{min-width:34px;font-weight:bold;letter-spacing:1px}.wvServiceCard:last-child{border-bottom:0}.wvServiceManager>small{display:block;margin:5px 0}.wvServiceCard{padding:8px 0;border-bottom:1px solid #444}.wvServiceTitle,.wvModelRow,.wvServiceActions{display:flex;align-items:center;gap:5px;flex-wrap:wrap}.wvProviderLink{flex:1!important;text-align:left;background:transparent!important;border:0!important;min-height:40px;white-space:normal;overflow-wrap:anywhere}.wvServiceTitle>span,.wvModelRow>span{flex:1;min-width:90px;overflow-wrap:anywhere}.wvServiceTitle>span{font-weight:600}.wvModelRow{margin:4px 0 4px 8px}.wvModelRow small{display:block;color:#b8b8b8;font-size:11px}.wvServiceManager button{margin:2px 0!important;flex:none}.wvServiceForm{margin-top:0;padding-top:2px}.wvServiceForm label{display:flex!important;flex-direction:column;align-items:stretch!important;gap:4px;margin:7px 0!important}.wvServiceForm input:not([type=checkbox]),.wvServiceForm select,.wvServiceForm textarea{width:100%!important;max-width:none!important;box-sizing:border-box;min-height:30px}.wvServiceForm textarea{min-height:65px;resize:vertical;max-height:220px}.wvServiceForm .wvServiceCheck{flex-direction:row!important;align-items:center!important}.wvServiceForm .wvServiceCheck input{width:auto}.wvServiceForm details{border:1px solid #444;border-radius:5px;padding:6px;margin:8px 0}.wvServiceForm summary{cursor:pointer;font-weight:600}.wvServiceStatus{white-space:pre-wrap;overflow-wrap:anywhere}.wvServiceDiagnostics{white-space:pre-wrap;overflow-wrap:anywhere;font:11px/1.4 monospace;max-height:190px;overflow:auto}.wvServiceLimits{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}';root.append(style);
        const serviceFields={},modelFields={};
        function field(parent,fields,key,title,type='text',options=[]){
            const label=make('label'),caption=make('span',title),input=make(type==='textarea'?'textarea':type==='select'?'select':'input');
            input.id='wvServiceField-'+key;input.autocomplete='off';input.spellcheck=false;
            if(type==='select')for(const [value,name] of options)input.add(new Option(name,value));
            else if(type!=='textarea')input.type=type;
            label.append(caption,input);parent.append(label);fields[key]=input;return input;
        }
        function checkbox(parent,fields,key,title){const label=make('label','','wvServiceCheck'),input=make('input');input.type='checkbox';input.id='wvServiceField-'+key;label.append(input,make('span',title));parent.append(label);fields[key]=input;return input;}
        function details(parent,title){const el=make('details');el.append(make('summary',title));parent.append(el);return el;}
        const serviceTitle=make('b');serviceForm.append(serviceTitle);
        field(serviceForm,serviceFields,'serviceName','Tên dịch vụ');
        const transportField=field(serviceForm,serviceFields,'transport','Phương thức thực thi','select',[['http','HTTP'],['websocket','WebSocket'],['local','Local']]);
        const presetField=field(serviceForm,serviceFields,'type','Preset API / engine','select',[['openai','OpenAI-compatible'],['gemini','Gemini Native'],['http','Custom HTTP'],['stv','Sáng Tác Việt'],['edge','Edge TTS WebSocket'],['speech','Web Speech API'],['android','Android Native TTS (Bridge)']]);
        const presetOptions=Array.from(presetField.options,o=>[o.value,o.textContent]);
        function filterPresets(transport,preferred){presetField.replaceChildren(...presetOptions.filter(([v])=>servicePresetTransport[v]===transport).map(([v,n])=>new Option(n,v)));if([...presetField.options].some(o=>o.value===preferred))presetField.value=preferred;}
        field(serviceForm,serviceFields,'endpoint','API Endpoint','url').placeholder='https://example.com/v1';
        field(serviceForm,serviceFields,'apiKeys','API keys · mỗi dòng một key','textarea');serviceFields.apiKeys.style.webkitTextSecurity='disc';
        const revealKeys=checkbox(serviceForm,serviceFields,'revealKeys','Hiện API keys');revealKeys.onchange=()=>{serviceFields.apiKeys.style.webkitTextSecurity=revealKeys.checked?'none':'disc';};
        checkbox(serviceForm,serviceFields,'keyRequired','Yêu cầu API key');
        const serviceAdvanced=details(serviceForm,'Kết nối nâng cao');
        field(serviceAdvanced,serviceFields,'method','HTTP method','select',[['POST','POST'],['GET','GET'],['PUT','PUT'],['PATCH','PATCH'],['DELETE','DELETE']]);
        field(serviceAdvanced,serviceFields,'proxy','Proxy URL · dùng {{url}} cho địa chỉ API đã mã hóa','url').placeholder='https://proxy.example/?url={{url}}';
        field(serviceAdvanced,serviceFields,'headers','Headers JSON','textarea').placeholder='{"X-Api-Key":"{{apiKey}}"}';
        serviceAdvanced.append(make('small','Endpoint đầy đủ được giữ nguyên. Proxy chỉ dùng khi bạn cấu hình. Header và body có thể dùng {{apiKey}}, {{model}}, {{text}}, {{voice}}, {{language}}, {{speed}}, {{format}}.'));
        const serviceSave=make('button','Lưu dịch vụ'),serviceCancel=make('button','Hủy');const serviceActions=make('div','','wvServiceActions');serviceActions.append(serviceSave,serviceCancel);serviceForm.append(serviceActions);
        const modelTitle=make('b');modelForm.append(modelTitle);
        field(modelForm,modelFields,'modelName','Tên hiển thị');
        field(modelForm,modelFields,'kind','Chức năng chính','select',serviceCapabilities.map(c=>[c,serviceCapabilityLabel[c]]));
        const capabilityBox=details(modelForm,'Khả năng bổ sung'),capabilityFields={};
        for(const c of serviceCapabilities)checkbox(capabilityBox,capabilityFields,'cap-'+c,serviceCapabilityLabel[c]+(['asr','ocr'].includes(c)?' (chưa có runtime)':c==='image'?' (chưa lấy khung hình video)':''));
        const connectionFromModel=make('button','Cấu hình kết nối');modelForm.insertBefore(connectionFromModel,modelForm.firstChild);
        connectionFromModel.onclick=()=>{const service=serviceRecords().find(x=>x.id===modelService);if(service&&confirm('Mở cấu hình kết nối? Các chỉnh sửa model chưa lưu sẽ bị bỏ.'))openService(service);};
        field(modelForm,modelFields,'model','Model ID').placeholder='ID chính xác do dịch vụ cung cấp';
        const voiceField=field(modelForm,modelFields,'voice','Voice ID');
        const nativeVoice=field(modelForm,modelFields,'nativeVoice','Giọng đọc','select');nativeVoice.onchange=()=>{voiceField.value=nativeVoice.value;};
        const bridgeLoad=make('button','Tải giọng từ Android');bridgeLoad.type='button';bridgeLoad.hidden=true;modelForm.append(bridgeLoad);
        const formatField=field(modelForm,modelFields,'format','Audio format','select',[['auto','Tự động'],['mp3','MP3'],['wav','WAV'],['opus','Opus'],['pcm','PCM'],['aac','AAC'],['flac','FLAC']]);
        const promptsDetails=details(modelForm,'Prompt riêng của model');
        field(promptsDetails,modelFields,'promptSingle','Prompt dịch một câu','textarea');
        field(promptsDetails,modelFields,'promptBatch','Prompt dịch theo lô','textarea');
        field(promptsDetails,modelFields,'promptTts','Hướng dẫn giọng đọc TTS','textarea');
        promptsDetails.append(make('small','Để trống để dùng prompt chung. Có thể dùng {{sourceLanguage}} và {{targetLanguage}} cho dịch thuật.'));
        const limitsDetails=details(modelForm,'Giới hạn và timeout'),limitsGrid=make('div','','wvServiceLimits');limitsDetails.append(limitsGrid);
        for(const [key,title,min,max,step] of [['rpm','Requests / phút',0,1000000,1],['tpm','Tokens / phút',0,1000000000,1],['concurrency','Requests đồng thời',1,32,1],['timeout','Timeout (giây)',1,300,1]]){const input=field(limitsGrid,modelFields,key,title,'number');input.min=String(min);input.max=String(max);input.step=String(step);}
        limitsDetails.append(make('small','RPM/TPM bằng 0: không đặt giới hạn. TPM được ước tính từ nội dung gửi.'));
        const reasoningDetails=details(modelForm,'Reasoning');checkbox(reasoningDetails,modelFields,'supportsReasoning','Model có hỗ trợ reasoning');field(reasoningDetails,modelFields,'reasoning','Mức reasoning hoặc thinking budget');reasoningDetails.append(make('small','Chỉ bật khi model và API hỗ trợ. Để trống để dùng mặc định của dịch vụ.'));
        const compatibility=details(modelForm,'Request mặc định (chức năng chính)');
        field(compatibility,modelFields,'template','JSON Body · để trống dùng preset','textarea');
        field(compatibility,modelFields,'responseType','Kiểu phản hồi','select');
        field(compatibility,modelFields,'responsePath','Đường dẫn dữ liệu trong JSON').placeholder='candidates[0].content.parts[0].inlineData.data';
        field(compatibility,modelFields,'audioMime','Audio MIME · tùy chọn').placeholder='audio/L16;rate=24000';
        field(compatibility,modelFields,'sampleRate','PCM sample rate','number');field(compatibility,modelFields,'channels','PCM channels','number');
        compatibility.append(make('small','Tự động chọn parser theo giao thức; chỉ chọn kiểu phản hồi riêng nếu API yêu cầu. Đường dẫn trống dùng parser mặc định. PCM cần đúng sample rate và số kênh.'));
        const requestsDetails=details(modelForm,'Request theo chức năng / request phụ'),requestFields={};
        const requestChoice=field(requestsDetails,requestFields,'requestChoice','Chọn request','select');
        const requestEnabled=checkbox(requestsDetails,requestFields,'requestEnabled','Cấu hình riêng');
        field(requestsDetails,requestFields,'requestPath','Path cùng host (bắt đầu bằng /)').placeholder='/subtitles?url={{videoUrl}}';
        field(requestsDetails,requestFields,'requestMethod','HTTP method','select',[['','Theo dịch vụ'],...['GET','POST','PUT','PATCH','DELETE'].map(v=>[v,v])]);
        field(requestsDetails,requestFields,'requestTemplate','JSON Body','textarea').placeholder='{"url":"{{videoUrl}}"}';
        field(requestsDetails,requestFields,'requestResponseType','Kiểu phản hồi','select',[['','Theo preset'],...['auto','json','text','binary','base64','url','pcm','srt','vtt'].map(v=>[v,v])]);
        field(requestsDetails,requestFields,'requestResponsePath','Response path').placeholder='data.cues';
        field(requestsDetails,requestFields,'requestTimeUnit','Đơn vị timestamp JSON','select',[['s','Giây'],['ms','Mili giây']]);
        requestsDetails.append(make('small','Biến: {{text}}, {{model}}, {{voice}}, {{language}}, {{apiKey}}, {{videoUrl}}, {{videoId}}, {{cid}}, {{sourceLanguage}}, {{targetLanguage}}, {{imageUrl}}, {{jobId}}. GET cần truyền dữ liệu qua path/query. Request phụ chạy thủ công.'));
        const requestPreview=make('button','Xem request'),requestRun=make('button','Test request');requestsDetails.append(requestPreview,requestRun);
        const requestResult=make('pre','','wvServiceDiagnostics');requestsDetails.append(requestResult);
        let requestDrafts={},activeRequest='';
        function flushRequest(){
            if(!activeRequest)return;
            if(!requestEnabled.checked){delete requestDrafts[activeRequest];return;}
            requestDrafts[activeRequest]={path:requestFields.requestPath.value,method:requestFields.requestMethod.value,template:requestFields.requestTemplate.value,responseType:requestFields.requestResponseType.value,responsePath:requestFields.requestResponsePath.value,timeUnit:requestFields.requestTimeUnit.value};
        }
        function showRequest(kind){
            activeRequest=kind;requestChoice.value=kind;
            const draft=requestDrafts[kind]||{};requestEnabled.checked=Object.hasOwn(requestDrafts,kind);
            for(const [key,prop] of [['requestPath','path'],['requestMethod','method'],['requestTemplate','template'],['requestResponseType','responseType'],['requestResponsePath','responsePath'],['requestTimeUnit','timeUnit']])requestFields[key].value=draft[prop]||(prop==='timeUnit'?'s':'');
            requestResult.textContent='';
            const disabled=!requestEnabled.checked;
            for(const [key,input] of Object.entries(requestFields))if(!['requestChoice','requestEnabled'].includes(key)){input.disabled=disabled;input.closest('label').hidden=key==='requestTimeUnit'&&kind!=='subtitle';}
            requestRun.disabled=['asr','ocr','tts','translation'].includes(kind);requestPreview.disabled=['asr','ocr'].includes(kind);
        }
        requestChoice.onchange=()=>{stopTests();flushRequest();showRequest(requestChoice.value);};
        requestEnabled.onchange=()=>{flushRequest();showRequest(activeRequest);};
        const selectedCapabilities=()=>[...new Set([modelFields.kind.value,...serviceCapabilities.filter(c=>capabilityFields['cap-'+c].checked)])];
        function refreshRequestChoices(){
            flushRequest();const kinds=[...selectedCapabilities(),...serviceAuxiliary];
            const wanted=kinds.includes(activeRequest)?activeRequest:kinds[0];requestChoice.replaceChildren(...kinds.map(k=>new Option(serviceCapabilityLabel[k],k)));showRequest(wanted);
        }
        const testDetails=details(modelForm,'Kiểm tra API / nghe thử');testDetails.open=true;
        field(testDetails,modelFields,'testText','Nội dung thử','textarea');
        const testButton=make('button','Test API'),stopButton=make('button','Dừng'),previewButton=make('button','Xem request'),testActions=make('div','','wvServiceActions'),diagnostics=make('pre','','wvServiceDiagnostics');diagnostics.hidden=true;testActions.append(testButton,stopButton,previewButton);testDetails.append(testActions,diagnostics);
        const modelSave=make('button','Lưu model'),modelCancel=make('button','Hủy'),modelActions=make('div','','wvServiceActions');modelActions.append(modelSave,modelCancel);modelForm.append(modelActions);
        let serviceEdit='',modelService='',modelEdit='',geminiTemplateDraft=false,testController=null,testAudio=null,testUrl=null,activeFormActions=null,bridgeController=null,selectedService='';
        wrap.getFormControls=()=>({actions:activeFormActions,status:activeFormActions?statusLine:null});
        function notifyForms(resetScroll=false){wrap.dispatchEvent(new CustomEvent('wv-service-form',{bubbles:true,detail:{resetScroll}}));}
        const value=(fields,key)=>fields[key].type==='checkbox'?fields[key].checked:fields[key].value;
        const assign=(fields,key,v)=>{if(fields[key].type==='checkbox')fields[key].checked=!!v;else fields[key].value=v??'';};
        function stopTests(){if(testController&&typeof stopSystemVoicePreview==='function')stopSystemVoicePreview();testController?.abort();testController=null;if(testAudio){testAudio.onended=testAudio.onerror=null;testAudio.pause();testAudio.removeAttribute('src');testAudio.load();testAudio=null;}if(testUrl){URL.revokeObjectURL(testUrl);testUrl=null;}testButton.disabled=false;}
        wrap.stopTests=stopTests;
        function closeForms(){bridgeController?.abort();bridgeController=null;bridgeLoad.disabled=false;stopTests();for(const menu of list.querySelectorAll('.wvServiceMenu'))menu.closeMenu?.();activeFormActions=null;list.hidden=add.hidden=intro.hidden=false;serviceForm.hidden=modelForm.hidden=true;serviceEdit=modelService=modelEdit='';serviceFields.apiKeys.value='';serviceFields.headers.value='';diagnostics.textContent='';diagnostics.hidden=true;add.hidden=intro.hidden=!!selectedService;notifyForms();}
        wrap.closeActiveForm=()=>{if(activeFormActions){closeForms();statusLine.textContent='';return true;}if(selectedService){selectedService='';render();notifyForms(true);return true;}return false;};
        wrap.viewTitle=()=>activeFormActions?(serviceEdit?serviceTitle.textContent:modelForm.hidden?'Thêm dịch vụ':modelTitle.textContent):serviceRecords().find(x=>x.id===selectedService)?.name||'Dịch vụ và model';
        wrap.resetView=()=>{closeForms();selectedService='';render();};
        function syncServiceFields(){
            const native=['edge','speech'].includes(serviceFields.type.value),bridge=serviceFields.type.value==='android';
            for(const k of ['endpoint','apiKeys','revealKeys','keyRequired'])serviceFields[k].closest('label').hidden=native||bridge&&['endpoint','keyRequired'].includes(k);
            serviceFields.apiKeys.closest('label').firstElementChild.textContent=bridge?'Token Android TTS Bridge':'API keys · mỗi dòng một key';
            if(bridge){serviceFields.endpoint.value='http://127.0.0.1:8765/tts';serviceFields.keyRequired.checked=true;}
            serviceAdvanced.hidden=native||bridge;
        }
        transportField.onchange=()=>{filterPresets(transportField.value,presetField.value);syncServiceFields();};
        serviceFields.type.onchange=syncServiceFields;
        function openService(service,useGeminiTemplate=false){
            closeForms();geminiTemplateDraft=!!useGeminiTemplate&&!service;serviceEdit=service?.id||'';serviceTitle.textContent=service?'Sửa dịch vụ':'Thêm dịch vụ';
            const source=service||(geminiTemplateDraft?gemini38TtsTemplate():{type:'openai',method:'POST'});
            filterPresets(servicePresetTransport[source.type],source.type);
            for(const key of Object.keys(serviceFields))assign(serviceFields,key,key==='transport'?servicePresetTransport[source.type]:key==='serviceName'?source.name:key==='apiKeys'?(source.apiKeys||[]).join('\n'):key==='revealKeys'?false:source[key]);
            syncServiceFields();serviceFields.apiKeys.style.webkitTextSecurity='disc';list.hidden=add.hidden=intro.hidden=true;serviceForm.hidden=false;statusLine.textContent='';activeFormActions=serviceActions;notifyForms(true);serviceFields.serviceName.focus({preventScroll:true});
        }
        function serviceDraft(){
            const old=serviceRecords().find(x=>x.id===serviceEdit);
            const type=value(serviceFields,'type'),native=['edge','speech','android','stv'].includes(type);
            if(old&&old.type!==type&&!confirm('Đổi preset có thể thay đổi hoặc bỏ các thông số không tương thích. Kiểm tra endpoint, API key và model trước khi lưu. Tiếp tục?'))throw Error('Chưa đổi preset');
            if(!old&&geminiTemplateDraft&&type==='gemini'&&!value(serviceFields,'apiKeys').trim())throw Error('Nhập Gemini API key trước khi lưu');
            const models=old?.models?.length?old.models:geminiTemplateDraft&&type==='gemini'?gemini38TtsTemplate().models:native?[{id:serviceId(type==='stv'?'custom':'tts'),name:type==='stv'?'Dịch thuật':'Mặc định',kind:type==='stv'?'translation':'tts'}]:[];
            return normalizeServiceRecord({...(old||{}),models,id:serviceEdit||serviceId('service'),name:value(serviceFields,'serviceName'),type:value(serviceFields,'type'),endpoint:value(serviceFields,'endpoint'),apiKeys:value(serviceFields,'apiKeys').split(/\r?\n/),keyRequired:value(serviceFields,'keyRequired'),proxy:value(serviceFields,'proxy'),headers:value(serviceFields,'headers'),method:value(serviceFields,'method'),revision:nextServiceRevision()});
        }
        function syncModelFields(resetResponse=false){
            const service=serviceRecords().find(x=>x.id===modelService),native=['edge','speech','android'].includes(service?.type),old=modelFields.responseType.value;if(native)modelFields.kind.value='tts';modelFields.kind.disabled=native||!!modelEdit;modelFields.kind.closest('label').hidden=native;const tts=value(modelFields,'kind')==='tts';
            const allowed=serviceAllowedCapabilities(service?.type);const primary=modelFields.kind.value;
            for(const c of serviceCapabilities){const input=capabilityFields['cap-'+c];input.closest('label').hidden=c===primary||!allowed.includes(c);if(!allowed.includes(c))input.checked=false;}
            capabilityBox.hidden=allowed.length<=1;requestsDetails.hidden=native||service?.type==='stv';
            modelFields.model.closest('label').hidden=native||service?.type==='stv';promptsDetails.hidden=compatibility.hidden=native;previewButton.hidden=native;limitsDetails.hidden=native;voiceField.placeholder=native?'Trống: tự động; default: mặc định (Web Speech)':'Voice ID';
            bridgeLoad.hidden=service?.type!=='android';nativeVoice.closest('label').hidden=!native;if(native){const available=service.type==='android'?[['default','Mặc định hệ thống']]:service.type==='edge'?Object.values(edgeVoiceCatalog).flat().map(v=>[v,v]):[['default','Mặc định hệ thống'],...Array.from(synth?.getVoices?.()||[]).map(v=>[v.voiceURI,v.name+' · '+v.lang])];nativeVoice.replaceChildren(new Option('Tự động theo ngôn ngữ',''),...available.map(([v,n])=>new Option(n,v)));if(voiceField.value&&![...nativeVoice.options].some(o=>o.value===voiceField.value))nativeVoice.add(new Option(voiceField.value+' (đã lưu)',voiceField.value));nativeVoice.value=voiceField.value;}
            const hasTts=tts||capabilityFields['cap-tts'].checked;
            voiceField.closest('label').hidden=!hasTts||native;formatField.closest('label').hidden=!hasTts||native;
            for(const key of ['audioMime','sampleRate','channels','promptTts'])modelFields[key].closest('label').hidden=!hasTts;
            for(const key of ['promptSingle','promptBatch'])modelFields[key].closest('label').hidden=!selectedCapabilities().includes('translation');
            reasoningDetails.hidden=tts||service?.type==='http'||service?.type==='stv';modelFields.reasoning.closest('label').hidden=!modelFields.supportsReasoning.checked;
            const options=primary==='subtitle'?[['auto','Tự động'],['json','JSON'],['srt','SRT'],['vtt','VTT']]:tts?[['auto','Tự động theo giao thức'],['binary','Binary audio'],['base64','JSON → Base64 audio'],['url','JSON → Audio URL'],['pcm','Raw PCM']]:[['auto','Tự động theo giao thức'],['json','JSON → text'],['text','Raw text']];
            modelFields.responseType.replaceChildren(...options.map(([v,n])=>new Option(n,v)));
            modelFields.responseType.value=!resetResponse&&options.some(([v])=>v===old)?old:'auto';
            testDetails.firstElementChild.textContent=native?'Nghe thử':tts?'Kiểm tra API / nghe thử':'Kiểm tra API';testButton.textContent=native?'Nghe thử':tts?'Test API / nghe thử':'Test API';testDetails.hidden=!['translation','tts'].includes(primary);refreshRequestChoices();
        }
        function openModel(service,model){
            closeForms();modelService=service.id;modelEdit=model?.id||'';modelTitle.textContent=service.name+' · '+(model?'Sửa model':'Thêm model');
            const source=normalizeServiceModel(model||{kind:['edge','speech','android'].includes(service.type)?'tts':'translation',name:'',model:''},service.type);
            modelFields.kind.replaceChildren(...serviceAllowedCapabilities(service.type).map(c=>new Option(serviceCapabilityLabel[c],c)));
            requestDrafts=serviceClone(source.requests||{});activeRequest='';
            for(const c of serviceCapabilities)capabilityFields['cap-'+c].checked=c!==source.kind&&(source.capabilities||[]).includes(c);
            for(const key of ['kind','model','voice','format','template','responsePath','audioMime','sampleRate','channels','supportsReasoning','reasoning'])assign(modelFields,key,source[key]);
            assign(modelFields,'modelName',model?.name||'');
            for(const [key,property] of [['promptSingle','single'],['promptBatch','batch'],['promptTts','tts']])assign(modelFields,key,source.prompts[property]);
            for(const key of ['rpm','tpm','concurrency'])assign(modelFields,key,source.limits[key]);assign(modelFields,'timeout',source.limits.timeoutMs/1000);
            assign(modelFields,'testText',source.kind==='tts'?'Xin chào, đây là giọng đọc thử.':'Translate Hello into Vietnamese. Return only the translation.');
            modelFields.kind.disabled=!!model;syncModelFields();modelFields.kind.disabled=!!model||['edge','speech','android','stv'].includes(service.type);modelFields.responseType.value=source.responseType;list.hidden=add.hidden=intro.hidden=true;modelForm.hidden=false;statusLine.textContent='';activeFormActions=modelActions;notifyForms(true);modelFields.modelName.focus({preventScroll:true});
        }
        bridgeLoad.onclick=async()=>{
            const service=serviceRecords().find(x=>x.id===modelService);if(service?.type!=='android')return;
            bridgeController?.abort();const ctrl=new AbortController();bridgeController=ctrl;bridgeLoad.disabled=true;statusLine.textContent='Đang lấy giọng Android…';
            try{
                const available=await androidBridgeVoices(service,ctrl.signal);if(bridgeController!==ctrl||ctrl.signal.aborted)return;
                const selected=voiceField.value;
                available.sort((a,b)=>Number(b.lang.toLowerCase().split('-')[0]===voiceLanguage())-Number(a.lang.toLowerCase().split('-')[0]===voiceLanguage())||Number(a.network)-Number(b.network)||a.id.localeCompare(b.id));
                nativeVoice.replaceChildren(new Option('Tự động theo ngôn ngữ',''),new Option('Mặc định hệ thống','default'),...available.map(v=>new Option(v.id+' · '+v.lang+(v.network?' · Online':' · Local'),v.id)));
                if(selected&&![...nativeVoice.options].some(o=>o.value===selected))nativeVoice.add(new Option(selected+' (đã lưu)',selected));
                nativeVoice.value=selected;statusLine.textContent=available.length+' giọng Android';
            }catch(e){if(bridgeController===ctrl&&!ctrl.signal.aborted)statusLine.textContent='Bridge: '+serviceRedact(e.message,service)+' · kiểm tra ứng dụng đã bật';}
            finally{if(bridgeController===ctrl){bridgeController=null;bridgeLoad.disabled=false;}}
        };
        function modelDraft(testOnly=false){
            const service=serviceRecords().find(x=>x.id===modelService);if(!service)throw Error('Dịch vụ đã bị xóa');
            flushRequest();const capabilities=selectedCapabilities();
            if(!testOnly&&capabilities.includes('subtitle')&&!requestDrafts.subtitle)throw Error('Cấu hình request Lấy phụ đề trước khi lưu');
            const model=normalizeServiceModel({capabilities,requests:requestDrafts,id:modelEdit||serviceId(value(modelFields,'kind')==='tts'?'tts':'custom'),name:value(modelFields,'modelName'),kind:value(modelFields,'kind'),model:value(modelFields,'model'),voice:value(modelFields,'voice'),format:value(modelFields,'format'),template:value(modelFields,'template'),responseType:value(modelFields,'responseType'),responsePath:value(modelFields,'responsePath'),audioMime:value(modelFields,'audioMime'),sampleRate:value(modelFields,'sampleRate'),channels:value(modelFields,'channels'),supportsReasoning:value(modelFields,'supportsReasoning'),reasoning:value(modelFields,'reasoning'),prompts:{single:value(modelFields,'promptSingle'),batch:value(modelFields,'promptBatch'),tts:value(modelFields,'promptTts')},limits:{rpm:value(modelFields,'rpm'),tpm:value(modelFields,'tpm'),concurrency:value(modelFields,'concurrency'),timeoutMs:Number(value(modelFields,'timeout'))*1000},revision:nextServiceRevision()},service.type);
            if(!value(modelFields,'modelName').trim())throw Error('Nhập tên hiển thị model');
            if(['openai','gemini'].includes(service.type)&&model.capabilities.some(c=>['translation','tts','image','asr','ocr'].includes(c))&&!model.model)throw Error('Nhập Model ID');
            if(model.capabilities.includes('tts')&&!['http','edge','speech','android'].includes(service.type)&&!model.voice)throw Error('Nhập Voice ID');
            return {service,model,provider:flattenServiceModel(service,model)};
        }
        function applyChanges(){refreshTranslationServiceOptions();if(typeof refreshSubtitleApiOptions==='function')refreshSubtitleApiOptions();invalidateTranslation();stop();reposition();if(typeof loadVoices==='function')loadVoices();wake();}
        function actionMenu(label,edit,remove){
            const menu=make('div','','wvServiceMenu'),toggle=make('button','⋯','wvServiceMenuToggle'),actions=make('div','','wvServiceMenuActions');
            toggle.type='button';toggle.setAttribute('aria-label','Thao tác '+label);toggle.setAttribute('aria-expanded','false');actions.hidden=true;
            const collapse=()=>{actions.hidden=true;toggle.setAttribute('aria-expanded','false');};
            menu.closeMenu=collapse;toggle.onclick=()=>{const opening=actions.hidden;for(const other of list.querySelectorAll('.wvServiceMenu'))other.closeMenu?.();if(opening){actions.hidden=false;toggle.setAttribute('aria-expanded','true');}};
            actions.append(edit,remove);menu.append(toggle,actions);return menu;
        }
        function render(){
            list.replaceChildren();const records=serviceRecords();if(selectedService&&!records.some(s=>s.id===selectedService))selectedService='';add.hidden=!!selectedService;intro.hidden=!!selectedService;for(const service of records.filter(s=>!selectedService||s.id===selectedService)){
                const card=make('div','','wvServiceCard'),title=make('div','','wvServiceTitle'),name=make('button',service.name+(selectedService?'':' · '+(service.models.length>1?service.models.length+' model':service.models[0]?.capabilities.map(c=>serviceCapabilityLabel[c]).join(' / ')||'Chưa có model')),'wvProviderLink'),edit=make('button','Sửa'),del=make('button','Xóa');name.type='button';name.onclick=()=>{if(selectedService)openService(service);else{selectedService=service.id;render();if(service.models.length===1&&!['edge','speech','android','stv'].includes(service.type))openModel(service,service.models[0]);else notifyForms(true);}};title.append(name);if(selectedService)title.append(actionMenu(service.name,edit,del));card.append(title);if(!selectedService){list.append(card);continue;}
                edit.onclick=()=>openService(service);del.onclick=()=>{if(!confirm('Xóa dịch vụ '+service.name+' và '+service.models.length+' model?'))return;try{closeForms();saveServiceRecords(serviceRecords().filter(x=>x.id!==service.id));statusLine.textContent='Đã xóa dịch vụ';}catch(e){statusLine.textContent=e.message;}};
                const simple=['edge','speech','android','stv'].includes(service.type)&&service.models.length===1;
                if(simple){const note=make('small',service.type==='stv'?'Dịch văn bản':'TTS · chọn giọng tại trang Giọng đọc');card.append(note);if(service.type==='stv'){const editRequest=make('button','Cấu hình dịch');editRequest.onclick=()=>openModel(service,service.models[0]);card.append(editRequest);}list.append(card);continue;}
                for(const model of service.models){const row=make('div','','wvModelRow'),label=make('button',serviceModelLabel(service,model),'wvProviderLink');label.type='button';label.onclick=()=>openModel(service,model);label.append(make('small',model.capabilities.map(c=>serviceCapabilityLabel[c]).join(' · ')+(model.model?' · '+model.model:'')));const editModel=make('button','Sửa'),deleteModel=make('button','Xóa');editModel.onclick=()=>openModel(service,model);deleteModel.onclick=()=>{if(!confirm('Xóa model '+model.name+(['engine','ttsFallbackProvider','primaryProvider','fallbackProvider','wvSubtitleProvider'].some(id=>model.capabilities.some(c=>$(id)?.value===serviceRouteId(model,c)))?' (đang được chọn)':'')+'?'))return;try{closeForms();saveServiceRecords(serviceRecords().map(x=>x.id===service.id?{...x,models:x.models.filter(m=>m.id!==model.id),revision:nextServiceRevision()}:x));statusLine.textContent='Đã xóa model';}catch(e){statusLine.textContent=e.message;}};row.append(label,actionMenu(model.name,editModel,deleteModel));card.append(row);}
                const addModel=make('button','+ Thêm model');addModel.onclick=()=>openModel(service);card.append(addModel);list.append(card);
            }
            if(!services.length)list.append(make('small','Chưa có dịch vụ. Thêm dịch vụ để cấu hình dịch thuật hoặc TTS.'));
            if(!selectedService){const gemini=make('button','+ Gemini 3.8 TTS');gemini.type='button';gemini.onclick=()=>openService(null,true);list.append(gemini);}
        }
        add.onclick=()=>openService();serviceCancel.onclick=modelCancel.onclick=closeForms;
        serviceSave.onclick=()=>{try{const isNew=!serviceEdit,record=serviceDraft();saveServiceRecords([...serviceRecords().filter(x=>x.id!==record.id),record]);closeForms();statusLine.textContent='Đã lưu '+record.name;if(isNew){selectedService=record.id;render();notifyForms(true);}}catch(e){statusLine.textContent=e.message;}};
        modelSave.onclick=()=>{try{const {service,model}=modelDraft();saveServiceRecords(serviceRecords().map(x=>x.id===service.id?{...x,models:[...x.models.filter(m=>m.id!==model.id),model],revision:nextServiceRevision()}:x));closeForms();statusLine.textContent='Đã lưu '+model.name;}catch(e){statusLine.textContent=e.message;}};
        modelFields.kind.onchange=()=>{syncModelFields(true);modelFields.testText.value=modelFields.kind.value==='tts'?'Xin chào, đây là giọng đọc thử.':'Translate Hello into Vietnamese. Return only the translation.';};modelFields.supportsReasoning.onchange=()=>syncModelFields();
        for(const input of Object.values(capabilityFields))input.onchange=()=>syncModelFields();
        function namedRequestDraft(){
            const {service,model}=modelDraft(true),kind=activeRequest;
            const provider=flattenServiceModel(service,model,kind);
            if(!model.capabilities.includes(kind)&&!serviceAuxiliary.includes(kind))throw Error('Chưa bật khả năng này');
            const input=['voices','models'].includes(kind)?'':prompt('Dữ liệu thử (URL video / URL ảnh / job ID / văn bản). Không dùng dữ liệu nhạy cảm.','');
            if(input===null)return null;
            const context=kind==='subtitle'?{videoUrl:input}:kind==='image'?{imageUrl:input,prompt:'Translate the text in this image.'}:kind==='status'?{jobId:input}:{prompt:input};
            return {provider,kind,context,input};
        }
        requestPreview.onclick=()=>{try{const d=namedRequestDraft();if(d)requestResult.textContent=JSON.stringify(serviceRequestPreview(d.provider,d.kind,d.input,d.context),null,2);}catch(e){requestResult.textContent=e.message;}};
        requestRun.onclick=async()=>{let d,ctrl;try{d=namedRequestDraft();if(!d)return;if(d.kind==='translation')throw Error('Dùng Kiểm tra API cho dịch văn bản');stopTests();ctrl=new AbortController();testController=ctrl;requestRun.disabled=true;requestResult.textContent='Đang kiểm tra…';const result=await requestServiceData(d.provider,d.kind,d.context,ctrl.signal);if(testController!==ctrl)return;const data=d.kind==='subtitle'?serviceSubtitleCues(result,d.provider.requests?.subtitle?.timeUnit):result;requestResult.textContent=JSON.stringify(serviceRedact(data,d.provider),null,2).slice(0,4000);}catch(e){if(!ctrl||testController===ctrl)requestResult.textContent=d?serviceRedact(e.message,d.provider):e.message;}finally{if(testController===ctrl)testController=null;requestRun.disabled=['asr','ocr','tts','translation'].includes(activeRequest);}};
        previewButton.onclick=()=>{try{const {provider}=modelDraft();diagnostics.textContent=JSON.stringify(serviceRequestPreview(provider,provider.kind,modelFields.testText.value),null,2);diagnostics.hidden=false;}catch(e){statusLine.textContent=e.message;}};
        stopButton.onclick=()=>{stopTests();statusLine.textContent='Đã dừng kiểm tra';};
        const changedDuringTest=()=>{if(testController||testAudio){stopTests();statusLine.textContent='Cấu hình đã đổi; chạy lại kiểm tra.';}};
        modelForm.addEventListener('input',changedDuringTest);modelForm.addEventListener('change',changedDuringTest);
        $('ttsToggle').addEventListener('click',stopTests);window.addEventListener('pagehide',stopTests);
        testButton.onclick=async()=>{
            stopTests();let provider,controller;
            try{({provider}=modelDraft());if(!modelFields.testText.value.trim())throw Error('Nhập nội dung thử');if(provider.kind==='tts'){stopVoicePreviews();prepareTtsPreview();}controller=new AbortController();testController=controller;testButton.disabled=true;statusLine.textContent='Đang kiểm tra cấu hình trong form…';diagnostics.textContent=['edge','speech','android'].includes(provider.type)?'':JSON.stringify(serviceRequestPreview(provider,provider.kind,modelFields.testText.value),null,2);
                if(provider.type==='speech'){const sample=modelFields.testText.value;startSystemVoicePreview(provider,sample,message=>{if(testController===controller){statusLine.textContent=message;if(!message.startsWith('Đang'))stopTests();}},sample.trim()==='Xin chào, đây là giọng đọc thử.'?'vi':voiceLanguage(),true,true);return;}
                if(provider.kind==='tts'){
                    const blob=await ttsProviderAudio(provider,modelFields.testText.value,controller.signal);if(controller.signal.aborted||testController!==controller)return;
                    testUrl=URL.createObjectURL(blob);const audio=new Audio(testUrl);testAudio=audio;audio.volume=typeof ttsVolume==='number'?ttsVolume:1;audio.playbackRate=preferredSpeechRate();
                    audio.onended=()=>{if(testController!==controller||testAudio!==audio||controller.signal.aborted)return;stopTests();statusLine.textContent='Nghe thử hoàn tất';};
                    audio.onerror=()=>{if(testController!==controller||testAudio!==audio||controller.signal.aborted)return;stopTests();statusLine.textContent='Không phát được audio; kiểm tra định dạng hoặc parser';};
                    await audio.play();if(controller.signal.aborted||testController!==controller||testAudio!==audio)return;statusLine.textContent='API trả audio · đang nghe thử';
                }else{const result=await requestServiceText(provider,modelFields.testText.value,controller.signal);if(controller.signal.aborted||testController!==controller)return;diagnostics.textContent=JSON.stringify({request:serviceRequestPreview(provider,provider.kind,modelFields.testText.value),response:serviceRedact(result.raw,provider),diagnostics:result.diagnostics},null,2);stopTests();statusLine.textContent='OK: '+String(result.text).slice(0,600);}
            }catch(e){if(!controller||testController===controller&&!controller.signal.aborted){if(controller)stopTests();statusLine.textContent='Lỗi: '+(provider?serviceRedact(e.message||String(e),provider):e.message);}}
            finally{if(testController===controller)testButton.disabled=false;}
        };
        refreshTranslationServiceOptions(true);render();statusLine.textContent=serviceRegistryIssue;
        onServiceRegistryChange(()=>{stopTests();render();applyChanges();});
    }
