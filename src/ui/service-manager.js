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
        const wrap=make('div','','group wvServiceManager'),list=make('div'),form=make('div','','wvConfigForm'),statusLine=make('small','','wvServiceStatus');
        wrap.id='wvServiceManager';statusLine.id='serviceManagerStatus';statusLine.setAttribute('role','status');form.hidden=true;
        wrap.append(list,form,statusLine);$('fallbackProvider').closest('label').after(wrap);
        const style=make('style');style.textContent='.wvServiceManager{min-width:0}.wvServiceManager [hidden]{display:none!important}.wvConfigRow{display:flex;align-items:center;gap:6px;margin:4px 0}.wvConfigRow select{flex:1;min-width:0;width:0!important}.wvConfigRow>button:first-child{flex:1;text-align:left;min-width:0;white-space:normal;overflow-wrap:anywhere}.wvConfigRow small{display:block;font-weight:normal;color:#aab1bc}.wvConfigForm label{display:block!important;margin:6px 0}.wvConfigForm textarea,.wvConfigForm select,.wvConfigForm input:not([type=checkbox]){box-sizing:border-box;max-width:none!important;width:100%!important}.wvConfigText{font:12px/1.45 monospace!important;min-height:180px!important;height:40vh;max-height:52vh!important;resize:vertical;white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;tab-size:2;overscroll-behavior:auto;touch-action:pan-y}@media(pointer:coarse){.wvConfigText{font-size:16px!important;resize:none}}.wvConfigKeys{min-height:38px!important;max-height:90px!important;resize:vertical}.wvServiceStatus,.wvConfigResult{white-space:pre-wrap;overflow-wrap:anywhere}.wvConfigResult{font:11px/1.4 monospace;max-height:160px;overflow:auto}.wvServiceActions{display:flex;flex-wrap:wrap;gap:4px}.wvConfigForm details{margin:6px 0}';root.append(style);
        const add=make('button','+ Thêm dịch vụ'),preset=make('select');preset.setAttribute('aria-label','Mẫu config');
        const presetNames=[['openai','OpenAI-compatible'],['gemini','Gemini 3.8 TTS'],['http','Custom HTTP'],['subtitle','Subtitle API'],['asr','ASR API'],['index-echo','Index Echo 9B (ASR)'],['android','Android Bridge'],['edge','Edge TTS'],['speech','Web Speech'],['stv','Sáng Tác Việt']];
        preset.replaceChildren(...presetNames.map(([v,n])=>new Option(n,v)));
        const label=(text,el)=>{const l=make('label',text);l.append(el);return l;};
        const presetRow=make('div','','wvConfigRow');presetRow.append(preset,add);
        const editor=make('textarea','','wvConfigText');editor.spellcheck=false;editor.autocomplete='off';editor.autocapitalize='off';editor.wrap='soft';editor.setAttribute('aria-label','JSON config');editor.rows=14;
        const keys=make('textarea','','wvConfigKeys');keys.rows=2;keys.spellcheck=false;keys.autocomplete='off';keys.autocapitalize='off';keys.style.webkitTextSecurity='disc';keys.placeholder='Mỗi dòng một key hoặc token';
        const keysLabel=label('API keys / token',keys),reveal=make('button','Sửa API key / token');reveal.type='button';const revealLabel=make('div');revealLabel.append(reveal);
        keysLabel.hidden=true;reveal.onclick=()=>{keysLabel.hidden=!keysLabel.hidden;keys.style.webkitTextSecurity='none';reveal.textContent=keysLabel.hidden?'Sửa API key / token':'Ẩn API key / token';};
        const tools=make('div','','wvServiceActions'),format=make('button','Định dạng'),copy=make('button','Sao chép config'),validate=make('button','Kiểm tra JSON');tools.append(format,copy,validate);
        const help=make('details');help.append(make('summary','Hướng dẫn config'),make('small','preset: openai / gemini / http / android / stv / edge / speech. kind: translation / tts / subtitle / image / asr / ocr. Model có thể có capabilities. requests chứa từng tác vụ (translation, tts, subtitle, image, asr, voices, models, status); path cùng host, method, template, responseType, responsePath, timeUnit, cueFields {start,end,text} để ánh xạ tên trường timestamp/lời thoại. limits: rpm, tpm, concurrency, timeoutMs. Giữ id hiện có để giữ lựa chọn và giọng đã lưu; bỏ id khi thêm model mới. ASR: requests.asr hỗ trợ bodyType multipart, binary hoặc json; timestamp bắt buộc khi chạy video; kiểm thử trả JSON thô, kể cả job_id. OCR chưa có runtime. ASR job: thêm requests.status và polling {jobIdPath,statePath,resultPath,doneValues,errorValues,intervalMs,timeoutMs}. Status kiểm tra thủ công bằng job ID; ASR tự polling khi cấu hình đủ. JSON không chứa API keys; header/body tùy chỉnh vẫn có thể chứa bí mật.'));
        const test=make('details');test.append(make('summary','Kiểm tra request / nghe thử'));
        const refresh=make('button','Đọc config'),operation=make('select'),sample=make('textarea');sample.rows=2;sample.placeholder='Văn bản / URL video / URL ảnh / job ID';operation.setAttribute('aria-label','Tác vụ thử');
        const audioMode=make('select'),audioFile=make('input');audioMode.setAttribute('aria-label','Nguồn audio thử');audioMode.add(new Option('URL audio','url'));audioMode.add(new Option('File audio','file'));audioFile.type='file';audioFile.accept='audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.webm';audioFile.setAttribute('aria-label','Chọn file audio');
        audioMode.hidden=audioFile.hidden=true;
        const testRun=make('button','Chạy thử'),preview=make('button','Xem request'),stopButton=make('button','Dừng'),testActions=make('div','','wvServiceActions'),result=make('pre','','wvConfigResult');
        testActions.append(testRun,preview,stopButton);test.append(refresh,operation,audioMode,sample,audioFile,testActions,result);
        const actions=make('div','','wvServiceActions'),save=make('button','Lưu config'),cancel=make('button','Hủy');actions.append(save,cancel);
        form.append(editor,tools,revealLabel,keysLabel,help,test,actions);
        let serviceEdit='',selectedService='',activeFormActions=null,originalText='',originalKeys='',testController=null,testAudio=null,testUrl=null,testRecord=null,draftDirty=true;
        const currentService=()=>serviceRecords().find(s=>s.id===serviceEdit);
        const readKeys=()=>keys.value.split(/\r?\n/).map(k=>k.trim()).filter(Boolean);
        function draft(){return serviceConfigDraft(editor.value,currentService(),readKeys());}
        function notifyForms(resetScroll=false){wrap.dispatchEvent(new CustomEvent('wv-service-form',{bubbles:true,detail:{resetScroll}}));}
        function stopTests(){
            if(testController&&typeof stopSystemVoicePreview==='function')stopSystemVoicePreview();testController?.abort();testController=null;
            if(testAudio){testAudio.onended=testAudio.onerror=null;testAudio.pause();testAudio.removeAttribute('src');testAudio.load();testAudio=null;}
            if(testUrl){URL.revokeObjectURL(testUrl);testUrl=null;}
            testRun.disabled=false;
        }
        wrap.stopTests=stopTests;
        function closeForms(){stopTests();activeFormActions=null;form.hidden=true;list.hidden=false;serviceEdit=selectedService='';editor.value=keys.value=originalText=originalKeys='';keysLabel.hidden=true;reveal.textContent='Sửa API key / token';test.open=false;result.textContent='';sample.value='';audioFile.value='';audioMode.value='url';audioMode.hidden=audioFile.hidden=true;sample.hidden=false;testRecord=null;draftDirty=true;operation.replaceChildren();notifyForms();}
        wrap.closeActiveForm=()=>{if(activeFormActions){if((editor.value!==originalText||keys.value!==originalKeys)&&!confirm('Bỏ thay đổi chưa lưu?'))return true;closeForms();statusLine.textContent='';return true;}if(selectedService){selectedService='';render();notifyForms(true);return true;}return false;};
        wrap.getFormControls=()=>({actions:activeFormActions,status:activeFormActions?statusLine:null});
        wrap.viewTitle=()=>activeFormActions?(currentService()?.name||'Thêm dịch vụ')+' · Config':'Dịch vụ';
        wrap.resetView=()=>{closeForms();render();};
        function keyVisibility(){
            try{const c=JSON.parse(editor.value),p=c.preset||c.type;revealLabel.hidden=['edge','speech'].includes(p)&&!keys.value;if(revealLabel.hidden)keysLabel.hidden=true;reveal.textContent=keysLabel.hidden?'API key / token · '+readKeys().length+' đã lưu':'Ẩn API key / token';}catch{}
        }
        function openService(service,template='openai'){
            closeForms();serviceEdit=service?.id||'';editor.value=serviceConfigText(service||serviceConfigTemplate(template));keys.value=(service?.apiKeys||[]).join('\n');
            originalText=editor.value;originalKeys=keys.value;keyVisibility();list.hidden=true;form.hidden=false;activeFormActions=actions;statusLine.textContent='';notifyForms(true);
        }
        let capabilityFilter='all';
        function render(){
            list.replaceChildren();const filter=make('select');filter.setAttribute('aria-label','Lọc dịch vụ');for(const [id,name] of [['all','Tất cả'],['asr','ASR'],['tts','TTS'],['translation','Dịch'],['subtitle','Subtitle API']])filter.add(new Option(name,id));filter.value=capabilityFilter;filter.onchange=()=>{capabilityFilter=filter.value;render();};list.append(filter);
            for(const service of serviceRecords()){
                if(capabilityFilter!=='all'&&!service.models.some(m=>(m.capabilities||[m.kind]).includes(capabilityFilter)))continue;
                const row=make('div','','wvConfigRow'),name=make('button',service.name),del=make('button','Xóa');del.setAttribute('aria-label','Xóa '+service.name);
                const modelNames=service.models.map(m=>serviceModelLabel(service,m)).join(' · '),caps=[...new Set(service.models.flatMap(m=>m.capabilities||[m.kind]))].map(c=>serviceCapabilityLabel[c]).join(' / ');
                name.append(make('small',[service.transport,service.models.length>1?modelNames:'',caps].filter(Boolean).join(' · ')));
                name.onclick=()=>openService(service);del.onclick=()=>{if(!confirm('Xóa '+service.name+' và '+service.models.length+' model?'))return;try{saveServiceRecords(serviceRecords().filter(s=>s.id!==service.id));statusLine.textContent='Đã xóa dịch vụ';}catch(e){statusLine.textContent=e.message;}};
                row.append(name,del);list.append(row);
            }
            list.append(presetRow);
        }
        add.onclick=()=>openService(null,preset.value);
        cancel.onclick=()=>wrap.closeActiveForm();
        function dirtyDraft(){if(testController||testAudio)stopTests();draftDirty=true;testRecord=null;result.textContent='';}
        editor.oninput=dirtyDraft;
        keys.oninput=dirtyDraft;
        editor.onblur=keyVisibility;keys.onblur=keyVisibility;
        format.onclick=()=>{try{editor.value=JSON.stringify(JSON.parse(editor.value),null,2);dirtyDraft();keyVisibility();statusLine.textContent='Đã định dạng JSON';}catch(e){statusLine.textContent='JSON không hợp lệ: '+e.message;}};
        copy.onclick=async()=>{try{const shared=serviceConfigShareText(editor.value,readKeys());if(!confirm('Sao chép config chia sẻ? Các khóa nhận diện được đã che; kiểm tra bí mật tùy chỉnh trước khi gửi.'))return;await navigator.clipboard.writeText(shared);statusLine.textContent='Đã sao chép config chia sẻ';}catch(e){statusLine.textContent='Không sao chép được: '+e.message;}};
        validate.onclick=()=>{try{const record=draft();validateServiceRecords([...serviceRecords().filter(s=>s.id!==record.id),record]);statusLine.textContent='Config hợp lệ · '+record.models.length+' model';}catch(e){statusLine.textContent=e.message;}};
        save.onclick=()=>{try{
            if(editor.value===originalText&&keys.value===originalKeys&&serviceEdit){closeForms();statusLine.textContent='Không có thay đổi';return;}
            const old=currentService(),record=draft();
            if(old){const missing=old.models.filter(m=>!record.models.some(x=>x.id===m.id));if(missing.length&&!confirm('Config bỏ '+missing.length+' model. Lựa chọn và cache gắn với ID cũ có thể mất. Tiếp tục?'))return;if(old.type!==record.type&&!confirm('Đổi preset của dịch vụ? Kiểm tra API key và endpoint trước khi tiếp tục.'))return;}
            const records=serviceRecords();saveServiceRecords(old?records.map(s=>s.id===record.id?record:s):[...records,record]);closeForms();statusLine.textContent='Đã lưu '+record.name;
        }catch(e){statusLine.textContent=e.message;}};
        // Resolve a draft for testing without writing configuration or changing active models.
        function testRoutes(record){
            const routes=[];
            for(const m of record.models){
                for(const k of m.capabilities||[m.kind])if(k!=='ocr')routes.push({m,k});
                for(const k of serviceAuxiliary)if(m.requests?.[k]||k==='voices'&&record.type==='android')routes.push({m,k});
            }return routes;
        }
        function readTestConfig(){
            testRecord=draft();const routes=testRoutes(testRecord),old=operation.value;
            operation.replaceChildren(...routes.map(({m,k},i)=>new Option(m.name+' · '+serviceCapabilityLabel[k],String(i))));
            if(routes[Number(old)])operation.value=old;
            draftDirty=false;result.textContent='';
            if(!routes.length)throw Error('Không có tác vụ hỗ trợ kiểm tra');
            const kind=routes[Number(operation.value)||0].k;
            updateTestInput(kind,true);
        }
        function updateTestInput(kind,reset=false){
            const isAsr=kind==='asr';audioMode.hidden=!isAsr;audioFile.hidden=!isAsr||audioMode.value!=='file';sample.hidden=isAsr&&audioMode.value==='file';
            sample.placeholder=isAsr?'https://…/audio.mp3':kind==='status'?'Nhập job_id':kind==='subtitle'?'URL video':kind==='image'?'URL ảnh':'Văn bản mẫu';
            if(reset){audioFile.value='';sample.value=kind==='tts'?'Xin chào, đây là giọng đọc thử.':kind==='translation'?'Translate Hello into Vietnamese. Return only the translation.':'';}
        }
        audioMode.onchange=()=>{stopTests();result.textContent='';updateTestInput('asr');};
        audioFile.onchange=()=>{stopTests();result.textContent='';};
        test.ontoggle=()=>{if(test.open&&draftDirty)try{readTestConfig();}catch(e){statusLine.textContent=e.message;}};
        refresh.onclick=()=>{try{stopTests();readTestConfig();statusLine.textContent='Đã đọc config thử';}catch(e){statusLine.textContent=e.message;}};
        operation.onchange=()=>{stopTests();result.textContent='';const kind=testRecord&&testRoutes(testRecord)[Number(operation.value)]?.k;updateTestInput(kind,true);};
        function testDraft(){
            if(draftDirty||!testRecord){readTestConfig();throw Error('Đã đọc config mới. Chọn tác vụ và nhập dữ liệu thử, rồi bấm lại.');}
            const route=testRoutes(testRecord)[Number(operation.value)||0];if(!route)throw Error('Chọn tác vụ');
            const p=flattenServiceModel(testRecord,route.m,route.k),text=sample.value.trim(),kind=route.k;
            if(kind==='asr'){const file=audioMode.value==='file'?audioFile.files?.[0]:null;if(audioMode.value==='file'&&!file)throw Error('Chọn file audio');if(file&&(!file.size||file.size>ASR_MAX_BYTES))throw Error('Audio rỗng hoặc vượt 64 MiB');if(!file&&!text)throw Error('Nhập URL audio');return {p,text,kind,context:{},file};}
            if(!text&&!['voices','models'].includes(kind))throw Error('Nhập dữ liệu thử');
            const context=kind==='subtitle'?{videoUrl:text}:kind==='image'?{imageUrl:text,prompt:'Translate the text in the image.'}:kind==='status'?{jobId:text}:{prompt:text};
            return {p,text,kind,context};
        }
        preview.onclick=()=>{try{const {p,text,kind,context,file}=testDraft();if(['edge','speech'].includes(p.type))throw Error('Engine này không dùng HTTP request');
            if(kind==='asr'){const info=file?{filename:file.name,mime:file.type}:asrTestAudioInfo(text);Object.assign(context,{audioFile:new Blob(['preview'],{type:info.mime||'application/octet-stream'}),audioFilename:info.filename,audioBase64:'__ASR_PREVIEW__',previewOnly:true});}
            result.textContent=JSON.stringify(serviceRequestPreview(p,kind,kind==='image'?context.prompt:text,context),null,2);
        }catch(e){result.textContent=e.message;}};

        stopButton.onclick=()=>{stopTests();statusLine.textContent='Đã dừng';};
        testRun.onclick=async()=>{
            stopTests();let d,ctrl;
            try{
                d=testDraft();const {p,text,kind,context}=d;ctrl=new AbortController();testController=ctrl;testRun.disabled=true;result.textContent='';statusLine.textContent='Đang kiểm tra…';
                if(kind==='tts'){
                    stopVoicePreviews();prepareTtsPreview();
                    if(p.type==='speech'){startSystemVoicePreview(p,text,message=>{if(testController===ctrl){statusLine.textContent=message;if(!message.startsWith('Đang'))stopTests();}},voiceLanguage(),true,true);return;}
                    const blob=await ttsProviderAudio(p,text,ctrl.signal);if(testController!==ctrl)return;
                    testUrl=URL.createObjectURL(blob);const audio=new Audio(testUrl);testAudio=audio;audio.volume=typeof ttsVolume==='number'?ttsVolume:1;audio.playbackRate=preferredSpeechRate();
                    audio.onended=()=>{if(testController===ctrl){stopTests();statusLine.textContent='Nghe thử hoàn tất';}};
                    audio.onerror=()=>{if(testController===ctrl){stopTests();statusLine.textContent='Không phát được audio';}};
                    await audio.play();if(testController===ctrl)statusLine.textContent='Đang nghe thử';return;
                }
                if(kind==='asr'){
                    if(!confirm('Gửi audio thử tới '+p.displayName+'? Có thể phát sinh phí API.')){stopTests();statusLine.textContent='Đã hủy';return;}
                    const input=d.file?{blob:d.file,filename:d.file.name}:await asrTestAudio(text,ctrl.signal,n=>{if(testController===ctrl)statusLine.textContent='Đang tải audio '+(n/1048576).toFixed(1)+' MiB';});
                    if(testController!==ctrl)return;
                    const audioContext=await asrAudioContext(p,input.blob,ctrl.signal,input.filename);
                    if(testController!==ctrl)return;statusLine.textContent='Đang gửi ASR…';
                    const raw=await requestServiceData(p,kind,audioContext,ctrl.signal,{rawResponse:true});
                    if(testController!==ctrl)return;
                    result.textContent=JSON.stringify(serviceRedact(raw,p),null,2).slice(0,200000);statusLine.textContent='ASR: đã nhận phản hồi'+(raw?.job_id?' · Có job ID':'');stopTests();return;
                }
                const data=kind==='translation'?(await requestServiceText(p,text,ctrl.signal)).text:kind==='voices'&&p.type==='android'?await androidBridgeVoices(p,ctrl.signal):await requestServiceData(p,kind,context,ctrl.signal,{rawResponse:kind==='status'});
                if(testController!==ctrl)return;
                const output=kind==='subtitle'?serviceSubtitleCues(data,p.requests?.subtitle?.timeUnit):data;
                result.textContent=JSON.stringify(serviceRedact(output,p),null,2).slice(0,5000);statusLine.textContent='Kiểm tra thành công';stopTests();
            }catch(e){if(!ctrl||testController===ctrl){statusLine.textContent='Lỗi: '+(d?serviceRedact(e.message,d.p):e.message);stopTests();}}
        };
        $('ttsToggle').addEventListener('click',stopTests);window.addEventListener('pagehide',stopTests);
        function applyChanges(change){
            const ids=['primaryProvider','fallbackProvider'],before=ids.map(id=>$(id)?.value);
            refreshTranslationServiceOptions();
            const affected=!change||ids.some((id,i)=>before[i]!==$(id)?.value||change.changed.has(before[i]));
            if(typeof refreshSubtitleApiOptions==='function')refreshSubtitleApiOptions(change);if(typeof refreshAsrOptions==='function')refreshAsrOptions(change);
            if(affected){invalidateTranslation();stop();reposition();if(typeof loadVoices==='function')loadVoices();wake();}
        }
        refreshTranslationServiceOptions(true);render();statusLine.textContent=serviceRegistryIssue;
        onServiceRegistryChange(change=>{stopTests();render();applyChanges(change);});
    }
