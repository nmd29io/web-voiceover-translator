import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/ui/control-layout.js',import.meta.url),'utf8');
test('compact buffer count reflects continuous ready audio or translation',()=>{
    const fn=source.split('\n').find(l=>l.includes('function bufferReadyLabel('));
    const label=vm.runInNewContext(fn+'\nbufferReadyLabel');
    assert.equal(label({total:60,tr:50,au:47,hasAudio:true,useTranslation:true}),'47/60');
    assert.equal(label({total:60,tr:50,au:0,hasAudio:false,useTranslation:true}),'50/60');
    assert.equal(label({total:60,hasAudio:false,useTranslation:false}),'Tắt');
    assert.equal(label({total:0}),'0/0');
});
test('whole-video cache overview belongs to preview, with a single position control',()=>{
    assert.ok(source.includes('view.append(timeline,mode,filter'));
    assert.ok(source.includes('buffer.prepend(summary,open)'));
    assert.ok(!source.includes('canvas.onclick='));
});
