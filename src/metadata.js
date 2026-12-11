// ==UserScript==
// @name         Web Voice-over Translator (Preview)
// @namespace    https://github.com/nmd29io/web-voiceover-translator
// @version      0.1.16
// @author       nmd29io
// @description  Subtitle translation and synchronized voice-over for web videos.
// @homepageURL  https://github.com/nmd29io/web-voiceover-translator-release
// @credit       Tan-TanZi - original Bilibili subtitle downloader (MIT)
// @match        https://*/*
// @match        https://m.bilibili.com/*
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/bangumi/play/*
// @match        http://localhost/*
// @match        http://127.0.0.1/*
// @icon         https://www.bilibili.com/favicon.ico
// @require      https://unpkg.com/@andresaya/edge-tts@latest/dist/browser/edge-tts.umd.min.js
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @connect      sangtacviet.com
// @connect      api.bilibili.com
// @connect      index-translate.bilibili.com
// @connect      *.hdslb.com
// @connect      *
// @run-at       document-start
// @noframes
// @license      MIT
// ==/UserScript==

// Subtitle extraction adapted from Tan-TanZi (MIT):
// https://github.com/Tan-TanZi/bili-subtitle-downloader
// Web Voice-over Translator integration and maintenance: nmd29io.