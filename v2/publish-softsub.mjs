import {readFile} from 'node:fs/promises';
import {appendFile} from 'node:fs/promises';
const repo='nmd29io/web-voiceover-translator-release';
const path='softsub.user.js';
const raw='https://raw.githubusercontent.com/'+repo+'/main/'+path;
const api='https://api.github.com/repos/'+repo+'/contents/'+path;
const token=process.env.GH_TOKEN;
if(!token) throw Error('RELEASE_TOKEN is required');
const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
const source=await readFile(new URL('softsub.user.js',import.meta.url),'utf8');
const version=s=>{
  const v=s.match(/^\/\/ @version\s+(\d+\.\d+\.\d+)\s*$/m)?.[1];
  if(!v) throw Error('Invalid version');
  return v;
};
const compare=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;};
for(const key of ['updateURL','downloadURL']){
  const values=source.split('\n').filter(line=>line.startsWith('// @'+key+' ')).map(line=>line.trim().split(/\s+/).at(-1));
  if(values.length!==1||values[0]!==raw)throw Error('Unexpected '+key);
}
const next=version(source);
const response=await fetch(api+'?ref=main',{headers});
let current;
if(response.ok){
  current=await response.json();
  const previous=Buffer.from(current.content,'base64').toString('utf8');
  const change=compare(next,version(previous));
  if(change<0){console.log('Skipping older version '+next);process.exit(0);}
  if(change===0&&source!==previous)throw Error('Version unchanged but script differs; bump @version');
  if(change>0||source!==previous)await put();
}else if(response.status===404)await put();
else throw Error('Cannot read public script: '+response.status);
async function put(){
  const result=await fetch(api,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({message:'Publish Softsub v'+next,content:Buffer.from(source).toString('base64'),...(current?{sha:current.sha}:{}),branch:'main'})});
  if(!result.ok)throw Error('Publish failed: '+result.status);
}
await appendFile(process.env.GITHUB_OUTPUT,'version='+next+'\n');
console.log('Public Softsub v'+next+' ready');
