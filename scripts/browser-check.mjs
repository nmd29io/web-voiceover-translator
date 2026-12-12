import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const output=resolve(root,'test-results');
await mkdir(output,{recursive:true});
const report={checks:[],errors:[]};
const passed=name=>{report.checks.push(name);console.log('PASS '+name);};
const server=createServer(async(req,res)=>{
    const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!path.startsWith(root+sep)){res.writeHead(403).end();return;}
    try{
        const media=path.endsWith('/tests/fixture-video.webm');
        const body=media?Buffer.from(await readFile(path+'.b64','utf8'),'base64'):await readFile(path);
        res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.vtt':'text/vtt; charset=utf-8','.webm':'video/webm'})[extname(path)]||'application/octet-stream');
        res.end(body);
    }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser,page;
try{
    browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
    const context=await browser.newContext({viewport:{width:1280,height:850},reducedMotion:'reduce'});
    // Fixture responses are local only. A regression must not contact a paid API.
    await context.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    page=await context.newPage();
    page.on('pageerror',error=>report.errors.push(error.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(origin+'/tests/review-fixture.html');
    await page.locator('.wvLauncher').waitFor({state:'visible'});
    assert.equal(await page.locator('#primaryProvider').inputValue(),'custom:legacy');
    assert.equal(await page.locator('#engine').inputValue(),'tts:legacy');
    assert.equal(await page.locator('#ttsToggle').getAttribute('aria-checked'),'false');
    const migrated=await page.evaluate(()=>GM_getValue('wv-services-v2'));
    assert.equal(migrated.version,2);
    assert.ok(migrated.services.some(s=>s.apiKeys.includes('fixture-translation-key')));
    passed('startup and migration preserve selected models and API keys');

    await page.getByRole('button',{name:'Thêm nguồn phụ đề đến muộn'}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('verified')?.textContent.includes('Đã xác minh'));
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('Bản dịch thử'));
    assert.match(await page.locator('#tracks').textContent(),/English source.*en/);
    assert.equal(await page.locator('#ttsToggle').getAttribute('aria-checked'),'false');
    assert.ok(await page.evaluate(()=>__fixture.requests.some(r=>r.url.includes('translation.invalid'))));
    assert.equal(await page.evaluate(()=>document.querySelector('video').textTracks[0].mode),'hidden');
    assert.equal(await page.locator('.plyr__captions').evaluate(el=>getComputedStyle(el).visibility),'hidden');
    passed('late native source auto-loads and translates while TTS stays off');

    await page.locator('.wvLauncher').click();
    await page.getByRole('switch',{name:'Hiện phụ đề',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.querySelector('video').textTracks[0].mode),'showing');
    assert.equal(await page.locator('.plyr__captions').evaluate(el=>getComputedStyle(el).visibility),'visible');
    await page.getByRole('switch',{name:'Hiện phụ đề',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('video').textTracks[0].mode==='hidden');
    await page.getByRole('button',{name:'Cài đặt nâng cao',exact:true}).click();
    await page.getByRole('button',{name:'Cài đặt phụ đề',exact:true}).click();
    await page.getByRole('button',{name:/^Ngôn ngữ phụ đề/}).click();
    await page.getByRole('button',{name:'Song ngữ',exact:true}).click();
    assert.equal(await page.locator('#subMode').inputValue(),'both');
    assert.equal(await page.evaluate(()=>localStorage.getItem('bili-ai-subMode')),'both');
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('\n'));
    passed('caption toggle restores native player state and select changes persist');

    await page.getByRole('button',{name:'Quay lại',exact:true}).click();
    await page.getByRole('button',{name:'Quay lại',exact:true}).click();
    await page.getByRole('button',{name:/^Dịch thuật/}).click();
    assert.equal(await page.locator('#translationStatus').isVisible(),false);
    assert.equal(await page.locator('#languageProviderNote').isVisible(),false);
    await page.getByRole('button',{name:/^Dịch sang/}).click();
    await page.getByRole('searchbox',{name:'Tìm lựa chọn'}).fill('Nhật');
    await page.getByRole('button',{name:/Tiếng Nhật/}).click();
    assert.equal(await page.locator('#targetLanguage').inputValue(),'ja');
    assert.equal(await page.evaluate(()=>localStorage.getItem('wv-target-language')),'ja');
    await page.getByRole('button',{name:/^Dịch sang/}).click();
    await page.getByRole('searchbox',{name:'Tìm lựa chọn'}).fill('Việt');
    await page.getByRole('button',{name:/Tiếng Việt/}).click();
    passed('language search and target selection work without duplicate statistics');

    await page.getByRole('button',{name:'Quay lại',exact:true}).click();await page.getByRole('button',{name:'Cài đặt nâng cao',exact:true}).click();
    await page.getByRole('button',{name:'Dịch vụ và model',exact:true}).click();
    const indexCard=page.locator('.wvServiceCard').filter({hasText:'Index Translate'});
    assert.equal(await indexCard.locator('.wvModelRow').count(),2);
    await indexCard.getByRole('button',{name:'Thao tác Index Translate',exact:true}).click();
    await indexCard.getByRole('button',{name:'Sửa',exact:true}).first().click();
    const name=page.locator('#wvServiceField-serviceName');
    await name.fill('');
    const keyCount=await page.evaluate(()=>__fixture.keys.length);
    await name.pressSequentially('Index edited');
    await name.press('Space');await name.press('Backspace');
    await name.press('Control+A');await name.pressSequentially('Index kiểm thử');
    assert.equal(await name.inputValue(),'Index kiểm thử');
    assert.equal(await page.evaluate(()=>__fixture.keys.length),keyCount,'player hotkeys received typing from settings');
    await page.getByRole('button',{name:'Lưu dịch vụ',exact:true}).click();
    assert.ok(await page.evaluate(()=>GM_getValue('wv-services-v2').services.some(s=>s.id==='builtin:index'&&s.name==='Index kiểm thử')));
    passed('built-in services can be edited and text entry shields player shortcuts');

    const editedIndex=page.locator('.wvServiceCard').filter({hasText:'Index kiểm thử'});
    await editedIndex.getByRole('button',{name:'Thao tác Index 9B',exact:true}).click();
    await editedIndex.locator('.wvModelRow').filter({hasText:'Index 9B'}).getByRole('button',{name:'Xóa',exact:true}).click();
    assert.equal(await page.locator('#primaryProvider option[value="index9"]').count(),0);
    await page.screenshot({path:resolve(output,'services-desktop.png')});
    await page.reload();await page.locator('.wvLauncher').waitFor({state:'visible'});
    assert.equal(await page.locator('#primaryProvider option[value="index9"]').count(),0);
    assert.equal(await page.locator('#primaryProvider').inputValue(),'custom:legacy');
    passed('deleted built-in models remain deleted after reload');

    await page.getByRole('button',{name:'Thêm nguồn phụ đề đến muộn'}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('verified')?.textContent.includes('Đã xác minh'));
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('Bản dịch thử')&&__fixture.requests.every(r=>r.finished||r.aborted));
    const selectedSource=await page.locator('#tracks').evaluate(el=>el.selectedOptions[0].textContent);
    await page.evaluate(()=>{__fixture.sourceLoads=0;const status=document.querySelector('#wv-overlay').shadowRoot.getElementById('status');new MutationObserver(()=>{if(status.textContent==='Đang tải phụ đề...')__fixture.sourceLoads++;}).observe(status,{childList:true,subtree:true,characterData:true});});
    const requestsBefore=await page.evaluate(()=>__fixture.requests.filter(r=>r.url.includes('translation.invalid')).length);
    await page.getByRole('button',{name:'Nhận phụ đề qua mạng'}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('tracks')?.options.length>=2);
    assert.equal(await page.locator('#tracks').evaluate(el=>el.selectedOptions[0].textContent),selectedSource);
    assert.equal(await page.evaluate(()=>__fixture.sourceLoads),0,'a new unselected source caused a subtitle reload');
    assert.equal(await page.evaluate(()=>__fixture.requests.filter(r=>r.url.includes('translation.invalid')).length),requestsBefore,'a new unselected source restarted translations');
    passed('new network source refreshes the list without reloading the selected source');

    await page.locator('.wvLauncher').click();
    await page.getByRole('button',{name:/^Giọng đọc/}).click();
    await page.getByRole('button',{name:'Nghe thử',exact:true}).click();
    await page.waitForFunction(()=>/Nghe thử hoàn tất|Đang đọc thử/.test(document.querySelector('#wv-overlay')?.shadowRoot.getElementById('ttsTestStatus')?.textContent||''));
    assert.equal(await page.locator('#ttsTestStatus').isVisible(),true);
    passed('migrated TTS model plays audio and reports results on the voice page');

    await page.getByRole('button',{name:'Quay lại',exact:true}).click();await page.getByRole('button',{name:'Cài đặt nâng cao',exact:true}).click();
    await page.getByRole('button',{name:'Dịch vụ và model',exact:true}).click();
    await page.getByRole('button',{name:'+ Thêm dịch vụ',exact:true}).click();
    await page.locator('#wvServiceField-serviceName').fill('Dịch vụ kiểm thử');
    await page.locator('#wvServiceField-type').selectOption('openai');
    await page.locator('#wvServiceField-endpoint').fill('https://fixture.invalid/v1');
    await page.getByRole('button',{name:'Lưu dịch vụ',exact:true}).click();
    await page.locator('#wvServiceField-modelName').fill('Model kiểm thử');
    await page.locator('#wvServiceField-model').fill('fixture-model');
    await page.getByRole('button',{name:'Test API',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('serviceManagerStatus')?.textContent.startsWith('OK:'));
    await page.getByRole('button',{name:'Lưu model',exact:true}).click();
    assert.match(await page.locator('#primaryProvider').textContent(),/Dịch vụ kiểm thử.*Model kiểm thử/);
    passed('service/model creation and unsaved API testing work through the shared manager');

    await page.setViewportSize({width:430,height:800});
    await page.waitForFunction(()=>{
        const root=document.querySelector('#wv-overlay')?.shadowRoot,panel=root?.querySelector('.wvMenuPanel'),v=visualViewport;
        if(!panel||panel.hidden)return false;const p=panel.getBoundingClientRect(),left=v?.offsetLeft||0,top=v?.offsetTop||0;
        return p.width>100&&p.left>=left&&p.right<=left+(v?.width||innerWidth)&&p.top>=top&&p.bottom<=top+(v?.height||innerHeight);
    });
    await page.locator('.wvMenuScroll').evaluate(el=>{el.scrollTop=0;});
    await page.screenshot({path:resolve(output,'services-mobile.png')});
    const dimensions=await page.locator('.wvMenuScroll').evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));
    assert.ok(dimensions.scroll<=dimensions.client+2,'settings form overflows horizontally');
    passed('mobile settings use the visible viewport without horizontal overflow');

    await page.getByRole('button',{name:'Thao tác Model kiểm thử',exact:true}).click();
    await page.locator('.wvServiceCard').filter({hasText:'Dịch vụ kiểm thử'}).locator('.wvModelRow').filter({hasText:'Model kiểm thử'}).getByRole('button',{name:'Sửa',exact:true}).click();
    await page.locator('.wvServiceForm:not([hidden]) details').evaluateAll(elements=>elements.forEach(el=>el.open=true));
    await page.setViewportSize({width:430,height:480});
    await page.waitForFunction(()=>{const r=document.querySelector('#wv-overlay')?.shadowRoot,p=r?.querySelector('.wvMenuPanel')?.getBoundingClientRect(),a=r?.querySelector('.wvMenuActions')?.getBoundingClientRect();return p&&a&&p.top>=0&&p.bottom<=innerHeight&&a.height>35&&a.bottom<=innerHeight;});
    assert.equal(await page.locator('.wvMenuActions').getByRole('button',{name:'Lưu model',exact:true}).isVisible(),true);
    const scroller=page.locator('.wvMenuScroll');
    assert.equal(await scroller.evaluate(el=>getComputedStyle(el).touchAction),'pan-y');
    assert.equal(await page.locator('.wvLauncher').evaluate(el=>getComputedStyle(el).touchAction),'none');
    await scroller.hover();await page.mouse.wheel(0,1800);
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.querySelector('.wvMenuScroll').scrollTop>100);
    const scrollState=await scroller.evaluate(el=>({top:el.scrollTop,scroll:el.scrollHeight,client:el.clientHeight,width:el.clientWidth,fullWidth:el.scrollWidth}));
    assert.ok(scrollState.scroll>scrollState.client&&scrollState.top>0);
    assert.ok(scrollState.fullWidth<=scrollState.width+2,'long mobile form overflows horizontally');
    assert.equal(await page.locator('.wvMenuActions').getByRole('button',{name:'Lưu model',exact:true}).isVisible(),true);
    await page.screenshot({path:resolve(output,'services-mobile-form.png')});
    await page.getByRole('button',{name:'Quay lại',exact:true}).click();
    await page.getByRole('button',{name:'Dịch vụ và model',exact:true}).click();
    assert.ok(await scroller.evaluate(el=>el.scrollTop)>100,'returning to the form lost its scroll position');
    await page.locator('.wvMenuActions').getByRole('button',{name:'Hủy',exact:true}).click();
    await page.setViewportSize({width:800,height:430});
    await page.waitForFunction(()=>{const p=document.querySelector('#wv-overlay')?.shadowRoot.querySelector('.wvMenuPanel').getBoundingClientRect();return p.left>=0&&p.right<=innerWidth&&p.top>=0&&p.bottom<=innerHeight;});
    passed('long forms scroll independently, retain scroll on back, and keep save actions visible after viewport changes');

    await page.getByRole('button',{name:'Đóng',exact:true}).click();
    const afterClose=await page.evaluate(()=>__fixture.keys.length);
    await page.locator('#outside-editor').pressSequentially('k');
    assert.ok(await page.evaluate(()=>__fixture.keys.length)>afterClose,'outside keyboard events stayed blocked');
    assert.deepEqual(report.errors,[],'uncaught browser errors');
    passed('outside keyboard input still reaches player handlers and no uncaught errors occur');

    await page.setViewportSize({width:1280,height:850});await page.reload();
    await page.locator('.wvLauncher').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Thêm nguồn khi CC tắt',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('verified')?.textContent.includes('Đã xác minh'));
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('Bản dịch thử'));
    assert.match(await page.locator('#tracks').textContent(),/Disabled English/);
    assert.equal(await page.evaluate(()=>document.querySelector('video').textTracks[0].mode),'disabled');
    await page.locator('.wvLauncher').click();await page.getByRole('switch',{name:'Hiện phụ đề',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.querySelector('video').textTracks[0].mode),'disabled');
    assert.deepEqual(report.errors,[],'uncaught browser errors after disabled track acquisition');
    passed('CC-disabled native track loads itself and retains its disabled display state');

    await page.getByRole('button',{name:'Đóng',exact:true}).click();await page.locator('.wvLauncher').click();
    await page.getByRole('button',{name:/^Âm lượng/}).click();
    assert.equal(await page.locator('#videoVolume').isVisible(),true);assert.equal(await page.locator('#ttsVolume').isVisible(),true);
    assert.equal(await page.locator('#duckEnabled').isChecked(),false);assert.equal(await page.locator('#duckSettings').isVisible(),false);
    await page.locator('#duckEnabled').check();
    await page.locator('#duckHold').fill('650');await page.locator('#duckHold').dispatchEvent('change');
    assert.equal(await page.evaluate(()=>localStorage.getItem('bili-ai-duckHold')),'650');
    assert.equal(await page.locator('#duckSettings').isVisible(),true);
    await page.getByRole('button',{name:'Quay lại',exact:true}).click();await page.getByRole('button',{name:'Cài đặt nâng cao',exact:true}).click();await page.getByRole('button',{name:/^Đồng bộ TTS/}).click();
    assert.equal(await page.locator('#adaptiveRate').count(),0);assert.equal(await page.locator('#syncOffset').isVisible(),true);
    await page.locator('#syncOffset').fill('-250');await page.locator('#syncOffset').dispatchEvent('change');
    assert.equal(await page.evaluate(()=>localStorage.getItem('bili-ai-syncOffset')),'-250');
    await page.getByRole('button',{name:'Quay lại',exact:true}).click();await page.getByRole('button',{name:'Video mặc định',exact:true}).click();
    assert.equal(await page.locator('#videoVolume').isVisible(),false,'volume remains duplicated in video settings');
    await page.getByRole('button',{name:'Đóng',exact:true}).click();await page.locator('.wvLauncher').click();
    await page.getByRole('button',{name:'Cài đặt nâng cao',exact:true}).click();await page.getByRole('button',{name:/^Debug/}).click();
    assert.equal(await page.locator('#debugCapture').isChecked(),false);
    await page.locator('#debugCapture').check();await page.locator('#debugCapture').uncheck();
    await page.getByRole('button',{name:'Translation Inspector',exact:true}).click();
    assert.equal(await page.locator('#inspectList option').count(),0);
    assert.deepEqual(report.errors,[],'uncaught browser errors after new settings');
    passed('unified volume, configurable ducking, one sync mode, and opt-in debug controls persist correctly');

    await page.reload();await page.locator('.wvLauncher').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Thêm nguồn phụ đề đến muộn',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('Bản dịch thử'));
    await page.evaluate(()=>{
        __fixture.audioSeconds=2;const r=document.querySelector('#wv-overlay').shadowRoot;
        for(const [id,value] of [['syncOffset','0'],['duckLevel','20'],['duckAttack','0'],['duckHold','100'],['duckRelease','0']]){const el=r.getElementById(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));}
        const duck=r.getElementById('duckEnabled');duck.checked=true;duck.dispatchEvent(new Event('change',{bubbles:true}));
        const volume=r.getElementById('videoVolume');volume.value='80';volume.dispatchEvent(new Event('input',{bubbles:true}));
        r.getElementById('ttsToggle').click();document.querySelector('video').play();
    });
    await page.waitForFunction(()=>__fixture.players.some(p=>!p.paused&&!p.ended)&&document.querySelector('video').volume<.3);
    assert.equal(await page.evaluate(()=>localStorage.getItem('bili-ai-video-volume')),'0.8','ducked volume overwrote the saved baseline');
    await page.evaluate(()=>document.querySelector('video').pause());
    await page.waitForFunction(()=>__fixture.players.every(p=>p.paused||p.ended)&&Math.abs(document.querySelector('video').volume-.8)<.01);
    assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true);
    await page.locator('.wvLauncher').click();await page.getByRole('button',{name:/^Buffer/}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay').shadowRoot.getElementById('audioStatsCards').textContent.includes('Giọng thử cũ'));
    await page.waitForFunction(()=>__fixture.requests.every(r=>r.finished||r.aborted));
    assert.ok(await page.locator('.wvTimelineTrack canvas').evaluate(c=>{const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return Array.from({length:c.width},(_,i)=>i*4).some(i=>data[i]===102&&data[i+1]===187&&data[i+2]===138);}), 'cached audio not painted on timeline');
    await page.getByRole('button',{name:'Xem trước bản dịch và audio',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay').shadowRoot.querySelector('.wvPreviewItem')?.textContent.includes('Bản dịch thử'));
    const previewRequests=await page.evaluate(()=>__fixture.requests.length);
    const listen=page.getByRole('button',{name:'▶ Nghe',exact:true}).first();
    await listen.click();await page.getByRole('button',{name:'■ Dừng',exact:true}).click();
    assert.equal(await page.evaluate(()=>__fixture.requests.length),previewRequests,'preview must not fetch');
    passed('cache preview renders real cached cues and never invokes API');
    await page.getByRole('button',{name:'Quay lại',exact:true}).click();
    assert.equal(await page.locator('#translationStatus').isVisible(),false,'translation service status is duplicated');
    await page.getByRole('button',{name:'Đóng',exact:true}).click();
    passed('real HTML audio ducks proportionally and user pause restores baseline without auto-resume');

    const translatedRequests=await page.evaluate(()=>__fixture.requests.filter(r=>r.url.includes('translation.invalid')).length);
    await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>__fixture.hidden===true});
        __fixture.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
        __fixture.presentationWrites=0;
        const r=document.querySelector('#wv-overlay').shadowRoot,observer=new MutationObserver(records=>{__fixture.presentationWrites+=records.length;});
        for(const el of [document.querySelector('[data-wv-caption]'),r.querySelector('.wvLauncher'),...['bufferDetail','audioStats','debug','sync','capture'].map(id=>r.getElementById(id))])observer.observe(el,{childList:true,subtree:true,characterData:true,attributes:true});
        __fixture.presentationObserver=observer;__fixture.playersBefore=__fixture.players.length;
        const video=document.querySelector('video');video.currentTime=10;video.play();
    });
    await page.waitForFunction(()=>document.querySelector('video').currentTime>10.5&&__fixture.players.length>__fixture.playersBefore&&__fixture.players.some(p=>!p.paused&&!p.ended),{},{polling:50});
    assert.equal(await page.evaluate(()=>__fixture.presentationWrites),0,'hidden media still mutates captions or metric UI');
    assert.equal(await page.evaluate(()=>__fixture.requests.filter(r=>r.url.includes('translation.invalid')).length),translatedRequests,'hide/seek lost successful translations');
    await page.evaluate(()=>{__fixture.presentationObserver.disconnect();__fixture.hidden=false;document.dispatchEvent(new Event('visibilitychange'));});
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('Translation must continue'));
    assert.equal(await page.evaluate(()=>document.querySelector('video').paused),false);
    passed('simulated hidden-page media continues TTS, retains translations and suspends presentation');

    await page.waitForFunction(()=>__fixture.players.every(p=>p.paused||p.ended));
    const playersBeforeThaw=await page.evaluate(()=>__fixture.players.length);
    await page.evaluate(()=>{document.dispatchEvent(new Event('freeze'));document.querySelector('video').pause();document.dispatchEvent(new Event('resume'));});
    await page.waitForFunction(()=>document.querySelector('video').paused&&__fixture.requests.every(r=>r.finished||r.aborted));
    await page.evaluate(()=>document.querySelector('video').play());
    await page.waitForFunction(()=>document.querySelector('video').currentTime>13);
    assert.equal(await page.evaluate(()=>__fixture.players.length),playersBeforeThaw,'thaw replayed a consumed cue');
    await page.evaluate(()=>{document.querySelector('video').pause();const r=document.querySelector('#wv-overlay').shadowRoot;if(r.getElementById('ttsToggle').getAttribute('aria-checked')==='true')r.getElementById('ttsToggle').click();delete document.hidden;});
    passed('freeze/resume preserves buffers, respects user pause, and does not replay consumed speech');

    await page.evaluate(()=>{document.body.style.minHeight='2400px';scrollTo(0,1800);});
    await page.waitForFunction(()=>document.querySelector('#wv-overlay').hidden);
    await page.evaluate(()=>scrollTo(0,0));await page.locator('.wvLauncher').waitFor({state:'visible'});
    await page.evaluate(()=>{__fixture.detachedVideo=document.querySelector('video');__fixture.detachedVideo.remove();});
    await page.waitForFunction(()=>document.querySelector('#wv-overlay').hidden);
    await page.evaluate(()=>document.querySelector('.plyr').prepend(__fixture.detachedVideo));
    await page.locator('.wvLauncher').waitFor({state:'visible'});
    assert.deepEqual(report.errors,[],'uncaught errors after media visibility/lifecycle tests');
    passed('offscreen or removed video closes the overlay without a wake loop and rebinds on return');
    await page.setViewportSize({width:430,height:800});
    const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await page.waitForTimeout(1100);
    const startBox=await page.locator('.wvLauncher').boundingBox();const vBox=await page.locator('video').boundingBox();
    const startX=startBox.x+startBox.width/2,startY=startBox.y+startBox.height/2;
    const endX=Math.max(vBox.x+30,startX-90),endY=Math.max(vBox.y+30,startY-40);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:startX,y:startY}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:endX,y:endY}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const moved=await page.locator('.wvLauncher').boundingBox();assert.ok(Math.hypot(moved.x-startBox.x,moved.y-startBox.y)>8,'touch drag did not move launcher');
    assert.ok(moved.x>=Math.max(0,vBox.x)-1&&moved.x+moved.width<=Math.min(430,vBox.x+vBox.width)+1,'launcher escaped player');
    assert.equal(await page.locator('.wvMenuPanel').isVisible(),false,'drag opened menu');
    passed('CDP touch drag moves launcher within visible player without opening menu');
    await page.setViewportSize({width:800,height:900});
    await page.evaluate(async()=>{
        const first=document.querySelector('#fixture-video');first.currentTime=0;await first.play();
        const wrapper=document.createElement('div');wrapper.id='other-player';wrapper.className='plyr';wrapper.style.cssText='position:fixed;right:8px;bottom:8px;width:240px;height:135px;z-index:1000';
        const second=document.createElement('video');second.id='other-video';second.muted=true;second.controls=true;second.src=first.currentSrc;wrapper.append(second);document.body.append(wrapper);await second.play();
    });
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('#other-player [data-wv-caption]').count(),0,'autoplay stole active player');
    const other=await page.locator('#other-video').boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:other.x+other.width/2,y:other.y+other.height/2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>!!document.querySelector('#other-player [data-wv-caption]'));
    const bound=await page.locator('.wvLauncher').boundingBox();
    assert.ok(bound.x>=other.x-1&&bound.x+bound.width<=other.x+other.width+1&&bound.y>=other.y-1&&bound.y+bound.height<=other.y+other.height+1,'launcher did not bind to touched player');
    assert.deepEqual(report.errors,[],'uncaught errors after multiple player binding');
    passed('multiple players: autoplay preserves current playing session; touching a different player rebinds launcher and caption');
}catch(error){
    report.failure=error.stack||String(error);
    if(page){try{await page.screenshot({path:resolve(output,'failure.png'),fullPage:true});await writeFile(resolve(output,'failure.html'),await page.content());}catch{}}
    console.error(report.failure);process.exitCode=1;
}finally{
    await writeFile(resolve(output,'browser-report.json'),JSON.stringify(report,null,2));
    await browser?.close();await new Promise(resolve=>server.close(resolve));
}
