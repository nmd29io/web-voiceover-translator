
(function () {
    'use strict';
    const VERSION = '0.1.65';

    // With @grant, the script runs in an isolated sandbox.
    // Use unsafeWindow to access page data and hook fetch/XHR.
    const pageWindow = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;

