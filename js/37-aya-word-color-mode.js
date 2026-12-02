/* وضع تلوين الكلمات المستقل — Quran.com word timestamps + matching audio */
(function(){
 'use strict';
 const menuButton=document.getElementById('wordColorModeButton');
 const pageArea=document.getElementById('pageArea');
 const madinahLayer=document.getElementById('ayaMadinahLayer');
 const mainAudio=document.getElementById('audio');
 if(!menuButton||!pageArea||!madinahLayer||!mainAudio)return;
 const BASE='https://cdn.quran.ws/svg/elements/v1.1.1/';
 const RECITATION_ID=4; // أبو بكر الشاطري
 let enabled=false, ready=false, wordMap=new Map(), lastKey='', raf=0, pageStart=0, pageEnd=0, activePage=0, loadToken=0;
 const wordLayer=document.createElement('div');
 wordLayer.id='ayaWordColorLayer';
 const panel=document.createElement('div');
 panel.id='ayaWordColorPanel';
 panel.innerHTML='<div class="aya-word-controls"><button type="button" data-action="play">▶ تشغيل</button><button type="button" data-action="pause">Ⅱ إيقاف</button><button type="button" data-action="close">إغلاق</button></div><div class="aya-word-status" role="status">وضع تلوين الكلمات</div>';
 const wordAudio=document.createElement('audio');
 wordAudio.preload='auto';
 wordAudio.playsInline=true;
 wordLayer.appendChild(panel);
 wordLayer.appendChild(wordAudio);
 /* تمرير الصفحات مباشرة من طبقة الكلمات؛ طبقة مصحف المدينة مخفية أثناء هذا الوضع. */
 let swipeStartX=null;
 wordLayer.addEventListener('touchstart',e=>{if(e.target.closest('#ayaWordColorPanel')){swipeStartX=null;return;}const t=e.changedTouches&&e.changedTouches[0];swipeStartX=t?t.clientX:null;},{passive:true});
 wordLayer.addEventListener('touchend',e=>{if(swipeStartX===null||e.target.closest('#ayaWordColorPanel'))return;const t=e.changedTouches&&e.changedTouches[0];if(!t)return;const dx=t.clientX-swipeStartX;swipeStartX=null;if(Math.abs(dx)<60)return;e.stopPropagation();if(dx<0&&typeof prevPage==='function')prevPage();else if(dx>0&&typeof nextPage==='function')nextPage();},{passive:true});
 pageArea.appendChild(wordLayer);
 const style=document.createElement('style');
 style.textContent='#ayaWordColorLayer{position:absolute;z-index:12;display:none;pointer-events:auto;background:#fff;overflow:hidden;touch-action:pan-y}#ayaWordColorLayer.active{display:block}#ayaWordColorLayer>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain}#ayaWordColorLayer g.word.aya-word-active path{fill:#1976d2!important;stroke:#1976d2!important}#ayaWordColorLayer g.word.aya-word-active{filter:drop-shadow(0 0 1px #1976d2)}#ayaWordColorPanel{pointer-events:auto;position:fixed;z-index:9999;left:10px;right:10px;bottom:calc(12px + env(safe-area-inset-bottom));max-width:520px;margin:auto;padding:9px;background:#fffffff2;border:1px solid #1976d2;border-radius:12px;box-shadow:0 3px 14px #0003;color:#222;font:14px Tahoma,Arial,sans-serif}#ayaWordColorPanel .aya-word-controls{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}#ayaWordColorPanel button{padding:8px 13px;border:1px solid #1976d2;border-radius:8px;background:#fff;color:#155da3;font-weight:bold}#ayaWordColorPanel .aya-word-status{text-align:center;padding-top:6px;font-size:12px;line-height:1.6;white-space:pre-wrap}';
 document.head.appendChild(style);
 const status=panel.querySelector('.aya-word-status');
 function pageNumber(){try{return Math.max(1,Math.min(604,Number(currentPage)||1))}catch(e){return 1}}
 function align(){
  const r=madinahLayer.getBoundingClientRect(),a=pageArea.getBoundingClientRect();
  if(!r.width||!r.height)return;
  wordLayer.style.left=(r.left-a.left+pageArea.scrollLeft-pageArea.clientLeft)+'px';
  wordLayer.style.top=(r.top-a.top+pageArea.scrollTop-pageArea.clientTop)+'px';
  wordLayer.style.width=r.width+'px';wordLayer.style.height=r.height+'px';
 }
 function clearActive(){wordLayer.querySelectorAll('.aya-word-active').forEach(e=>e.classList.remove('aya-word-active'))}
 function tick(){
  if(!enabled||wordAudio.paused)return;
  const now=wordAudio.currentTime*1000;
  if(pageEnd&&now>=pageEnd){wordAudio.pause();clearActive();lastKey='';status.textContent='انتهت تلاوة الصفحة.';return}
  let key='';
  for(const [k,ranges] of wordMap){if(ranges.some(r=>now>=r[0]&&now<r[1])){key=k;break}}
  if(key!==lastKey){clearActive();lastKey=key;if(key){const el=wordLayer.querySelector('g.word[data-word-key="'+key+'"]');if(el)el.classList.add('aya-word-active')}}
  raf=requestAnimationFrame(tick);
 }
 function stopWordAudio(){wordAudio.pause();cancelAnimationFrame(raf);clearActive();lastKey=''}
 async function loadPage(n){
  const token=++loadToken;ready=false;stopWordAudio();activePage=n;wordMap.clear();
  status.textContent='جارٍ تحميل صفحة '+n+' وتوقيتات الكلمات…';
  try{
   const p=String(n).padStart(3,'0');
   const [sr,ir]=await Promise.all([fetch(BASE+'pages/'+p+'.svg'),fetch(BASE+'index/by-page/'+p+'.json')]);
   if(!sr.ok||!ir.ok)throw new Error('تعذر تحميل ملفات الصفحة.');
   const [svgText,index]=await Promise.all([sr.text(),ir.json()]);
   if(token!==loadToken||!enabled)return;
   if(!Array.isArray(index.words)||!index.words.length)throw new Error('فهرس كلمات الصفحة غير متوفر.');
   const keys=index.words.map(w=>w.word_key).filter(Boolean);
   const surahs=[...new Set(keys.map(k=>Number(k.split(':')[0])))];
   if(surahs.length!==1)throw new Error('هذه الصفحة تضم أكثر من سورة. دعم الانتقال بين السور سيضاف بعد اختبار الوضع الأول.');
   const parsed=new DOMParser().parseFromString(svgText,'image/svg+xml');
   if(parsed.querySelector('parsererror'))throw new Error('ملف صفحة المصحف غير صالح.');
   const svg=document.importNode(parsed.documentElement,true);
   svg.setAttribute('preserveAspectRatio','xMidYMid meet');
   wordLayer.insertBefore(svg,panel);
   const response=await fetch('https://api.quran.com/api/v4/chapter_recitations/'+RECITATION_ID+'/'+surahs[0]+'?segments=true',{headers:{Accept:'application/json'}});
   if(!response.ok)throw new Error('تعذر جلب توقيتات الشاطري.');
   const data=await response.json(),file=data.audio_file||{},timestamps=file.timestamps||[];
   if(!file.audio_url||!timestamps.length)throw new Error('لم تصل بيانات الصوت والتوقيتات.');
   const wanted=new Set(keys);
   for(const verse of timestamps)for(const seg of (verse.segments||[])){
    if(!Array.isArray(seg)||seg.length<3)continue;
    const k=verse.verse_key+':'+seg[0],a=Number(seg[1]),b=Number(seg[2]);
    if(wanted.has(k)&&Number.isFinite(a)&&Number.isFinite(b)&&b>a){if(!wordMap.has(k))wordMap.set(k,[]);wordMap.get(k).push([a,b])}
   }
   const matched=keys.filter(k=>wordMap.has(k));
   if(!matched.length)throw new Error('لم تتطابق توقيتات الكلمات مع الصفحة.');
   pageStart=Math.min(...matched.flatMap(k=>wordMap.get(k).map(r=>r[0])));
   pageEnd=Math.max(...matched.flatMap(k=>wordMap.get(k).map(r=>r[1])));
   wordAudio.src=file.audio_url;
   status.textContent='جارٍ تجهيز صوت أبي بكر الشاطري…';
   await new Promise((resolve,reject)=>{
    let done=false;const finish=(fn,v)=>{if(done)return;done=true;clearTimeout(timer);wordAudio.removeEventListener('canplay',ok);wordAudio.removeEventListener('error',bad);fn(v)};
    const ok=()=>finish(resolve),bad=()=>finish(reject,new Error('فشل تحميل ملف الصوت.'));
    const timer=setTimeout(()=>finish(reject,new Error('انتهت مهلة تحميل الصوت.')),25000);
    wordAudio.addEventListener('canplay',ok,{once:true});wordAudio.addEventListener('error',bad,{once:true});wordAudio.load();if(wordAudio.readyState>=3)ok();
   });
   if(token!==loadToken||!enabled)return;
   ready=true;align();status.textContent='جاهز — صفحة '+n+'، أبو بكر الشاطري. اضغط تشغيل.';
  }catch(e){if(token===loadToken&&enabled)status.textContent='تعذر تشغيل وضع الكلمات: '+e.message}
 }
 function setEnabled(on){
  if(on){
   if(!madinahLayer.classList.contains('active')){status.textContent='فعّل مصحف المدينة أولاً من القائمة الجانبية.';return}
   enabled=true;mainAudio.pause();madinahLayer.style.visibility='hidden';wordLayer.classList.add('active');align();loadPage(pageNumber());
   menuButton.textContent='🔵 إيقاف تلوين الكلمات';
  }else{
   enabled=false;loadToken++;stopWordAudio();wordLayer.classList.remove('active');madinahLayer.style.visibility='';menuButton.textContent='🔵 تلوين الكلمات أثناء التلاوة';
  }
 }
 menuButton.addEventListener('click',()=>setEnabled(!enabled));
 panel.addEventListener('click',e=>{
  const action=e.target&&e.target.dataset&&e.target.dataset.action;
  if(action==='close')setEnabled(false);
  if(action==='pause')stopWordAudio();
  if(action==='play'){
   if(!ready){status.textContent='انتظر حتى يجهز الصوت.';return}
   wordAudio.currentTime=pageStart/1000;
   wordAudio.play().then(()=>{status.textContent='بدأت التلاوة — الكلمة الحالية تظهر بالأزرق.';cancelAnimationFrame(raf);lastKey='';tick()}).catch(err=>status.textContent='تعذر بدء الصوت: '+err.message);
  }
 });
 wordAudio.addEventListener('ended',()=>{stopWordAudio();status.textContent='انتهت تلاوة الصفحة.'});
 let previousPage=pageNumber();
 setInterval(()=>{if(!enabled)return;align();const now=pageNumber();if(now!==previousPage){previousPage=now;loadPage(now)}},500);
 window.addEventListener('resize',align);
})();
