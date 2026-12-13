import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/ui/logs.js',import.meta.url),'utf8');
// Small DOM contract for event wiring; this is not a browser/layout test.
class Node {
    constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.dataset={};this.style={};this.attrs={};this.className='';this.hidden=false;this.value='';this._text='';this.scrollTop=0;this.scrollHeight=0;this.clientHeight=0;}
    get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
    set textContent(v){this._text=String(v);this.children.forEach(n=>n.parentNode=null);this.children=[];}
    get firstChild(){return this.children[0]||null;}
    get nextSibling(){const a=this.parentNode?.children||[];return a[a.indexOf(this)+1]||null;}
    setAttribute(k,v){this.attrs[k]=String(v);}
    append(...nodes){for(const n of nodes){n.remove();n.parentNode=this;this.children.push(n);}}
    prepend(...nodes){for(const n of nodes.reverse())this.insertBefore(n,this.firstChild);}
    insertBefore(n,b){n.remove();n.parentNode=this;const i=this.children.indexOf(b);if(i<0)this.children.push(n);else this.children.splice(i,0,n);}
    remove(){if(this.parentNode){const a=this.parentNode.children,i=a.indexOf(this);if(i>=0)a.splice(i,1);this.parentNode=null;}}
    replaceChildren(...nodes){this.children.forEach(n=>n.parentNode=null);this.children=[];this._text='';this.append(...nodes);}
    add(n){this.append(n);if(this.children.length===1)this.value=n.value;}
    querySelector(selector){return walk(this).find(n=>selector.startsWith('.')?n.className.split(' ').includes(selector.slice(1)):n.tagName===selector.toUpperCase())||null;}
}
function walk(n){return n.children.flatMap(c=>[c,...walk(c)]);}
function setup(){
    const snapshot={spans:[],events:[],now:100,recording:true},calls=[],root=new Node(),parent=new Node();let problems=[];
    class Option extends Node{constructor(text,value){super('option');this.textContent=text;this.value=value;}}
    const ctx=vm.createContext({root,document:{createElement:t=>new Node(t),createTextNode:t=>{const n=new Node('text');n.textContent=t;return n;}},Option,Date,Number,Object,Math,Map,Set,
        traceSnapshot:()=>snapshot,traceSetRecording:v=>snapshot.recording=v,traceClear:()=>{snapshot.spans=[];snapshot.events=[];},traceExport:()=> '{}',download:(...v)=>calls.push(v),perfSnapshot:()=>({groups:[]}),
        serviceProblemSnapshot:()=>problems,serviceProviderFor:id=>id?{id,modelId:id}:null,$:id=>({value:id==='primaryProvider'?'chosen':id==='wvAsrPrimary'?'asr-selected':'tts-selected'}),ttsPrimary:()=>({id:'tts-selected'}),subtitleSourceMode:'asr',
        retryTranslation:()=>calls.push('translation'),retryAudio:()=>calls.push('tts'),retryAsr:()=>calls.push('asr'),resetServiceHealth:()=>{},cancelSubtitleApi:()=>{},analyze:()=>{}});
    vm.runInContext(source+'\nglobalThis.api={installLogUI,installServiceProblems,logMatches};',ctx);return {api:ctx.api,snapshot,calls,parent,problems:v=>problems=v};
}
const span=(id,patch={})=>({id,parentId:'',kind:'asr',name:'ASR part',service:'Echo',model:'2b',start:0,end:null,duration:100,state:'running',phase:'request',phases:[{name:'request',start:0,end:null}],...patch});
test('a running ASR parent can expand children that arrived after its first render',()=>{
    const r=setup();r.snapshot.spans=[span('job')];const ui=r.api.installLogUI(r.parent);
    r.snapshot.spans.push(span('http',{parentId:'job',name:'POST'}));ui.refresh();
    assert.equal(walk(r.parent).filter(n=>n.className==='wvTraceRow').length,1);
    r.parent.querySelector('.wvTraceName').onclick();
    assert.equal(walk(r.parent).filter(n=>n.className==='wvTraceRow').length,2);
});
test('log filters count only matching spans and keep request elapsed time',()=>{
    const r=setup();r.snapshot.spans=[span('a'),span('b',{kind:'translation',state:'error',end:50,duration:50})];const ui=r.api.installLogUI(r.parent);ui.filter('translation');ui.refresh();
    assert.match(r.parent.querySelector('.wvLogCounts').textContent,/1 tác vụ · 0 đang chạy · 1 lỗi/);
    assert.equal(r.parent.querySelector('.wvTraceDuration').textContent,'50 ms');
});
test('inline errors only show the selected model; retry and change are task-scoped',()=>{
    const r=setup(),actions=[];r.problems([{kind:'translation',providerId:'old',modelId:'old',message:'Old model error',blocked:true},{kind:'translation',providerId:'chosen',modelId:'chosen',message:'Selected model error',blocked:true,classification:'permanent'}]);
    const view=r.api.installServiceProblems(r.parent,'translation',kind=>actions.push('change:'+kind),kind=>actions.push('log:'+kind));view.refresh();
    assert.ok(!r.parent.textContent.includes('Old model error'));assert.ok(r.parent.textContent.includes('Selected model error'));
    const buttons=walk(r.parent).filter(n=>n.tagName==='BUTTON');buttons[0].onclick();buttons[1].onclick();buttons[2].onclick();assert.deepEqual(r.calls,['translation']);assert.deepEqual(actions,['change:translation','log:translation']);
});

test('changing the filter hides details for a previously selected row',()=>{
    const r=setup();r.snapshot.spans=[span('x')];const ui=r.api.installLogUI(r.parent);
    r.parent.querySelector('.wvTraceName').onclick();
    const detail=r.parent.querySelector('.wvTraceDetail');assert.equal(detail.hidden,false);
    ui.filter('translation');ui.refresh();assert.equal(detail.hidden,true);
});
