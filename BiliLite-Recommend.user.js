// ==UserScript==
// @name Bili Mobile Lite · Đề xuất trước
// @namespace local.bililite.vi
// @version 1.7.0
// @match https://m.bilibili.com/*
// @grant none
// @inject-into page
// @description Giữ đề xuất gốc, chặn lời mời mở ứng dụng và mã sao chép 2233.
// @run-at document-start

// ==/UserScript==
(() => {
  const nested=window.top!==window.self;
  if(nested && window.name!=='bw-home')return;
  function freshHome(raw='/'){
    const u=new URL(raw,location.href);
    u.searchParams.set('_bw_refresh',Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7));
    return u.href;
  }
  function onFeed(){
    const u=new URL(location.href);
    return u.pathname==='/'&&/^(?:#\/?(?:recommend\/?)?)?$/.test(u.hash);
  }
  const navType=window.performance?.getEntriesByType?.('navigation')[0]?.type;
  if(navType==='reload'&&onFeed()){
    try{
      const key='bw.reload.target';
      if(sessionStorage.getItem(key)!==location.href){
        const next=freshHome(location.href);
        sessionStorage.setItem(key,next);
        location.replace(next);
        return;
      }
    }catch{}
  }
  if(onFeed())try{sessionStorage.removeItem('bw.reload.target')}catch{}
  function refreshHome(){
    if(home){
      const next=freshHome();
      try{home.contentWindow.location.replace(next)}catch{home.src=next}
      return;
    }
    location.replace(freshHome(onFeed()?location.href:'/'));
  }
  function homeCards(){
    const seen=new Set(),cards=[];
    for(const n of document.querySelectorAll('a[href*="/video/"],[data-bvid],[data-aid],.video-card,.m-video-card,.video-item,[class*="video-card"],[class*="video-item"]')){
      if(n.parentElement.closest('a[href*="/video/"],.video-card,.m-video-card,.video-item'))continue;
      const path=videoPath(n.href)||cardPath(n);
      const img=n.querySelector('img');
      if(!path&&!img)continue;
      const id=path||n.textContent.trim().slice(-48)||img?.currentSrc?.split('@')[0];
      if(!id||seen.has(id)||n.getBoundingClientRect().width<65)continue;
      if(cards.some(c=>c.n.contains(n)||n.contains(c.n)))continue;
      seen.add(id);cards.push({id,n});
      if(cards.length===60)break;
    }
    return cards;
  }
  function checkFeed(){
    if(!onFeed()||navType==='back_forward')return;
    let old=null,attempt=0,interacted=false;
    const key='bw.feed.first';
    try{old=JSON.parse(sessionStorage.getItem(key))}catch{}
    const stop=()=>{interacted=true};
    for(const type of ['pointerdown','wheel','keydown'])window.addEventListener(type,stop,{once:true,passive:true});
    function check(){
      if(!onFeed()||interacted)return;
      const cards=homeCards();
      if(cards.length<6){if(++attempt<16)setTimeout(check,350);return;}
      const ids=cards.slice(0,6).map(x=>x.id).join('|');
      let hash=0;
      for(const ch of ids)hash=(Math.imul(31,hash)+ch.charCodeAt(0))|0;
      let offset=0;
      if(old?.hash===hash&&new URL(location.href).searchParams.has('_bw_refresh')){
        offset=(Number(old.offset)||0)+6;
        if(offset>=cards.length-1){
          if(attempt++<4){setTimeout(check,350);return;}
          offset=cards.length>8?0:(old.offset?0:Math.floor(cards.length/4)*2);
        }
      }
      try{sessionStorage.setItem(key,JSON.stringify({hash,offset}))}catch{}
      if(offset){
        const n=cards[offset].n;
        const y=n.getBoundingClientRect().top+window.scrollY;
        if(y>120){
          window.scrollTo(0,y-118);
          const msg=document.createElement('div');
          msg.textContent='Đề xuất trùng · Xem tiếp danh sách gốc';
          msg.style.cssText='position:fixed;top:8px;left:8px;z-index:2147483640;padding:7px 9px;border-radius:14px;background:#222e;color:white;font:12px sans-serif;pointer-events:none';
          document.body.append(msg);setTimeout(()=>msg.remove(),2700);
        }
      }
    }
    setTimeout(check,650);
  }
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
  let frame,original,route='';
  function reset(){
    restore();
    frame?.remove();
    original?.removeAttribute('data-bw-player');
    frame=original=null;
  }
  function show(){
    const path=videoPath(location.href);
    if(!path||frame?.isConnected)return;
    if(path!==route){reset();route=path;}
    const player=document.querySelector(playerSelector);
    if(!player||player.querySelector('.bm-video-comments,.bm-player-shell,.related,.recommend,a[href*="/video/"]'))return;
    player?.querySelectorAll('video').forEach(v=>v.pause());
    const f=document.createElement('iframe');
    f.src=embedUrl(path);f.title='Bilibili Web';
    f.allow='fullscreen; autoplay; picture-in-picture';f.allowFullscreen=true;
    f.setAttribute('data-bw-frame','');
    player.setAttribute('data-bw-player','');
    player.append(f);
    original=player;frame=f;
  }
  let mini,home,tools,watchHome;
  function restore(scroll=false){
    clearInterval(watchHome);
    home?.remove();home=null;
    if(mini){
      if(mini.hasAttribute('data-bw-top')){
        try{mini.hidePopover()}catch{}
        mini.removeAttribute('popover');mini.removeAttribute('data-bw-top');
      }
      mini.removeAttribute('data-bw-mini');
      if(scroll&&mini.isConnected)mini.scrollIntoView({block:'center'});
      mini=null;
    }
    tools?.remove();tools=null;
  }
  function media(){
    return frame?.isConnected?frame:Array.from(document.querySelectorAll('video')).find(v=>v.offsetWidth>100&&!v.closest('.related,.recommend'));
  }
  function minimize(){
    if(mini)return;
    const m=media();
    if(!m||document.fullscreenElement)return;
    tools?.remove();tools=null;
    mini=m;
    m.setAttribute('data-bw-mini','');
    if(m.showPopover&&!m.hasAttribute('popover')){
      m.setAttribute('popover','manual');
      try{m.showPopover();m.setAttribute('data-bw-top','');}
      catch{m.removeAttribute('popover');}
    }
    controls();
  }
  function goHome(){
    if(nested||onFeed()||home){refreshHome();return;}
    if(!videoPath(location.href)||!media()){location.assign(freshHome());return;}
    minimize();
    if(home||!mini)return;
    if(!mini.hasAttribute('data-bw-top')){restore();location.assign(freshHome());return;}
    const h=home=document.createElement('iframe');
    h.name='bw-home';h.title='Trang chủ Bilibili';h.src=freshHome();
    h.style.cssText='position:fixed;inset:0;width:100%;height:100%;background:white;border:0;z-index:2147483600';
    document.body.append(h);
    let started=Date.now();
    h.addEventListener?.("load",()=>{started=Date.now()});
    watchHome=setInterval(()=>{
      if(home!==h)return;
      try{
        const url=h.contentWindow.location.href;
        if(videoPath(url)){location.assign(videoPath(url));return;}
        if(Date.now()-started>7000 && (!h.contentDocument?.body?.children.length||url==='about:blank'))throw Error();
      }catch{restore();location.assign(freshHome());}
    },500);
    controls();
  }
  function controls(){
    if(nested)return;
    const m=mini||media();
    if(!videoPath(location.href)||!m||document.fullscreenElement){tools?.remove();tools=null;return;}
    const rect=m.getBoundingClientRect();
    if(!tools){
      tools=document.createElement('div');
      tools.dataset.bwTools='';
      document.body.append(tools);
      if(tools.showPopover){
        tools.setAttribute('popover','manual');
        try{tools.showPopover()}catch{tools.removeAttribute('popover')}
      }
    }
    const state=mini?(home?'home':'mini'):'full';
    if(tools.dataset.state!==state){
      tools.dataset.state=state;
      tools.replaceChildren();
      function add(label,action){
        const b=document.createElement('button');
        b.type='button';b.textContent=label;
        b.onclick=action;tools.append(b);
      }
      if(!home)add('Trang chủ',goHome);
      else add('↻ Làm mới',refreshHome);
      if(mini){
        add('Mở rộng',()=>restore(true));
        add('×',()=>{const leave=!!home;if(mini.tagName==='VIDEO')mini.pause();else reset();restore();if(leave)location.assign(freshHome());});
      }else add('Thu nhỏ',minimize);
    }
    tools.style.visibility=mini||rect.top>=0&&rect.top<innerHeight?'visible':'hidden';
    tools.style.top=mini?'auto':Math.max(0,rect.top+4)+'px';
    tools.style.right=mini?'8px':Math.max(4,innerWidth-rect.right+4)+'px';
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
  function guard(e){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.button>0)return;
    const target=e.target?.closest?.('*');
    if(!target||target.closest('[data-bw-tools],input,textarea,[contenteditable=true]'))return;
    const link=target.closest('a[href]');
    const raw=link?.href||'';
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
    const update=()=>{if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;controls();});}};
    window.addEventListener('scroll',update,{passive:true,capture:true});
    window.addEventListener('resize',update);
    document.addEventListener('fullscreenchange',update);
  }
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
    controls();
    if(!path)return;
    if(frame&&(!frame.isConnected||original.querySelector(".bm-video-comments,.bm-player-shell")))reset();
    if(frame&&document.querySelector('.bm-video-comments'))reset();
  }
  function start(){
    const css=document.createElement('style');
    css.textContent=`
      [data-bw-tools]{
        position:fixed;inset:auto;z-index:2147483647;background:#17171bd9;color:white;margin:0;
        padding:0;border:0;border-radius:16px;overflow:hidden;width:max-content;height:auto;
      }
      [data-bw-tools] button{background:transparent;border:0;color:white;font:600 12px sans-serif;padding:8px 10px;min-height:34px;touch-action:manipulation}
      [data-bw-tools]::backdrop,[data-bw-mini]::backdrop{background:transparent;pointer-events:none}
      [data-bw-tools][data-state="mini"],[data-bw-tools][data-state="home"]{bottom:calc(min(52vw,300px)*.5625 + 14px + env(safe-area-inset-bottom,0px))}
      body [data-bw-player]>iframe[data-bw-frame][data-bw-mini],body video[data-bw-mini]{
        position:fixed!important;inset:auto 8px calc(10px + env(safe-area-inset-bottom,0px)) auto!important;
        z-index:2147483645!important;width:min(52vw,300px)!important;height:min(29.25vw,168.75px)!important;
        max-width:none!important;max-height:none!important;transform:none!important;object-fit:contain!important;
        border:0!important;margin:0!important;padding:0!important;background:#000!important;border-radius:10px;box-shadow:0 3px 14px #0006
      }
      [data-bw-folded],[data-bw-hidden],.m-head .download-app,.m-head .open-app,
      .m-head .btn-app,.m-head .app-btn,.m-head .download-btn,
      .open-app-btn,.download-app-btn,.open-app-banner,.download-app-banner,
      .app-badge,.app-tag,.tag-app,.app-mark,.app-icon:not(a),
      [aria-label="下载App" i],[aria-label="打开App" i],
      [data-bw-player]>:not([data-bw-frame]){display:none!important}
      [data-bw-player]{
        position:relative!important;inset:auto!important;display:block!important;
        width:100%!important;height:auto!important;aspect-ratio:16/9!important;
        padding:0!important;margin:0!important;overflow:hidden!important;
        z-index:auto!important;isolation:isolate;background:black;
      }
      [data-bw-player]>iframe[data-bw-frame]{
        position:absolute!important;inset:0!important;width:100%!important;
        height:100%!important;display:block!important;border:0!important;
      }`;
    (document.head||document.documentElement).append(css);
    if(!videoPath(location.href))scan(document.body);
    checkFeed();
    if(!nested&&onFeed()){
      const b=document.createElement('button');
      b.type='button';b.textContent='↻ Làm mới';
      b.style.cssText='position:fixed;top:7px;right:10px;z-index:2147483500;border:0;border-radius:18px;background:#ffedf4;color:#af1e55;font:600 13px sans-serif;padding:8px 12px';
      b.onclick=refreshHome;document.body.append(b);
      const update=()=>{b.hidden=!onFeed()||window.scrollY>50};
      window.addEventListener('scroll',update,{passive:true});window.addEventListener('hashchange',update);update();
    }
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
