import {readFile} from 'node:fs/promises';
const repo='nmd29io/web-voiceover-translator-release';
const path='web-voiceover-translator.user.js';
const url='https://raw.githubusercontent.com/'+repo+'/main/'+path;
const api='https://api.github.com/repos/'+repo+'/contents/'+path;
const token=process.env.RELEASE_TOKEN;
if(!token){console.log('RELEASE_TOKEN not configured; publication skipped.');process.exit(0);}
const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
const source=await readFile(new URL('../dist/web-voiceover-translator-preview.user.js',import.meta.url),'utf8');
const version=s=>{const v=s.match(/^\/\/ @version\s+(\d+\.\d+\.\d+)\s*$/m)?.[1];if(!v)throw Error('Invalid version');return v;};
const compare=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]-y[i];}return 0;};
if(/^\/\/ @(updateURL|downloadURL)\s/m.test(source))throw Error('Unexpected release URL in source');
const out=source.replace('// ==/UserScript==','// @updateURL    '+url+'\n// @downloadURL  '+url+'\n// ==/UserScript==');
const response=await fetch(api+'?ref=main',{headers});
if(!response.ok)throw Error('Cannot read public release: '+response.status);
const current=await response.json();
const previous=Buffer.from(current.content,'base64').toString('utf8');
const next=version(out),old=version(previous);
if(compare(next,old)<=0){console.log('No newer version: '+next+' <= '+old);process.exit(0);}
const result=await fetch(api,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({message:'Publish v'+next,content:Buffer.from(out).toString('base64'),sha:current.sha,branch:'main'})});
if(!result.ok)throw Error('Publish failed: '+result.status);
console.log('Published v'+next);
