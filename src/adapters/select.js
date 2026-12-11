    const siteAdapter=['www.bilibili.com','m.bilibili.com'].includes(location.hostname)?bilibiliAdapter:genericAdapter;
    function videoKey(){return siteAdapter.key();}
