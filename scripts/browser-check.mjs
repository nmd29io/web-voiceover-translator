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
    const sourceLoads=[];page.on('console',message=>{if(message.text().includes('Đang tải phụ đề...'))sourceLoads.push(message.text());});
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
    await page.getByRole('button',{name:/^Hiển thị phụ đề/}).click();
    await page.getByLabel('Hiện subtitle trên video').uncheck();
    assert.equal(await page.evaluate(()=>document.querySelector('video').textTracks[0].mode),'showing');
    assert.equal(await page.locator('.plyr__captions').evaluate(el=>getComputedStyle(el).visibility),'visible');
    await page.getByLabel('Hiện subtitle trên video').check();
    await page.waitForFunction(()=>document.querySelector('video').textTracks[0].mode==='hidden');
    await page.getByRole('button',{name:/^Ngôn ngữ phụ đề/}).click();
    await page.getByRole('button',{name:'Song ngữ',exact:true}).click();
    assert.equal(await page.locator('#subMode').inputValue(),'both');
    assert.equal(await page.evaluate(()=>localStorage.getItem('bili-ai-subMode')),'both');
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('\n'));
    passed('caption toggle restores native player state and select changes persist');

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

    await page.getByRole('button',{name:'Dịch vụ và model',exact:true}).click();
    const indexCard=page.locator('.wvServiceCard').filter({hasText:'Index Translate'});
    assert.equal(await indexCard.locator('.wvModelRow').count(),2);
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
    await editedIndex.locator('.wvModelRow').filter({hasText:'Index 9B'}).getByRole('button',{name:'Xóa',exact:true}).click();
    assert.equal(await page.locator('#primaryProvider option[value="index9"]').count(),0);
    await page.screenshot({path:resolve(output,'services-desktop.png')});
    await page.reload();await page.locator('.wvLauncher').waitFor({state:'visible'});
    assert.equal(await page.locator('#primaryProvider option[value="index9"]').count(),0);
    assert.equal(await page.locator('#primaryProvider').inputValue(),'custom:legacy');
    passed('deleted built-in models remain deleted after reload');

    await page.getByRole('button',{name:'Thêm nguồn phụ đề đến muộn'}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('verified')?.textContent.includes('Đã xác minh'));
    await page.waitForFunction(()=>document.querySelector('[data-wv-caption]')?.textContent.includes('Bản dịch thử')&&document.querySelector('#wv-overlay')?.shadowRoot.getElementById('bufferDetail')?.textContent.includes('Pending: 0'));
    const selectedSource=await page.locator('#tracks').evaluate(el=>el.selectedOptions[0].textContent),loadsBefore=sourceLoads.length;
    const requestsBefore=await page.evaluate(()=>__fixture.requests.filter(r=>r.url.includes('translation.invalid')).length);
    await page.getByRole('button',{name:'Nhận phụ đề qua mạng'}).click();
    await page.waitForFunction(()=>document.querySelector('#wv-overlay')?.shadowRoot.getElementById('tracks')?.options.length>=2);
    assert.equal(await page.locator('#tracks').evaluate(el=>el.selectedOptions[0].textContent),selectedSource);
    assert.equal(sourceLoads.length,loadsBefore,'a new unselected source caused a subtitle reload');
    assert.equal(await page.evaluate(()=>__fixture.requests.filter(r=>r.url.includes('translation.invalid')).length),requestsBefore,'a new unselected source restarted translations');
    passed('new network source refreshes the list without reloading the selected source');

    await page.locator('.wvLauncher').click();
    await page.getByRole('button',{name:/^Giọng đọc/}).click();
    await page.getByRole('button',{name:'Nghe thử',exact:true}).click();
    await page.waitForFunction(()=>/Nghe thử hoàn tất|Đang đọc thử/.test(document.querySelector('#wv-overlay')?.shadowRoot.getElementById('ttsTestStatus')?.textContent||''));
    assert.equal(await page.locator('#ttsTestStatus').isVisible(),true);
    passed('migrated TTS model plays audio and reports results on the voice page');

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
        const root=document.querySelector('#wv-overlay')?.shadowRoot,panel=root?.querySelector('.wvMenuPanel'),video=document.querySelector('video');
        if(!panel||panel.hidden)return false;const p=panel.getBoundingClientRect(),v=video.getBoundingClientRect();
        return p.width>100&&p.left>=v.left-1&&p.right<=v.right+1&&p.top>=v.top-1&&p.bottom<=v.bottom+1;
    });
    await page.locator('.wvMenuScroll').evaluate(el=>{el.scrollTop=0;});
    await page.screenshot({path:resolve(output,'services-mobile.png')});
    const dimensions=await page.locator('.wvMenuScroll').evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));
    assert.ok(dimensions.scroll<=dimensions.client+2,'settings form overflows horizontally');
    passed('settings stay inside a narrow video and forms scroll without horizontal overflow');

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
    await page.locator('.wvLauncher').click();await page.getByRole('button',{name:/^Hiển thị phụ đề/}).click();
    await page.getByLabel('Hiện subtitle trên video').uncheck();
    assert.equal(await page.evaluate(()=>document.querySelector('video').textTracks[0].mode),'disabled');
    assert.deepEqual(report.errors,[],'uncaught browser errors after disabled track acquisition');
    passed('CC-disabled native track loads itself and retains its disabled display state');
}catch(error){
    report.failure=error.stack||String(error);
    if(page){try{await page.screenshot({path:resolve(output,'failure.png'),fullPage:true});await writeFile(resolve(output,'failure.html'),await page.content());}catch{}}
    console.error(report.failure);process.exitCode=1;
}finally{
    await writeFile(resolve(output,'browser-report.json'),JSON.stringify(report,null,2));
    await browser?.close();await new Promise(resolve=>server.close(resolve));
}
