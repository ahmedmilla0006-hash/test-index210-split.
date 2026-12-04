/* تلوين كلمات أحكام التجويد داخل طبقة كلمات مصحف المدينة فقط */
(function(){
  'use strict';
  if(window.__ayaTajweedPageColorLoaded) return;
  window.__ayaTajweedPageColorLoaded=true;

  const ELEMENTS_BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
  const chapterCache=new Map(), pageIndexCache=new Map();
  const palette={
    ham_wasl:'#9e9e9e', slnt:'#9e9e9e', laam_shamsiyah:'#e6a700',
    madda_normal:'#2196f3', madda_permissible:'#03a9f4',
    madda_necessary:'#7e57c2', madda_obligatory:'#673ab7',
    qalaqah:'#009688', ikhafa:'#ff9800', ikhafa_shafawi:'#ff7043',
    idgham_ghunnah:'#4caf50', idgham_wo_ghunnah:'#8bc34a',
    iqlab:'#e91e63', ghunnah:'#26a69a'
  };

  const style=document.createElement('style');
  style.textContent='#ayaWordColorLayer g.word.aya-tajweed-word path{' +
    'fill:var(--aya-tajweed-color)!important;stroke:none!important;}';
  document.head.appendChild(style);

  // مؤشر تشخيص مؤقت ظاهر للمستخدم لمعرفة أين يتوقف تحميل التجويد.
  const status=document.createElement('div');
  status.id='ayaTajweedStatus';
  status.style.cssText='position:fixed;z-index:99999;top:8px;left:8px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:6px 8px;border-radius:6px;background:#222;color:#fff;font:11px/1.6 Tahoma;direction:rtl;white-space:normal;opacity:.95;pointer-events:none';
  status.textContent='التجويد: جاهز للفحص';
  document.body.appendChild(status);
  function setStatus(message){status.textContent='التجويد: '+message;}

  function getTagColor(source){
    const tags=[...String(source||'').matchAll(/<tajweed\b[^>]*\bclass\s*=\s*["']?([a-z_]+)/gi)]
      .map(m=>m[1].toLowerCase());
    for(const tag of tags) if(palette[tag]) return palette[tag];
    return null;
  }

  async function getChapter(chapter){
    if(chapterCache.has(chapter)) return chapterCache.get(chapter);
    const task=fetch('https://api.quran.com/api/v4/verses/by_chapter/'+chapter+
      '?language=ar&words=false&per_page=300&fields=text_uthmani_tajweed',
      {headers:{Accept:'application/json'},cache:'force-cache'})
      .then(r=>{if(!r.ok)throw new Error('Quran.com '+r.status);return r.json();})
      .then(data=>{
        const result=new Map();
        const verses=data.verses||[];
        const diag={chapter,verseCount:verses.length,tokenCount:0,taggedCount:0,samples:[],rawSample:''};
        verses.forEach(v=>{
          const verseKey=String(v.verse_key||'');
          const marked=String(v.text_uthmani_tajweed||'');
          if(!diag.rawSample&&marked)diag.rawSample=marked.slice(0,400);
          const tokens=marked.trim().split(/\s+/);
          let wordNumber=0;
          tokens.forEach(token=>{
            const plain=token.replace(/<[^>]*>/g,'').trim();
            if(!plain)return;
            wordNumber++;
            diag.tokenCount++;
            const classes=[...token.matchAll(/<tajweed\b[^>]*\bclass\s*=\s*["']?([a-z_]+)/gi)].map(m=>m[1].toLowerCase());
            if(classes.length)diag.taggedCount++;
            if(diag.samples.length<10)diag.samples.push({key:verseKey+':'+wordNumber,text:plain.slice(0,30),classes});
            const color=getTagColor(token);
            if(color)result.set(verseKey+':'+wordNumber,color);
          });
        });
        return {map:result,diag};
      });
    chapterCache.set(chapter,task);
    try{return await task;}catch(e){chapterCache.delete(chapter);throw e;}
  }

  async function getPageIndex(page){
    if(pageIndexCache.has(page))return pageIndexCache.get(page);
    const p=String(page).padStart(3,'0');
    const task=fetch(ELEMENTS_BASE+'index/by-page/'+p+'.json',
      {headers:{Accept:'application/json'},cache:'force-cache'})
      .then(r=>{if(!r.ok)throw new Error('SVG word index '+r.status);return r.json();});
    pageIndexCache.set(page,task);
    try{return await task;}catch(e){pageIndexCache.delete(page);throw e;}
  }

  let runToken=0, queued=false;
  async function paint(){
    const madinah=document.getElementById('ayaMadinahLayer');
    const wordLayer=document.getElementById('ayaWordColorLayer');
    if(!madinah){setStatus('طبقة مصحف المدينة غير موجودة');return;}
    if(!madinah.classList.contains('active')){setStatus('اختر مصحف المدينة أولاً');return;}
    if(!wordLayer){setStatus('طبقة الكلمات غير موجودة؛ تحقق من ملف 37');return;}
    const pageSvg=madinah.querySelector('svg');
    const wordsSvg=wordLayer.querySelector('svg');
    if(!pageSvg||!wordsSvg){setStatus('بانتظار تحميل صفحة الكلمات');return;}

    const token=++runToken;
    const page=Math.max(1,Math.min(604,Number(
      (pageSvg.getAttribute('aria-label')||'').match(/(\d+)/)?.[1]||
      (typeof currentPage!=='undefined'?currentPage:1)
    )||1));

    try{
      const index=await getPageIndex(page);
      const keys=(index.words||[]).map(w=>String(w.word_key||'')).filter(Boolean);
      const surahs=[...new Set(keys.map(k=>Number(k.split(':')[0])).filter(Boolean))];
      const svgDomKeys=[...wordsSvg.querySelectorAll('g.word[data-word-key]')].map(el=>el.getAttribute('data-word-key'));
      const chapters=await Promise.all(surahs.map(async s=>[s,await getChapter(s)]));
      if(token!==runToken||!madinah.classList.contains('active')||
         !madinah.contains(pageSvg)||!wordLayer.contains(wordsSvg))return;

      const colors=new Map();
      chapters.forEach(([s,payload])=>{
        keys.forEach(key=>{
          if(Number(key.split(':')[0])!==s)return;
          const color=payload.map.get(key);
          if(color)colors.set(key,color);
        });
      });
      const exactSvgMatches=keys.filter(k=>svgDomKeys.includes(k));
      const diagnostics={page,svgIndexKeyCount:keys.length,svgIndexSample:keys.slice(0,8),svgDomWordCount:svgDomKeys.length,svgDomSample:svgDomKeys.slice(0,8),exactIndexDomMatches:exactSvgMatches.length,chapters:chapters.map(([s,p])=>({chapter:s,verseCount:p.diag.verseCount,parsedWordCount:p.diag.tokenCount,taggedWordCount:p.diag.taggedCount,rawSample:p.diag.rawSample,wordSamples:p.diag.samples})),candidateTaggedKeys:chapters.flatMap(([s,p])=>[...p.map.keys()].slice(0,12)),matchedTajweedKeys:colors.size};
      console.info('[Aya Tajweed] DIAGNOSTICS',diagnostics);

      wordsSvg.querySelectorAll('g.word.aya-tajweed-word').forEach(el=>{
        el.classList.remove('aya-tajweed-word');
        el.style.removeProperty('--aya-tajweed-color');
      });
      colors.forEach((color,key)=>{
        const escaped=window.CSS&&CSS.escape?CSS.escape(key):key.replace(/["\\]/g,'\\$&');
        const word=wordsSvg.querySelector('g.word[data-word-key="'+escaped+'"]');
        if(!word)return;
        word.style.setProperty('--aya-tajweed-color',color);
        word.classList.add('aya-tajweed-word');
      });
      const taggedTotal=chapters.reduce((n,[,p])=>n+p.diag.taggedCount,0);
      const apiVerseTotal=chapters.reduce((n,[,p])=>n+p.diag.verseCount,0);
      const raw=(chapters[0]?.[1]?.diag?.rawSample||'').replace(/<[^>]*>/g,'').replace(/\\s+/g,' ').slice(0,55);
      setStatus('ص'+page+' | آيات API '+apiVerseTotal+' | وسوم '+taggedTotal+' | '+(raw||'لا يوجد نص تجويد'));
      console.info('[Aya Tajweed] page',page,'colored words',colors.size);
    }catch(error){
      console.warn('[Aya Tajweed word coloring]',error);
      setStatus('خطأ: '+String(error.message||error).slice(0,90));
    }
  }

  function schedule(){
    if(queued)return;
    queued=true;
    setTimeout(()=>{queued=false;paint();},300);
  }

  function start(){
    const madinah=document.getElementById('ayaMadinahLayer');
    if(!madinah){setTimeout(start,300);return;}
    const observer=new MutationObserver(schedule);
    observer.observe(document.body,{childList:true,subtree:true});
    observer.observe(madinah,{attributes:true,attributeFilter:['class']});
    document.addEventListener('click',schedule,true);
    window.addEventListener('resize',schedule);
    schedule();
  }
  if(document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();