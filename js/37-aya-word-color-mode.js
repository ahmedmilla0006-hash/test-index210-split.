/* وضع تلوين الكلمات باستخدام صوت Quran.com داخل مشغل آية الأساسي */
(function(){
 'use strict';
 const pageArea=document.getElementById('pageArea');
 const madinahLayer=document.getElementById('ayaMadinahLayer');
 const audio=document.getElementById('audio');
 if(!pageArea||!madinahLayer||!audio)return;

 /* معرفات قراء Quran.com — لا يُفعَّل تمييز الكلمات لأي قارئ إلا بعد نجاح getRecitation والتحقق من المقاطع */
 const QURAN_COM_RECITER_IDS=Object.freeze({shatri:4,minshawi:9,afasy:7,sudais:3,hani:5,husary:6,abdulbasitMujawwad:1,shuraim:10,yasser:97});
 function isQuranComReader(readerKey){return Object.prototype.hasOwnProperty.call(QURAN_COM_RECITER_IDS,readerKey);}
 function recitationCacheKey(readerKey,surah){return String(readerKey)+':'+String(Number(surah));}
 const AUTO_ENABLE_WORD_COLOR=true;
 let wordHighlightEnabled=localStorage.getItem('ayaWordHighlightEnabled')!=='0';
 const ELEMENTS_BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
 /* كاش منفصل لكل قارئ+سورة؛ لا يُشارك بين القراء أبداً */
 const recitationCache=new Map(), pageCache=new Map();
 /* قراء ثبت فشلهم في هذه الجلسة (لا نعيد المحاولة بلا داعٍ) */
 const failedReciters=new Set();
 let enabled=false, activeSurah=0, activePage=0, wordRanges=new Map(), activeWord='';
 /* أي قارئ بُنيت منه wordRanges الحالية — إن اختلف selectedReader تُهمل */
 let wordRangesReader='';
 let pageToken=0, prepareToken=0, originalGetAudioUrl=null, originalUpdateAudioSource=null;
 let originalFetchTiming=null, originalLoadTiming=null, originalSyncHighlight=null;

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
 function align(){
  const r=madinahLayer.getBoundingClientRect(),a=pageArea.getBoundingClientRect();
  if(!r.width||!r.height)return;
  layer.style.left=(r.left-a.left+pageArea.scrollLeft-pageArea.clientLeft)+'px';
  layer.style.top=(r.top-a.top+pageArea.scrollTop-pageArea.clientTop)+'px';
  layer.style.width=r.width+'px';layer.style.height=r.height+'px';
  // طابق تحويل طبقة الكلمات مع تحويل SVG الصفحة نفسها، خصوصاً تكبير الصفحتين 1 و2.
  const pageSvg=madinahLayer.querySelector('svg');
  const wordsSvg=layer.querySelector('svg');
  if(pageSvg&&wordsSvg){
   wordsSvg.style.transform=pageSvg.style.transform||'';
   wordsSvg.style.transformOrigin=pageSvg.style.transformOrigin||'center top';
   wordsSvg.style.transformBox=pageSvg.style.transformBox||'';
   wordsSvg.style.transition='none';
  }
 }
 function clearWord(){layer.querySelectorAll('.aya-word-active').forEach(e=>e.classList.remove('aya-word-active'));activeWord=''}
 function clearWordRanges(){wordRanges.clear();wordRangesReader='';clearWord();}

 /**
  * تحقق صارم: لا يكفي وجود segments.
  * - يجب وجود audio_url
  * - يجب أن تحتوي غالبية الآيات على مقاطع كلمات صالحة [index, startMs, endMs]
  * - end > start وقيم رقمية
  */
 function validateRecitationData(file,readerKey){
  if(!file||typeof file!=='object')return {ok:false,reason:'لا يوجد audio_file'};
  const audioUrl=file.audio_url;
  if(!audioUrl||typeof audioUrl!=='string')return {ok:false,reason:'لا يوجد audio_url'};
  const timestamps=Array.isArray(file.timestamps)?file.timestamps:[];
  if(!timestamps.length)return {ok:false,reason:'لا توجد timestamps'};
  let versesWithValid=0, totalValidSegs=0, totalShort=0;
  for(const verse of timestamps){
   const segs=Array.isArray(verse.segments)?verse.segments:[];
   let validInVerse=0;
   for(const seg of segs){
    if(!Array.isArray(seg)||seg.length<3){totalShort++;continue;}
    const start=Number(seg[1]), end=Number(seg[2]);
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){validInVerse++;totalValidSegs++;}
   }
   if(validInVerse>0)versesWithValid++;
  }
  // نطلب تغطية معقولة: على الأقل نصف الآيات لها مقاطع صالحة، ومقطع واحد على الأقل
  if(totalValidSegs<1)return {ok:false,reason:'لا توجد مقاطع كلمات صالحة'};
  if(versesWithValid < Math.max(1, Math.floor(timestamps.length*0.5))){
   return {ok:false,reason:'تغطية مقاطع الكلمات ضعيفة ('+versesWithValid+'/'+timestamps.length+')'};
  }
  return {ok:true,audioUrl,timestamps,validSegs:totalValidSegs,versesWithValid,shortSegs:totalShort};
 }

 async function getRecitation(surah,readerKey=selectedReader){
  const s=Number(surah);
  if(!s||!isQuranComReader(readerKey))return null;
  if(failedReciters.has(readerKey))return null;
  const reciterId=QURAN_COM_RECITER_IDS[readerKey], key=recitationCacheKey(readerKey,s);
  if(recitationCache.has(key))return recitationCache.get(key);
  const task=fetch('https://api.quran.com/api/v4/chapter_recitations/'+reciterId+'/'+s+'?segments=true',{
   headers:{Accept:'application/json','User-Agent':'AyaQuranApp/1.0'},
   cache:'force-cache'
  })
   .then(async res=>{
    if(!res.ok)throw new Error('تعذر جلب تسجيل القارئ وتوقيتاته من Quran.com ('+res.status+')');
    const data=await res.json(), file=data.audio_file||{};
    const check=validateRecitationData(file,readerKey);
    if(!check.ok)throw new Error('توقيت كلمات غير موثوق لهذا القارئ: '+check.reason);
    // نرجع فقط البيانات المرتبطة بهذا التسجيل تحديداً
    return {
     url:check.audioUrl,
     timestamps:check.timestamps,
     readerKey,
     reciterId,
     audioFileId:file.id||null,
     validSegs:check.validSegs
    };
   })
   .then(data=>{recitationCache.set(key,data);return data;})
   .catch(err=>{
    recitationCache.delete(key);
    // لا نضع القارئ في failedReciters إلا إذا كان الفشل هيكلياً متكرراً؛ نترك إعادة المحاولة لسور أخرى
    console.warn('[Aya word color] getRecitation failed',readerKey,s,err&&err.message);
    throw err;
   });
  recitationCache.set(key,task);
  return task;
 }

 function quranAyahNumber(item,surah){
  if(!item)return 0;
  const direct=Number(item.ayah_number??item.ayahNumber??item.ayah);
  if(Number.isInteger(direct)&&direct>0)return direct;
  const key=String(item.verse_key||item.verseKey||'');
  const match=key.match(/^(\d+):(\d+)$/);
  if(match&&Number(match[1])===Number(surah))return Number(match[2]);
  return 0;
 }
 function verseBounds(recitation){
  const out=new Map();
  if(!recitation||!Array.isArray(recitation.timestamps))return out;
  for(const verse of recitation.timestamps){
   let start=Infinity,end=0;
   for(const seg of verse.segments||[]){
    if(!Array.isArray(seg)||seg.length<3)continue;
    const a=Number(seg[1]),b=Number(seg[2]);
    if(Number.isFinite(a)&&Number.isFinite(b)&&b>a){start=Math.min(start,a);end=Math.max(end,b);}
   }
   if(Number.isFinite(start)&&end>start)out.set(verse.verse_key,{start_time:start,end_time:end});
  }
  return out;
 }

 /**
  * يبني نطاقات الكلمات من تسجيل القارئ الحالي فقط.
  * يرفض استخدام أي بيانات من قارئ آخر.
  */
 async function loadWordsForPage(n){
  const token=++pageToken;
  const readerKey=selectedReader;
  activePage=n;
  clearWordRanges();
  // إخفاء طبقة الكلمات القديمة فور بدء تقليب الصفحة أو تغيير القارئ.
  layer.style.visibility='hidden';
  if(!isQuranComReader(readerKey)){
   layer.replaceChildren();
   layer.style.visibility='';
   return;
  }
  try{
   let cached=pageCache.get(n);
   if(!cached){
    const p=String(n).padStart(3,'0');
    const [svgRes,indexRes]=await Promise.all([
     fetch(ELEMENTS_BASE+'pages/'+p+'.svg',{cache:'force-cache'}),
     fetch(ELEMENTS_BASE+'index/by-page/'+p+'.json',{cache:'force-cache'})
    ]);
    if(!svgRes.ok||!indexRes.ok)throw new Error('تعذر تحميل بيانات كلمات الصفحة');
    cached={svg:await svgRes.text(),index:await indexRes.json()};
    pageCache.set(n,cached);
   }
   if(token!==pageToken||!enabled||selectedReader!==readerKey)return;
   const keys=(cached.index.words||[]).map(w=>w.word_key).filter(Boolean);
   const surahs=[...new Set(keys.map(k=>Number(k.split(':')[0])).filter(Boolean))];
   // جلب توقيت كل سورة لهذا القارئ فقط؛ أي فشل لسورة يُسقطها دون استخدام قارئ آخر
   const recitations=[];
   for(const s of surahs){
    try{
     const rec=await getRecitation(s,readerKey);
     if(rec&&rec.readerKey===readerKey)recitations.push([s,rec]);
    }catch(e){
     console.warn('[Aya word color] skip surah (no reliable word timing)',readerKey,s,e&&e.message);
    }
   }
   if(token!==pageToken||!enabled||selectedReader!==readerKey)return;
   const bySurah=new Map(recitations);
   // مطابقة مباشرة: مفتاح الكلمة = رقم السورة:رقم الآية:رقم الكلمة من نفس تسجيل القارئ
   for(const [s,rec] of bySurah){
    if(rec.readerKey!==readerKey)continue;
    for(const verse of (rec.timestamps||[])){
     if(!Array.isArray(verse.segments))continue;
     for(const seg of verse.segments){
      if(!Array.isArray(seg)||seg.length<3)continue;
      const key=verse.verse_key+':'+seg[0];
      if(!keys.includes(key))continue;
      const start=Number(seg[1]),end=Number(seg[2]);
      if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
       if(!wordRanges.has(key))wordRanges.set(key,[]);
       wordRanges.get(key).push([start,end,s]);
      }
     }
    }
   }
   wordRangesReader=readerKey;
   const parsed=new DOMParser().parseFromString(cached.svg,'image/svg+xml');
   if(parsed.querySelector('parsererror'))throw new Error('ملف الكلمات غير صالح');
   const svg=document.importNode(parsed.documentElement,true);
   svg.setAttribute('preserveAspectRatio','xMidYMid meet');
   layer.replaceChildren(svg);align();
   layer.style.visibility='';
  }catch(err){
   if(token===pageToken&&enabled){
    clearWordRanges();
    layer.replaceChildren();
    layer.style.visibility='';
    console.warn('[Aya word color]',err);
   }
  }
 }

 function currentAudioMatchesExpected(){
  if(!isQuranComReader(selectedReader))return false;
  const s=Number(currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0));
  if(!s)return true; // لا نمنع التمييز إن لم نعرف السورة بعد
  const key=recitationCacheKey(selectedReader,s);
  const rec=recitationCache.get(key);
  if(!rec||typeof rec.then==='function')return true; // لم تجهز بعد
  if(!rec.url)return false;
  const actual=(audio.currentSrc||audio.src||'');
  if(!actual)return true;
  // تطابق تقريبي: نفس المسار أو نفس اسم الملف من quranicaudio / quran.com
  try{
   const exp=new URL(rec.url, location.href);
   const act=new URL(actual, location.href);
   if(exp.pathname&&act.pathname&&exp.pathname===act.pathname)return true;
   // بعض المشغلات تضيف query أو cdn مختلف؛ نقارن الجزء الأخير من المسار
   const expTail=exp.pathname.split('/').filter(Boolean).slice(-2).join('/');
   const actTail=act.pathname.split('/').filter(Boolean).slice(-2).join('/');
   if(expTail&&actTail&&expTail===actTail)return true;
  }catch(e){}
  // إن اختلف المصدر صراحةً لا نميّز بكلمات قارئ آخر
  return false;
 }

 function syncWord(){
  if(!enabled)return;
  const mode=typeof highlightMode!=='undefined'?highlightMode:'word-color';
  // تمييز الكلمة يعمل مع التلوين والتظليل ووضع الكلمة فقط.
  // يتوقف فقط عند اختيار «بدون تمييز».
  if(!wordHighlightEnabled||audio.paused||!wordRanges.size){clearWord();return;}
  // حماية حاسمة: لا تستخدم نطاقات قارئ سابق مع قارئ حالي
  if(wordRangesReader&&wordRangesReader!==selectedReader){clearWordRanges();return;}
  // حماية: إن كان الصوت الحالي لا يطابق تسجيل Quran.com لهذا القارئ، أوقف التمييز
  if(!currentAudioMatchesExpected()){clearWord();return;}
  const t=audio.currentTime*1000-150;let found='',latestStart=-1;
  // عند تداخل توقيت كلمتين نختار المقطع الذي بدأ أقرب إلى اللحظة الحالية.
  // ونفحص كل فترات الكلمة، بما فيها مرات تكرارها.
  for(const [key,ranges] of wordRanges){
   for(const r of ranges){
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
 function updateWordPage(){
  if(!enabled)return;
  const p=pageNumber();
  if(p!==activePage|| (wordRangesReader&&wordRangesReader!==selectedReader))loadWordsForPage(p);
  align();
 }
 async function prepareSurah(surah){
  const token=++prepareToken;
  const readerKey=selectedReader;
  if(!isQuranComReader(readerKey))return null;
  try{
   const data=await getRecitation(surah,readerKey);
   if(!enabled||token!==prepareToken||selectedReader!==readerKey)return null;
   return data;
  }catch(e){
   return null;
  }
 }
 function logAudioSourceCheck(reason){
  if(!enabled||!isQuranComReader(selectedReader))return;
  const readerKey=selectedReader,s=Number(currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0));
  const rec=recitationCache.get(recitationCacheKey(readerKey,s));
  const expected=rec&&typeof rec.then!=='function'?rec.url:'لم تجهز بيانات Quran.com بعد';
  const actual=audio.currentSrc||audio.src||'لا يوجد مصدر';
  console.info('[Aya word audio check]',{
   reason:reason,
   reader:readerKey,
   surah:s,
   actualAudioUrl:actual,
   expectedQuranComUrl:expected,
   matches:typeof expected==='string'&&expected!=='لم تجهز بيانات Quran.com بعد'&&actual.indexOf(expected.split('/').pop())!==-1
  });
 }
 audio.addEventListener('loadedmetadata',()=>logAudioSourceCheck('loadedmetadata'));
 audio.addEventListener('canplay',()=>logAudioSourceCheck('canplay'));

 function enable(){
  if(!madinahLayer.classList.contains('active'))return;
  if(!isQuranComReader(selectedReader))return;
  if(typeof window.getAudioUrl!=='function'||typeof window.updateAudioSource!=='function'||typeof window.fetchTimingForSurah!=='function'||typeof window.loadTimingForCurrentSurah!=='function') {
   alert('تعذر ربط وضع الكلمات بالمشغل الأساسي.');
   return;
  }
  originalGetAudioUrl=window.getAudioUrl;
  originalUpdateAudioSource=window.updateAudioSource;
  originalFetchTiming=window.fetchTimingForSurah;
  originalLoadTiming=window.loadTimingForCurrentSurah;
  originalSyncHighlight=window.syncHighlight;
  enabled=true;
  clearWordRanges();
  window.getAudioUrl=function(readerKey,page,surah){
   if(enabled&&isQuranComReader(readerKey)){
    const item=recitationCache.get(recitationCacheKey(readerKey,Number(surah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(page):0))));
    if(item&&typeof item.then==='function')return originalGetAudioUrl(readerKey,page,surah);
    if(item&&item.url&&item.readerKey===readerKey)return item.url;
   }
   return originalGetAudioUrl.apply(this,arguments);
  };
  window.fetchTimingForSurah=async function(surah){
   const base=await originalFetchTiming.apply(this,arguments);
   if(!enabled||!isQuranComReader(selectedReader))return base;
   if(!Array.isArray(base)||!base.length)return [];
   try{
    const rec=await getRecitation(surah,selectedReader);
    if(!rec||rec.readerKey!==selectedReader)return [];
    const bounds=verseBounds(rec);
    // نستخدم بيانات MP3Quran كفهرس بنيوي للآيات والصفحات فقط؛
    // أوقات البداية والنهاية تأتي حصراً من Quran.com لنفس القارئ، ولا نعيد أي آية بلا توقيت منه.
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
   const s=Number(currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0));
   timingLoading=true;
   timingSurahLoaded=s;
   currentTiming=[];
   try{
    // نأخذ بنية الآيات والصفحات فقط، ولا نشغّل محمّل التوقيت الأصلي
    // لأنه يطلب توقيت MP3Quran مباشرة من داخل الدالة الأصلية.
    const readerKey=selectedReader;
    const [base,rec]=await Promise.all([originalFetchTiming.call(this,s),getRecitation(s,readerKey)]);
    if(!enabled||selectedReader!==readerKey||!isQuranComReader(readerKey)||token!==quranTimingLoadToken)return;
    if(!rec||rec.readerKey!==readerKey){currentTiming=[];return;}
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
   const s=Number(options.surahNumber||currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0));
   try{
    await prepareSurah(s);
    if(!enabled||!isQuranComReader(selectedReader))return;
    // إن فشل جلب التوقيت لهذا القارئ لا نفرض مصدراً خاطئاً
    const result=await originalUpdateAudioSource.call(this,keepPosition,options);
    setTimeout(()=>logAudioSourceCheck('after-updateAudioSource'),300);
    return result;
   }catch(e){
    console.warn('[Aya Quran.com word timing]',e);
    return originalUpdateAudioSource.call(this,keepPosition,options);
   }
  };
  layer.classList.add('active');
  loadWordsForPage(pageNumber());
  const wasPlaying=!audio.paused;
  window.updateAudioSource(false,{autoContinue:wasPlaying,surahNumber:Number(currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0))});
 }
 function disable(refreshAudio=true){
  if(!enabled)return;
  enabled=false;prepareToken++;pageToken++;
  layer.classList.remove('active');
  clearWordRanges();
  if(originalGetAudioUrl)window.getAudioUrl=originalGetAudioUrl;
  if(originalUpdateAudioSource)window.updateAudioSource=originalUpdateAudioSource;
  if(originalFetchTiming)window.fetchTimingForSurah=originalFetchTiming;
  if(originalLoadTiming)window.loadTimingForCurrentSurah=originalLoadTiming;
  if(originalSyncHighlight)window.syncHighlight=originalSyncHighlight;
  const wasPlaying=!audio.paused;
  if(refreshAudio&&originalUpdateAudioSource)originalUpdateAudioSource.call(window,true,{autoContinue:wasPlaying,surahNumber:Number(currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0))});
 }
 function refreshWordToggleButton(){
  const button=document.querySelector('#highlightSettingsOverlay [data-word-color-toggle]');
  if(button){
   const madinahSelected=madinahLayer.classList.contains('active');
   button.hidden=!madinahSelected;
   button.style.display=madinahSelected?'':'none';
   button.textContent=wordHighlightEnabled?'🔵 تمييز الكلمة: مفعّل':'⚪ تمييز الكلمة: متوقف';
   button.classList.toggle('active',wordHighlightEnabled);
  }
 }
 // أظهر خيار تمييز الكلمة حصراً عند اختيار مصحف المدينة، وأخفه فور العودة للمصحف العادي.
 const mushafModeObserver=new MutationObserver(refreshWordToggleButton);
 mushafModeObserver.observe(madinahLayer,{attributes:true,attributeFilter:['class']});
 document.addEventListener('click',function(e){
  const toggle=e.target&&e.target.closest&&e.target.closest('#highlightSettingsOverlay [data-word-color-toggle]');
  if(toggle){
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
  // عند تبديل القارئ: امسح نطاقات الكلمات فوراً حتى لا تُستخدم توقيتات القارئ السابق
  clearWordRanges();
  pageToken++;
  if(!isQuranComReader(selectedReader)&&enabled){
   disable(false);
  }else if(AUTO_ENABLE_WORD_COLOR&&isQuranComReader(selectedReader)&&!enabled&&madinahLayer.classList.contains('active')){
   enable();
  }else if(enabled&&isQuranComReader(selectedReader)){
   // ما زال الوضع مفعّلاً مع قارئ مدعوم جديد — أعد تحميل كلمات الصفحة
   loadWordsForPage(pageNumber());
  }
 };

 // مصدر الصوت والتوقيت موحّد من Quran.com للقراء الذين ثبت توفر segments صالحة لهم.
 const baseGetAudioUrl=window.getAudioUrl;
 const baseUpdateAudioSource=window.updateAudioSource;
 if(typeof baseGetAudioUrl==='function'&&typeof baseUpdateAudioSource==='function'){
  window.getAudioUrl=function(readerKey,page,surah){
   if(isQuranComReader(readerKey)){
    const item=recitationCache.get(recitationCacheKey(readerKey,Number(surah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(page):0))));
    if(item&&typeof item.then!=='function'&&item.url&&item.readerKey===readerKey)return item.url;
   }
   return baseGetAudioUrl.apply(this,arguments);
  };
  window.updateAudioSource=async function(keepPosition=false,options={}){
   const readerKey=selectedReader;
   if(!isQuranComReader(readerKey))return baseUpdateAudioSource.apply(this,arguments);
   const s=Number(options.surahNumber||currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0));
   try{
    await getRecitation(s,readerKey);
    if(selectedReader!==readerKey)return baseUpdateAudioSource.apply(this,arguments);
    return baseUpdateAudioSource.call(this,keepPosition,options);
   }catch(e){
    console.warn('[Aya Quran.com audio fallback]',readerKey,s,e&&e.message);
    // فشل التوقيت/الصوت من Quran.com لهذا القارئ → لا نستخدم توقيت قارئ آخر، نرجع للمصدر الأصلي فقط
    return baseUpdateAudioSource.call(this,keepPosition,options);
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
 if(readerSelect&&typeof readerSelect.onchange==='function'){
  const originalReaderChange=readerSelect.onchange;
  readerSelect.onchange=async function(event){
   const nextReader=this.value;
   // امسح النطاقات فوراً قبل أي تحميل حتى لا تبقى توقيتات القارئ السابق
   if(nextReader!==selectedReader){
    clearWordRanges();
    pageToken++;
   }
   if(isQuranComReader(nextReader)){
    const s=Number(currentAudioSurah|| (typeof getSurahNumberForPage==='function'?getSurahNumberForPage(currentPage):0));
    try{await getRecitation(s,nextReader);}catch(err){console.warn('[Aya Quran.com reader preload]',nextReader,s,err&&err.message);}
   }
   return originalReaderChange.call(this,event);
  };
 }
 // يبدأ وضع الكلمات تلقائياً عند اختيار أي قارئ مدعوم مع مصحف المدينة.
 setInterval(()=>{
  if(AUTO_ENABLE_WORD_COLOR&&!enabled&&isQuranComReader(selectedReader)&&madinahLayer.classList.contains('active'))enable();
 },500);
 window.addEventListener('resize',align);
})();
