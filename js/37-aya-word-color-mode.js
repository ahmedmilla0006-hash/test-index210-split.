/* وضع تلوين الكلمات باستخدام صوت Quran.com داخل مشغل آية الأساسي */
(function(){
 'use strict';
 const menuButton=document.getElementById('wordColorModeButton');
 const pageArea=document.getElementById('pageArea');
 const madinahLayer=document.getElementById('ayaMadinahLayer');
 const audio=document.getElementById('audio');
 if(!menuButton||!pageArea||!madinahLayer||!audio)return;

 const RECITATION_ID=4; // أبو بكر الشاطري
 const ELEMENTS_BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
 const recitationCache=new Map(), pageCache=new Map();
 let enabled=false, activeSurah=0, activePage=0, wordRanges=new Map(), activeWord='';
 let pageToken=0, prepareToken=0, originalGetAudioUrl=null, originalUpdateAudioSource=null;
 let originalFetchTiming=null, originalLoadTiming=null, originalSyncHighlight=null;

 const layer=document.createElement('div');
 layer.id='ayaWordColorLayer';
 layer.setAttribute('aria-hidden','true');
 pageArea.appendChild(layer);
 const style=document.createElement('style');
 style.textContent='#ayaWordColorLayer{position:absolute;z-index:11;display:none;pointer-events:none;overflow:hidden;background:transparent;mix-blend-mode:multiply}#ayaWordColorLayer.active{display:block}#ayaWordColorLayer>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;background:transparent}#ayaWordColorLayer g.word.aya-word-active path{fill:#1976d2!important;stroke:#1976d2!important}#ayaWordColorLayer g.word.aya-word-active{filter:drop-shadow(0 0 1px #1976d2)}';
 document.head.appendChild(style);

 function pageNumber(){return Math.max(1,Math.min(604,Number(currentPage)||1))}
 function align(){
  const r=madinahLayer.getBoundingClientRect(),a=pageArea.getBoundingClientRect();
  if(!r.width||!r.height)return;
  layer.style.left=(r.left-a.left+pageArea.scrollLeft-pageArea.clientLeft)+'px';
  layer.style.top=(r.top-a.top+pageArea.scrollTop-pageArea.clientTop)+'px';
  layer.style.width=r.width+'px';layer.style.height=r.height+'px';
 }
 function clearWord(){layer.querySelectorAll('.aya-word-active').forEach(e=>e.classList.remove('aya-word-active'));activeWord=''}
 async function getRecitation(surah){
  const s=Number(surah);if(!s)return null;
  if(recitationCache.has(s))return recitationCache.get(s);
  const task=fetch('https://api.quran.com/api/v4/chapter_recitations/'+RECITATION_ID+'/'+s+'?segments=true',{headers:{Accept:'application/json'},cache:'force-cache'})
   .then(async res=>{if(!res.ok)throw new Error('تعذر جلب صوت الشاطري وتوقيتاته');const data=await res.json();const file=data.audio_file||{};if(!file.audio_url||!Array.isArray(file.timestamps))throw new Error('بيانات صوت الشاطري غير مكتملة');return {url:file.audio_url,timestamps:file.timestamps};})
   .then(data=>{recitationCache.set(s,data);return data;})
   .catch(err=>{recitationCache.delete(s);throw err;});
  recitationCache.set(s,task);return task;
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
 async function loadWordsForPage(n){
  const token=++pageToken;activePage=n;wordRanges.clear();clearWord();
  try{
   let cached=pageCache.get(n);
   if(!cached){
    const p=String(n).padStart(3,'0');
    const [svgRes,indexRes]=await Promise.all([fetch(ELEMENTS_BASE+'pages/'+p+'.svg',{cache:'force-cache'}),fetch(ELEMENTS_BASE+'index/by-page/'+p+'.json',{cache:'force-cache'})]);
    if(!svgRes.ok||!indexRes.ok)throw new Error('تعذر تحميل بيانات كلمات الصفحة');
    cached={svg:await svgRes.text(),index:await indexRes.json()};
    pageCache.set(n,cached);
   }
   if(token!==pageToken||!enabled)return;
   const keys=(cached.index.words||[]).map(w=>w.word_key).filter(Boolean);
   const surahs=[...new Set(keys.map(k=>Number(k.split(':')[0])).filter(Boolean))];
   const recitations=await Promise.all(surahs.map(async s=>[s,await getRecitation(s)]));
   if(token!==pageToken||!enabled)return;
   const bySurah=new Map(recitations);
   for(const key of keys){
    const parts=key.split(':'),s=Number(parts[0]),verseKey=parts[0]+':'+parts[1],word=Number(parts[2]);
    const rec=bySurah.get(s);if(!rec)continue;
    const verse=(rec.timestamps||[]).find(v=>v.verse_key===verseKey);if(!verse)continue;
    const seg=(verse.segments||[]).find(x=>Array.isArray(x)&&Number(x[0])===word);
    if(seg&&Number.isFinite(Number(seg[1]))&&Number.isFinite(Number(seg[2]))&&Number(seg[2])>Number(seg[1]))wordRanges.set(key,[Number(seg[1]),Number(seg[2]),s]);
   }
   const parsed=new DOMParser().parseFromString(cached.svg,'image/svg+xml');
   if(parsed.querySelector('parsererror'))throw new Error('ملف الكلمات غير صالح');
   const svg=document.importNode(parsed.documentElement,true);
   svg.setAttribute('preserveAspectRatio','xMidYMid meet');
   layer.replaceChildren(svg);align();
  }catch(err){if(token===pageToken&&enabled)console.warn('[Aya word color]',err);}
 }
 function syncWord(){
  if(!enabled||audio.paused||!wordRanges.size)return;
  const t=audio.currentTime*1000;let found='';
  for(const [key,r] of wordRanges){if(Number(r[2])===Number(currentAudioSurah)&&t>=r[0]&&t<r[1]){found=key;break;}}
  if(found!==activeWord){clearWord();activeWord=found;if(found){const el=layer.querySelector('g.word[data-word-key="'+found+'"]');if(el)el.classList.add('aya-word-active');}}
 }
 function updateWordPage(){
  if(!enabled)return;
  const p=pageNumber();
  if(p!==activePage)loadWordsForPage(p);
  align();
 }
 async function prepareSurah(surah){
  const token=++prepareToken;
  const data=await getRecitation(surah);
  if(!enabled||token!==prepareToken)return;
  return data;
 }
 function enable(){
  if(!madinahLayer.classList.contains('active')){alert('فعّل مصحف المدينة أولاً من القائمة الجانبية.');return;}
  if(selectedReader!=='shatri'){alert('وضع تلوين الكلمات متاح حالياً لأبي بكر الشاطري. اختر الشاطري أولاً.');return;}
  if(typeof window.getAudioUrl!=='function'||typeof window.updateAudioSource!=='function'||typeof window.fetchTimingForSurah!=='function'||typeof window.loadTimingForCurrentSurah!=='function') {alert('تعذر ربط وضع الكلمات بالمشغل الأساسي.');return;}
  originalGetAudioUrl=window.getAudioUrl;
  originalUpdateAudioSource=window.updateAudioSource;
  originalFetchTiming=window.fetchTimingForSurah;
  originalLoadTiming=window.loadTimingForCurrentSurah;
  originalSyncHighlight=window.syncHighlight;
  enabled=true;
  window.getAudioUrl=function(readerKey,page,surah){
   if(enabled&&readerKey==='shatri'){
    const item=recitationCache.get(Number(surah||getSurahNumberForPage(page)));
    if(item&&typeof item.then==='function')return originalGetAudioUrl(readerKey,page,surah);
    if(item&&item.url)return item.url;
   }
   return originalGetAudioUrl.apply(this,arguments);
  };
  window.fetchTimingForSurah=async function(surah){
   const base=await originalFetchTiming.apply(this,arguments);
   if(!enabled||selectedReader!=='shatri'||!Array.isArray(base)||!base.length)return base;
   try{
    const rec=await getRecitation(surah),bounds=verseBounds(rec);
    return base.map(item=>{const b=bounds.get(Number(surah)+':'+Number(item.ayah));return b?Object.assign({},item,b,{_surah:Number(surah)}):item;});
   }catch(e){console.warn('[Aya word timing]',e);return base;}
  };
  window.loadTimingForCurrentSurah=async function(){
   const result=await originalLoadTiming.apply(this,arguments);
   if(!enabled||selectedReader!=='shatri')return result;
   try{
    const s=Number(currentAudioSurah||getSurahNumberForPage(currentPage));
    const rec=await getRecitation(s),bounds=verseBounds(rec);
    currentTiming=currentTiming.map(item=>{const b=bounds.get(s+':'+Number(item.ayah));return b?Object.assign({},item,b,{_surah:s}):item;});
    try{syncHighlight();}catch(e){}
   }catch(e){console.warn('[Aya word timing merge]',e);}
   return result;
  };
  window.syncHighlight=function(){if(enabled){try{syncWord();}catch(e){}return;}return originalSyncHighlight.apply(this,arguments);};
  window.updateAudioSource=async function(keepPosition=false,options={}){
   if(!enabled||selectedReader!=='shatri')return originalUpdateAudioSource.apply(this,arguments);
   const s=Number(options.surahNumber||currentAudioSurah||getSurahNumberForPage(currentPage));
   try{
    await prepareSurah(s);
    if(!enabled)return;
    return originalUpdateAudioSource.call(this,keepPosition,Object.assign({},options,{surahNumber:s}));
   }catch(e){console.error(e);alert('تعذر تجهيز صوت الشاطري من Quran.com: '+e.message);}
  };
  layer.classList.add('active');
  menuButton.textContent='🔵 إيقاف تلوين الكلمات';
  loadWordsForPage(pageNumber());
  const wasPlaying=!audio.paused;
  window.updateAudioSource(false,{autoContinue:wasPlaying,surahNumber:Number(currentAudioSurah||getSurahNumberForPage(currentPage))});
 }
 function disable(){
  if(!enabled)return;
  enabled=false;prepareToken++;pageToken++;layer.classList.remove('active');clearWord();wordRanges.clear();
  if(originalGetAudioUrl)window.getAudioUrl=originalGetAudioUrl;
  if(originalUpdateAudioSource)window.updateAudioSource=originalUpdateAudioSource;
  if(originalFetchTiming)window.fetchTimingForSurah=originalFetchTiming;
  if(originalLoadTiming)window.loadTimingForCurrentSurah=originalLoadTiming;
  if(originalSyncHighlight)window.syncHighlight=originalSyncHighlight;
  menuButton.textContent='🔵 تلوين الكلمات أثناء التلاوة';
  const wasPlaying=!audio.paused;
  if(originalUpdateAudioSource)originalUpdateAudioSource.call(window,true,{autoContinue:wasPlaying,surahNumber:Number(currentAudioSurah||getSurahNumberForPage(currentPage))});
 }
 menuButton.addEventListener('click',()=>enabled?disable():enable());
 audio.addEventListener('timeupdate',syncWord);
 audio.addEventListener('seeked',syncWord);
 setInterval(updateWordPage,350);
 window.addEventListener('resize',align);
})();
