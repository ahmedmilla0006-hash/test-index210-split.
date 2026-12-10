/* Optional timing-synchronized mushaf auto-scroll */
(function(){
 'use strict';
 const area=document.getElementById('pageArea'), image=document.getElementById('quranPage');
 const baseLayer=document.getElementById('ayahHighlightLayer'), audio=document.getElementById('audio');
 if(!area||!image||!audio)return;
 let enabled=false,track=null,raf=0,lastPage=0,generation=0;
 const svgCache=new Map(), pageHeight=()=>Math.max(1,area.clientHeight);
 const clampPage=n=>Math.max(1,Math.min(604,Number(n)||1));
 function isMadinah(){return area.classList.contains('aya-madinah-mode');}
 function pageUrl(n){return typeof quranPageSvgUrl==='function'?quranPageSvgUrl(n):'https://www.mp3quran.net/api/quran_pages_svg/'+String(n).padStart(3,'0')+'.svg';}
 async function viewBoxFor(n){
  if(svgCache.has(n))return svgCache.get(n);
  const task=fetch(pageUrl(n),{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('SVG '+r.status);return r.text();}).then(t=>{
   const d=new DOMParser().parseFromString(t,'image/svg+xml'),root=d.documentElement;
   if(!root||root.localName!=='svg'||d.querySelector('parsererror'))throw Error('Invalid SVG');
   return root.getAttribute('viewBox')||'0 0 456 672';
  });
  svgCache.set(n,task);try{return await task;}catch(e){svgCache.delete(n);throw e;}
 }
 function parseBox(v){const a=String(v||'0 0 456 672').trim().split(/[ ,]+/).map(Number);return a.length===4&&a.every(Number.isFinite)&&a[2]>0&&a[3]>0?{x:a[0],y:a[1],w:a[2],h:a[3]}:{x:0,y:0,w:456,h:672};}
 function polygonCenter(item){
  if(!item||!item.polygon)return null;
  const pts=String(item.polygon).trim().split(/\s+/).map(p=>p.split(',').map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite));
  if(!pts.length)return null;const ys=pts.map(p=>p[1]);return(Math.min(...ys)+Math.max(...ys))/2;
 }
 function button(){
  let b=document.getElementById('ayaAutoScrollToggle');if(b)return b;
  b=document.createElement('button');b.id='ayaAutoScrollToggle';b.type='button';b.textContent='التمرير التلقائي: إيقاف';b.setAttribute('aria-pressed','false');
  b.addEventListener('click',()=>setEnabled(!enabled));area.appendChild(b);return b;
 }
 function setEnabled(on){
  if(on&&isMadinah()){const b=button();b.textContent='غير متاح في مصحف المدينة حالياً';return;}
  enabled=!!on&&!isMadinah();const b=button();b.textContent=enabled?'التمرير التلقائي: تشغيل':'التمرير التلقائي: إيقاف';b.setAttribute('aria-pressed',String(enabled));
  area.classList.toggle('aya-auto-scroll-mode',enabled);
  if(enabled){lastPage=0;const active=currentItem();const activePage=active&&typeof pageFromTiming==='function'?pageFromTiming(active):null;rebuild(activePage).then(()=>{updateTarget(true);if(!audio.paused)start();});}
  else{stop();generation++;if(track){track.remove();track=null;}image.style.display='';if(baseLayer)baseLayer.style.visibility='';area.scrollTop=0;}
 }
 async function rebuild(centerOverride){
  if(!enabled||isMadinah())return;
  const token=++generation,center=clampPage(centerOverride||(typeof currentPage!=='undefined'?currentPage:1)),h=pageHeight();
  const pages=[center-1,center,center+1].filter(n=>n>=1&&n<=604),next=document.createElement('div');next.id='ayaAutoScrollTrack';
  for(const n of pages){
   const box=document.createElement('div');box.className='aya-auto-scroll-page';box.dataset.page=String(n);
   const img=document.createElement('img');img.alt='صفحة '+n;img.draggable=false;img.src=pageUrl(n);box.appendChild(img);
   try{box.dataset.viewBox=await viewBoxFor(n);}catch(e){box.dataset.viewBox='0 0 456 672';}
   if(token!==generation)return;
   const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');overlay.setAttribute('viewBox',box.dataset.viewBox);overlay.setAttribute('preserveAspectRatio','xMidYMid meet');overlay.classList.add('aya-auto-scroll-highlight');box.appendChild(overlay);
   box.style.height=h+'px';next.appendChild(box);
  }
  if(token!==generation)return;if(track)track.remove();track=next;area.insertBefore(track,area.firstChild);
  image.style.display='none';if(baseLayer)baseLayer.style.visibility='hidden';
  area.scrollTop=Math.max(0,pages.indexOf(center))*h;lastPage=center;paintActive();
 }
 function currentItem(){try{return typeof getActiveTiming==='function'?getActiveTiming():null;}catch(e){return null;}}
 function itemY(item){
  const pg=Number(typeof pageFromTiming==='function'?pageFromTiming(item):currentPage),box=track&&track.querySelector('[data-page="'+pg+'"]');
  if(!box)return null;const vb=parseBox(box.dataset.viewBox),cy=polygonCenter(item);if(cy==null)return null;
  return Array.from(track.children).indexOf(box)*pageHeight()+((cy-vb.y)/vb.h)*pageHeight();
 }
 function targetY(item){
  const list=typeof currentTiming!=='undefined'?currentTiming:[],i=list.indexOf(item);
  const y1=itemY(item);if(y1==null)return null;
  const thisPage=Number(typeof pageFromTiming==='function'?pageFromTiming(item):currentPage);
  const next=i>=0?list[i+1]:null;
  /* لا نستبق الصفحة التالية: الاستيفاء مسموح بين موضعين داخل الصفحة نفسها فقط. */
  const nextPage=next?Number(typeof pageFromTiming==='function'?pageFromTiming(next):thisPage):0;
  const y2=next&&nextPage===thisPage?itemY(next):null;
  const st=Number(item.start_time),en=Number(item.end_time),now=audio.currentTime*1000;
  const fraction=Number.isFinite(st)&&Number.isFinite(en)&&en>st?Math.max(0,Math.min(1,(now-st)/(en-st))):0;
  return y2!=null?y1+(y2-y1)*fraction:y1;
 }
 function paintActive(){
  if(!track)return;const item=currentItem();if(!item)return;
  const pg=Number(typeof pageFromTiming==='function'?pageFromTiming(item):currentPage),box=track.querySelector('[data-page="'+pg+'"]'),overlay=box&&box.querySelector('svg');if(!overlay)return;
  overlay.replaceChildren();if(!item.polygon)return;
  const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');
  poly.setAttribute('points',String(item.polygon).trim().split(/\s+/).join(' '));
  poly.setAttribute('fill','rgba(35,145,80,.12)');poly.setAttribute('stroke','rgba(35,145,80,.35)');poly.setAttribute('stroke-width','1.2');overlay.appendChild(poly);
 }
 function updateTarget(force){
  if(!enabled||!track||audio.paused||audio.seeking)return;const item=currentItem();if(!item)return;
  const pg=Number(typeof pageFromTiming==='function'?pageFromTiming(item):currentPage);
  if(pg!==lastPage&&pg>=1){rebuild(pg).then(()=>{if(enabled)updateTarget(true);});return;}
  const y=targetY(item);if(y==null)return;const desired=Math.max(0,y-pageHeight()*.42);
  if(force)area.scrollTop=desired;else{const d=desired-area.scrollTop,step=Math.max(1,(Number(audio.playbackRate)||1)*pageHeight()*.018);area.scrollTop+=Math.max(-step,Math.min(step,d));}
  paintActive();
 }
 function frame(){raf=0;if(!enabled||audio.paused)return;updateTarget(false);raf=requestAnimationFrame(frame);}
 function start(){if(enabled&&!audio.paused&&!raf)raf=requestAnimationFrame(frame);}
 function stop(){if(raf)cancelAnimationFrame(raf);raf=0;}
 audio.addEventListener('playing',start);audio.addEventListener('pause',stop);audio.addEventListener('ended',stop);
 audio.addEventListener('seeking',stop);audio.addEventListener('seeked',()=>{if(enabled){updateTarget(true);if(!audio.paused)start();}});
 audio.addEventListener('ratechange',()=>{if(enabled&&!audio.paused){stop();start();}});
 audio.addEventListener('timeupdate',()=>{if(enabled){if(!audio.paused)start();else updateTarget(true);}});
 window.addEventListener('resize',()=>{if(enabled)rebuild();});
 const observer=new MutationObserver(()=>{if(enabled&&isMadinah())setEnabled(false);});observer.observe(area,{attributes:true,attributeFilter:['class']});
 button();
})();