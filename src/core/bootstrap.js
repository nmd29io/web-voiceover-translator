
(function () {
    'use strict';
    const VERSION = '0.4.8.7.11';

    // 页面真实 window：@grant 模式下脚本运行在隔离沙箱，
    // 必须通过 unsafeWindow 才能读写页面数据、hook 页面的 fetch/XHR
    const pageWindow = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
