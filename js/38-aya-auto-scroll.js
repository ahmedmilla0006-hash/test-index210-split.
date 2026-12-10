/* Optional timing-synchronized mushaf auto-scroll — geometry-corrected */
(function(){
 'use strict';
 const area=document.getElementById('pageArea'), image=document.getElementById('quranPage');
 const baseLayer=document.getElementById('ayahHighlightLayer'), audio=document.getElementById('audio');
 if(!area||!image||!audio)return;
 let enabled=false,track=null,raf=0,lastPage=0,generation=0,lastFrameAt=0;
 const svgCache=new Map();
 const clampPage=n=>Math.max(1,Math.min(604,Number(n)||1));
 const pageHeight=()=>Math.max(1,area.clientHeight);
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
 function polygonPoints(item){
  if(!item||!item.polygon)return [];
  return String(item.polygon).trim().split(/\s+/).map(pair=>{
   const p=pair.split(',').map(Number);
   return p.length===2&&p.every(Number.isFinite)?p:null;
  }).filter(Boolean);
 }
 function polygonCenter(item){
  const pts=polygonPoints(item);
  if(!pts.length)return null;
  const ys=pts.map(p=>p[1]);return(Math.min(...ys)+Math.max(...ys))/2;
 }
 function button(){
  let b=document.getElementById('ayaAutoScrollToggle');if(b)return b;
  b=document.createElement('button');b.id='ayaAutoScrollToggle';b.type='button';b.textContent='التمرير التلقائي: إيقاف';b.setAttribute('aria-pressed','false');
  b.addEventListener('click',()=>setEnabled(!enabled));area.appendChild(b);return b;
 }
 function currentItem(){try{return typeof getActiveTiming==='function'?getActiveTiming():null;}catch(e){return null;}}
 function activePage(item){const n=item&&typeof pageFromTiming==='function'?Number(pageFromTiming(item)):0;return n>=1&&n<=604?n:0;}
 function imageGeometry(box){
  const img=box&&box.querySelector('img');if(!img)return null;
  const w=box.clientWidth,h=box.clientHeight,nw=img.naturalWidth||456,nh=img.naturalHeight||672;
  const scale=Math.min(w/nw,h/nh),rw=nw*scale,rh=nh*scale;
  return {left:(w-rw)/2,top:(h-rh)/2,width:rw,height:rh};
 }
 function positionOverlay(box){
  const g=imageGeometry(box),svg=box&&box.querySelector('svg');if(!g||!svg)return;
  svg.style.left=g.left+'px';svg.style.top=g.top+'px';svg.style.width=g.width+'px';svg.style.height=g.height+'px';
  /* The page wrapper itself is fitted to the rendered SVG, not the viewport height. */
  box.style.marginBottom=(g.height/18)+'px';
 }
 async function makePage(n,token){
  const box=document.createElement('div');box.className='aya-auto-scroll-page';box.dataset.page=String(n);
  const img=document.createElement('img');img.alt='صفحة '+n;img.draggable=false;img.src=pageUrl(n);box.appendChild(img);
  try{box.dataset.viewBox=await viewBoxFor(n);}catch(e){box.dataset.viewBox='0 0 456 672';}
  if(token!==generation)return null;
  const vb=parseBox(box.dataset.viewBox),availableWidth=area.clientWidth||456,availableHeight=pageHeight();
  const fitScale=Math.min(availableWidth/vb.w,availableHeight/vb.h);
  box.style.height=(vb.h*fitScale)+'px';
  const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');
  overlay.setAttribute('viewBox',box.dataset.viewBox);overlay.setAttribute('preserveAspectRatio','none');
  overlay.classList.add('aya-auto-scroll-highlight');box.appendChild(overlay);
  img.addEventListener('load',()=>positionOverlay(box),{once:true});
  return box;
 }
 async function rebuild(centerOverride){
  if(!enabled||isMadinah())return;
  const token=++generation,center=clampPage(centerOverride||(activePage(currentItem())|| (typeof currentPage!=='undefined'?currentPage:1)));
  const pages=[center-1,center,center+1].filter(n=>n>=1&&n<=604),next=document.createElement('div');next.id='ayaAutoScrollTrack';
  for(const n of pages){
   const box=await makePage(n,token);if(!box||token!==generation)return;next.appendChild(box);
  }
  if(token!==generation)return;
  if(track)track.remove();track=next;area.insertBefore(track,area.firstChild);
  image.style.display='none';if(baseLayer)baseLayer.style.visibility='hidden';
  const centerBox=track.querySelector('[data-page="'+center+'"]');
  area.scrollTop=centerBox?centerBox.offsetTop:0;
  lastPage=center;lastFrameAt=0;
  track.querySelectorAll('.aya-auto-scroll-page').forEach(positionOverlay);
  paintActive();
 }
 let shifting=false;
 async function advanceWindow(newCenter){
  if(!enabled||!track||shifting)return;
  const boxes=Array.from(track.children),first=boxes[0],last=boxes[boxes.length-1];
  if(!first||!last)return;
  const firstPage=Number(first.dataset.page),lastPageInTrack=Number(last.dataset.page);
  if(newCenter===lastPageInTrack&&firstPage<lastPageInTrack){
   shifting=true;const token=generation,following=lastPageInTrack+1;
   const added=following<=604?await makePage(following,token):null;
   if(token===generation&&enabled&&added){
    track.appendChild(added);positionOverlay(added);
    const removed=track.firstElementChild,delta=removed.offsetHeight+(parseFloat(getComputedStyle(removed).marginBottom)||0);
    removed.remove();area.scrollTop=Math.max(0,area.scrollTop-delta);
   }
   shifting=false;
  }else if(newCenter===firstPage&&firstPage>1){
   shifting=true;const token=generation,preceding=firstPage-1;
   const added=await makePage(preceding,token);
   if(token===generation&&enabled&&added){
    positionOverlay(added);track.insertBefore(added,track.firstChild);
    const delta=added.offsetHeight+(parseFloat(getComputedStyle(added).marginBottom)||0);
    area.scrollTop+=delta;
    const removed=track.lastElementChild;removed&&removed.remove();
   }
   shifting=false;
  }
 }
 function itemY(item){
  const pg=activePage(item),box=track&&track.querySelector('[data-page="'+pg+'"]');if(!box)return null;
  const vb=parseBox(box.dataset.viewBox),cy=polygonCenter(item),g=imageGeometry(box);if(cy==null||!g)return null;
  return box.offsetTop+g.top+((cy-vb.y)/vb.h)*g.height;
 }
 function targetY(item){
  const list=typeof currentTiming!=='undefined'?currentTiming:[],i=list.indexOf(item),y1=itemY(item);if(y1==null)return null;
  const pg=activePage(item),next=i>=0?list[i+1]:null;
  const y2=next&&activePage(next)===pg?itemY(next):null;
  const st=Number(item.start_time),en=Number(item.end_time),now=audio.currentTime*1000;
  const fraction=Number.isFinite(st)&&Number.isFinite(en)&&en>st?Math.max(0,Math.min(1,(now-st)/(en-st))):0;
  return y2!=null?y1+(y2-y1)*fraction:y1;
 }
 function paintActive(){
  if(!track)return;const item=currentItem();if(!item)return;
  const pg=activePage(item),box=track.querySelector('[data-page="'+pg+'"]'),overlay=box&&box.querySelector('svg');if(!overlay)return;
  overlay.replaceChildren();const pts=polygonPoints(item);if(!pts.length)return;
  const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');
  poly.setAttribute('points',pts.map(p=>p[0]+','+p[1]).join(' '));
  poly.setAttribute('fill','rgba(35,145,80,.12)');poly.setAttribute('stroke','rgba(35,145,80,.35)');poly.setAttribute('stroke-width','1.2');overlay.appendChild(poly);
 }
 function updateTarget(force,dt){
  if(!enabled||!track||audio.paused||audio.seeking)return;
  const item=currentItem();if(!item)return;
  const pg=activePage(item);
  if(pg&&pg!==lastPage){
   const visible=track.querySelector('[data-page="'+pg+'"]');
   if(visible){lastPage=pg;advanceWindow(pg);}
   else{rebuild(pg).then(()=>{if(enabled)updateTarget(true,0);});return;}
  }
  const y=targetY(item);if(y==null)return;
  const desired=Math.max(0,y-pageHeight()*.42);
  if(force){area.scrollTop=desired;}
  else{
   /* Follow the timing-derived position with time-based easing; no fixed pixels-per-frame speed. */
   const elapsed=Math.max(0,Math.min(100,Number(dt)||16));
   const alpha=1-Math.exp(-elapsed/115);
   area.scrollTop+=(desired-area.scrollTop)*alpha;
  }
  paintActive();
 }
 function frame(now){
  raf=0;if(!enabled||audio.paused)return;
  const dt=lastFrameAt?now-lastFrameAt:16;lastFrameAt=now;
  updateTarget(false,dt);raf=requestAnimationFrame(frame);
 }
 function start(){if(enabled&&!audio.paused&&!raf){lastFrameAt=0;raf=requestAnimationFrame(frame);}}
 function stop(){if(raf)cancelAnimationFrame(raf);raf=0;lastFrameAt=0;}
 function setEnabled(on){
  if(on&&isMadinah()){const b=button();b.textContent='غير متاح في مصحف المدينة حالياً';return;}
  enabled=!!on&&!isMadinah();const b=button();b.textContent=enabled?'التمرير التلقائي: تشغيل':'التمرير التلقائي: إيقاف';b.setAttribute('aria-pressed',String(enabled));
  area.classList.toggle('aya-auto-scroll-mode',enabled);
  if(enabled){lastPage=0;const active=currentItem();rebuild(activePage(active)|| (typeof currentPage!=='undefined'?currentPage:1)).then(()=>{updateTarget(true,0);if(!audio.paused)start();});}
  else{stop();generation++;if(track){track.remove();track=null;}image.style.display='';if(baseLayer)baseLayer.style.visibility='';area.scrollTop=0;}
 }
 audio.addEventListener('playing',start);audio.addEventListener('pause',stop);audio.addEventListener('ended',stop);
 audio.addEventListener('seeking',stop);audio.addEventListener('seeked',()=>{if(enabled){updateTarget(true,0);if(!audio.paused)start();}});
 audio.addEventListener('ratechange',()=>{if(enabled&&!audio.paused){stop();start();}});
 audio.addEventListener('timeupdate',()=>{if(enabled){if(!audio.paused)start();else updateTarget(true,0);}});
 window.addEventListener('resize',()=>{if(enabled)rebuild(activePage(currentItem())||undefined);});
 const observer=new MutationObserver(()=>{if(enabled&&isMadinah())setEnabled(false);});observer.observe(area,{attributes:true,attributeFilter:['class']});
 button();
})();
