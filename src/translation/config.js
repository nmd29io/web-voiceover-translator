    const DEFAULT_API_BASE = "https://index-translate.bilibili.com/v1";
    const DEFAULT_MODEL = "Index-Translate-35B-A3B";
    const provider=id=>$(id)?.value||"index";
    const isIndex=p=>p==="index"||p==="index9";
    const modelFor=p=>p==="index9"?"Index-Translate-9B":DEFAULT_MODEL;
    const translations = new Map(), pending = new Map();