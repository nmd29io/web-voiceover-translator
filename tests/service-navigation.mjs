import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const layout=await readFile(new URL('../src/ui/control-layout.js',import.meta.url),'utf8');
const manager=await readFile(new URL('../src/ui/service-manager.js',import.meta.url),'utf8');
test('service form back returns to list before navigating to parent',()=>{
    const calls=[],wrap={},ctx=vm.createContext({wrap,selectedService:'',activeFormActions:{},closeForms:()=>{calls.push('form');ctx.activeFormActions=null;},statusLine:{},choice:null,page:'services',parentPages:new Map([['services','advanced']]),show:id=>calls.push(id),close:()=>calls.push('close'),$:()=>wrap});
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
