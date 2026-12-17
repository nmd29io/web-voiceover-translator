// ==UserScript==
// @name Bili Mobile Lite · Đề xuất trước
// @namespace local.bililite.vi
// @version 1.1.0
// @match https://m.bilibili.com/*
// @grant GM_xmlhttpRequest
// @connect api.bilibili.com
// @run-at document-start
// @noframes
// ==/UserScript==
(() => {
  function appTarget(raw){
    let u;
    try { u=new URL(raw,location.href); } catch { return false; }
    if(/^(bilibili|bili|intent|market|itms-apps):$/.test(u.protocol))return true;
    if(/^(app|d|dl|download)\.bilibili\.com$/.test(u.hostname))return true;
    if(/(^|\.)bilibili\.(com|tv)$/.test(u.hostname))
      return /^\/(?:download|app|openapp|open-app|app-download|h5\/download)(?:[/.]|$)|\.apk$/i.test(u.pathname);
    return /^(play\.google\.com|apps\.apple\.com)$/.test(u.hostname) && /bili|tv\.danmaku|736536022/i.test(u.href);
  }
  function webVideo(raw){
    const m=raw.match(/^(?:bilibili|bili|intent):\/\/video\/(BV\w+|av\d+|\d+)(?:[/?#]|$)/i);
    if(!m)return '';
    const p=new URL(raw).searchParams.get('p');
    return '/video/'+(/^\d+$/.test(m[1])?'av':'')+m[1]+'/'+(/^\d+$/.test(p)?'?p='+p:'');
  }
  function guard(e){
    const path=e.composedPath();
    const card=path.find(n=>n.dataset?.bmWebVideo);
    const link=path.find(n=>n.tagName==='A' && n.href);
    const raw=link?.href||'';
    if(!card && !appTarget(raw))return;
    e.stopImmediatePropagation();
    if(e.type!=='click' && e.type!=='auxclick')return;
    e.preventDefault();
    const target=card?.dataset.bmWebVideo||webVideo(raw);
    if(target)location.assign(target);
  }
  for(const type of ['click','auxclick','touchstart','touchend','pointerdown','pointerup'])
    window.addEventListener(type,guard,true);
  window.navigation?.addEventListener('navigate',e=>{
    if(e.cancelable && appTarget(e.destination.url))e.preventDefault();
  });
  const make=(tag,text='',css='')=>{
    const e=document.createElement(tag);
    e.textContent=text;
    e.style.cssText=css;
    return e;
  };
  let current, key, box, request, previous;
  function sync(){
    const id=location.pathname.match(/^\/video\/(BV[\w]+|av\d+)/i)?.[1];
    const c=id && document.querySelector('.bm-video-comments');
    if(c===current && key===id && (!c || box?.isConnected)) return;
    request?.abort?.();
    box?.remove();
    if(current) current.style.cssText=previous;
    current=c; key=id;
    if(!c) return;
    previous=c.style.cssText;
    const root=box=make('section','','padding:14px;min-width:0;color:inherit;flex-shrink:0');
    c.before(root);
    const tabs=make('div','','display:flex;gap:8px;margin-bottom:12px');
    const list=make('div');
    root.append(tabs,list);
    const button=t=>make('button',t,'border:0;border-radius:20px;padding:10px 16px;font:600 14px sans-serif;cursor:pointer');
    const rec=button('Đề xuất'), comments=button('Bình luận');
    tabs.append(rec,comments);
    function select(show){
      list.style.display=show?'block':'none';
      c.style.cssText=previous;
      if(show)c.style.setProperty('display','none','important');
      for(const b of [rec,comments]){
        const active=(b===rec)===show;
        b.style.background=active?'#db4074':'#8882';
        b.style.color=active?'white':'inherit';
        b.setAttribute('aria-pressed',String(active));
      }
    }
    rec.onclick=()=>select(true);
    comments.onclick=()=>select(false);
    select(true);
    function error(msg){
      if(!root.isConnected)return;
      const retry=button('Thử lại');
      retry.onclick=load;
      list.replaceChildren(make('p',msg),retry);
    }
    function load(){
      list.textContent='Đang tải đề xuất…';
      const q=/^av/i.test(id)?'aid='+id.slice(2):'bvid='+id;
      request=GM_xmlhttpRequest({
        method:'GET',url:'https://api.bilibili.com/x/web-interface/archive/related?'+q,
        headers:{Referer:'https://www.bilibili.com/'},timeout:15000,
        ontimeout:()=>error('Quá thời gian tải'),
        onerror:()=>error('Lỗi kết nối Bilibili'),
        onload:r=>{
          if(!root.isConnected)return;
          if(r.status!==200)return error('HTTP '+r.status);
          let data;
          try{data=JSON.parse(r.responseText)}catch{return error('Phản hồi không hợp lệ')}
          if(data.code!==0)return error(data.message||'Lỗi API');
          list.replaceChildren();
          for(const v of Array.isArray(data.data)?data.data:[]){
            if(!/^BV\w+$/.test(v.bvid)||v.bvid===id)continue;
            const a=make('button','','width:100%;background:none;border:0;text-align:left;cursor:pointer;display:flex;gap:12px;align-items:center;padding:8px 0;text-decoration:none;color:inherit');
            a.type='button';
            a.dataset.bmWebVideo='/video/'+v.bvid+'/';
            const img=make('img','','width:39%;aspect-ratio:16/9;object-fit:cover;border-radius:9px');
            img.loading='lazy';
            if(v.pic)img.src=v.pic.replace(/^http:/,'https:');
            const info=make('div','','min-width:0');
            info.append(make('div',v.title,'font:600 14px/1.4 sans-serif;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere'),make('div',v.owner?.name,'font:12px sans-serif;opacity:.65;margin-top:6px'));
            a.append(img,info);list.append(a);
          }
          if(!list.childElementCount)error('Chưa có đề xuất cho video này');
        }
      });
    }
    load();
  }
  sync();
  setInterval(sync,700);
})();
