    // ==================== 常量 ====================
    /** 播放器信息接口（含字幕列表） */
    const PLAYER_API_RE = /\/x\/player\/(?:wbi\/)?v2\b/;
    const SUB_HOST = 'https://aisubtitle.hdslb.com';

    // 运行期状态
    const store = {
        key: '',        // 当前视频标识（bvid|p），用于判断抓到的数据是否属于当前视频
        cid: null,
        aid: null,
        bvid: null,
        list: [],       // 从播放器接口抓到的字幕列表
    };

    // ==================== 通用工具 ====================

    /** 当前视频标识：视频页用 bvid + 分P，番剧页用路径 */
    function bilibiliKey() {
        const bvid = currentBvid();
        if (bvid) {
            const p = new URLSearchParams(location.search).get('p') || '1';
            return bvid + '|' + p;
        }
        return location.pathname;
    }

    /** 把字幕地址统一成完整 https 地址 */
    function normalizeUrl(u) {
        if (!u) return '';
        if (u.startsWith('//')) return 'https:' + u;
        if (/^https?:/i.test(u)) return u;
        if (u.startsWith('/')) return SUB_HOST + u;
        return SUB_HOST + '/' + u;
    }

    function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    // ==================== 1. 网络抓取（页面世界 hook）====================

    /** 从播放器接口响应里取出字幕列表 */
    function extractFromPlayerJson(json) {
        try {
            const sub = json && json.data && json.data.subtitle;
            if (!sub || !Array.isArray(sub.subtitles)) return null;
            return sub.subtitles.filter(s => s && s.subtitle_url);
        } catch (e) {
            return null;
        }
    }

    /**
     * 字幕唯一键。
     * 不能只用 subtitle_url：AI 字幕每次返回的地址可能不同，
     * 那样反复抓取/反复分析就会把同一条字幕重复累加。
     */
    function subKey(s) {
        if (!s) return '';
        const kind = isAiSub(s) ? 'ai' : 'sub';
        const lan = String(s.lan || s.lan_doc || '').trim().toLowerCase();
        if (lan) return kind + '|' + lan;
        return kind + '|' + normalizeUrl(s.subtitle_url);
    }

    /** 合并去重（同一类型 + 同一语言只保留一条）*/
    function mergeSubs(a, b) {
        const map = new Map();
        (a || []).concat(b || []).forEach(s => {
            if (!s || !s.subtitle_url) return;
            const k = subKey(s);
            if (!map.has(k)) map.set(k, s);
        });
        return Array.from(map.values());
    }

    /** 当前页面 URL 里的 bvid（番剧页可能没有） */
    function currentBvid() {
        const m = location.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/);
        return m ? m[1] : '';
    }

    /** 抓到播放器接口数据 */
    function matchesIdentity(json, info) {
        const d=json?.data;
        return json?.code===0 && !!info.bvid && !!info.cid &&
            d?.bvid===info.bvid && String(d.cid)===String(info.cid) &&
            (!info.aid || !d.aid || String(d.aid)===String(info.aid));
    }
    function rememberPlayerJson(json) {
        const d=json?.data, key=bilibiliKey(), bvid=currentBvid();
        if(!bvid || d?.bvid!==bvid || !d.cid || json.code!==0) return;
        const subs=extractFromPlayerJson(json);
        if(!subs?.length)return;
        // Keep provenance from response, never infer it from the current page.
        if(store.key!==key || String(store.cid)!==String(d.cid))store.list=[];
        Object.assign(store,{key,cid:d.cid,bvid:d.bvid,aid:d.aid});
        store.list=mergeSubs(store.list,subs.map(t=>({...t,identity:{bvid:d.bvid,cid:d.cid,aid:d.aid},source:'Network'})));
        updateStatusByCapture();
    }
    /** hook 页面 fetch */
    (function hookFetch() {
        if(location.hostname!=='www.bilibili.com')return;
        const orig = pageWindow.fetch;
        if (typeof orig !== 'function') return;
        pageWindow.fetch = function (input) {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const key = bilibiliKey();
            const promise = orig.apply(this, arguments);
            try {
                if (PLAYER_API_RE.test(url)) {
                    promise.then(res => res.clone().json()
                        .then(json => { if (key === bilibiliKey()) rememberPlayerJson( json); })
                        .catch(() => {})).catch(() => {});
                }
            } catch (e) { /* 忽略 hook 自身异常 */ }
            return promise;
        };
    })();

    /** hook 页面 XMLHttpRequest */
    (function hookXHR() {
        if(location.hostname!=='www.bilibili.com')return;
        const XHR = pageWindow.XMLHttpRequest;
        if (!XHR) return;
        const origOpen = XHR.prototype.open;
        const origSend = XHR.prototype.send;

        XHR.prototype.open = function (method, url) {
            this.__bsubUrl = url;
            return origOpen.apply(this, arguments);
        };
        XHR.prototype.send = function () {
            const url = this.__bsubUrl || '';
            const key = bilibiliKey();
            if (PLAYER_API_RE.test(url)) {
                this.addEventListener('load', () => {
                    try {
                        if (key !== bilibiliKey()) return;
                        const type = this.responseType;
                        if (type && type !== 'text' && type !== 'json') return;
                        if (type === 'json') {
                            rememberPlayerJson( this.response);
                        } else if (this.responseText) {
                            rememberPlayerJson( JSON.parse(this.responseText));
                        }
                    } catch (e) { /* 忽略解析异常 */ }
                }, { once: true });
            }
            return origSend.apply(this, arguments);
        };
    })();

    // ==================== 2. 视频信息 ====================

    /** 读取当前视频的 bvid / aid / cid / 标题 / 分P */
    function getVideoInfo() {
        const info = { bvid: '', aid: null, cid: null, title: '', p: 1, totalP: 1 };

        info.bvid = currentBvid();

        const pStr = new URLSearchParams(location.search).get('p');
        if (pStr) info.p = parseInt(pStr, 10) || 1;

        const st = pageWindow.__INITIAL_STATE__;
        if (st) {
            // 普通投稿
            const vd = st.videoData?.bvid === info.bvid ? st.videoData : null;
            if (vd) {
                if (vd.aid) info.aid = vd.aid;
                if (vd.bvid) info.bvid = vd.bvid;
                info.title = vd.title || info.title;
                if (Array.isArray(vd.pages) && vd.pages.length) {
                    info.totalP = vd.pages.length;
                    const page = vd.pages[info.p - 1] || vd.pages[0];
                    info.cid = page && page.cid;
                } else if (vd.cid) {
                    info.cid = vd.cid;
                }
            }
            // 番剧 / 影视
            const ep = location.pathname.startsWith('/bangumi/') ? st.epInfo : null;
            if (ep) {
                if (ep.aid) info.aid = ep.aid;
                if (ep.cid) info.cid = ep.cid;
                if (ep.bvid) info.bvid = ep.bvid;
                const media = st.mediaInfo && st.mediaInfo.title;
                info.title = [media, ep.title].filter(Boolean).join(' ') || info.title;
            }
        }

        // 兜底：本次会话内抓到的（仅当属于当前视频时可信）
        if (store.key === bilibiliKey()) {
            if (info.cid == null) info.cid = store.cid;
            if (info.aid == null) info.aid = store.aid;
            if (!info.bvid) info.bvid = store.bvid;
        }

        if (!info.title) {
            info.title = document.title.replace(/[_-]哔哩哔哩.*$/, '').trim();
        }
        return info;
    }

    /** 主动请求播放器接口拿字幕列表 */
    function verifiedApiSubs(json, info) {
        if (!matchesIdentity(json, info)) return [];
        const {bvid,cid,aid} = json.data;
        return (extractFromPlayerJson(json) || []).map(t=>({...t,identity:{bvid,cid,aid},source:'API'}));
    }

    async function queryPlayerApi(info) {
        if (!info.cid) return [];
        const params = new URLSearchParams();
        if (info.aid) params.set('aid', info.aid);
        if (info.bvid) params.set('bvid', info.bvid);
        params.set('cid', info.cid);

        const urls = [
            `https://api.bilibili.com/x/player/wbi/v2?${params}`,
            `https://api.bilibili.com/x/player/v2?${params}`,
        ];
        for (const u of urls) {
            try {
                const res = await pageWindow.fetch(u, { credentials: 'include' });
                const json = await res.json();
                const subs = verifiedApiSubs(json, info);
                if (subs.length) return subs;
            } catch (e) { /* 换下一个接口 */ }
            // fetch 失败时用 GM 请求兜底
            try {
                const text = await gmGet(u);
                const json = JSON.parse(text);
                const subs = verifiedApiSubs(json, info);
                if (subs.length) return subs;
            } catch (e) { /* 继续 */ }
        }
        return [];
    }

    /** GM_xmlhttpRequest 兜底请求（绕过 CORS）*/
    function gmGet(url) {
        return new Promise((resolve, reject) => {
            if (typeof GM_xmlhttpRequest !== 'function') return reject(new Error('无 GM_xmlhttpRequest'));
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 20000,
                onload: r => (r.status >= 200 && r.status < 400)
                    ? resolve(r.responseText)
                    : reject(new Error('HTTP ' + r.status)),
                onerror: () => reject(new Error('网络错误')),
                ontimeout: () => reject(new Error('请求超时')),
            });
        });
    }

    // ==================== 3. 字幕内容解析 / 格式转换 ====================

    /** 获取字幕 JSON（优先页面 fetch，失败走 GM）*/
    async function fetchSubtitleJson(rawUrl) {
        const url = normalizeUrl(rawUrl);
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.hdslb.com')) throw new Error('Unsupported subtitle URL');
        try {
            const res = await pageWindow.fetch(url, { credentials: 'omit' });
            if (res.ok) return await res.json();
        } catch (e) { /* 走兜底 */ }
        const text = await gmGet(url);
        return JSON.parse(text);
    }

    /** 兼容多种结构的 body 提取 */
    function pickBody(json) {
        if (!json) return null;
        if (Array.isArray(json.body)) return json.body;
        if (json.data && Array.isArray(json.data.body)) return json.data.body;
        return null;
    }

    /** 触发浏览器下载 */
    function download(filename, text, withBOM) {
        const content = (withBOM ? '\ufeff' : '') + text;
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            URL.revokeObjectURL(a.href);
            a.remove();
        }, 1500);
    }

    /** 是否 AI 字幕 */
    function isAiSub(item) {
        return /\/ai_subtitle\//.test(item.subtitle_url || '') || /^ai-/i.test(item.lan || '');
    }


    const bilibiliAdapter = {
        id: 'bilibili',
        key: bilibiliKey,
        selectVideo:()=>document.querySelector('.bpx-player-video-wrap video')||document.querySelector('video'),
        describe:info=>`${info.title} | ${info.bvid} | CID: ${info.cid} | P${info.p}`,
        capture:()=>`Network: ${store.list.length} tracks`,
        resetCapture:key=>{if(store.key!==key)Object.assign(store,{key:'',cid:null,aid:null,bvid:null,list:[]});},
        async getMedia(valid) {
            const bvid=currentBvid();
            if(!bvid) throw Error('Strict mode: hiện chỉ hỗ trợ video BV.');
            const part=Number(new URLSearchParams(location.search).get('p')||1);
            const j=JSON.parse(await gmGet('https://api.bilibili.com/x/web-interface/view?'+new URLSearchParams({bvid})));
            const page=j.data?.pages?.find(p=>Number(p.page)===part);
            if(j.code!==0 || j.data?.bvid!==bvid || !page?.cid)throw Error('Không xác minh được metadata video/Part');
            const info={bvid,aid:j.data.aid,cid:page.cid,duration:Number(page.duration),title:j.data.title,description:j.data.desc||'',tags:[],p:part};
            if (!valid()) throw Error('Stale media');
            try{const tagData=JSON.parse(await gmGet('https://api.bilibili.com/x/tag/archive/tags?'+new URLSearchParams({bvid})));if(tagData.code===0&&Array.isArray(tagData.data))info.tags=tagData.data.map(t=>t.tag_name).filter(Boolean).slice(0,20);}catch{}
            if(!valid())throw Error('Stale media');
            return info;
        },
        async getTracks(info, {key, valid, allowApi}) {
            const same = () => store.key === key && store.bvid===info.bvid && String(store.cid) === String(info.cid);
            let captured = same() ? store.list.slice() : [];
            let apiList = [];
            if (allowApi && !captured.length) apiList = await queryPlayerApi(info);
            if (!valid()) throw Error('Stale media');
            if (same()) captured = mergeSubs(store.list, captured);
            let tracks = mergeSubs(captured, apiList);
            tracks=tracks.filter(t=>t.identity?.bvid===info.bvid && String(t.identity.cid)===String(info.cid));
            return tracks;
        },
        async getCues(track, info) {
            if (!info || track?.identity?.bvid!==info.bvid || String(track.identity.cid)!==String(info.cid)) throw Error('Subtitle identity mismatch');
            const body=pickBody(await fetchSubtitleJson(track.subtitle_url));
            if(!body) throw Error('JSON body khong hop le');
            return body.map((s,id)=>({id,start:Number(s.from),end:Number(s.to),text:String(s.content||'').trim()}));
        }
    };

