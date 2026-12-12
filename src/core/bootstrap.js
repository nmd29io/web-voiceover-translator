
(function () {
    'use strict';
    const VERSION = '0.1.44';

    // With @grant, the script runs in an isolated sandbox.
    // Use unsafeWindow to access page data and hook fetch/XHR.
    const pageWindow = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;

    // Shared subtitle and target language registry. Unknown metadata stays unknown.
    const languageCodes='vi en zh zh-Hant ja ko th id ms tl fr de es pt it ru uk ar hi bn ur tr nl pl cs sk sv da no fi el he fa ro hu sr bg hr lt lv et ta te ml mr ne sw km lo my'.split(' ');
    const languageAliases={english:'en',eng:'en',vietnamese:'vi',vie:'vi',vietnam:'vi','tiếng việt':'vi',vietnamita:'vi',chinese:'zh',chi:'zh',zho:'zh',mandarin:'zh','中文':'zh','简体中文':'zh','繁體中文':'zh-Hant','traditional chinese':'zh-Hant','simplified chinese':'zh',japanese:'ja',jpn:'ja','日本語':'ja',korean:'ko',kor:'ko','한국어':'ko',french:'fr',fra:'fr',fre:'fr',spanish:'es',spa:'es',german:'de',deu:'de',ger:'de',russian:'ru',rus:'ru',arabic:'ar',ara:'ar',thai:'th',tha:'th',indonesian:'id',ind:'id',malay:'ms',turkish:'tr',czech:'cs',portuguese:'pt',italian:'it',hindi:'hi',filipino:'tl',tagalog:'tl',polish:'pl',dutch:'nl',ukrainian:'uk',heb:'he',farsi:'fa',fil:'tl',iw:'he',in:'id',jp:'ja',kr:'ko',cn:'zh'};
    function languageName(code,locale='vi'){
        if(!code||code==='und')return locale==='vi'?'Chưa xác định':'Auto-detect';
        try{return new Intl.DisplayNames([locale],{type:'language'}).of(code)||code;}catch{return code;}
    }
    function normalizeLanguage(value){
        const raw=String(value||'').trim().toLowerCase().replace(/^ai-/,'').replace(/_/g,'-');if(!raw)return 'und';
        if(languageAliases[raw])return languageAliases[raw];
        if(!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(raw))return 'und';
        if(/^zh-(tw|hk|mo|hant)(?:-|$)/.test(raw))return 'zh-Hant';
        const base=raw.split('-')[0];return languageAliases[base]|| (languageCodes.includes(base)?base:'und');
    }
    function languageFromLabel(value){const raw=String(value||'').trim(),direct=normalizeLanguage(raw);if(direct!=='und')return direct;const lower=raw.toLowerCase();for(const code of languageCodes){for(const locale of ['en','vi',code]){const name=languageName(code,locale).toLowerCase();if(name.length>2&&lower===name)return code;}}for(const name of Object.keys(languageAliases).filter(n=>n.length>=4).sort((a,b)=>b.length-a.length)){if(new RegExp('(^|[^a-z])'+name+'([^a-z]|$)','i').test(lower))return languageAliases[name];}return 'und';}
    function inferSubtitleLanguage(cues){
        const text=cues.slice(0,120).map(c=>c.text).join(' ').slice(0,12000);if(text.length<30)return 'und';
        const rules=[['ja',/[\u3040-\u30ff]/g],['ko',/[\uac00-\ud7af]/g],['th',/[\u0e00-\u0e7f]/g],['km',/[\u1780-\u17ff]/g],['lo',/[\u0e80-\u0eff]/g],['my',/[\u1000-\u109f]/g],['he',/[\u0590-\u05ff]/g],['bn',/[\u0980-\u09ff]/g],['ta',/[\u0b80-\u0bff]/g],['te',/[\u0c00-\u0c7f]/g],['ml',/[\u0d00-\u0d7f]/g]];
        for(const [lang,re] of rules)if((text.match(re)||[]).length>=8)return lang;
        if((text.match(/[ăâêôơưđĂÂÊÔƠƯĐ\u1ea0-\u1ef9]/g)||[]).length>=8&&/\b(không|được|người|của|tôi|anh|chúng|mình|này|vậy|thì|rồi|đang)\b/iu.test(text))return 'vi';
        if((text.match(/[\u3400-\u9fff]/g)||[]).length>=20)return 'zh';
        // Distinctive common words, only when enough evidence exists. Do not guess a language from Latin script alone.
        const wordSets={en:'the and you that is are have what with this not your would was will',es:'que los las una pero como esto para tengo estoy usted gracias',fr:'vous nous avec dans mais pas une est suis sont pour merci',de:'ich nicht und das ist wir sie eine haben mit danke bitte',pt:'você não uma para isso estou muito obrigado também agora',it:'sono non che una questo grazie abbiamo della siamo',id:'yang tidak saya kamu sudah dengan untuk ini itu akan',ru:'что это как меня тебя нет хочу сейчас спасибо',uk:'що це як мене тебе ні хочу зараз дякую',ar:'هذا هذه ماذا أنا أنت نحن نعم ليس شكرا',fa:'این آن من شما نیست هست چرا برای ممنون'};
        const words=text.toLowerCase().match(/\p{L}+/gu)||[],scores=Object.entries(wordSets).map(([k,list])=>[k,words.filter(w=>list.split(' ').includes(w)).length]).sort((a,b)=>b[1]-a[1]);
        return scores[0][1]>=5&&scores[0][1]>=scores[1][1]*1.8?scores[0][0]:'und';
    }
    function targetLanguage(){return $('targetLanguage')?.value||'vi';}
    function sourceLanguage(){const t=tracks[Number($('tracks')?.value)];return t?.overrideLang||t?.detectedLang||normalizeLanguage(t?.lan);}
    function sameLanguage(){const source=normalizeLanguage(sourceLanguage()),target=normalizeLanguage(targetLanguage());return source!=='und'&&source===target;}
    function translationNeeded(){return !!$('translate')?.checked&&!sameLanguage();}
    function translationIdleLabel(){return $('translate')?.checked&&sameLanguage()?'Trùng ngôn ngữ · đọc phụ đề gốc':'Dịch thuật đang tắt';}
    function allowStv(){return sourceLanguage()==='zh'&&targetLanguage()==='vi';}

