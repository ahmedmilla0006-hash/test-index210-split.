/* وضع تلوين الكلمات باستخدام صوت Quran.com داخل مشغل آية الأساسي */
(function(){
 'use strict';
 const pageArea=document.getElementById('pageArea');
 const madinahLayer=document.getElementById('ayaMadinahLayer');
 const audio=document.getElementById('audio');
 if(!pageArea||!madinahLayer||!audio)return;

 const QURAN_COM_RECITER_IDS=Object.freeze({shatri:4,minshawi:9,afasy:7,sudais:3,hani:5,husary:6,abdulbasitMujawwad:1,shuraim:10,yasser:174});
 // هؤلاء القراء يعودون بالكامل إلى مصادر الصوت وتوقيت الآيات والتلوين الأصلية في التطبيق.
 const WORD_COLOR_EXCLUDED_READERS=new Set(['hani','sudais','abdulbasitMujawwad','yasser']);
 function isQuranComReader(readerKey){return Object.prototype.hasOwnProperty.call(QURAN_COM_RECITER_IDS,readerKey)&&!WORD_COLOR_EXCLUDED_READERS.has(readerKey);}
 function isWordColorReader(readerKey){return isQuranComReader(readerKey);}
 function recitationCacheKey(readerKey,surah){return String(readerKey)+':'+String(Number(surah));}
 const AUTO_ENABLE_WORD_COLOR=true;
 let wordHighlightEnabled=localStorage.getItem('ayaWordHighlightEnabled')!=='0';
 const ELEMENTS_BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
 const recitationCache=new Map(), pageCache=new Map();
 let enabled=false, timingHooksInstalled=false, activeSurah=0, activePage=0, wordRanges=new Map(), activeWord='';
 let pageToken=0, prepareToken=0, originalGetAudioUrl=null, originalUpdateAudioSource=null;
 let originalFetchTiming=null, originalLoadTiming=null, originalSyncHighlight=null;

 // دليل مؤقت لترقيم الأسطر على الصفحة الأولى من المصحف العادي.
 const lineGuide=document.createElement('div');
 lineGuide.id='ayaWordLineGuide';
 lineGuide.setAttribute('aria-hidden','true');
 pageArea.appendChild(lineGuide);
 const lineGuideStyle=document.createElement('style');
 lineGuideStyle.textContent='#ayaWordLineGuide{position:fixed;z-index:2147483647;display:none;pointer-events:none;width:20px;overflow:visible}#ayaWordLineGuide span{position:absolute;left:0;transform:translateY(-50%);width:18px;height:18px;line-height:18px;text-align:center;border-radius:3px;background:rgba(255,255,255,.94);color:#c00000;border:1px solid #c00000;font:bold 11px/18px Arial,sans-serif;box-sizing:border-box}#ayaWordLineGuide span i{position:absolute;left:18px;top:50%;width:var(--guide-line-width);border-top:1px dashed rgba(192,0,0,.65);pointer-events:none}';
 document.head.appendChild(lineGuideStyle);

 const layer=document.createElement('div');
 layer.id='ayaWordColorLayer';
 layer.setAttribute('aria-hidden','true');
 pageArea.appendChild(layer);
 const style=document.createElement('style');
 style.textContent='html.aya-word-only-mode #ayahHighlightLayer{display:none!important;visibility:hidden!important}#ayaWordColorLayer{position:absolute;z-index:11;display:none;pointer-events:none;overflow:visible;background:transparent;mix-blend-mode:normal}#ayaWordColorLayer.active{display:block}#ayaWordColorLayer>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;background:transparent}#ayaWordColorLayer svg path{fill:transparent!important;stroke:transparent!important}#ayaWordColorLayer g.word:not(.aya-word-active) path{fill:transparent!important;stroke:transparent!important}#ayaWordColorLayer g.word.aya-word-active path{fill:var(--aya-word-fill,transparent)!important;stroke:transparent!important;stroke-width:0!important}#ayaWordColorLayer g.word.aya-word-active{filter:drop-shadow(0 0 1.2px rgba(20,105,230,.95)) drop-shadow(0 0 2.4px rgba(20,105,230,.55))}';
 document.head.appendChild(style);

 function syncWordOnlyLayerMode(){
  const only=typeof highlightMode!=='undefined'&&highlightMode==='word-only';
  document.documentElement.classList.toggle('aya-word-only-mode',only);
  if(only&&typeof clearAyahHighlight==='function')clearAyahHighlight();
 }
 function pageNumber(){return Math.max(1,Math.min(604,Number(currentPage)||1))}
 function isMadinahActive(){return madinahLayer.classList.contains('active')}
 function getVisiblePageElement(){return isMadinahActive()?madinahLayer:document.getElementById('quranPage')}
 function align(){
  const pageElement=getVisiblePageElement();if(!pageElement)return;
  const r=pageElement.getBoundingClientRect(),a=pageArea.getBoundingClientRect();
  if(!r.width||!r.height)return;

  // احسب منطقة الرسم الفعلية داخل صندوق الصورة (object-fit:contain).
  let drawLeft=r.left,drawTop=r.top,drawWidth=r.width,drawHeight=r.height;
  const openingStandardPage=!isMadinahActive()&&pageNumber()<=2;
  if(!isMadinahActive()){
   const naturalWidth=Number(pageElement.naturalWidth)||0;
   const naturalHeight=Number(pageElement.naturalHeight)||0;
   if(naturalWidth>0&&naturalHeight>0){
    const fitScale=Math.min(r.width/naturalWidth,r.height/naturalHeight);
    drawWidth=naturalWidth*fitScale;
    drawHeight=naturalHeight*fitScale;
    drawLeft=r.left+(r.width-drawWidth)/2;
    drawTop=r.top+(r.height-drawHeight)/2;
   }
  }

  // طبقة الكلمات تغطي منطقة الرسم الفعلية فقط؛ بدون تكبير الإطار.
  // تكبير الصفحتين 1 و2 يُطبَّق على SVG الكلمات نفسه (مثل مصحف المدينة).
  layer.style.left=(drawLeft-a.left+pageArea.scrollLeft-pageArea.clientLeft)+'px';
  // الصفحة الأولى: 5.25 أسطر للأعلى. الصفحة الثانية: 4.5 أسطر للأعلى.
  const openingStandardOffset=openingStandardPage?drawHeight*((pageNumber()===1?5.25:4.5)/15):0;
  // الصفحة الأولى: إنزال طبقة الكلمات سطرين.
  const openingStandardLineAdjustment=openingStandardPage?(pageNumber()===1?drawHeight*(2/15):(pageNumber()===2?drawHeight*(1.2/15):0)):0;
  layer.style.top=(drawTop-a.top+pageArea.scrollTop-pageArea.clientTop-openingStandardOffset+openingStandardLineAdjustment)+'px';
  layer.style.width=drawWidth+'px';
  layer.style.height=drawHeight+'px';
  layer.style.transform='none';

  // أرقام 1–15 بجانب الصفحة الأولى فقط لتحديد مواضع الأسطر أثناء التجربة.
  if(openingStandardPage&&pageNumber()===1){
   lineGuide.innerHTML='';
   lineGuide.style.display='block';
   // موضع ثابت على الشاشة حتى لا يُقصّ داخل حاوية المصحف.
   lineGuide.style.left=(drawLeft>=26?drawLeft-22:drawLeft+4)+'px';
   lineGuide.style.top=drawTop+'px';
   lineGuide.style.height=drawHeight+'px';
   lineGuide.style.setProperty('--guide-line-width',drawWidth+'px');
   for(let i=0;i<15;i++){
    const label=document.createElement('span');
    label.textContent=String(i+1);
    label.style.top=((i+0.5)*100/15)+'%';
    const guideLine=document.createElement('i');
    label.appendChild(guideLine);
    lineGuide.appendChild(label);
   }
  }else{
   lineGuide.style.display='none';
   lineGuide.innerHTML='';
  }

  const madinahSvg=madinahLayer.querySelector('svg');
  const wordsSvg=layer.querySelector('svg');
  if(wordsSvg){
   wordsSvg.style.width='100%';
   wordsSvg.style.height='100%';
   wordsSvg.style.maxWidth='none';
   wordsSvg.style.maxHeight='none';
   wordsSvg.style.transition='none';
   if(isMadinahActive()&&madinahSvg){
    // في مصحف المدينة: انسخ تحويل صفحة المدينة كما هو.
    wordsSvg.style.transform=madinahSvg.style.transform||'';
    wordsSvg.style.transformOrigin=madinahSvg.style.transformOrigin||'center top';
    wordsSvg.style.transformBox=madinahSvg.style.transformBox||'';
   }else if(openingStandardPage&&pageNumber()===1){
    // تكبير طبقة الكلمات رأسيًا حول السطر السابع مع تثبيته في مكانه.
    wordsSvg.style.transform='translate(0.6%, -0.25%) scale(1.47, 2.35)';
    wordsSvg.style.transformOrigin='center 46.6667%';
    wordsSvg.style.transformBox='view-box';
   }else if(openingStandardPage&&pageNumber()===2){
    // الصفحة الثانية من المصحف العادي: نفس إعدادات الصفحة الأولى الأخيرة.
    /* وضع تلوين الكلمات باستخدام صوت Quran.com داخل مشغل آية الأساسي */
(function(){
 'use strict';
 const pageArea=document.getElementById('pageArea');
 const madinahLayer=document.getElementById('ayaMadinahLayer');
 const audio=document.getElementById('audio');
 if(!pageArea||!madinahLayer||!audio)return;

 const QURAN_COM_RECITER_IDS=Object.freeze({shatri:4,minshawi:9,afasy:7,sudais:3,hani:5,husary:6,abdulbasitMujawwad:1,shuraim:10,yasser:174});
 // هؤلاء القراء يعودون بالكامل إلى مصادر الصوت وتوقيت الآيات والتلوين الأصلية في التطبيق.
 const WORD_COLOR_EXCLUDED_READERS=new Set(['hani','sudais','abdulbasitMujawwad','yasser']);
 function isQuranComReader(readerKey){return Object.prototype.hasOwnProperty.call(QURAN_COM_RECITER_IDS,readerKey)&&!WORD_COLOR_EXCLUDED_READERS.has(readerKey);}
 function isWordColorReader(readerKey){return isQuranComReader(readerKey);}
 function recitationCacheKey(readerKey,surah){return String(readerKey)+':'+String(Number(surah));}
 const AUTO_ENABLE_WORD_COLOR=true;
 let wordHighlightEnabled=localStorage.getItem('ayaWordHighlightEnabled')!=='0';
 const ELEMENTS_BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
 const recitationCache=new Map(), pageCache=new Map();
 let enabled=false, timingHooksInstalled=false, activeSurah=0, activePage=0, wordRanges=new Map(), activeWord='';
 let pageToken=0, prepareToken=0, originalGetAudioUrl=null, originalUpdateAudioSource=null;
 let originalFetchTiming=null, originalLoadTiming=null, originalSyncHighlight=null;

 // دليل مؤقت لترقيم الأسطر على الصفحة الأولى من المصحف العادي.
 const lineGuide=document.createElement('div');
 lineGuide.id='ayaWordLineGuide';
 lineGuide.setAttribute('aria-hidden','true');
 pageArea.appendChild(lineGuide);
 const lineGuideStyle=document.createElement('style');
 lineGuideStyle.textContent='#ayaWordLineGuide{position:fixed;z-index:2147483647;display:none;pointer-events:none;width:20px;overflow:visible}#ayaWordLineGuide span{position:absolute;left:0;transform:translateY(-50%);width:18px;height:18px;line-height:18px;text-align:center;border-radius:3px;background:rgba(255,255,255,.94);color:#c00000;border:1px solid #c00000;font:bold 11px/18px Arial,sans-serif;box-sizing:border-box}#ayaWordLineGuide span i{position:absolute;left:18px;top:50%;width:var(--guide-line-width);border-top:1px dashed rgba(192,0,0,.65);pointer-events:none}';
 document.head.appendChild(lineGuideStyle);

 const layer=document.createElement('div');
 layer.id='ayaWordColorLayer';
 layer.setAttribute('aria-hidden','true');
 pageArea.appendChild(layer);
 const style=document.createElement('style');
 style.textContent='html.aya-word-only-mode #ayahHighlightLayer{display:none!important;visibility:hidden!important}#ayaWordColorLayer{position:absolute;z-index:11;display:none;pointer-events:none;overflow:visible;background:transparent;mix-blend-mode:normal}#ayaWordColorLayer.active{display:block}#ayaWordColorLayer>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;background:transparent}#ayaWordColorLayer svg path{fill:transparent!important;stroke:transparent!important}#ayaWordColorLayer g.word:not(.aya-word-active) path{fill:transparent!important;stroke:transparent!important}#ayaWordColorLayer g.word.aya-word-active path{fill:var(--aya-word-fill,transparent)!important;stroke:transparent!important;stroke-width:0!important}#ayaWordColorLayer g.word.aya-word-active{filter:drop-shadow(0 0 1.2px rgba(20,105,230,.95)) drop-shadow(0 0 2.4px rgba(20,105,230,.55))}';
 document.head.appendChild(style);

 function syncWordOnlyLayerMode(){
  const only=typeof highlightMode!=='undefined'&&highlightMode==='word-only';
  document.documentElement.classList.toggle('aya-word-only-mode',only);
  if(only&&typeof clearAyahHighlight==='function')clearAyahHighlight();
 }
 function pageNumber(){return Math.max(1,Math.min(604,Number(currentPage)||1))}
 function isMadinahActive(){return madinahLayer.classList.contains('active')}
 function getVisiblePageElement(){return isMadinahActive()?madinahLayer:document.getElementById('quranPage')}
 function align(){
  const pageElement=getVisiblePageElement();if(!pageElement)return;
  const r=pageElement.getBoundingClientRect(),a=pageArea.getBoundingClientRect();
  if(!r.width||!r.height)return;

  // احسب منطقة الرسم الفعلية داخل صندوق الصورة (object-fit:contain).
  let drawLeft=r.left,drawTop=r.top,drawWidth=r.width,drawHeight=r.height;
  const openingStandardPage=!isMadinahActive()&&pageNumber()<=2;
  if(!isMadinahActive()){
   const naturalWidth=Number(pageElement.naturalWidth)||0;
   const naturalHeight=Number(pageElement.naturalHeight)||0;
   if(naturalWidth>0&&naturalHeight>0){
    const fitScale=Math.min(r.width/naturalWidth,r.height/naturalHeight);
    drawWidth=naturalWidth*fitScale;
    drawHeight=naturalHeight*fitScale;
    drawLeft=r.left+(r.width-drawWidth)/2;
    drawTop=r.top+(r.height-drawHeight)/2;
   }
  }

  // طبقة الكلمات تغطي منطقة الرسم الفعلية فقط؛ بدون تكبير الإطار.
  // تكبير الصفحتين 1 و2 يُطبَّق على SVG الكلمات نفسه (مثل مصحف المدينة).
  layer.style.left=(drawLeft-a.left+pageArea.scrollLeft-pageArea.clientLeft)+'px';
  // الصفحة الأولى: 5.25 أسطر للأعلى. الصفحة الثانية: 4.5 أسطر للأعلى.
  const openingStandardOffset=openingStandardPage?drawHeight*((pageNumber()===1?5.25:4.5)/15):0;
  // الصفحة الأولى: إنزال طبقة الكلمات سطرين.
  const openingStandardLineAdjustment=openingStandardPage?(pageNumber()===1?drawHeight*(2/15):(pageNumber()===2?drawHeight*(1.2/15):0)):0;
  layer.style.top=(drawTop-a.top+pageArea.scrollTop-pageArea.clientTop-openingStandardOffset+openingStandardLineAdjustment)+'px';
  layer.style.width=drawWidth+'px';
  layer.style.height=drawHeight+'px';
  layer.style.transform='none';

  // أرقام 1–15 بجانب الصفحة الأولى فقط لتحديد مواضع الأسطر أثناء التجربة.
  if(openingStandardPage&&pageNumber()===1){
   lineGuide.innerHTML='';
   lineGuide.style.display='block';
   // موضع ثابت على الشاشة حتى لا يُقصّ داخل حاوية المصحف.
   lineGuide.style.left=(drawLeft>=26?drawLeft-22:drawLeft+4)+'px';
   lineGuide.style.top=drawTop+'px';
   lineGuide.style.height=drawHeight+'px';
   lineGuide.style.setProperty('--guide-line-width',drawWidth+'px');
   for(let i=0;i<15;i++){
    const label=document.createElement('span');
    label.textContent=String(i+1);
    label.style.top=((i+0.5)*100/15)+'%';
    const guideLine=document.createElement('i');
    label.appendChild(guideLine);
    lineGuide.appendChild(label);
   }
  }else{
   lineGuide.style.display='none';
   lineGuide.innerHTML='';
  }

  const madinahSvg=madinahLayer.querySelector('svg');
  const wordsSvg=layer.querySelector('svg');
  if(wordsSvg){
   wordsSvg.style.width='100%';
   wordsSvg.style.height='100%';
   wordsSvg.style.maxWidth='none';
   wordsSvg.style.maxHeight='none';
   wordsSvg.style.transition='none';
   if(isMadinahActive()&&madinahSvg){
    // في مصحف المدينة: انسخ تحويل صفحة المدينة كما هو.
    wordsSvg.style.transform=madinahSvg.style.transform||'';
    wordsSvg.style.transformOrigin=madinahSvg.style.transformOrigin||'center top';
    wordsSvg.style.transformBox=madinahSvg.style.transformBox||'';
   }else if(openingStandardPage&&pageNumber()===1){
    // تكبير طبقة الكلمات رأسيًا حول السطر السابع مع تثبيته في مكانه.
    wordsSvg.style.transform='translate(0.6%, -0.25%) scale(1.47, 2.37)';
    wordsSvg.style.transformOrigin='center 46.6667%';
    wordsSvg.style.transformBox='view-box';
   }else if(openingStandardPage&&pageNumber()===2){
    // الصفحة الثانية من المصحف العادي: نفس إعدادات الصفحة الأولى الأخيرة.
    
    wordsSvg.style.transformOrigin='center 46.6667%';
    wordsSvg.style.transformBox='view-box';
   }else if(openingStandardPage){
    // بقية صفحات المصحف العادي تبقى على إعدادها السابق.
    wordsSvg.style.transform='scale(1.5)';
    wordsSvg.style.transformOrigin='center top';
    wordsSvg.style.transformBox='view-box';
   }else{
    // بقية صفحات المصحف العادي تبقى بالحجم الأصلي.
    wordsSvg.style.transform='none';
    wordsSvg.style.transformOrigin='center top';
    wordsSvg.style.transformBox='view-box';
   }
  }
 }
 function clearWord(){layer.querySelectorAll('.aya-word-active').forEach(e=>e.classList.remove('aya-word-active'));activeWord=''}
 async function getRecitation(surah,readerKey=selectedReader){
  const s=Number(surah);if(!s||!isQuranComReader(readerKey))return null;
  const reciterId=QURAN_COM_RECITER_IDS[readerKey],key=recitationCacheKey(readerKey,s);
  if(recitationCache.has(key))return recitationCache.get(key);
  const task=fetch('https://api.quran.com/api/v4/chapter_recitations/'+reciterId+'/'+s+'?segments=true',{headers:{Accept:'application/json'},cache:'no-store'})
   .then(async res=>{
    if(!res.ok)throw new Error('تعذر جلب تسجيل القارئ وتوقيتاته من Quran.com');
    const data=await res.json(),file=data.audio_file||{},timestamps=Array.isArray(file.timestamps)?file.timestamps:[];
    const hasWordSegments=timestamps.some(v=>Array.isArray(v.segments)&&v.segments.some(seg=>Array.isArray(seg)&&seg.length>=3&&Number.isFinite(Number(seg[1]))&&Number.isFinite(Number(seg[2]))&&Number(seg[2])>Number(seg[1])));
    if(!file.audio_url||!hasWordSegments)throw new Error('لا توجد مقاطع توقيت كلمات صالحة لهذا التسجيل');
    return {url:file.audio_url,timestamps,readerKey,reciterId,audioFileId:file.id||null};
   })
   .then(data=>{recitationCache.set(key,data);try{const urls=window.__ayaQuranComAudioUrls||(window.__ayaQuranComAudioUrls=Object.create(null));urls[recitationCacheKey(readerKey,s)]=data.url;}catch(e){}return data;})
   .catch(err=>{recitationCache.delete(key);throw err;});
  recitationCache.set(key,task);return task;
 }
 // جهّز تسجيلات القراء الأخرى عند فتح قائمة القراء، حتى يبدأ التبديل من cache إن اكتمل التحميل.
 function preloadRecitersForSurah(surah){
  const s=Number(surah);
  if(!s)return;
  const pending=Object.keys(QURAN_COM_RECITER_IDS).filter(key=>key!==selectedReader&&!recitationCache.has(recitationCacheKey(key,s)));
  let index=0,active=0;
  function pump(){
   while(active<3&&index<pending.length){
    const key=pending[index++];
    active++;
    getRecitation(s,key).catch(err=>console.warn('[Aya Quran.com background preload]',key,s,err)).finally(()=>{active--;pump();});
   }
  }
  pump();
 }
 function quranAyahNumber(item,surah){
  if(!item)return 0;
  const direct=Number(item.ayah_number??item.ayahNumber??item.ayah);
  if(Number.isInteger(direct)&&direct>0)return direct;
  const key=String(item.verse_key||item.verseKey||'');
  const match=key.match(/^(\\d+):(\\d+)$/);
  if(match&&Number(match[1])===Number(surah))return Number(match[2]);
  return 0;
 }
 function verseBounds(recitation){
  const out=new Map();
  for(const verse of recitation.timestamps||[]){
   let start=Infinity,end=0;
   for(const seg of verse.segments||[]){if(!Array.isArray(seg)||seg.length<3)continue;const a=Number(seg[1]),b=Number(seg[2]);if(Number.isFinite(a)&&Number.isFinite(b)&&b>a){start=Math.min(start,a);end=Math.max(end,b);}}
   if(Number.isFinite(start)&&end>start)out.set(verse.verse_key,{start_time:start,end_time:end});
  }
  return out;
 }
 async function getPageData(n){
  if(pageCache.has(n))return pageCache.get(n);
  const p=String(n).padStart(3,'0');
  const task=Promise.all([fetch(ELEMENTS_BASE+'pages/'+p+'.svg',{cache:'no-store'}),fetch(ELEMENTS_BASE+'index/by-page/'+p+'.json',{cache:'no-store'})])
   .then(async ([svgRes,indexRes])=>{
    if(!svgRes.ok||!indexRes.ok)throw new Error('تعذر تحميل بيانات كلمات الصفحة');
    return {svg:await svgRes.text(),index:await indexRes.json()};
   }).catch(err=>{pageCache.delete(n);throw err;});
  pageCache.set(n,task);
  try{const data=await task;pageCache.set(n,data);return data;}catch(err){throw err;}
 }
 // تحميل ملفات الكلمات وتوقيتاتها مسبقاً للصفحة الحالية والصفحتين التاليتين.
 function preloadWordData(n,readerKey=selectedReader){
  if(!isWordColorReader(readerKey))return;
  const pages=[n,n+1,n+2].filter(p=>p>=1&&p<=604);
  pages.forEach(async p=>{
   try{
    const cached=await getPageData(p);
    const keys=(cached.index.words||[]).map(w=>w.word_key).filter(Boolean);
    if(!isQuranComReader(readerKey))return;
    const surahs=[...new Set(keys.map(k=>Number(k.split(':')[0])).filter(Boolean))];
    await Promise.all(surahs.map(s=>getRecitation(s,readerKey)));
   }catch(err){console.warn('[Aya word data preload]',p,readerKey,err);}
  });
 }
 async function loadWordsForPage(n){
  const token=++pageToken,readerKey=selectedReader;
  activePage=n;
  // الصفحتان 1 و2 من المصحف العادي: نُفعّل طبقة الكلمات مع محاذاة خاصة في align().
  // لا نوقف التحميل؛ محاذاة الإطار تُعالَج في align() مع مراعاة object-fit وإزاحة CSS.
  if(!isWordColorReader(readerKey)){layer.classList.remove('active');layer.replaceChildren();layer.style.visibility='';wordRanges.clear();clearWord();return;}
  layer.classList.add('active');wordRanges.clear();clearWord();
  // إخفاء طبقة الكلمات القديمة فور بدء تقليب الصفحة.
  layer.style.visibility='hidden';
  try{
   // ابدأ جلب تلاوة السورة الحالية بالتوازي مع ملفات الصفحة، بدلاً من انتظار
   // تحميل فهرس الكلمات أولاً؛ هذا يقلل تأخر أول ظهور للكلمات في السورة.
   const primarySurah=Number(getSurahNumberForPage(n)||0);
   const primaryRecitationPromise=isQuranComReader(readerKey)&&primarySurah
    ?getRecitation(primarySurah,readerKey):Promise.resolve(null);
   const [cached,primaryRecitation]=await Promise.all([getPageData(n),primaryRecitationPromise]);
   if(token!==pageToken||!enabled)return;
   const keys=(cached.index.words||[]).map(w=>w.word_key).filter(Boolean);
   const surahs=[...new Set(keys.map(k=>Number(k.split(':')[0])).filter(Boolean))];
   const recitations=isQuranComReader(readerKey)?await Promise.all(surahs.map(async s=>[
    s,
    s===primarySurah&&primaryRecitation?primaryRecitation:await getRecitation(s,readerKey)
   ])):[];
   if(token!==pageToken||!enabled||selectedReader!==readerKey)return;
   const bySurah=new Map(recitations);
   // مطابقة مباشرة بالطريقة التي نجحت في اختبار الصفحة 75:
   // مفتاح الكلمة = رقم السورة:رقم الآية:رقم الكلمة.
   for(const [s,rec] of bySurah){
    for(const verse of (rec.timestamps||[])){
     if(!Array.isArray(verse.segments))continue;
     for(const seg of verse.segments){
      if(!Array.isArray(seg)||seg.length<3)continue;
      const key=verse.verse_key+':'+seg[0];
      if(!keys.includes(key))continue;
      const start=Number(seg[1]),end=Number(seg[2]);
      if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
       if(!wordRanges.has(key))wordRanges.set(key,[]);wordRanges.get(key).push([start,end,s]);
      }
     }
    }
   }
   const parsed=new DOMParser().parseFromString(cached.svg,'image/svg+xml');
   if(parsed.querySelector('parsererror'))throw new Error('ملف الكلمات غير صالح');
   const svg=document.importNode(parsed.documentElement,true);
   // الصفحتان 1 و2 من المصحف العادي: viewBox الصفحة 235×235 بينما طبقة الكلمات 345×550.
   // نمدّد الطبقة لتملأ إطار الصفحة (none) حتى تتطابق نسب مواضع الأسطر المتقاربة.
   // بقية الصفحات تشترك في 345×550 فنبقي meet.
   const openingStandard=!isMadinahActive()&&n<=2;
   svg.setAttribute('preserveAspectRatio', openingStandard ? 'none' : 'xMidYMid meet');
   layer.replaceChildren(svg);align();
   layer.style.visibility='';
  }catch(err){if(token===pageToken&&enabled){layer.replaceChildren();layer.style.visibility='';console.warn('[Aya word color]',err);}}
 }

 // تشغيل تسجيل مستقل للكلمة من Quran.com، دون قصّها من تسجيل القارئ.
 let ayaWordAudio=null, standaloneWordElement=null;
 window.__ayaHasWordAudioTargetAtPoint=function(clientX,clientY){
  /* كشف موضع الكلمة مستقل عن حالة تفعيل التوقيت؛ نحتاجه لمنع تشغيل الآية عند 700ms حتى لو كانت تهيئة التلوين ما زالت جارية. */
  if(!isWordColorReader(selectedReader)||!getVisiblePageElement()||!layer.querySelector('svg'))return false;
  for(const el of layer.querySelectorAll('g.word[data-word-key]')){
   const r=el.getBoundingClientRect();
   if(clientX>=r.left&&clientX<=r.right&&clientY>=r.top&&clientY<=r.bottom){
    return /^(\d+):(\d+):(\d+)$/.test(String(el.getAttribute('data-word-key')||''));
   }
  }
  return false;
 };
 function clearStandaloneWord(){
  if(standaloneWordElement){
   standaloneWordElement.classList.remove('aya-word-active');
   standaloneWordElement.style.removeProperty('--aya-word-fill');
  }
  standaloneWordElement=null;
 }
 window.__ayaPlayWordAudioAtPoint=async function(clientX,clientY){
  if(!enabled||!isWordColorReader(selectedReader)||!getVisiblePageElement())return false;
  const words=layer.querySelectorAll('g.word[data-word-key]');
  let target=null;
  for(const el of words){
   const r=el.getBoundingClientRect();
   if(clientX>=r.left&&clientX<=r.right&&clientY>=r.top&&clientY<=r.bottom){target=el;break;}
  }
  if(!target)return false;
  const match=String(target.getAttribute('data-word-key')||'').match(/^(\d+):(\d+):(\d+)$/);
  if(!match)return false;
  const url='https://audio.qurancdn.com/wbw/'+match.slice(1).map(n=>String(Number(n)).padStart(3,'0')).join('_')+'.mp3';
  try{
   if(ayaWordAudio){ayaWordAudio.pause();ayaWordAudio.removeAttribute('src');ayaWordAudio.load();}
   clearStandaloneWord();
   audio.pause();
   ayaWordAudio=new Audio(url);
   ayaWordAudio.preload='auto';
   ayaWordAudio.addEventListener('ended',clearStandaloneWord,{once:true});
   ayaWordAudio.addEventListener('error',clearStandaloneWord,{once:true});
   await ayaWordAudio.play();
   standaloneWordElement=target;
   // صوت الكلمة المستقل يلوّن الكلمة نفسها بالأزرق، لا يكتفي بإضافة ظل حولها.
   target.style.setProperty('--aya-word-fill','#1687ff');
   target.classList.add('aya-word-active');
   return true;
  }catch(err){
   clearStandaloneWord();
   console.warn('[Aya standalone word audio]',url,err);
   return false;
  }
 };
 function syncWord(){
  if(!enabled||!isWordColorReader(selectedReader))return;
  const mode=typeof highlightMode!=='undefined'?highlightMode:'word-color';
  // تمييز الكلمة يعمل مع التلوين والتظليل ووضع الكلمة فقط.
  // يتوقف فقط عند اختيار «بدون تمييز».
  if(!wordHighlightEnabled||audio.paused||!wordRanges.size){clearWord();return;}
  const t=audio.currentTime*1000-150;let found='',latestStart=-1;
  // صفحات أواخر المصحف تضم عدة سور قصيرة؛ أزمنة كل سورة تبدأ من الصفر،
  // لذلك لا نسمح بمقارنة توقيتات سور مختلفة أثناء تشغيل سورة واحدة.
  const playingSurah=Number(currentAudioSurah||timingSurahLoaded||0);
  if(!playingSurah){clearWord();return;}
  for(const [key,ranges] of wordRanges){
   for(const r of ranges){
    if(Number(r[2])!==playingSurah)continue;
    if(t>=r[0]&&t<r[1]&&r[0]>=latestStart){latestStart=r[0];found=key;}
   }
  }
  if(found!==activeWord){clearWord();activeWord=found;}
  if(found){
   const el=layer.querySelector('g.word[data-word-key="'+found+'"]');
   if(el){
    let wordColor='transparent';
    try{
     if(mode==='word-only')wordColor=typeof highlightColor!=='undefined'?highlightColor:(localStorage.getItem('highlightColor')||'transparent');
     else if(typeof getAyahDisplayColor==='function')wordColor=getAyahDisplayColor()||localStorage.getItem('highlightColor')||'transparent';
    }catch(e){}
    // Preserve the original word appearance: existing fill with the blue outline.
    el.style.setProperty('--aya-word-fill',wordColor);
    el.classList.add('aya-word-active');
   }
  }
 }
 let wordFrame=0;
 function trackWordFrame(){
  if(!enabled||audio.paused){wordFrame=0;return;}
  syncWord();wordFrame=requestAnimationFrame(trackWordFrame);
 }
 // أداة تشخيص مؤقتة لمقارنة موضع آية 2:1 مع كلمة 2:1:1 دون تغيير الرسم أو التلوين.
 window.__ayaDiagnoseOpeningWordAlignment=function(){
  const wordSvg=layer.querySelector('svg');
  const word=wordSvg&&wordSvg.querySelector('g.word[data-word-key="2:1:1"]');
  const ayahLayer=document.getElementById('ayahHighlightLayer');
  const ayahPoly=ayahLayer&&ayahLayer.querySelector('polygon');
  const pageEl=getVisiblePageElement();
  function rect(el){
   if(!el)return null;
   const r=el.getBoundingClientRect();
   return {left:+r.left.toFixed(2),top:+r.top.toFixed(2),width:+r.width.toFixed(2),height:+r.height.toFixed(2),right:+r.right.toFixed(2),bottom:+r.bottom.toFixed(2)};
  }
  function box(el){
   if(!el||typeof el.getBBox!=='function')return null;
   try{const b=el.getBBox();return {x:+b.x.toFixed(2),y:+b.y.toFixed(2),width:+b.width.toFixed(2),height:+b.height.toFixed(2)};}catch(e){return null;}
  }
  const result={
   page:Number(currentPage)||null,
   visiblePageRect:rect(pageEl),
   pageNaturalSize:pageEl?{width:pageEl.naturalWidth||null,height:pageEl.naturalHeight||null}:null,
   wordLayerRect:rect(layer),
   wordSvgViewBox:wordSvg&&wordSvg.getAttribute('viewBox'),
   wordSvgRect:rect(wordSvg),
   wordKey:'2:1:1',
   wordLocalBBox:box(word),
   wordClientRect:rect(word),
   ayahLayerRect:rect(ayahLayer),
   ayahSvgViewBox:ayahLayer&&ayahLayer.getAttribute('viewBox'),
   ayahPolygonLocalBBox:box(ayahPoly),
   ayahPolygonClientRect:rect(ayahPoly),
   note:'للحصول على حدود آية 2:1، شغّل الآية الأولى حتى يظهر مضلع التظليل ثم نفّذ هذا الفحص.'
  };
  console.table(result);
  return result;
 };
 function updateWordPage(){
  const p=pageNumber();
  pageArea.classList.toggle('aya-opening-pages',p<=2&&!isMadinahActive());
  if(!enabled)return;
  if(p!==activePage){loadWordsForPage(p);preloadWordData(p);}
  align();
 }
 async function prepareSurah(surah){
  const token=++prepareToken;
  const readerKey=selectedReader;
  const data=await getRecitation(surah,readerKey);
  if(!enabled||token!==prepareToken||selectedReader!==readerKey)return;
  return data;
 }
 function logAudioSourceCheck(reason){
  if(!enabled||!isQuranComReader(selectedReader))return;
  const readerKey=selectedReader,s=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
  const rec=recitationCache.get(recitationCacheKey(readerKey,s));
  const expected=rec&&typeof rec.then!=='function'?rec.url:'لم تجهز بيانات Quran.com بعد';
  const actual=audio.currentSrc||audio.src||'لا يوجد مصدر';
  console.info('[Aya word audio check]',{
   reason:reason,
   surah:s,
   actualAudioUrl:actual,
   expectedQuranComUrl:expected,
   matches:typeof expected==='string'&&expected!=='لم تجهز بيانات Quran.com بعد'&&actual===expected
  });
 }
 audio.addEventListener('loadedmetadata',()=>logAudioSourceCheck('loadedmetadata'));
 audio.addEventListener('canplay',()=>logAudioSourceCheck('canplay'));
 function enable(){
  const timingSupported=isQuranComReader(selectedReader);
  if(timingSupported&&(typeof window.getAudioUrl!=='function'||typeof window.updateAudioSource!=='function'||typeof window.fetchTimingForSurah!=='function'||typeof window.loadTimingForCurrentSurah!=='function')) {alert('تعذر ربط وضع الكلمات بالمشغل الأساسي.');return;}
  enabled=true;
  if(timingSupported){
  originalGetAudioUrl=window.getAudioUrl;
  originalUpdateAudioSource=window.updateAudioSource;
  originalFetchTiming=window.fetchTimingForSurah;
  originalLoadTiming=window.loadTimingForCurrentSurah;
  originalSyncHighlight=window.syncHighlight;
  window.getAudioUrl=function(readerKey,page,surah){
   if(enabled&&isQuranComReader(readerKey)){
    const item=recitationCache.get(recitationCacheKey(readerKey,Number(surah||getSurahNumberForPage(page))));
    if(item&&typeof item.then==='function')return originalGetAudioUrl(readerKey,page,surah);
    if(item&&item.url)return item.url;
   }
   return originalGetAudioUrl.apply(this,arguments);
  };
  window.fetchTimingForSurah=async function(surah){
   const base=await originalFetchTiming.apply(this,arguments);
   if(!enabled||!isQuranComReader(selectedReader))return base;
   if(!Array.isArray(base)||!base.length)return [];
   try{
    const rec=await getRecitation(surah,selectedReader),bounds=verseBounds(rec);
    // نستخدم بيانات MP3Quran كفهرس بنيوي للآيات والصفحات فقط؛
    // أوقات البداية والنهاية تأتي حصراً من Quran.com، ولا نعيد أي آية بلا توقيت منه.
    return base.map(item=>{
     const ayah=quranAyahNumber(item,surah);
     const b=ayah?bounds.get(Number(surah)+':'+ayah):null;
     return b?Object.assign({},item,b,{_surah:Number(surah)}):null;
    }).filter(Boolean);
   }catch(e){console.warn('[Aya Quran.com verse timing]',e);return [];}
  };
  let quranTimingLoadToken=0;
  window.loadTimingForCurrentSurah=async function(){
   if(!enabled||!isQuranComReader(selectedReader))return originalLoadTiming.apply(this,arguments);
   const token=++quranTimingLoadToken;
   const s=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
   timingLoading=true;
   timingSurahLoaded=s;
   currentTiming=[];
   try{
    // نأخذ بنية الآيات والصفحات فقط، ولا نشغّل محمّل التوقيت الأصلي
    // لأنه يطلب توقيت MP3Quran مباشرة من داخل الدالة الأصلية.
    const readerKey=selectedReader;
    const [base,rec]=await Promise.all([originalFetchTiming.call(this,s),getRecitation(s,readerKey)]);
    if(!enabled||selectedReader!==readerKey||!isQuranComReader(readerKey)||token!==quranTimingLoadToken)return;
    const bounds=verseBounds(rec);
    currentTiming=(Array.isArray(base)?base:[]).map(item=>{
     const ayah=quranAyahNumber(item,s);
     const b=ayah?bounds.get(s+':'+ayah):null;
     return b?Object.assign({},item,b,{_surah:s}):null;
    }).filter(Boolean);
    if(typeof loadPageHitTiming==='function')loadPageHitTiming(currentPage);
    if(typeof positionHighlightLayer==='function')positionHighlightLayer();
    if(typeof syncHighlight==='function')syncHighlight();
   }catch(e){
    if(token===quranTimingLoadToken){currentTiming=[];console.warn('[Aya Quran.com current timing]',e);}
   }finally{
    if(token===quranTimingLoadToken)timingLoading=false;
   }
  };
  window.syncHighlight=function(){
   syncWordOnlyLayerMode();
   originalSyncHighlight.apply(this,arguments);
   if(enabled){try{syncWord();}catch(e){}}
  };
  window.updateAudioSource=async function(keepPosition=false,options={}){
   if(!enabled||!isQuranComReader(selectedReader))return originalUpdateAudioSource.apply(this,arguments);
   const s=Number(options.surahNumber||currentAudioSurah||getSurahNumberForPage(currentPage));
   try{
    await prepareSurah(s);
    if(!enabled||!isQuranComReader(selectedReader))return;
    const result=await originalUpdateAudioSource.call(this,keepPosition,options);
    setTimeout(()=>logAudioSourceCheck('after-updateAudioSource'),300);
    return result;
   }catch(e){console.warn('[Aya Quran.com audio unavailable; MP3Quran fallback blocked]',e);return false;}
  };
  timingHooksInstalled=true;
  }
  if(isWordColorReader(selectedReader)){
   layer.classList.add('active');
   loadWordsForPage(pageNumber());
   preloadWordData(pageNumber());
  }else{
   layer.classList.remove('active');layer.replaceChildren();wordRanges.clear();clearWord();
  }
  // تبديل نمط المصحف لا يغيّر ملف الصوت؛ مصدر Quran.com موحّد أصلاً
  // للقراء المدعومين، وإعادة تحميله هنا كانت تعيد التشغيل من البداية.
 }
 function disable(refreshAudio=true){
  if(!enabled)return;
  enabled=false;timingHooksInstalled=false;prepareToken++;pageToken++;layer.classList.remove('active');clearWord();wordRanges.clear();
  if(originalGetAudioUrl)window.getAudioUrl=originalGetAudioUrl;
  if(originalUpdateAudioSource)window.updateAudioSource=originalUpdateAudioSource;
  if(originalFetchTiming)window.fetchTimingForSurah=originalFetchTiming;
  if(originalLoadTiming)window.loadTimingForCurrentSurah=originalLoadTiming;
  if(originalSyncHighlight)window.syncHighlight=originalSyncHighlight;
  const wasPlaying=!audio.paused;
  if(refreshAudio&&originalUpdateAudioSource)originalUpdateAudioSource.call(window,true,{autoContinue:wasPlaying,surahNumber:Number(currentAudioSurah||getSurahNumberForPage(currentPage))});
 }
 function refreshWordToggleButton(){
  const button=document.querySelector('#highlightSettingsOverlay [data-word-color-toggle]');
  if(button){
   const available=isWordColorReader(selectedReader);
   button.hidden=!available;
   button.style.display=available?'':'none';
   button.textContent=wordHighlightEnabled?'🔵 تمييز الكلمة: مفعّل':'⚪ تمييز الكلمة: متوقف';
   button.classList.toggle('active',wordHighlightEnabled);
  }
 }
 // تلوين الكلمات متاح في المصحف العادي ومصحف المدينة.
 const mushafModeObserver=new MutationObserver(()=>{
  refreshWordToggleButton();
  if(AUTO_ENABLE_WORD_COLOR&&!enabled)enable();
  else if(enabled){align();loadWordsForPage(pageNumber());}
 });
 mushafModeObserver.observe(madinahLayer,{attributes:true,attributeFilter:['class']});
 document.addEventListener('click',function(e){
  const toggle=e.target&&e.target.closest&&e.target.closest('#highlightSettingsOverlay [data-word-color-toggle]');
  if(toggle&&isWordColorReader(selectedReader)){
   wordHighlightEnabled=!wordHighlightEnabled;
   localStorage.setItem('ayaWordHighlightEnabled',wordHighlightEnabled?'1':'0');
   refreshWordToggleButton();
   syncWord();
   return;
  }
  const option=e.target&&e.target.closest&&e.target.closest('#highlightSettingsOverlay [data-highlight-mode]');
  if(!option)return;
  const selected=option.dataset.highlightMode;
  try{
   highlightMode=selected;
   localStorage.setItem('highlightMode',selected);
   if(typeof refreshHighlightSettingsUI==='function')refreshHighlightSettingsUI();
   syncWordOnlyLayerMode();
   if(typeof syncHighlight==='function')syncHighlight();
  }catch(err){console.warn('[Aya highlight mode]',err);}
 },true);
 refreshWordToggleButton();
 syncWordOnlyLayerMode();
 window.__ayaWordColorReaderChanged=function(){
  // لا تسمح ببقاء نطاقات أو كلمة القارئ السابق بعد تبديل القارئ.
  prepareToken++;
  pageToken++;
  wordRanges.clear();
  clearWord();
  activePage=0;
  layer.style.visibility='hidden';

  // انتظر انتهاء معالج المشغل الأساسي كي يحدّث currentAudioSurah أولاً.
  requestAnimationFrame(()=>{
   if(isQuranComReader(selectedReader)&&!timingHooksInstalled){
    if(enabled)disable(false);
    enable();
    return;
   }
   if(!enabled&&AUTO_ENABLE_WORD_COLOR){
    enable();
    return;
   }
   if(enabled&&isWordColorReader(selectedReader)){
    layer.classList.add('active');
    loadWordsForPage(pageNumber());
    preloadWordData(pageNumber());
   }else if(enabled){layer.classList.remove('active');layer.replaceChildren();wordRanges.clear();clearWord();}
  });
 };
 // واجهة للمشغل الأساسي: تجهّز تسجيل القارئ قبل طلب الرابط بشكل متزامن.
 window.__ayaPrepareQuranComReader=async function(readerKey,surah){
  if(!isQuranComReader(readerKey))return null;
  return getRecitation(Number(surah||currentAudioSurah||getSurahNumberForPage(currentPage)),readerKey);
 };
 // هؤلاء القراء يستخدمون حصراً تسجيل Quran.com المتوافق مع توقيت الكلمات.
 // لا يُسمح بملفات MP3Quran أو النسخ المحلية القديمة لهؤلاء القراء.
 window.__ayaQuranComOnlyReader=isQuranComReader;
 // مصدر الصوت والتوقيت موحّد من Quran.com للقراء الذين ثبت توفر segments لهم.
 const baseGetAudioUrl=window.getAudioUrl;
 const baseUpdateAudioSource=window.updateAudioSource;
 if(typeof baseGetAudioUrl==='function'&&typeof baseUpdateAudioSource==='function'){
  window.getAudioUrl=function(readerKey,page,surah){
   if(isQuranComReader(readerKey)){
    const item=recitationCache.get(recitationCacheKey(readerKey,Number(surah||getSurahNumberForPage(page))));
    // لا نسمح بالرجوع إلى MP3Quran لأي قارئ مدعوم؛ ننتظر رابط Quran.com.
    if(item&&typeof item.then!=='function'&&item.url)return item.url;
    return "";
   }
   return baseGetAudioUrl.apply(this,arguments);
  };
  window.updateAudioSource=async function(keepPosition=false,options={}){
   const readerKey=selectedReader;
   if(!isQuranComReader(readerKey))return baseUpdateAudioSource.apply(this,arguments);
   const s=Number(options.surahNumber||currentAudioSurah||getSurahNumberForPage(currentPage));
   try{
    await getRecitation(s,readerKey);
    if(selectedReader!==readerKey)return false;
    return baseUpdateAudioSource.call(this,keepPosition,options);
   }catch(e){
    // فشل Quran.com يعني عدم تشغيل مصدر بديل مختلف التوقيت.
    console.error('[Aya Quran.com audio unavailable]',readerKey,s,e);
    return false;
   }
  };
  // صحّح مصدر الصوت الأول بعد تحميل هذا الملف؛ فالتهيئة الأساسية قد تكون
  // حمّلت ملف MP3Quran قبل تثبيت ربط Quran.com في هذه الإضافة.
  if(isQuranComReader(selectedReader)){
   const startupReader=selectedReader;
   const startupSurah=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
   setTimeout(()=>{
    if(selectedReader!==startupReader||!isQuranComReader(startupReader))return;
    window.updateAudioSource(true,{autoContinue:!audio.paused,surahNumber:startupSurah});
   },0);
  }
 }


 // مزامنة توقيت الآيات من نفس تسجيل Quran.com لجميع القراء المدعومين،
 // سواء كان وضع تمييز الكلمات مفعّلاً أم لا.
 const baseAyahTimingFetch=window.fetchTimingForSurah;
 const baseAyahTimingLoad=window.loadTimingForCurrentSurah;
 let quranComAyahTimingToken=0;
 function mapQuranComAyahTiming(items,surah,recitation){
  const bounds=verseBounds(recitation);
  return (Array.isArray(items)?items:[]).map(item=>{
   const ayah=quranAyahNumber(item,surah);
   const timing=ayah?bounds.get(Number(surah)+':'+ayah):null;
   return timing?Object.assign({},item,timing,{_surah:Number(surah)}):null;
  }).filter(Boolean);
 }
 if(typeof baseAyahTimingFetch==='function'&&typeof baseAyahTimingLoad==='function'){
  window.fetchTimingForSurah=async function(surah){
   const readerKey=selectedReader;
   const base=await baseAyahTimingFetch.call(this,surah);
   if(!isQuranComReader(readerKey))return base;
   try{
    const rec=await getRecitation(Number(surah),readerKey);
    if(selectedReader!==readerKey)return [];
    return mapQuranComAyahTiming(base,surah,rec);
   }catch(error){
    console.error('[Aya Quran.com ayah timing unavailable]',readerKey,surah,error);
    return [];
   }
  };
  window.loadTimingForCurrentSurah=async function(){
   const readerKey=selectedReader;
   if(!isQuranComReader(readerKey))return baseAyahTimingLoad.apply(this,arguments);
   const token=++quranComAyahTimingToken;
   const surah=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
   timingLoading=true;
   timingSurahLoaded=surah;
   currentTiming=[];
   try{
    const [base,rec]=await Promise.all([
     baseAyahTimingFetch.call(this,surah),
     getRecitation(surah,readerKey)
    ]);
    if(token!==quranComAyahTimingToken||selectedReader!==readerKey)return;
    currentTiming=mapQuranComAyahTiming(base,surah,rec);
    if(typeof loadPageHitTiming==='function')loadPageHitTiming(currentPage);
    if(typeof positionHighlightLayer==='function')positionHighlightLayer();
    if(typeof syncHighlight==='function')syncHighlight();
   }catch(error){
    if(token===quranComAyahTimingToken){
     currentTiming=[];
     console.error('[Aya Quran.com current ayah timing]',readerKey,surah,error);
    }
   }finally{
    if(token===quranComAyahTimingToken)timingLoading=false;
   }
  };
 }

 audio.addEventListener('timeupdate',syncWord);
 audio.addEventListener('seeked',syncWord);
 audio.addEventListener('play',()=>{if(!wordFrame)wordFrame=requestAnimationFrame(trackWordFrame);});
 audio.addEventListener('pause',()=>{if(wordFrame){cancelAnimationFrame(wordFrame);wordFrame=0;}syncWord();});
 setInterval(updateWordPage,350);
 // حمّل تسجيل Quran.com قبل معالج تبديل القارئ المتزامن في المشغل الأساسي.
 const readerSelect=document.getElementById('readerSelect');
 if(readerSelect){
  const preloadCurrentSurah=()=>preloadRecitersForSurah(Number(currentAudioSurah||getSurahNumberForPage(currentPage)));
  readerSelect.addEventListener('focus',preloadCurrentSurah,{passive:true});
  readerSelect.addEventListener('pointerdown',preloadCurrentSurah,{passive:true});
 }
 if(readerSelect&&typeof readerSelect.onchange==='function'){
  const originalReaderChange=readerSelect.onchange;
  readerSelect.onchange=async function(event){
   const nextReader=this.value;
   if(isQuranComReader(nextReader)){
    const s=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
    try{await getRecitation(s,nextReader);}catch(err){console.warn('[Aya Quran.com reader preload]',nextReader,s,err);}
   }
   return originalReaderChange.call(this,event);
  };
 }
 // يبدأ وضع الكلمات تلقائياً عند اختيار أي قارئ مدعوم في المصحفين.
 setInterval(()=>{
  if(AUTO_ENABLE_WORD_COLOR&&!enabled)enable();
 },500);
 window.addEventListener('resize',align);
})();
