    const siteAdapter=location.hostname==='www.bilibili.com'?bilibiliAdapter:genericAdapter;
    function videoKey(){return siteAdapter.key();}
