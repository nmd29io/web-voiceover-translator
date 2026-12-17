// ==UserScript==
// @name Bili Mobile Lite · Đề xuất trước
// @namespace local.bililite.vi
// @version 1.4.0
// @match https://m.bilibili.com/*
// @grant none
// @inject-into page
// @description Giữ đề xuất gốc, chặn lời mời mở ứng dụng và mã sao chép 2233.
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
  function videoPath(raw){
    if(!raw)return '';
    let u; try{u=new URL(raw,location.href)}catch{return ""}
    if(!/^https?:$/.test(u.protocol)||! /^(?:www\.|m\.)?bilibili\.com$/.test(u.hostname))return '';
    const id=u.pathname.match(/^\/video\/(BV\w+|av\d+)(?:\/|$)/i)?.[1];
    if(!id)return '';
    const p=u.searchParams.get('p');
    return '/video/'+id+'/'+(/^\d+$/.test(p)?'?p='+p:'');
  }
  function webVideo(raw){
    const m=raw.match(/^(?:bilibili|bili|intent):\/\/video\/(BV\w+|av\d+|\d+)(?:[/?#]|$)/i);
    if(!m)return '';
    const p=new URL(raw).searchParams.get('p');
    return '/video/'+(/^\d+$/.test(m[1])?'av':'')+m[1]+'/'+(/^\d+$/.test(p)?'?p='+p:'');
  }
  function embedUrl(path){
    const u=new URL(path,location.href), id=u.pathname.split('/')[2];
    const q=new URLSearchParams({p:u.searchParams.get('p')||'1',autoplay:'0',danmaku:'0'});
    if(/^av/i.test(id))q.set('aid',id.slice(2));else q.set('bvid',id);
    return 'https://player.bilibili.com/player.html?'+q;
  }

  const token=s=>typeof s==='string' && /(?:^|[^\d])2233[\s\u200b-\u200f:：-]*[A-Za-z0-9+/_-]{32,}/.test(s);
  function wrap(obj,key,fn){
    try{
      const orig=obj?.[key];
      if(typeof orig==='function')Object.defineProperty(obj,key,{configurable:true,writable:true,value:fn(orig)});
    }catch{}
  }
  function selected(){
    const e=document.activeElement;
    if(e && /^(INPUT|TEXTAREA)$/.test(e.tagName) && e.selectionStart!=null)
      return e.value.slice(e.selectionStart,e.selectionEnd);
    return window.getSelection()?.toString()||'';
  }
  const clip=window.Clipboard?.prototype||navigator.clipboard;
  wrap(clip,'writeText',orig=>function(s,...args){
    if(token(s))return Promise.resolve();
    return orig.call(this,s,...args);
  });
  wrap(clip,'write',orig=>async function(items,...args){
    const list=Array.from(items);
    for(const item of list)for(const type of item.types){
      if(/^text\/(plain|html)/i.test(type)&&token(await (await item.getType(type)).text()))return;
    }
    return orig.call(this,list,...args);
  });
  wrap(document,'execCommand',orig=>function(cmd,...args){
    if(/^copy$/i.test(cmd)&&token(selected()))return false;
    return orig.call(this,cmd,...args);
  });
  window.addEventListener('copy',e=>{
    if(token(selected())){e.preventDefault();e.stopImmediatePropagation();return;}
    wrap(e.clipboardData,'setData',orig=>function(type,data){
      if(token(data)){e.preventDefault();return;}
      return orig.call(this,type,data);
    });
  },true);
  wrap(window,'open',orig=>function(url,...args){
    if(url&&appTarget(String(url)))return null;
    return orig.call(this,url,...args);
  });
  window.navigation?.addEventListener('navigate',e=>{
    if(e.cancelable&&appTarget(e.destination.url))e.preventDefault();
  });

  const playerSelector='.m-video-player,.video-share .player-container,.video-share bilibili-player,#app .player-container';
  const promptText=/打开(?:哔哩哔哩|bilibili|app)(?:看|观看|解锁|查看)(?:高清|完整|更多|超清)|(?:打开|使用|前往)(?:哔哩哔哩|bilibili)?app(?:观看|继续观看|看完整版)|在app内观看/i;
  const callToAction=/^(?:立即打开|打开app|下载app|立即下载|用app打开|去app观看|打开哔哩哔哩看高清完整版)$/i;
  const compact=s=>s.replace(/\s+/g,'');
  let frame,original,route='',button;
  function reset(){
    frame?.remove();button?.remove();
    original?.removeAttribute('data-bw-hidden');
    frame=button=original=null;
  }
  function show(){
    const path=videoPath(location.href);
    if(!path||frame?.isConnected)return;
    if(path!==route){reset();route=path;}
    const player=document.querySelector(playerSelector);
    if(!player&&!document.body)return;
    player?.querySelectorAll('video').forEach(v=>v.pause());
    const f=document.createElement('iframe');
    f.src=embedUrl(path);f.title='Bilibili Web';
    f.allow='fullscreen; autoplay; picture-in-picture';f.allowFullscreen=true;
    f.style.cssText='display:block;width:100%;aspect-ratio:16/9;height:auto;border:0;background:#000;position:relative;z-index:10';
    if(player){
      player.before(f);player.setAttribute('data-bw-hidden','');original=player;
    }else document.body.prepend(f);
    frame=f;button?.remove();button=null;
  }
  function guard(e){
    const nodes=e.composedPath();
    const link=nodes.find(n=>n.tagName==='A'&&n.href);
    const raw=link?.href||'';
    const path=videoPath(raw)||webVideo(raw);
    const target=nodes.find(n=>n.nodeType===1);
    const play=!nodes.includes(button)&&target?.closest(playerSelector)&&!target.closest('video,iframe,.bm-player-shell,.bm-video-comments')&&videoPath(location.href)&&!document.querySelector('.bm-video-comments');
    const app=appTarget(raw)||nodes.some(n=>n.nodeType===1&&n.childElementCount<4&&n.textContent.length<45&&callToAction.test(compact(n.textContent)));
    if(!play&&!path&&!app)return;
    if(path&&(e.ctrlKey||e.metaKey||e.shiftKey||e.button===1))return;
    e.stopImmediatePropagation();
    if(e.type!=='click'&&e.type!=='auxclick')return;
    e.preventDefault();
    if(path&&path!==videoPath(location.href))location.assign(raw.startsWith('https://m.bilibili.com/video/')?raw:path);
    else if(play||app)show();
  }
  for(const t of ['click','auxclick','touchstart','touchend','pointerdown','pointerup'])
    window.addEventListener(t,guard,true);
  const hide=n=>n.setAttribute('data-bw-hidden','');
  function dismiss(title){
    let modal=title;
    while(modal&&modal!==document.body&&modal.id!=='app'){
      if(modal.querySelector('video,iframe,.m-video-player,.video-info'))return;
      if(/立即打开|打开APP|立即下载/i.test(modal.textContent)&&
         (modal!==title||modal.childElementCount>0))break;
      modal=modal.parentElement;
    }
    if(!modal||modal===document.body||modal.id==='app')return;
    const x=modal.querySelector('[aria-label="关闭"],.close,.close-btn,[class*="close-icon"],[class*="icon-close"],[class*="closeBtn"]');
    if(x&&!x.closest('a')&&!x.textContent.includes('打开'))x.click();
    if(modal.isConnected){
      const parent=modal.parentElement;
      if(parent&&parent!==document.body&&parent.id!=='app'&&
         /mask|overlay|popup|dialog|modal/i.test(parent.className)&&!parent.querySelector('video,iframe,#app,.m-video-player'))modal=parent;
      for(const sib of modal.parentElement?.children||[]){
        if(sib!==modal&&/mask|overlay|backdrop/i.test(sib.className)&&!sib.textContent.trim()&&
          !sib.querySelector('video,iframe,img')&&getComputedStyle(sib).position==='fixed')hide(sib);
      }
      hide(modal);
    }
    for(const n of [document.body,document.documentElement])
      if(n.style.overflow==='hidden')n.style.removeProperty('overflow');
    if(!document.querySelector('.bm-video-comments')&&!Array.from(document.querySelectorAll('video')).some(v=>!v.paused))show();
  }
  function scan(root){
    if(!document.body||!videoPath(location.href)||!root?.isConnected)return;
    if(root.nodeType===3)root=root.parentElement;
    if(root?.nodeType===1 && /立即打开/.test(root.textContent) && root.textContent.length<160){
      const dialog=root.closest('[class*="dialog"],[class*="popup"],[role="dialog"],[class*="modal"]');
      if(dialog && !dialog.closest('[data-bw-hidden]') && promptText.test(compact(dialog.textContent))){dismiss(dialog);return;}
    }
    if(!root||root.nodeType!==1||root.closest('script,style,[data-bw-hidden],.bm-video-comments'))return;
    if(!/打开|下载|观看|前往|使用/.test(root.textContent))return;
    const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    for(let n;(n=walk.nextNode());){
      if(n.length>100||!n.parentElement||n.parentElement.closest('script,style,[data-bw-hidden],.bm-video-comments'))continue;
      const t=compact(n.data);
      if(promptText.test(t)){dismiss(n.parentElement);return;}
      if(/^(下载app|打开app|用app打开)$/i.test(t)&&n.parentElement.closest('header,.m-head,.open-app,.download-app')&&n.parentElement.textContent.length<36)hide(n.parentElement);
    }
  }
  function tick(){
    if(!document.body)return;
    const path=videoPath(location.href);
    if(route!==path){reset();route=path;scan(document.body);}
    if(!path)return;
    if(frame&&!frame.isConnected)reset();
    if(frame||document.querySelector('.bm-video-comments')){button?.remove();button=null;return;}
    if(!button?.isConnected){
      button=document.createElement('button');
      button.textContent='Xem trên web';
      button.style.cssText='position:fixed;right:12px;bottom:24px;z-index:2147483647;background:#c52b60;color:white;border:0;border-radius:24px;padding:12px 16px;font:600 15px sans-serif';
      button.onclick=show;document.body.append(button);
    }
  }
  function start(){
    const css=document.createElement('style');
    css.textContent='[data-bw-hidden]{display:none!important}';
    (document.head||document.documentElement).append(css);
    tick();
    new MutationObserver(records=>{
      for(const r of records){
        if(r.type==='characterData')scan(r.target);
        else for(const n of r.addedNodes)scan(n);
      }
    }).observe(document.body,{childList:true,subtree:true,characterData:true});
    setInterval(tick,900);
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})();
