// ==UserScript==
// @name Bili Mobile Lite · Đề xuất trước
// @namespace local.bililite.vi
// @version 2.0.0
// @description Mở video ngay trong trang Bilibili Mobile bằng trình phát web.
// @match https://m.bilibili.com/*
// @grant none
// @noframes
// @run-at document-start
// ==/UserScript==

(() => {
  'use strict';

  function video(raw) {
    if (!raw) return;
    let u;
    try { u = new URL(raw, location.href); } catch { return; }
    const web = /^https?:$/.test(u.protocol) && /^(?:(?:www|m)\.)?bilibili\.com$/.test(u.hostname);
    const id = (web ? u.pathname.match(/^\/video\/(BV\w+|av\d+|\d+)\/?$/i)
                    : raw.match(/^(?:bilibili|bili|intent):\/\/video\/(BV\w+|av\d+|\d+)(?:[/?#]|$)/i))?.[1];
    if (!id) return;
    const p = u.searchParams.get('p');
    return { id: /^\d+$/.test(id) ? 'av' + id : id, p: /^[1-9]\d*$/.test(p) ? p : '1' };
  }

  function cardVideo(el) {
    const card = el.closest('[data-bvid],[data-aid],[data-avid],[data-video-id],.video-card,.m-video-card,.video-item,[class*="video-card"],[class*="recommend-item"],[class*="related-item"]');
    if (!card) return;
    const links = card.querySelectorAll('a[href*="/video/"]');
    if (links.length > 1) return;
    if (links.length) return video(links[0].href);
    const d = card.dataset;
    const props = card.__vue__?.$props || card.__vueParentComponent?.props;
    const item = props?.video || props?.item || props?.info || props?.data;
    return video('/video/' + (d.bvid || d.aid || d.avid || d.videoId || item?.bvid || item?.aid || ''));
  }

  // Only intercept ordinary taps on videos, leaving other page actions alone.
  window.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const el = e.target;
    if (!(el instanceof Element) || el.closest('input,textarea,video,[contenteditable=true]')) return;
    const href = el.closest('a[href]')?.getAttribute('href');
    const v = video(href) || ((!href || /^(?:#|javascript:|bilibili:|bili:|intent:|https?:\/\/(?:app|d|download)\.bilibili\.com\/)/i.test(href)) && cardVideo(el));
    if (!v) {
      if (href && launch(href) && video(location.href)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    location.assign('/video/' + v.id + '/' + (v.p === '1' ? '' : '?p=' + v.p));
  }, true);

  // Block app launches on the watch page, without changing links elsewhere.
  function launch(raw) {
    return /^(?:(?:bilibili|bili|intent|market):|https?:\/\/(?:(?:app|dl|download|d)\.bilibili\.com\/|(?:m|www)\.bilibili\.com\/(?:app|openapp|download)(?:[/?#]|$)))/i.test(raw);
  }
  window.navigation?.addEventListener('navigate', e => {
    if (e.cancelable && video(location.href) && launch(e.destination.url)) e.preventDefault();
  });

  const open = window.open;
  window.open = function(url, ...args) {
    if (video(location.href) && launch(String(url))) return null;
    return open.call(this, url, ...args);
  };

  let frame, replaced, key;
  function reset() {
    frame?.remove();
    replaced?.removeAttribute('data-bili-web-replaced');
    frame = replaced = key = null;
  }

  function findSlot(app) {
    const slot = app.querySelector('.m-video-player,.video-share .player-container,.video-share bilibili-player,.player-container');
    if (slot && !slot.querySelector('.related,.recommend,a[href*="/video/"]')) return slot;
    // Some mobile pages render a preview card with an immediate-play prompt.
    for (const b of app.querySelectorAll('button,a,span,[class*="play"]')) {
      if (b.textContent.trim() !== '立即播放' || b.closest('.related,.recommend')) continue;
      let row = b;
      for (let i = 0; i < 5 && row && row !== app; i++, row = row.parentElement) {
        if ((frame && row.contains(frame)) || row.querySelector('.related,.recommend') ||
            row.querySelectorAll('img').length > 1 || row.textContent.length > 220) break;
        if (row.querySelector('img,picture,[class*="cover"]')) return row;
      }
      return b;
    }
  }

  function mount() {
    const v = video(location.href);
    const app = document.querySelector('#app');
    if (!v || !app) { if (frame) reset(); return; }
    const next = v.id + ':' + v.p;
    if (key !== next || !frame?.isConnected || (replaced && !replaced.isConnected)) reset();
    for (const modal of document.querySelectorAll('[role="dialog"],dialog,[class*="popup"],[class*="dialog"],[class*="modal"]')) {
      if (modal.hasAttribute('data-bili-web-replaced') || (frame && modal.contains(frame)) ||
          modal.querySelector('video,iframe,.recommend,.related') || modal.textContent.length > 500) continue;
      if (!/观看高清流畅视频|打开哔哩哔哩看高清完整版/.test(modal.textContent.replace(/\s/g,''))) continue;
      modal.setAttribute('data-bili-web-replaced', '');
      if (modal.open && modal.close) modal.close();
      else modal.querySelector('button.close,.close-btn,[aria-label="关闭"]')?.click();
    }
    if (replaced) return;
    const slot = findSlot(app);
    if (frame && !slot) return;
    if (!frame) {
      key = next;
      const params = new URLSearchParams({ p: v.p, autoplay: '1' });
      if (/^av/i.test(v.id)) params.set('aid', v.id.slice(2));
      else params.set('bvid', v.id);
      frame = document.createElement('iframe');
      frame.title = 'Bilibili';
      frame.allow = 'autoplay; fullscreen; picture-in-picture';
      frame.allowFullscreen = true;
      frame.style.cssText = 'display:block;width:100%;height:56.25vw;aspect-ratio:16/9;border:0;background:black';
      frame.src = 'https://player.bilibili.com/player.html?' + params;
    }
    if (slot) {
      replaced = slot;
      slot.querySelectorAll('video').forEach(v => v.pause());
      slot.setAttribute('data-bili-web-replaced', '');
      if (!frame.isConnected) slot.before(frame);
    } else {
      const root = app.querySelector('.video-share,.m-video-normal,.m-video,main') || app;
      const header = root.querySelector(':scope > header,:scope > .m-head');
      if (header) header.after(frame); else root.prepend(frame);
    }
  }

  function start() {
    const css = document.createElement('style');
    css.textContent = '[data-bili-web-replaced]{display:none!important}';
    document.head.append(css);
    document.addEventListener('play', e => {
      if (replaced?.contains(e.target)) e.target.pause();
    }, true);
    mount();
    new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', mount);
    window.navigation?.addEventListener('currententrychange', () => requestAnimationFrame(mount));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
