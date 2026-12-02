/* تلوين الكلمة النشطة فوق صفحة مصحف المدينة نفسها — القارئ المدعوم حالياً: أبو بكر الشاطري */
(function(){
 'use strict';
 const ELEMENTS='https://cdn.quran.ws/svg/elements/v1.1.1/';
 const RECITATION_ID=4; // أبو بكر الشاطري في Quran.com
 const audio=document.getElementById('audio');
 let pageToken=0, timingSurah=0, timingMap=new Map(), pageWordKeys=new Set(), activeKey='';
 let pageSvg=null, overlaySvg=null, lastPage=0, lastSurah=0, lastReader='';
 const cache=new Map();

 const wordToggle=document.getElementById('ayaWordColorToggle');
 const WORD_MODE_KEY='ayaWordColorEnabled';
 function wordModeOn(){return localStorage.getItem(WORD_MODE_KEY)==='1';}
 function paintWordToggle(){
  if(!wordToggle)return;
  const on=wordModeOn();
  wordToggle.textContent='🔤 تلوين الكلمة أثناء التلاوة: '+(on?'مفعّل':'متوقف');
  wordToggle.setAttribute('aria-pressed',String(on));
  wordToggle.classList.toggle('active',on);
 }
 if(wordToggle){
  paintWordToggle();
  wordToggle.addEventListener('click',()=>{
   localStorage.setItem(WORD_MODE_KEY,wordModeOn()?'0':'1');
   paintWordToggle();
   clearWord();
   checkState();
  });
 }
 function currentPageNumber(){
  const n=(typeof currentPage!=='undefined'?Number(currentPage):0)||0;
  if(n>=1&&n<=604)return n;
  const layer=document.getElementById('ayaMadinahLayer');
  const m=layer&&layer.querySelector('svg')?.getAttribute('aria-label')?.match(/(\d+)/);
  return m?Number(m[1]):1;
 }
 function enabled(){
  const layer=document.getElementById('ayaMadinahLayer');
  return !!(layer&&layer.classList.contains('active')&&layer.querySelector(':scope > svg'));
 }
 function readerSupported(){
  try{return typeof selectedReader!=='undefined'&&selectedReader==='shatri';}catch(e){return false;}
 }
 function pruneToWords(node){
  if(!node||node.nodeType!==1)return false;
  if(node.matches&&node.matches('g.word,.word[data-word-key]'))return true;
  const children=Array.from(node.children||[]);
  if(!children.length)return false;
  let keep=false;
  for(const child of children){if(pruneToWords(child))keep=true;else child.remove();}
  return keep;
 }
 function clearWord(){
  if(overlaySvg)overlaySvg.querySelectorAll('.aya-word-active').forEach(el=>el.classList.remove('aya-word-active'));
  activeKey='';
 }
 function setWord(key){
  if(key===activeKey)return;
  clearWord();
  if(!key||!overlaySvg)return;
  const safe=window.CSS&&CSS.escape?CSS.escape(key):key.replace(/["\\]/g,'\\$&');
  const target=overlaySvg.querySelector('[data-word-key="'+safe+'"]');
  if(target){target.classList.add('aya-word-active');activeKey=key;}
 }
 async function loadPageWords(page){
  const token=++pageToken;lastPage=page;clearWord();pageWordKeys.clear();overlaySvg=null;
  const layer=document.getElementById('ayaMadinahLayer'),baseSvg=layer&&layer.querySelector(':scope > svg');
  if(!baseSvg)return;
  try{
   const key=String(page).padStart(3,'0');
   const [svgRes,indexRes]=await Promise.all([
    fetch(ELEMENTS+'pages/'+key+'.svg',{cache:'force-cache'}),
    fetch(ELEMENTS+'index/by-page/'+key+'.json',{cache:'force-cache'})
   ]);
   if(!svgRes.ok||!indexRes.ok)throw new Error('HTTP '+(!svgRes.ok?svgRes.status:indexRes.status));
   const [source,index]=await Promise.all([svgRes.text(),indexRes.json()]);
   if(token!==pageToken||!enabled())return;
   const parsed=new DOMParser().parseFromString(source,'image/svg+xml');
   const root=parsed.documentElement;
   if(root.localName!=='svg'||parsed.querySelector('parsererror'))throw new Error('SVG غير صالح');
   const wordGroups=root.querySelectorAll('g.word,[data-word-key].word');
   if(!wordGroups.length)throw new Error('لا توجد مجموعات كلمات في SVG');
   // احتفظ بسلاسل التحويل والـ defs الأصلية، واحذف رسومات الصفحة غير المرتبطة بالكلمات.
   const copy=document.importNode(root,true);
   Array.from(copy.children).forEach(child=>{
    if(child.localName==='defs'||child.localName==='style'||child.matches?.('g.word,.word[data-word-key]'))return;
    if(!pruneToWords(child))child.remove();
   });
   copy.querySelectorAll('g.word,.word[data-word-key]').forEach(el=>{
    el.style.pointerEvents='none';
    el.style.fill='';
   });
   copy.setAttribute('preserveAspectRatio',baseSvg.getAttribute('preserveAspectRatio')||'xMidYMid meet');
   copy.style.cssText='position:absolute;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;pointer-events:none;overflow:visible';
   copy.classList.add('aya-word-overlay-svg');
   const style=document.createElementNS('http://www.w3.org/2000/svg','style');
   style.textContent='.aya-word-active path,.aya-word-active use,.aya-word-active polygon{fill:#1683e8!important;stroke:#1683e8!important}';
   copy.insertBefore(style,copy.firstChild);
   if(!layer.style.position||getComputedStyle(layer).position==='static')layer.style.position='relative';
   layer.querySelectorAll('.aya-word-overlay-svg').forEach(el=>el.remove());
   layer.appendChild(copy);overlaySvg=copy;
   (index.words||[]).forEach(w=>{if(w.word_key)pageWordKeys.add(String(w.word_key));});
   syncWord();
  }catch(error){console.warn('Aya word-color page unavailable:',error);}
 }
 async function loadSurahTiming(surah){
  if(!surah||!readerSupported())return;
  if(cache.has(surah)){timingMap=cache.get(surah);timingSurah=surah;return;}
  timingMap=new Map();timingSurah=0;clearWord();
  try{
   const res=await fetch('https://api.quran.com/api/v4/chapter_recitations/'+RECITATION_ID+'/'+surah+'?segments=true',{headers:{Accept:'application/json'},cache:'force-cache'});
   if(!res.ok)throw new Error('HTTP '+res.status);
   const data=await res.json(),map=new Map();
   for(const verse of (data.audio_file?.timestamps||[])){
    if(!Array.isArray(verse.segments))continue;
    for(const segment of verse.segments){
     if(!Array.isArray(segment)||segment.length<3)continue;
     const wordKey=String(verse.verse_key)+':'+String(segment[0]);
     const start=Number(segment[1]),end=Number(segment[2]);
     if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
      if(!map.has(wordKey))map.set(wordKey,[]);
      map.get(wordKey).push([start,end]);
     }
    }
   }
   if(!map.size)throw new Error('لا توجد توقيتات كلمات');
   cache.set(surah,map);timingMap=map;timingSurah=surah;
   syncWord();
  }catch(error){console.warn('Aya word timing unavailable:',error);timingMap=new Map();timingSurah=surah;}
 }
 function syncWord(){
  if(!wordModeOn()||!enabled()||!readerSupported()||!audio||audio.paused||!overlaySvg||!timingMap.size)return;
  const now=audio.currentTime*1000;
  let found='';
  for(const [key,ranges] of timingMap){
   if(!pageWordKeys.has(key))continue;
   if(ranges.some(range=>now>=range[0]&&now<range[1])){found=key;break;}
  }
  setWord(found);
 }
 function checkState(){
  if(!wordModeOn()||!enabled()){clearWord();return;}
  if(!readerSupported()){clearWord();return;}
  // لا تُحمّل طبقة الكلمات عند مجرد اختيار الشاطري؛ انتظر بدء التلاوة.
  if(!audio||audio.paused){clearWord();return;}
  const p=currentPageNumber(),s=(typeof currentAudioSurah!=='undefined'?Number(currentAudioSurah):0)||0;
  if(p!==lastPage||!overlaySvg)loadPageWords(p);
  if(s&&s!==timingSurah)loadSurahTiming(s);
  if(s!==lastSurah||(typeof selectedReader!=='undefined'?selectedReader:'')!==lastReader){lastSurah=s;lastReader=typeof selectedReader!=='undefined'?selectedReader:'';clearWord();}
  syncWord();
 }
 if(audio){
  ['timeupdate','seeked','play','loadedmetadata'].forEach(event=>audio.addEventListener(event,checkState));
  audio.addEventListener('pause',clearWord);
 }
 const observer=new MutationObserver(()=>{if(enabled())checkState();else clearWord();});
 const attachObserver=()=>{
  const layer=document.getElementById('ayaMadinahLayer');
  if(layer)observer.observe(layer,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attachObserver,{once:true});else attachObserver();
 setInterval(checkState,250);
 window.addEventListener('aya:active-ayah',e=>{
  if(!e.detail)return;
  const s=Number(e.detail.surah)||0;
  if(s&&s!==timingSurah)loadSurahTiming(s);
 });
})();