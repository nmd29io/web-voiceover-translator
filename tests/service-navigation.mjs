import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const layout=await readFile(new URL('../src/ui/navigation.js',import.meta.url),'utf8');
const manager=await readFile(new URL('../src/ui/service-manager.js',import.meta.url),'utf8');
test('service form back returns to list before navigating to parent',()=>{
    const calls=[],wrap={},ctx=vm.createContext({wrap,selectedService:'',activeFormActions:{},editor:{value:''},keys:{value:''},originalText:'',originalKeys:'',closeForms:()=>{calls.push('form');ctx.activeFormActions=null;},statusLine:{},choice:null,page:'services',parentPages:new Map([['services','advanced']]),show:id=>calls.push(id),close:()=>calls.push('close'),$:()=>wrap});
    const back=layout.split('\n').find(line=>line.includes('function navigateBack()'));
    const closeForm=manager.split('\n').find(line=>line.includes('wrap.closeActiveForm='));
    vm.runInContext(closeForm+'\n'+back,ctx);
    vm.runInContext('navigateBack()',ctx);assert.deepEqual(calls,['form']);
    vm.runInContext('navigateBack()',ctx);assert.deepEqual(calls,['form','advanced']);
    ctx.choice={};vm.runInContext('navigateBack()',ctx);assert.deepEqual(calls,['form','advanced','services']);
});
test('service manager hidden fields override important flex styling',()=>{
    assert.ok(manager.includes('.wvServiceManager [hidden]{display:none!important}'));
});


test('service settings use one config editor instead of a field for every setting',()=>{
    assert.ok(manager.includes('JSON config'));
    assert.ok(manager.includes('serviceConfigDraft(editor.value'));
    assert.ok(manager.includes('Lưu config'));
    assert.ok(!manager.includes('modelFields'));
    assert.ok(!manager.includes('serviceFields'));
});


test('editor wraps text, hides credentials and releases test drafts on close',()=>{
    assert.ok(manager.includes("editor.wrap='soft'"));
    assert.ok(manager.includes('keysLabel.hidden=true'));
    assert.ok(manager.includes('serviceConfigShareText(editor.value'));
    assert.ok(manager.includes("testRecord=null;draftDirty=true"));
    assert.ok(!manager.includes("routeSignature=editor.value"));
});

test('ASR tester exposes audio URL/file, raw response and status without running cue parser',()=>{
    assert.ok(manager.includes("if(k!=='ocr')"));
    assert.ok(manager.includes("audioFile.type='file'"));
    assert.ok(manager.includes('asrTestAudio(text,ctrl.signal'));
    assert.ok(manager.includes('asrAudioContext(p,input.blob'));
    assert.ok(manager.includes('{rawResponse:true}'));
    assert.ok(manager.includes("rawResponse:kind==='status'"));
});
test('source actions follow model selection, running state and completion',()=>{
    const ids=['subtitleApiSelect','subtitleApiLabel','asrMain','asrMainLabel','asrActions','sourceGroup','asrConfig','aheadLabel','parallelLabel','vadLabel','vadNote','asrBufferStatus','sourceSummary','asrStart','asrCancel','sendNote','asrStatus','tracks','load','status','sourceLanguage'];
    const nodes=Object.fromEntries(ids.map(id=>[id,{}]));
    const ctx=vm.createContext({...nodes,$:id=>nodes[id],label:id=>nodes[id],subtitleSourceMode:'soft',tracks:[],segments:[],asrJob:null,videoKey:()=> 'video',asrTrackFor:()=>null,asrLastStatus:'Chưa bắt đầu'});
    vm.runInContext(layout.slice(layout.indexOf('function sourceFields()'),layout.indexOf('sourceMode.onchange=')),ctx);
    ctx.sourceFields();assert.equal(nodes.asrActions.hidden,true);assert.equal(nodes.load.hidden,false);
    ctx.subtitleSourceMode='api';ctx.sourceFields();assert.equal(nodes.subtitleApiLabel.hidden,false);assert.equal(nodes.load.hidden,true);
    ctx.subtitleSourceMode='asr';nodes.asrMain.selectedOptions=[];ctx.sourceFields();assert.ok(nodes.asrStart.hidden);
    nodes.asrMain.value='echo';nodes.asrMain.selectedOptions=[{textContent:'Echo'}];ctx.sourceFields();
    assert.equal(nodes.asrStart.hidden,false);assert.match(nodes.sendNote.textContent,/Echo/);assert.equal(nodes.asrCancel.hidden,true);
    ctx.asrJob={controller:{signal:{aborted:false}}};ctx.sourceFields();assert.ok(nodes.asrStart.hidden);assert.equal(nodes.asrCancel.hidden,false);
    ctx.asrJob=null;ctx.asrTrackFor=()=>({done:[0]});ctx.sourceFields();assert.match(nodes.asrStart.textContent,/Tiếp tục/);
    ctx.asrTrackFor=()=>({complete:true});ctx.sourceFields();assert.ok(nodes.asrStart.hidden&&nodes.asrCancel.hidden);
});
