// ==UserScript==
// @name Bili Mobile Lite · Đề xuất trước
// @namespace local.bililite.vi
// @version 1.8.3
// @match https://m.bilibili.com/*
// @match https://player.bilibili.com/*
// @grant none
// @inject-into auto
// @description Giữ đề xuất gốc, chặn lời mời mở ứng dụng và mã sao chép 2233.
// @run-at document-start

// ==/UserScript==
(() => {
  function gestures(getVideo,swipe,inside){
    let start,timer,held,rate,skip=0,badge;
    let maintain;
    function clear(){
      clearInterval(maintain);
      clearTimeout(timer);
      if(held){held.playbackRate=rate;skip=Date.now()+450;held=null;}
      badge?.remove();start=null;
    }
    const listen=(name,fn)=>window.addEventListener(name,fn,{capture:true,passive:false});
    function block(e){
      if(e.cancelable)e.preventDefault();
      e.stopImmediatePropagation();
    }
    listen('pointerdown',e=>{
      clear();
      if(!e.isPrimary||e.button!==0||e.target.closest?.('input,textarea,[role=slider]'))return;
      const v=getVideo();
      if(!v)return;
      const r=v.getBoundingClientRect(),x=e.clientX,y=e.clientY;
      if(!inside&&v.tagName==='IFRAME'&&!strip?.contains(e.target))return;
      if(!inside&&(x<r.left||x>r.right||y<r.top||y>r.bottom-Math.min(40,r.height*.18)))return;
      if(inside&&y>innerHeight-Math.min(40,innerHeight*.18))return;
      start={x,y,v,id:e.pointerId};
      try{e.target.setPointerCapture(e.pointerId)}catch{}
      timer=setTimeout(()=>{
        if(!start)return;
        const media=getVideo();
        if(!media||media.paused||media.ended)return;
        const remote=media.tagName==='IFRAME';
        if(!remote&&typeof media.playbackRate!=='number')return;
        if(!remote){
          rate=media.playbackRate;held=media;
          const boost=()=>{if(held&&held.playbackRate!==2)held.playbackRate=2;};
          boost();maintain=setInterval(boost,120);
        }
        badge=document.createElement('div');
        badge.style.cssText='position:fixed;top:8px;left:50%;transform:translateX(-50%);background:#000b;color:white;font:600 14px sans-serif;padding:4px 12px;border-radius:20px;pointer-events:none;z-index:2147483647';
        badge.textContent=remote?'2× cần Violentmonkey trên player.bilibili.com':'2×';
        if(remote)badge.style.cssText+=';width:max-content;max-width:90vw;text-align:center';
        (document.fullscreenElement||document.body).append(badge);
      },300);
    });
    listen('pointermove',e=>{
      if(!start||start.id!==e.pointerId)return;
      const dx=e.clientX-start.x,dy=e.clientY-start.y;
      if(Math.hypot(dx,dy)>22)clearTimeout(timer);
      if(!held&&Math.abs(dx)>24&&Math.abs(dx)>Math.abs(dy)){clear();return;}
      if(held||Math.abs(dy)>8)block(e);
    });
    listen('pointerup',e=>{
      if(!start||start.id!==e.pointerId)return;
      const {v,x,y}=start,fast=!!held,dy=e.clientY-y;
      clear();
      if(!fast&&(Math.abs(dy)<Math.min(36,v.getBoundingClientRect().height*.22)||Math.abs(dy)<Math.abs(e.clientX-x)))return;
      skip=Date.now()+450;block(e);
      if(!fast)swipe(dy>0?'down':'up',v);
    });
    listen('touchmove',e=>{if(start&&e.touches.length===1&&(held||Math.abs(e.touches[0].clientY-start.y)>6))block(e)});
    listen('touchend',e=>{if(Date.now()<skip)block(e)});
    listen('pointercancel',clear);listen('blur',clear);listen('pagehide',clear);
    document.addEventListener('visibilitychange',clear);
    listen('contextmenu',e=>{if(start||held)block(e)});
    listen('click',e=>{if(Date.now()<skip)block(e)});
  }
  function full(v){
    if(document.fullscreenElement){document.exitFullscreen()?.catch(()=>{});return;}
    const fallback=()=>{
      if(location.hostname==='player.bilibili.com'){
        window.parent.postMessage({bw:'expand'},'https://m.bilibili.com');
      }else v.toggleAttribute('data-bw-wide');
    };
    try{if(!v.requestFullscreen)fallback();else v.requestFullscreen()?.catch(fallback);}catch{fallback();}
  }
  if(location.hostname==='player.bilibili.com'){
    if(window.parent===window)return;
    if(window.name!=='bw-video'&&!new URL(location.href).searchParams.has('bw_gestures')&&!document.referrer.startsWith('https://m.bilibili.com/'))return;
    let small=false;
    window.addEventListener('message',e=>{
      if(e.source===window.parent&&e.origin==='https://m.bilibili.com'&&e.data?.bw==='size')small=e.data.small;
    });
    function prepare(){
      if(!document.documentElement)return;
      document.documentElement.style.setProperty('touch-action','none','important');
      if(!document.querySelector('#bw-action')){
        const style=document.createElement('style');style.id='bw-action';
        style.textContent='html,body,body *{touch-action:none!important;-webkit-user-select:none!important;-webkit-touch-callout:none!important}';
        document.documentElement.append(style);
      }
      document.documentElement.style.webkitTouchCallout='none';
    }
    prepare();document.addEventListener('DOMContentLoaded',prepare);
    let playing;
    document.addEventListener('playing',e=>{
      if(e.target instanceof HTMLMediaElement&&e.target.tagName==='VIDEO')playing=e.target;
    },true);
    function video(){
      if(playing?.isConnected&&!playing.paused)return playing;
      const nodes=[...document.querySelectorAll('video')];
      for(const host of document.querySelectorAll('bwp-video,bilibili-player,bpx-player,video-player,[class*="video-wrap"]')){
        if(host.shadowRoot)nodes.push(...host.shadowRoot.querySelectorAll('video'));
        if(typeof host.playbackRate==='number'&&typeof host.play==='function')nodes.push(host);
      }
      return nodes.find(v=>!v.paused&&!v.ended)||nodes[0];
    }
    gestures(()=>video()||document.documentElement,(dir,v)=>{
      if(document.fullscreenElement){full(v);return;}
      if(dir==='up'&&!small){full(v);return;}
      window.parent.postMessage({bw:'swipe',dir},'https://m.bilibili.com');
    },true);
    let last;
    function sync(){
      const v=video();
      if(v===last)return;
      last=v;
      window.parent.postMessage({bw:v?'ready':'waiting'},'https://m.bilibili.com');
      if(!v)return;
      v.playsInline=true;
      const play=()=>{if(v.paused&&!v.currentTime)v.play().catch(()=>{});};
      if(v.readyState>=2)play();else v.addEventListener('canplay',play,{once:true});
    }
    sync();setInterval(sync,400);
    return;
  }
  const nested=window.top!==window.self;
  if(nested && window.name!=='bw-home')return;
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
  const compact=s=>s.replace(/\s+/g,'');
  let frame,original,route='',bridge=false,strip;
  function edge(){
    if(!frame||bridge||document.fullscreenElement){strip?.remove();strip=null;return;}
    if(!strip){
      strip=document.createElement('div');
      strip.style.cssText='position:fixed;touch-action:none;z-index:2147483646;background:transparent;pointer-events:none';
      // Leave the central play target and the bottom control bar accessible.
      for(const box of ['0 0 66% 0','34% 62% 0 0','34% 0 0 62%']){
        const zone=document.createElement('div');
        zone.style.cssText='position:absolute;pointer-events:auto;touch-action:none';
        [zone.style.top,zone.style.right,zone.style.bottom,zone.style.left]=box.split(' ');
        strip.append(zone);
      }
      document.body.append(strip);
    }
    const r=frame.getBoundingClientRect();
    Object.assign(strip.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:Math.round(r.height*.81)+'px'});
  }
  function reset(){
    restore();
    document.querySelectorAll('[data-bw-empty]').forEach(el=>el.removeAttribute('data-bw-empty'));
    frame?.remove();
    if(original?.hasAttribute?.('data-bw-slot'))original.remove();
    original?.style.removeProperty('--bw-gap');
    original?.removeAttribute('data-bw-player');
    original?.removeAttribute('data-bw-clean');
    frame=original=null;bridge=false;edge();
  }
  function show(explicit=false){
    const path=videoPath(location.href);
    if(!path||frame?.isConnected)return;
    if(path!==route){reset();route=path;}
    let player=document.querySelector(playerSelector);
    if(document.querySelector('.bm-video-comments,.bm-player-shell'))return;
    if(!player||player.querySelector('.related,.recommend,a[href*="/video/"]')||
       (explicit&&player.getClientRects?.().length===0)){
      if(!explicit)return;
      const anchor=document.querySelector('#app .video-share,#app .m-video-normal,#app .m-video,#app main,#app')||document.body;
      player=document.createElement('section');
      player.setAttribute('data-bw-slot','');
      const head=anchor.querySelector(':scope > .m-head,:scope > header');
      if(head)head.after(player);else anchor.prepend(player);
    }
    player?.querySelectorAll('video').forEach(v=>v.pause());
    const f=document.createElement('iframe');
    f.name="bw-video";
    f.src=embedUrl(path).replace('autoplay=0','autoplay=1')+'&bw_gestures=1';f.title='Bilibili Web';
    f.allow='fullscreen; autoplay; picture-in-picture';f.allowFullscreen=true;
    f.setAttribute('data-bw-frame','');
    player.setAttribute('data-bw-player','');
    document.body.append(f);
    original=player;frame=f;
    pin();
  }
  let mini,home,watchHome;
  function restore(scroll=false){
    clearInterval(watchHome);
    home?.remove();home=null;
    if(mini){
      if(mini.hasAttribute('data-bw-top')){
        try{mini.hidePopover()}catch{}
        mini.removeAttribute('popover');mini.removeAttribute('data-bw-top');
      }
      mini.removeAttribute('data-bw-mini');
      if(scroll&&mini.isConnected)(original||mini).scrollIntoView?.({block:'start'});
      mini=null;notifySize();pin();
    }

  }
  function media(){
    return frame?.isConnected?frame:Array.from(document.querySelectorAll('video')).find(v=>v.offsetWidth>100&&!v.closest('.related,.recommend'));
  }
  function minimize(){
    if(mini)return;
    const m=media();
    if(!m||document.fullscreenElement)return;

    mini=m;
    m.setAttribute('data-bw-mini','');notifySize();
    if(m!==frame&&m.showPopover&&!m.hasAttribute('popover')){
      m.setAttribute('popover','manual');
      try{m.showPopover();m.setAttribute('data-bw-top','');}
      catch{m.removeAttribute('popover');}
    }
    pin();
  }
  function goHome(){
    if(nested){window.top.location.href='https://m.bilibili.com/';return;}
    if(!videoPath(location.href)||!media()){location.assign('/');return;}
    minimize();
    if(home||!mini)return;
    if(!mini.hasAttribute("data-bw-top")&&mini!==frame)return;
    const h=home=document.createElement('iframe');
    h.name='bw-home';h.title='Trang chủ Bilibili';h.src='/';
    h.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;background:white;border:0;z-index:2147483600';
    document.body.append(h);
    const started=Date.now();
    watchHome=setInterval(()=>{
      if(home!==h)return;
      try{
        const url=h.contentWindow.location.href;
        if(videoPath(url)){location.assign(videoPath(url));return;}
        if(Date.now()-started>7000 && (!h.contentDocument?.body?.children.length||url==='about:blank'))throw Error();
      }catch{clearInterval(watchHome);h.remove();home=null;}
    },500);
    pin();
  }
  function notifySize(){
    frame?.contentWindow?.postMessage({bw:'size',small:!!mini},'https://player.bilibili.com');
  }
  function pin(){
    if(!frame||mini||!original?.getBoundingClientRect||document.fullscreenElement){edge();return;}
    const r=original.getBoundingClientRect();
    frame.style.setProperty('--bw-y',Math.max(0,Math.min(r.top,innerHeight*.25))+'px');edge();
  }
  function swipe(dir,v){
    if(document.fullscreenElement){full(v);return;}
    if(v.hasAttribute?.('data-bw-wide')){v.removeAttribute('data-bw-wide');return;}
    if(dir==='down'){if(!mini)goHome();}
    else if(mini)restore(true);
    else full(v);
  }
  if(!nested){
    gestures(()=>videoPath(location.href)&&(!frame||!bridge)?media():null,swipe,false);
    window.addEventListener('message',e=>{
      if(!frame||e.source!==frame.contentWindow||e.origin!=='https://player.bilibili.com')return;
      if(e.data?.bw==='expand'&&!mini)frame.toggleAttribute('data-bw-wide');
      if(e.data?.bw==='waiting'){bridge=false;edge();}
      if(e.data?.bw==='ready'){bridge=true;edge();notifySize();}
      if(e.data?.bw==='swipe'&&['up','down'].includes(e.data.dir))swipe(e.data.dir,frame);
    });
  }
  // Collapse the empty wrapper left by the H5 play prompt, never a card.
  function trimGate(row){
    hide(row);
    for(let el=row.parentElement;el&&el.id!=='app'&&el!==document.body;el=el.parentElement){
      if(el.contains(original)||el.querySelector('video,iframe,.related,.recommend,[class*="card"]'))break;
      if(el.innerText.trim()||[...el.querySelectorAll('img,picture,a,button,svg')].some(n=>n.getClientRects().length))break;
      const h=el.getBoundingClientRect().height;
      if(h>innerWidth*.76)break;
      el.setAttribute('data-bw-empty','');
    }
  }
  // Measure content in document order. Only reclaim unused space, keeping
  // the original card list and any title or links that precede it.
  function closeGap(){
    if(!frame||!original||mini||scrollY>1||document.fullscreenElement||frame.hasAttribute('data-bw-wide'))return;
    const app=document.querySelector('#app');
    if(!app||!app.contains(original))return;
    const bottom=frame.getBoundingClientRect().bottom;
    const prev=parseFloat(original.style.getPropertyValue('--bw-gap'))||0;
    const walk=document.createTreeWalker(app,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
    walk.currentNode=original;
    let top=Infinity,limit=600;
    const range=document.createRange();
    for(let n;limit--&&(n=walk.nextNode());){
      const el=n.nodeType===3?n.parentElement:n;
      if(el.closest('[data-bw-player],[data-bw-hidden],style,script,template,header,.m-head'))continue;
      let r;
      if(n.nodeType===3){
        if(!n.data.trim())continue;
        range.selectNodeContents(n);r=range.getBoundingClientRect();
      }else{
        if(!el.matches('img,picture,video,button,a,[class*="cover"],[class*="card"],[class*="related-item"],[class*="recommend-item"]'))continue;
        r=el.getBoundingClientRect();
      }
      if(!r.width||!r.height||r.right<=0||r.left>=innerWidth||r.bottom<0)continue;
      if(getComputedStyle(el).visibility==='hidden')continue;
      top=Math.min(top,r.top);
      if(top<=bottom+10)break;
    }
    if(!Number.isFinite(top))return;
    const gap=top+prev-bottom-8;
    const next=gap>innerWidth*.22?Math.min(gap,innerWidth*.8):0;
    if(Math.abs(next-prev)>1)original.style.setProperty('--bw-gap',next+'px');
  }
  function autoPlayer(){
    if(nested||!videoPath(location.href)||document.querySelector('.bm-video-comments,.bm-player-shell'))return;
    if(!frame&&document.querySelector('#app'))show(true);
    if(!frame||original.hasAttribute('data-bw-clean'))return;
    if(!original.hasAttribute('data-bw-slot'))return;
    for(const b of document.querySelectorAll('#app button,#app a,#app span,#app div[class*="play"]')){
      if(b.textContent.length>20||compact(b.textContent)!=='立即播放'||b.closest('[data-bw-hidden],.related,.recommend'))continue;
      let row=b;
      for(let i=0;i<5&&row&&row.id!=='app';i++,row=row.parentElement){
        if(row.querySelector('iframe,video,[data-bw-player]')||row.querySelectorAll('img').length>1||row.textContent.length>220)break;
        if(row.querySelector('img,picture,[class*="cover"]')){trimGate(row);break;}
      }
      hide(b);original.setAttribute("data-bw-clean","");break;
    }
  }
  function cardPath(target){
    const card=target.closest('[data-bvid],[data-aid],[data-avid],[data-video-id],.video-card,.m-video-card,.video-item,[class*="video-card"],[class*="video-item"],[class*="recommend-item"],[class*="related-item"]');
    if(!card||card.closest('.bm-video-comments')||card.querySelectorAll('a[href*="/video/"]').length>1)return '';
    const a=card.querySelector('a[href*="/video/"]');
    if(a)return videoPath(a.href);
    const d=card.dataset;
    const props=card.__vue__?.$props||card.__vueParentComponent?.props;
    const info=props?.video||props?.item||props?.info||props?.data;
    const id=d.bvid||d.aid||d.avid||d.videoId||info?.bvid||info?.aid||'';
    return /^(BV\w+|av\d+|\d+)$/i.test(id)?'/video/'+(/^\d+$/.test(id)?'av':'')+id+'/':'';
  }
  const hdLabel=/^观看高清流畅视频[！!]?$/;
  function playButton(el){
    if(!videoPath(location.href)||!el||el.closest('video,iframe,.bm-video-comments,[data-bw-tools]'))return false;
    for(let i=0;i<3&&el&&el!==document.body;i++,el=el.parentElement){
      const t=el.textContent||'';
      if(t.length>40)break;
      if(/^(立即播放|观看高清流畅视频)[！!]?$/.test(compact(t)))return true;
    }
    return false;
  }
  function guard(e){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.button>0)return;
    const target=e.target?.closest?.('*');
    if(!target||target.closest('[data-bw-tools],input,textarea,[contenteditable=true]'))return;
    const link=target.closest('a[href]');
    const raw=link?.href||'';
    if(playButton(target)&&!document.querySelector('.bm-video-comments,.bm-player-shell')){
      const other=videoPath(raw)||webVideo(raw);
      e.preventDefault();e.stopImmediatePropagation();
      if(other&&other!==videoPath(location.href))location.assign(other);
      else {if(hdLabel.test(compact(target.textContent||'')))dismissHD(target);show(true);}
      return;
    }
    const logo=target.closest('.m-head .logo,.m-head [class*="logo"],header [class*="logo"],.m-header .logo,.bili-logo,.m-head a[href="/"]');
    const isHome=logo||/^https?:\/\/(?:www|m)\.bilibili\.com\/(?:[?#].*)?$/.test(raw);
    const path=videoPath(raw)||webVideo(raw)||(!raw||appTarget(raw)||/^(javascript:|#)/.test(link?.getAttribute('href')||'')?cardPath(target):'');
    const play=target.closest(playerSelector)&&!target.closest('video,iframe,.bm-player-shell,.bm-video-comments,button')&&videoPath(location.href)&&!document.querySelector('.bm-video-comments');
    const app=raw&&appTarget(raw);
    if(!isHome&&!path&&!play&&!app)return;
    if(!path&&!isHome&&!app&&target.closest('a,button,[role=button]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(isHome){goHome();return;}
    if(path){
      const dest=raw.startsWith('https://m.bilibili.com/video/')?raw:path;
      if(nested)window.top.location.href=new URL(dest,location.origin).href;
      else location.assign(dest);
    }else if(play)show();
  }
  window.addEventListener('click',guard,true);
  if(!nested){
    let pending=false;
    const update=()=>{if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;pin();});}};
    window.addEventListener('scroll',update,{passive:true,capture:true});
    window.addEventListener('resize',update);
    document.addEventListener('fullscreenchange',update);
  }
  const hide=n=>n.setAttribute('data-bw-hidden','');
  function dismissHD(title){
    if(!videoPath(location.href)||title.closest('[data-bw-hidden],.bm-video-comments'))return;
    let modal=null;
    for(let el=title;el&&el!==document.body&&el.id!=='app';el=el.parentElement){
      if(el.querySelector('video,iframe,.m-video-player,.related,.recommend')||
         el.querySelectorAll('a[href*="/video/"]').length>1||el.textContent.length>520)break;
      if(el.matches('dialog,[role="dialog"],[aria-modal=true]')||
         /popup|pop-up|dialog|modal|mask|overlay|open-app|toast/i.test(el.className)||
         getComputedStyle(el).position==='fixed')modal=el;
    }
    if(!modal)return;
    const x=modal.querySelector('[aria-label="关闭"],[class*="close" i]');
    if(x&&!x.closest('a')&&x.textContent.trim().length<5)x.click();
    if(modal.isConnected){
      if(modal.tagName==='DIALOG'&&modal.open)modal.close();
      hide(modal);
      for(const sib of modal.parentElement?.children||[]){
        if(sib!==modal&&/mask|overlay|backdrop/i.test(sib.className)&&!sib.textContent.trim()&&
          !sib.querySelector('video,iframe,img')&&getComputedStyle(sib).position==='fixed')hide(sib);
      }
    }
    for(const n of [document.body,document.documentElement])
      if(n.style.overflow==='hidden')n.style.removeProperty('overflow');
    if(!Array.from(document.querySelectorAll('video')).some(v=>!v.paused))show(true);
  }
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
  const badge=/^(?:app|下载app|打开app|用app打开|去app观看|app内打开|在app内打开|立即打开|立即下载|打开哔哩哔哩|(?:打开|下载|使用|前往|去)(?:哔哩哔哩|bilibili)?app(?:看|观看|查看|享受|解锁|继续|体验|播放|打开|追番|畅看|，|,|高清|流畅).{0,22})$/i;
  const protectedContent='video,iframe,picture,a[href*="/video/"],.bm-video-comments,.m-video-player';
  function hideAppLabel(el){
    if(!el||el.closest('script,style,[data-bw-hidden],.bm-video-comments,textarea,[contenteditable=true]'))return;
    let best;
    for(let i=0;i<5&&el&&el!==document.body&&el.id!=='app';i++,el=el.parentElement){
      if(el.matches(protectedContent)||el.querySelector(protectedContent))break;
      const label=compact(el.textContent||el.getAttribute('aria-label')||el.getAttribute('title')||'');
      if(label.length>42||el.matches('h1,h2,h3,[class*="title"],[class*="author"]'))break;
      if(!badge.test(label))continue;
      if(el.querySelector('img')&&!el.matches('button,[role=button],.open-app,.download-app,[class*="openapp" i],[class*="app-btn" i]'))break;
      best=el;
    }
    if(best)hide(best);
  }
  function scan(root){
    if(!document.body||!root?.isConnected)return;
    if(root.nodeType===3)root=root.parentElement;
    if(root?.nodeType===1&&hdLabel.test(compact(root.textContent||''))){dismissHD(root);return;}
    if(root?.nodeType===1 && /立即打开/.test(root.textContent) && root.textContent.length<160){
      const dialog=root.closest('[class*="dialog"],[class*="popup"],[role="dialog"],[class*="modal"]');
      if(dialog && !dialog.closest('[data-bw-hidden]') && promptText.test(compact(dialog.textContent))){dismiss(dialog);return;}
    }
    if(!root||root.nodeType!==1||root.closest('script,style,[data-bw-hidden],.bm-video-comments'))return;
    if(!/app|打开|下载|观看|前往|使用/i.test(root.textContent))return;
    const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    for(let n;(n=walk.nextNode());){
      if(n.length>100||!n.parentElement||n.parentElement.closest('script,style,[data-bw-hidden],.bm-video-comments'))continue;
      const t=compact(n.data);
      if(hdLabel.test(t)){dismissHD(n.parentElement);continue;}
      if(promptText.test(t))dismiss(n.parentElement);
      if(/app|打开|下载/i.test(t))hideAppLabel(n.parentElement);
    }
  }
  let comments,toggle;
  function foldComments(){
    const c=document.querySelector('.bm-video-comments');
    if(c===comments&&(!c||toggle?.isConnected))return;
    comments?.removeAttribute('data-bw-folded');
    toggle?.remove();comments=c;
    if(!c)return;
    const b=toggle=document.createElement('button');
    b.type='button';
    b.style.cssText='display:block;margin:6px auto;padding:6px 14px;border:0;background:transparent;color:#cc3366;font-size:14px';
    const set=open=>{
      c.toggleAttribute('data-bw-folded',!open);
      b.setAttribute('aria-expanded',String(open));
      b.textContent=open?'Ẩn bình luận':'Xem bình luận';
    };
    b.onclick=()=>set(c.hasAttribute('data-bw-folded'));
    set(false);c.before(b);
  }
  function tick(){
    if(!document.body)return;
    const path=videoPath(location.href);
    if(route!==path){reset();route=path;scan(document.body);}
    foldComments();
    if(mini&&!mini.isConnected)restore();
    pin();
    if(!path)return;
    if(frame&&(!frame.isConnected||!original.isConnected||original.querySelector(".bm-video-comments,.bm-player-shell")))reset();
    if(frame&&document.querySelector('.bm-video-comments'))reset();
    autoPlayer();closeGap();
  }
  function start(){
    const css=document.createElement('style');
    css.textContent=`
      body [data-bw-wide]:not([data-bw-mini]){
        position:fixed!important;top:0!important;left:0!important;width:100vw!important;
        height:100vh!important;height:100dvh!important;z-index:2147483645!important;background:black
      }
      [data-bw-mini]::backdrop{background:transparent;pointer-events:none}
      .bm-player-shell:has(video),.m-video-player:has(video):not([data-bw-player]){
        touch-action:none!important;position:sticky!important;top:0!important;z-index:10000;
      }
      body iframe[data-bw-frame][data-bw-mini],body video[data-bw-mini]{
        position:fixed!important;top:auto!important;left:auto!important;bottom:10px!important;bottom:calc(10px + env(safe-area-inset-bottom,0px))!important;right:8px!important;
        z-index:2147483645!important;width:min(52vw,300px)!important;height:min(29.25vw,168.75px)!important;
        max-width:none!important;max-height:none!important;transform:none!important;object-fit:contain!important;
        border:0!important;margin:0!important;padding:0!important;background:#000!important;border-radius:10px;box-shadow:0 3px 14px #0006
      }
      [data-bw-empty]{height:auto!important;min-height:0!important;padding-block:0!important;margin-block:0!important;aspect-ratio:auto!important}
      [data-bw-folded],[data-bw-hidden],.m-head .download-app,.m-head .open-app,
      .m-head .btn-app,.m-head .app-btn,.m-head .download-btn,
      .open-app-btn,.download-app-btn,.open-app-banner,.download-app-banner,
      .app-badge,.app-tag,.tag-app,.app-mark,.app-icon:not(a),
      [aria-label="下载App" i],[aria-label="打开App" i],
      [data-bw-player]>:not([data-bw-frame]){display:none!important}
      [data-bw-player]{
        position:relative!important;inset:auto!important;height:56.25vw!important;display:block!important;
        width:100%!important;aspect-ratio:16/9!important;
        padding:0!important;margin:0!important;overflow:hidden!important;
        z-index:10000!important;background:black;
        margin-bottom:calc(0px - var(--bw-gap,0px))!important;
      }
      iframe[data-bw-frame]{
        touch-action:none!important;
        position:fixed!important;left:0!important;top:var(--bw-y,0px)!important;width:100%!important;height:56.25vw!important;
        height:min(56.25vw,100dvh)!important;display:block!important;border:0!important;z-index:2147483500;
      }`;
    (document.head||document.documentElement).append(css);
    if(!videoPath(location.href))scan(document.body);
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
