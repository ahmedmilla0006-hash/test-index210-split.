/* وضع تلوين الكلمات باستخدام صوت Quran.com داخل مشغل آية الأساسي */
(function(){
 'use strict';
 const pageArea=document.getElementById('pageArea');
 const madinahLayer=document.getElementById('ayaMadinahLayer');
 const audio=document.getElementById('audio');
 if(!pageArea||!madinahLayer||!audio)return;

 const QURAN_COM_RECITER_IDS=Object.freeze({shatri:4,minshawi:9,afasy:7,sudais:3,hani:5,husary:6,abdulbasitMujawwad:1,shuraim:10,yasser:174});
 const QUA_WORD_TIMING_READERS=Object.freeze({
  afasyCaliforniaTrial:{slug:'mishary_rashid_al_afasy_2008_qdc',wordUrl:'data/qua/afasy-california/word_timestamps.json',verseUrl:'data/qua/afasy-california/verse_timestamps.json'},
  khalidJalil:{slug:'khalid_al_jaleel_mp3quran',wordUrl:'data/qua/khalid-jalil/word_timestamps.json',verseUrl:'data/qua/khalid-jalil/verse_timestamps.json'},
  yasser:{slug:'yasser_al_dosari_tarteel',wordUrl:'data/qua/yasser-dosari/word_timestamps.json',verseUrl:'data/qua/yasser-dosari/verse_timestamps.json'},
  ajmy:{slug:'ahmed_al_ajmi_mp3quran',wordUrl:'data/qua/ahmed-ajmi/word_timestamps.json',verseUrl:'data/qua/ahmed-ajmi/verse_timestamps.json'},
  idrees:{slug:'idrees_abkar_mp3quran',wordUrl:'data/qua/idrees-abkar/word_timestamps.json',verseUrl:'data/qua/idrees-abkar/verse_timestamps.json'},
  shatri:{slug:'abu_bakr_al_shatri_tarteel',wordUrl:'data/qua/shatri/word_timestamps.json',verseUrl:'data/qua/shatri/verse_timestamps.json'},
  afasy:{slug:'mishary_rashid_al_afasy_2008_qdc',wordUrl:'data/qua/afasy/word_timestamps.json',verseUrl:'data/qua/afasy/verse_timestamps.json'},
  minshawi:{slug:'mohammed_siddiq_al_minshawi_mp3quran',wordUrl:'data/qua/minshawi/word_timestamps.json',verseUrl:'data/qua/minshawi/verse_timestamps.json'},
  shuraim:{slug:'saud_al_shuraim_tarteel',wordUrl:'data/qua/shuraim/word_timestamps.json',verseUrl:'data/qua/shuraim/verse_timestamps.json'}
 });
 // هؤلاء القراء يعودون بالكامل إلى مصادر الصوت وتوقيت الآيات والتلوين الأصلية في التطبيق.
 const WORD_COLOR_EXCLUDED_READERS=new Set(['hani','sudais','abdulbasitMujawwad','yasser','shatri','afasy','minshawi','shuraim']);
 function isQuranComReader(readerKey){return Object.prototype.hasOwnProperty.call(QURAN_COM_RECITER_IDS,readerKey)&&!WORD_COLOR_EXCLUDED_READERS.has(readerKey);}
 function isQuaWordTimingReader(readerKey){return Object.prototype.hasOwnProperty.call(QUA_WORD_TIMING_READERS,readerKey);}
 function isWordColorReader(readerKey){return isQuranComReader(readerKey)||isQuaWordTimingReader(readerKey);}
 function recitationCacheKey(readerKey,surah){return String(readerKey)+':'+String(Number(surah));}
 const AUTO_ENABLE_WORD_COLOR=true;
 let wordHighlightEnabled=localStorage.getItem('ayaWordHighlightEnabled')!=='0';
 const ELEMENTS_BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
 const recitationCache=new Map(), pageCache=new Map();
 const quaWordRowsCache=new Map(),quaWordPromises=new Map();
 const quaVerseRowsCache=new Map(),quaVersePromises=new Map();
 let enabled=false, timingHooksInstalled=false, activeSurah=0, activePage=0, wordRanges=new Map(), activeWord='', activeAyah='';
 let pageToken=0, prepareToken=0, originalGetAudioUrl=null, originalUpdateAudioSource=null;
 let originalFetchTiming=null, originalLoadTiming=null, originalSyncHighlight=null;

const layer=document.createElement('div');
 layer.id='ayaWordColorLayer';
 layer.setAttribute('aria-hidden','true');
 pageArea.appendChild(layer);
 const style=document.createElement('style');
 style.textContent='html.aya-word-only-mode #ayahHighlightLayer{display:none!important;visibility:hidden!important}#ayaWordColorLayer{position:absolute;z-index:11;display:none;pointer-events:none;overflow:visible;background:transparent;mix-blend-mode:normal}#ayaWordColorLayer.active{display:block}#ayaWordColorLayer>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;background:transparent}#ayaWordColorLayer svg path{fill:transparent!important;stroke:transparent!important}#ayaWordColorLayer g.word.aya-ayah-active path,#ayaWordColorLayer g.word.aya-word-active path{fill:var(--aya-word-fill,currentColor)!important;stroke:transparent!important;stroke-width:0!important}';
 document.head.appendChild(style);

 function syncWordOnlyLayerMode(){
  const only=typeof highlightMode!=='undefined'&&highlightMode==='word-only';
  document.documentElement.classList.toggle('aya-word-only-mode',only);
  if(only&&typeof clearAyahHighlight==='function')clearAyahHighlight();
 }
 function pageNumber(){
  // أثناء التمرير المتصل، الصفحة النشطة تُستخرج من توقيت التلاوة لا من currentPage الثابت.
  if(pageArea.classList.contains('aya-auto-scroll-mode')){
   try{
    const item=typeof getActiveTiming==='function'?getActiveTiming():null;
    const page=item&&typeof pageFromTiming==='function'?Number(pageFromTiming(item)):0;
    if(page>=1&&page<=604)return page;
   }catch(e){}
  }
  return Math.max(1,Math.min(604,Number(currentPage)||1));
 }
 function isMadinahActive(){return madinahLayer.classList.contains('active')}
 function getVisiblePageElement(){
  if(pageArea.classList.contains('aya-auto-scroll-mode')){
   const track=document.getElementById('ayaAutoScrollTrack');
   const page=track&&track.querySelector('.aya-auto-scroll-page[data-page="'+pageNumber()+'"]');
   if(page)return page;
  }
  return isMadinahActive()?madinahLayer:document.getElementById('quranPage');
 }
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
  const openingStandardLineAdjustment=openingStandardPage?(pageNumber()===1?drawHeight*(2/15):(pageNumber()===2?drawHeight*(1.22/15):0)):0;
  layer.style.top=(drawTop-a.top+pageArea.scrollTop-pageArea.clientTop-openingStandardOffset+openingStandardLineAdjustment)+'px';
  layer.style.width=drawWidth+'px';
  layer.style.height=drawHeight+'px';
  layer.style.transform='none';

const madinahSvg=madinahLayer.querySelector('svg');
  const wordsSvg=layer.querySelector('svg');
  if(wordsSvg){
   wordsSvg.style.width='100%';
   wordsSvg.style.height='100%';
   wordsSvg.style.maxWidth='none';
   wordsSvg.style.maxHeight='none';
   wordsSvg.style.transition='none';
   if(isMadinahActive()&&madinahSvg&&!pageArea.classList.contains('aya-auto-scroll-mode')){
    // في العرض الثابت انسخ تحويل صفحة المدينة كما هو.
    wordsSvg.style.transform=madinahSvg.style.transform||'';
    wordsSvg.style.transformOrigin=madinahSvg.style.transformOrigin||'center top';
    wordsSvg.style.transformBox=madinahSvg.style.transformBox||'';
   }else if(isMadinahActive()&&pageArea.classList.contains('aya-auto-scroll-mode')){
    // صفحات التمرير لها تحجيمها المستقل؛ لا نرث تكبير طبقة المدينة المخفية.
    wordsSvg.style.transform='none';
    wordsSvg.style.transformOrigin='center top';
    wordsSvg.style.transformBox='view-box';
   }else if(openingStandardPage&&pageNumber()===1){
    // تكبير طبقة الكلمات رأسيًا حول السطر السابع مع تثبيته في مكانه.
    wordsSvg.style.transform='translate(0.6%, -0.25%) scale(1.47, 2.35)';
    wordsSvg.style.transformOrigin='center 46.6667%';
    wordsSvg.style.transformBox='view-box';
   }else if(openingStandardPage&&pageNumber()===2){
    // الصفحة الثانية من المصحف العادي: نفس إعدادات الصفحة الأولى الأخيرة.
    wordsSvg.style.transform='translate(0.6%, -0.25%) scale(1.47, 2.35)';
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
 // انتظر اكتمال رسم صفحة المصحف قبل إظهار طبقة الكلمات؛
 // أبعاد الصفحة قد تتغير بعد أول تحميل، بينما لا يتغير ملف إحداثيات الكلمات.
 function waitForPageLayout(){
  return new Promise(resolve=>{
   const page=getVisiblePageElement();
   const finish=()=>{
    let previous='',stable=0,frames=0;
    const sample=()=>{
     if(!pageArea.isConnected){resolve();return;}
     const r=page&&page.getBoundingClientRect();
     const current=r?[r.left,r.top,r.width,r.height].map(v=>Math.round(v*10)/10).join('|'):'';
     stable=current&&current===previous?stable+1:0;
     previous=current;
     frames++;
     if(stable>=2||frames>=24){align();resolve();return;}
     requestAnimationFrame(sample);
    };
    requestAnimationFrame(()=>requestAnimationFrame(sample));
   };
   if(page&&page.tagName==='IMG'&&!page.complete){
    page.addEventListener('load',finish,{once:true});
    page.addEventListener('error',finish,{once:true});
    setTimeout(finish,1200);
   }else if(page&&page.tagName==='IMG'&&typeof page.decode==='function'){
    page.decode().catch(()=>{}).finally(finish);
   }else finish();
  });
 }
 function scheduleOpeningAlignment(token){
  [80,200,450,800].forEach(delay=>setTimeout(()=>{
   if(token===pageToken&&enabled&&layer.classList.contains('active'))align();
  },delay));
 }
 function clearWord(){layer.querySelectorAll('.aya-word-active,.aya-ayah-active').forEach(e=>{e.classList.remove('aya-word-active','aya-ayah-active');e.style.removeProperty('--aya-word-fill');e.querySelectorAll('path').forEach(p=>{p.style.removeProperty('fill');p.style.removeProperty('fill-opacity')})});if(isAutoScrollMadinah())clearAutoScrollMadinahInk();activeWord='';activeAyah=''}
 async function getRecitation(surah,readerKey=selectedReader){
  const s=Number(surah);if(!s||!isQuranComReader(readerKey))return null;
  const reciterId=QURAN_COM_RECITER_IDS[readerKey],key=recitationCacheKey(readerKey,s);
  if(recitationCache.has(key))return recitationCache.get(key);
  const task=fetch('https://api.quran.com/api/v4/chapter_recitations/'+reciterId+'/'+s+'?segments=true',{headers:{Accept:'application/json'},cache:'no-store'})
   .then(async res=>{
    if(!res.ok)throw new Error('تعذر جلب تسجيل القارئ وتوقيتاته من Quran.com');
    const data=await res.json(),file=data.audio_file||{},timestamps=Array.isArray(file.timestamps)?file.timestamps:[];
    const hasWordSegments=timestamps.some(v=>Array.isArray(v.segments)&&v.segments.some(seg=>Array.isArray(seg)&&seg.length>=3&&Number.isFinite(Number(seg[1]))&&Number.isFinite(Number(seg[2]))&&Number(seg[2])>Number(seg[1])));
    // وجود التسجيل يكفي لتوقيت الآيات؛ توقيت الكلمات ميزة إضافية قد لا يوفرها Quran.com لكل سورة.
    if(!file.audio_url)throw new Error('لا يوجد رابط صوت لهذا التسجيل');
    return {url:file.audio_url,timestamps,hasWordSegments,readerKey,reciterId,audioFileId:file.id||null};
   })
   .then(data=>{recitationCache.set(key,data);try{const urls=window.__ayaQuranComAudioUrls||(window.__ayaQuranComAudioUrls=Object.create(null));urls[recitationCacheKey(readerKey,s)]=data.url;}catch(e){}return data;})
   .catch(err=>{recitationCache.delete(key);throw err;});
  recitationCache.set(key,task);return task;
 }
 // بيانات QUA تُضمَّن داخل APK وقت البناء فقط، ولا تُنشر على Pages أو في المستودع.
 async function getQuaWordRowsBySurah(readerKey=selectedReader){
  const config=QUA_WORD_TIMING_READERS[readerKey];
  if(!config)throw new Error('لا توجد إعدادات توقيت QUA لهذا القارئ');
  if(quaWordRowsCache.has(readerKey))return quaWordRowsCache.get(readerKey);
  if(!quaWordPromises.has(readerKey)){
   const task=fetch(config.wordUrl,{cache:'force-cache'}).then(async res=>{
    if(!res.ok)throw new Error('بيانات توقيتات الكلمات QUA غير موجودة داخل حزمة التطبيق');
    const data=await res.json();
    if(data.format_version!==1||data.source_slug!==config.slug||!Array.isArray(data.rows)||data.rows.length<6200)throw new Error('صيغة بيانات توقيتات الكلمات QUA غير صالحة للقارئ '+readerKey);
    const grouped=new Map(),refs=new Set();
    for(const row of data.rows){
     if(!Array.isArray(row)||row.length<2||!Array.isArray(row[1]))continue;
     const ref=String(row[0]||''),match=ref.match(/^([0-9]+):([0-9]+)$/);
     if(!match)continue;
     const surah=Number(match[1]);refs.add(ref);
     if(!grouped.has(surah))grouped.set(surah,[]);
     grouped.get(surah).push([ref,row[1]]);
    }
    if(grouped.size!==114||refs.size!==6236)throw new Error('تغطية توقيتات الكلمات QUA لا تشمل الآيات الـ6236');
    quaWordRowsCache.set(readerKey,grouped);return grouped;
   }).catch(error=>{quaWordPromises.delete(readerKey);throw error;});
   quaWordPromises.set(readerKey,task);
  }
  return quaWordPromises.get(readerKey);
 }
 async function getQuaVerseRowsBySurah(readerKey=selectedReader){
  const config=QUA_WORD_TIMING_READERS[readerKey];
  if(!config)throw new Error('لا توجد إعدادات توقيت QUA لهذا القارئ');
  if(quaVerseRowsCache.has(readerKey))return quaVerseRowsCache.get(readerKey);
  if(!quaVersePromises.has(readerKey)){
   const task=fetch(config.verseUrl,{cache:'force-cache'}).then(async res=>{
    if(!res.ok)throw new Error('بيانات توقيتات الآيات QUA غير موجودة داخل حزمة التطبيق');
    const data=await res.json();
    if(data.format_version!==1||data.source_slug!==config.slug||!Array.isArray(data.rows)||data.rows.length!==6236)throw new Error('صيغة أو تغطية توقيتات آيات QUA غير صالحة للقارئ '+readerKey);
    const grouped=new Map(),refs=new Set();
    for(const row of data.rows){
     if(!Array.isArray(row)||row.length<3)continue;
     const ref=String(row[0]||''),match=ref.match(/^([0-9]+):([0-9]+)$/);
     const start=Number(row[1]),end=Number(row[2]);
     if(!match||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)continue;
     const surah=Number(match[1]);if(refs.has(ref))throw new Error('تكرار توقيت الآية '+ref);refs.add(ref);
     if(!grouped.has(surah))grouped.set(surah,[]);
     grouped.get(surah).push([ref,Number(match[2]),start,end]);
    }
    if(grouped.size!==114||refs.size!==6236)throw new Error('تغطية توقيتات الآيات لا تطابق القرآن كاملاً');
    quaVerseRowsCache.set(readerKey,grouped);return grouped;
   }).catch(error=>{quaVersePromises.delete(readerKey);throw error;});
   quaVersePromises.set(readerKey,task);
  }
  return quaVersePromises.get(readerKey);
 }
 function mapQuaVerseTiming(surah,base,grouped){
  const s=Number(surah),geometryByAyah=new Map();
  for(const item of (Array.isArray(base)?base:[])){
   const ayah=quranAyahNumber(item,s);
   if(ayah&&!geometryByAyah.has(ayah))geometryByAyah.set(ayah,item);
  }
  const rows=grouped.get(s)||[];
  return rows.map(row=>{
   const template=geometryByAyah.get(row[1]);
   if(!template)return null;
   return Object.assign({},template,{
    ayah:row[1],
    start_time:row[2],
    end_time:row[3],
    _surah:s
   });
  }).filter(Boolean);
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
  const match=key.match(/^([0-9]+):([0-9]+)$/);
  if(match&&Number(match[1])===Number(surah))return Number(match[2]);
  return 0;
 }
 function verseBounds(recitation){
  const out=new Map();
  for(const verse of recitation.timestamps||[]){
   let start=Infinity,end=0;
   // الأفضلية لمقاطع الكلمات من التسجيل نفسه إن توفرت.
   for(const seg of verse.segments||[]){if(!Array.isArray(seg)||seg.length<3)continue;const a=Number(seg[1]),b=Number(seg[2]);if(Number.isFinite(a)&&Number.isFinite(b)&&b>a){start=Math.min(start,a);end=Math.max(end,b);}}
   // بعض تسجيلات Quran.com (ومنها الشاطري في مريم) توفر توقيت الآية فقط.
   // نستخدم timestamp_from/to من نفس التسجيل دون طلب مصدر توقيت بديل.
   if(!(Number.isFinite(start)&&end>start)){
    const a=Number(verse.timestamp_from),b=Number(verse.timestamp_to);
    if(Number.isFinite(a)&&Number.isFinite(b)&&b>a){start=a;end=b;}
   }
   const verseKey=String(verse.verse_key||'');
   if(verseKey&&Number.isFinite(start)&&end>start)out.set(verseKey,{start_time:start,end_time:end});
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
  if(isQuaWordTimingReader(readerKey)){getQuaWordRowsBySurah(readerKey).catch(err=>console.warn('[Aya QUA word data preload]',err));return;}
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
   if(isQuaWordTimingReader(readerKey)){
    const grouped=await getQuaWordRowsBySurah(readerKey);
    if(token!==pageToken||!enabled||selectedReader!==readerKey)return;
    const pageKeys=new Set(keys);
    for(const s of surahs){
     for(const row of grouped.get(s)||[]){
      const ref=row[0],segments=row[1];
      for(const seg of segments){
       if(!Array.isArray(seg)||seg.length<3)continue;
       const key=ref+':'+String(Number(seg[0]));
       if(!pageKeys.has(key))continue;
       const start=Number(seg[1]),end=Number(seg[2]);
       if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
        if(!wordRanges.has(key))wordRanges.set(key,[]);
        wordRanges.get(key).push([start,end,s]);
       }
      }
     }
    }
   }
   const recitations=isQuranComReader(readerKey)?await Promise.all(surahs.map(async s=>[
    s,
    s===primarySurah&&primaryRecitation?primaryRecitation:await getRecitation(s,readerKey)
   ])):[];
   if(token!==pageToken||!enabled||selectedReader!==readerKey)return;
   const bySurah=new Map(recitations);
   // تبقى توقيتات Quran.com مستقلة تماماً عن بيانات QUA.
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
   // صفحات المدينة داخل مسار التمرير تُرسم بإطار الصفحة الأصلي؛ نمدّ طبقة
   // مسارات الكلمات إلى الإطار نفسه حتى تتطابق إحداثياتها مع SVG المدينة.
   const autoScrollMadinah=isMadinahActive()&&pageArea.classList.contains('aya-auto-scroll-mode');
   svg.setAttribute('preserveAspectRatio', (openingStandard||autoScrollMadinah) ? 'none' : 'xMidYMid meet');
   layer.replaceChildren(svg);
   if(autoScrollMadinah)layer.style.visibility='hidden';
   await waitForPageLayout();
   if(token!==pageToken||!enabled||selectedReader!==readerKey)return;
   align();
   layer.style.visibility=autoScrollMadinah?'hidden':'';
   scheduleOpeningAlignment(token);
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
 // Native Madinah auto-scroll word coloring on the moving page SVG.
  function isAutoScrollMadinah(){return isMadinahActive()&&pageArea.classList.contains('aya-auto-scroll-mode');}
  function clearAutoScrollMadinahInk(){const track=document.getElementById('ayaAutoScrollTrack');if(track)track.querySelectorAll('.aya-auto-scroll-word-ink').forEach(node=>node.remove());}
  function renderAutoScrollMadinahWord(ayahKey,wordKey,color){
   const track=document.getElementById('ayaAutoScrollTrack'),pageNo=pageNumber();
   const box=track&&track.querySelector('.aya-auto-scroll-page[data-page="'+pageNo+'"]');
   const pageSvg=box&&box.querySelector(':scope > svg'),wordSvg=layer.querySelector('svg');
   if(!pageSvg||!wordSvg||!ayahKey||!wordKey)return;
   const drawing=Array.from(pageSvg.children).find(node=>node.localName==='g');if(!drawing)return;
   const parts=String(ayahKey).split(':').map(Number);if(parts.length!==2)return;
   const polygon=pageSvg.querySelector('.ayahPolygon[surah="'+parts[0]+'"][ayah="'+parts[1]+'"]');
   const word=wordSvg.querySelector('g.word[data-word-key="'+wordKey+'"]');if(!polygon||!word)return;
   let wb,svb,pvb;
   try{
    wb=word.getBBox();
    const wa=String(wordSvg.getAttribute('viewBox')||'0 0 345 550').trim().split(/[ ,]+/).map(Number);
    const pa=String(pageSvg.getAttribute('viewBox')||box.dataset.viewBox||'0 0 456 672').trim().split(/[ ,]+/).map(Number);
    if(wa.length!==4||pa.length!==4||!wa.every(Number.isFinite)||!pa.every(Number.isFinite)||!wa[2]||!wa[3])return;
    svb={x:wa[0],y:wa[1],w:wa[2],h:wa[3]};pvb={x:pa[0],y:pa[1],w:pa[2],h:pa[3]};
   }catch(e){return;}
   if(!wb||!wb.width||!wb.height)return;
   const rect={x:pvb.x+(wb.x-svb.x)/svb.w*pvb.w,y:pvb.y+(wb.y-svb.y)/svb.h*pvb.h,width:wb.width/svb.w*pvb.w,height:wb.height/svb.h*pvb.h};
   clearAutoScrollMadinahInk();
   const ns='http://www.w3.org/2000/svg';let defs=pageSvg.querySelector(':scope > defs');
   if(!defs){defs=document.createElementNS(ns,'defs');pageSvg.insertBefore(defs,pageSvg.firstChild);}
   const id='ayaAutoWordInk'+pageNo;
   [id+'Ayah',id+'Word',id+'Filter'].forEach(key=>{const oldNode=defs.querySelector('#'+key);if(oldNode)oldNode.remove();});
   const clipAyah=document.createElementNS(ns,'clipPath');clipAyah.setAttribute('id',id+'Ayah');clipAyah.setAttribute('clipPathUnits','userSpaceOnUse');
   const ayahShape=document.createElementNS(ns,'path');ayahShape.setAttribute('d',polygon.getAttribute('d')||'');clipAyah.appendChild(ayahShape);defs.appendChild(clipAyah);
   const clipWord=document.createElementNS(ns,'clipPath');clipWord.setAttribute('id',id+'Word');clipWord.setAttribute('clipPathUnits','userSpaceOnUse');
   const wordShape=document.createElementNS(ns,'rect');wordShape.setAttribute('x',rect.x);wordShape.setAttribute('y',rect.y);wordShape.setAttribute('width',rect.width);wordShape.setAttribute('height',rect.height);clipWord.appendChild(wordShape);defs.appendChild(clipWord);
   const filter=document.createElementNS(ns,'filter');filter.setAttribute('id',id+'Filter');
   const matrix=document.createElementNS(ns,'feColorMatrix');matrix.setAttribute('type','matrix');
   const hex=String(color||'#168443').replace('#',''),rgb=/^[0-9a-fA-F]{6}$/.test(hex)?[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255):[.086,.518,.263];
   matrix.setAttribute('values','0.299 0.587 0.114 0 '+rgb[0]+' 0.299 0.587 0.114 0 '+rgb[1]+' 0.299 0.587 0.114 0 '+rgb[2]+' 0 0 0 1 0');filter.appendChild(matrix);defs.appendChild(filter);
   const makeInk=function(clipId){const g=document.createElementNS(ns,'g');g.classList.add('aya-auto-scroll-word-ink');g.setAttribute('filter','url(#'+id+'Filter)');g.setAttribute('clip-path','url(#'+clipId+')');g.appendChild(drawing.cloneNode(true));return g;};
   pageSvg.insertBefore(makeInk(id+'Ayah'),polygon);pageSvg.insertBefore(makeInk(id+'Word'),polygon);
  }
  function syncWord(){
   if(!enabled||!isWordColorReader(selectedReader))return;
   if(!wordHighlightEnabled||audio.paused||!wordRanges.size){clearWord();return;}
   const t=audio.currentTime*1000-150;let found='',latestStart=-1;
   const playingSurah=Number(currentAudioSurah||timingSurahLoaded||0);
   if(!playingSurah){clearWord();return;}
   for(const [key,ranges] of wordRanges){
    for(const r of ranges){
     if(Number(r[2])!==playingSurah)continue;
     if(t>=r[0]&&t<r[1]&&r[0]>=latestStart){latestStart=r[0];found=key;}
    }
   }
   if(!found){if(activeWord||activeAyah)clearWord();return;}
   const ayahKey=found.split(':').slice(0,2).join(':');
   let wordColor='#168443';
   try{wordColor=(typeof getAyahDisplayColor==='function'?getAyahDisplayColor():null)||localStorage.getItem('highlightColor')||'#168443';}catch(e){}
   if(isAutoScrollMadinah()){
     if(activeAyah!==ayahKey||activeWord!==found){renderAutoScrollMadinahWord(ayahKey,found,wordColor);activeAyah=ayahKey;activeWord=found;}
     return;
    }
    if(activeAyah!==ayahKey){
     clearWord();activeAyah=ayahKey;const prefix=ayahKey+':';
     layer.querySelectorAll('g.word[data-word-key]').forEach(el=>{
      if(String(el.getAttribute('data-word-key')||'').startsWith(prefix)){
       el.style.setProperty('--aya-word-fill',wordColor);
       el.querySelectorAll('path').forEach(path=>{path.style.setProperty('fill',wordColor,'important');path.style.setProperty('fill-opacity','1','important')});
       el.classList.add('aya-ayah-active');
      }
     });
    }
    if(activeWord!==found){layer.querySelectorAll('.aya-word-active').forEach(el=>el.classList.remove('aya-word-active'));activeWord=found;}
    const el=layer.querySelector('g.word[data-word-key="'+found+'"]');
    if(el){el.style.setProperty('--aya-word-fill',wordColor);el.querySelectorAll('path').forEach(path=>{path.style.setProperty('fill',wordColor,'important');path.style.setProperty('fill-opacity','1','important')});el.classList.add('aya-word-active');}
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
  const timingSupported=isQuranComReader(selectedReader)||isQuaWordTimingReader(selectedReader);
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
   if(!enabled)return base;
   if(isQuaWordTimingReader(selectedReader)){
    try{
     const grouped=await getQuaVerseRowsBySurah(selectedReader);
     // نأخذ page/polygon من بنية الآيات الأصلية فقط، ونستبدل أوقات الصوت حصراً بتوقيت QUA.
     return mapQuaVerseTiming(surah,base,grouped);
    }catch(e){console.warn('[Aya QUA verse timing]',e);return [];}
   }
   if(!isQuranComReader(selectedReader))return base;
   if(!Array.isArray(base)||!base.length)return [];
   try{
    const rec=await getRecitation(surah,selectedReader),bounds=verseBounds(rec);
    return base.map(item=>{
     const ayah=quranAyahNumber(item,surah);
     const b=ayah?bounds.get(Number(surah)+':'+ayah):null;
     return b?Object.assign({},item,b,{_surah:Number(surah)}):null;
    }).filter(Boolean);
   }catch(e){console.warn('[Aya Quran.com verse timing]',e);return [];}
  };
  let quranTimingLoadToken=0;
  window.loadTimingForCurrentSurah=async function(){
   if(enabled&&isQuaWordTimingReader(selectedReader)){
    const token=++quranTimingLoadToken;
    const readerKey=selectedReader;
    const s=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
    timingLoading=true;
    timingSurahLoaded=s;
    currentTiming=[];
    try{
     const [base,grouped]=await Promise.all([
      originalFetchTiming.call(this,s),
      getQuaVerseRowsBySurah(selectedReader)
     ]);
     if(!enabled||selectedReader!==readerKey||token!==quranTimingLoadToken)return;
     currentTiming=mapQuaVerseTiming(s,base,grouped);
     if(typeof loadPageHitTiming==='function')loadPageHitTiming(currentPage);
     if(typeof positionHighlightLayer==='function')positionHighlightLayer();
     if(typeof syncHighlight==='function')syncHighlight();
    }catch(e){
     if(token===quranTimingLoadToken){currentTiming=[];console.warn('[Aya QUA current verse timing]',e);}
    }finally{
     if(token===quranTimingLoadToken)timingLoading=false;
    }
    return;
   }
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
   const available=isWordColorReader(selectedReader)&&isMadinahActive();
   button.hidden=!available;
   button.style.display=available?'':'none';
   button.textContent=wordHighlightEnabled?'🔵 تمييز الكلمة: مفعّل':'⚪ تمييز الكلمة: متوقف';
   button.classList.toggle('active',wordHighlightEnabled);
  }
 }
 const mushafModeObserver=new MutationObserver(()=>{
  refreshWordToggleButton();
  if(AUTO_ENABLE_WORD_COLOR&&!enabled)enable();
  else if(enabled){align();loadWordsForPage(pageNumber());}
 });
 mushafModeObserver.observe(madinahLayer,{attributes:true,attributeFilter:['class']});
 document.addEventListener('click',function(e){
  const toggle=e.target&&e.target.closest&&e.target.closest('#highlightSettingsOverlay [data-word-color-toggle]');
  if(toggle&&isWordColorReader(selectedReader)&&isMadinahActive()){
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
  refreshWordToggleButton();
  // لا تسمح ببقاء نطاقات أو كلمة القارئ السابق بعد تبديل القارئ.
  prepareToken++;
  pageToken++;
  wordRanges.clear();
  clearWord();
  activePage=0;
  layer.style.visibility='hidden';

  // ثبّت معالجات توقيت القارئ الجديد فوراً قبل أن يستدعي المشغل
  // loadTimingForCurrentSurah في نفس حدث التبديل؛ تأخيرها إلى الإطار التالي
  // كان يسمح بتحميل توقيت القارئ السابق/الافتراضي قبل تثبيت معالجات القارئ الجديد.
  if((isQuranComReader(selectedReader)||isQuaWordTimingReader(selectedReader))&&!timingHooksInstalled){
   if(enabled)disable(false);
   enable();
  }else if(!enabled&&AUTO_ENABLE_WORD_COLOR){
   enable();
  }
  // تحديث طبقة الكلمات بصرياً بعد أن يحدّث المشغل currentAudioSurah.
  requestAnimationFrame(()=>{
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
 // حافظ على محاذاة طبقة الكلمة مع الصفحة الصحيحة أثناء انتقال المصحف المتصل.
 pageArea.addEventListener('scroll',()=>{if(enabled&&pageArea.classList.contains('aya-auto-scroll-mode'))align();},{passive:true});
})();
