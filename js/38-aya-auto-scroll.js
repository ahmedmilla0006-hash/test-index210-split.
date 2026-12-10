/* Optional timing-synchronized mushaf auto-scroll — geometry-corrected */
(function(){
 'use strict';
 const area=document.getElementById('pageArea'), image=document.getElementById('quranPage');
 const baseLayer=document.getElementById('ayahHighlightLayer'), audio=document.getElementById('audio');
 if(!area||!image||!audio)return;
 let enabled=false,track=null,raf=0,lastPage=0,generation=0,lastFrameAt=0,appendPromise=Promise.resolve(),lastPaintedOverlay=null;
 const svgCache=new Map();
 const clampPage=n=>Math.max(1,Math.min(604,Number(n)||1));
 const pageHeight=()=>Math.max(1,area.clientHeight);
 function isMadinah(){return area.classList.contains('aya-madinah-mode');}
 function pageUrl(n){return isMadinah()?'https://cdn.quran.ws/svg/pages/v1.1.1/hafs-kfqc/'+String(n).padStart(3,'0')+'.svg':(typeof quranPageSvgUrl==='function'?quranPageSvgUrl(n):'https://www.mp3quran.net/api/quran_pages_svg/'+String(n).padStart(3,'0')+'.svg');}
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
  let b=document.getElementById('ayaAutoScrollToggle');
  if(!b){
   b=document.createElement('button');b.id='ayaAutoScrollToggle';b.type='button';
   b.setAttribute('aria-label','تشغيل أو إيقاف التمرير التلقائي');
   b.setAttribute('aria-pressed','false');
   b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 4.5 10 8l-6.5 3.5zM15 4v13m-4-4 4 4 4-4M15 10v9m-4-4 4 4 4-4" /></svg>';
   b.addEventListener('click',()=>setEnabled(!enabled));
  }
  const badge=document.getElementById('audioSourceIndicator');
  if(badge&&badge.parentNode){if(badge.nextElementSibling!==b)badge.insertAdjacentElement('afterend',b);}
  else {const row=document.querySelector('.reader-row');if(row&&b.parentNode!==row)row.appendChild(b);}
  return b;
 }
 function currentItem(){try{return typeof getActiveTiming==='function'?getActiveTiming():null;}catch(e){return null;}}
 function activePage(item){const n=item&&typeof pageFromTiming==='function'?Number(pageFromTiming(item)):0;return n>=1&&n<=604?n:0;}
 function imageGeometry(box){
  const nativeSvg=box&&box.querySelector(':scope > svg:not(.aya-auto-scroll-highlight)');
  if(nativeSvg){const r=nativeSvg.getBoundingClientRect(),b=box.getBoundingClientRect();return {left:r.left-b.left,top:r.top-b.top,width:r.width,height:r.height};}
  const img=box&&box.querySelector('img');if(!img)return null;
  const w=box.clientWidth,h=box.clientHeight,nw=img.naturalWidth||456,nh=img.naturalHeight||672;
  const scale=Math.min(w/nw,h/nh),rw=nw*scale,rh=nh*scale;
  return {left:(w-rw)/2,top:(h-rh)/2,width:rw,height:rh};
 }
 function positionOverlay(box){
  const g=imageGeometry(box),svg=box&&box.querySelector('svg');if(!g||!svg)return;
  svg.style.left=g.left+'px';svg.style.top=g.top+'px';svg.style.width=g.width+'px';svg.style.height=g.height+'px';
  /* Join consecutive mushaf pages edge-to-edge: no artificial white gap. */
  box.style.marginBottom='0px';
 }
 async function createPage(n,token){
  const box=document.createElement('div');box.className='aya-auto-scroll-page';box.dataset.page=String(n);
  let img=null;
  try{
   const source=await fetch(pageUrl(n),{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('SVG '+r.status);return r.text();});
   const doc=new DOMParser().parseFromString(source,'image/svg+xml'),root=doc.documentElement;
   if(!root||root.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid SVG');
   box.dataset.viewBox=root.getAttribute('viewBox')||'0 0 456 672';
   if(isMadinah()){
    const pageSvg=document.importNode(root,true);pageSvg.removeAttribute('width');pageSvg.removeAttribute('height');
    pageSvg.setAttribute('preserveAspectRatio','xMidYMid meet');pageSvg.style.cssText='display:block;width:100%;height:100%;max-width:100%;max-height:100%;';
    box.appendChild(pageSvg);
   }else{
    img=document.createElement('img');img.alt='صفحة '+n;img.draggable=false;img.loading='eager';img.src=pageUrl(n);box.appendChild(img);
   }
  }catch(e){box.dataset.viewBox='0 0 456 672';if(isMadinah())return null;}
  if(token!==generation)return null;
  const vb=parseBox(box.dataset.viewBox),availableWidth=area.clientWidth||456,availableHeight=pageHeight();
  const fitScale=Math.min(availableWidth/vb.w,availableHeight/vb.h);
  box.style.height=(vb.h*fitScale)+'px';
  if(!isMadinah()){
   const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');overlay.setAttribute('viewBox',box.dataset.viewBox);overlay.setAttribute('preserveAspectRatio','none');overlay.classList.add('aya-auto-scroll-highlight');box.appendChild(overlay);
   if(img)img.addEventListener('load',()=>positionOverlay(box),{once:true});
  }
  return box;
 }
 async function appendThrough(last,token){
  if(!track)return;
  const existing=Array.from(track.querySelectorAll('.aya-auto-scroll-page')).map(x=>Number(x.dataset.page));
  let max=existing.length?Math.max(...existing):0;
  for(let n=max+1;n<=last&&n<=604;n++){
   const box=await createPage(n,token);if(!box||token!==generation)return;
   track.appendChild(box);positionOverlay(box);
  }
 }
 async function rebuild(centerOverride){
  if(!enabled)return;
  const token=++generation,center=clampPage(centerOverride||(activePage(currentItem())|| (typeof currentPage!=='undefined'?currentPage:1))),h=pageHeight();
  const pages=Array.from({length:7},(_,i)=>center-2+i).filter(n=>n>=1&&n<=604),next=document.createElement('div');next.id='ayaAutoScrollTrack';
  for(const n of pages){
   const box=await createPage(n,token);if(!box||token!==generation)return;
   next.appendChild(box);
  }
  if(token!==generation)return;
  if(track)track.remove();track=next;area.insertBefore(track,area.firstChild);
  image.style.display='none';if(baseLayer)baseLayer.style.visibility='hidden';
  const madinahLayer=document.getElementById('ayaMadinahLayer');if(madinahLayer)madinahLayer.style.visibility='hidden';
  const centerBox=track.querySelector('[data-page="'+center+'"]');
  area.scrollTop=centerBox?centerBox.offsetTop:0;
  lastPage=center;lastFrameAt=0;
  track.querySelectorAll('.aya-auto-scroll-page').forEach(positionOverlay);
  paintActive();
 }
 function itemY(item){
  const pg=activePage(item),box=track&&track.querySelector('[data-page="'+pg+'"]');if(!box)return null;
  const vb=parseBox(box.dataset.viewBox),g=imageGeometry(box);if(!g)return null;
  if(isMadinah()){
   const surah=Number(item._surah||item.surah||(typeof timingSurahLoaded!=='undefined'?timingSurahLoaded:0)),ayah=Number(item.ayah);
   const polygon=box.querySelector('.ayahPolygon[surah="'+surah+'"][ayah="'+ayah+'"]');
   if(!polygon)return null;
   try{const r=polygon.getBBox();return box.offsetTop+g.top+((r.y+r.height/2-vb.y)/vb.h)*g.height;}catch(e){return null;}
  }
  const cy=polygonCenter(item);if(cy==null)return null;
  return box.offsetTop+g.top+((cy-vb.y)/vb.h)*g.height;
 }
 function targetY(item){
  const list=typeof currentTiming!=='undefined'?currentTiming:[],i=list.indexOf(item),y1=itemY(item);if(y1==null)return null;
  /* Continue interpolation into the next timed word, including across page boundaries. */
  const next=i>=0?list[i+1]:null,y2=next&&(!isMadinah()||activePage(next)===activePage(item))?itemY(next):null;
  const st=Number(item.start_time),en=Number(item.end_time),now=audio.currentTime*1000;
  const fraction=Number.isFinite(st)&&Number.isFinite(en)&&en>st?Math.max(0,Math.min(1,(now-st)/(en-st))):0;
  return y2!=null?y1+(y2-y1)*fraction:y1;
 }
 function paintActive(){
  if(!track)return;const item=currentItem();
  const pg=activePage(item),box=track.querySelector('[data-page="'+pg+'"]');
  if(isMadinah()){
   track.querySelectorAll('.ayahPolygon.auto-scroll-active').forEach(p=>{p.classList.remove('auto-scroll-active');p.style.removeProperty('fill');p.style.removeProperty('fill-opacity');p.style.removeProperty('stroke');});
   if(!box||!item)return;
   const surah=Number(item._surah||item.surah||(typeof timingSurahLoaded!=='undefined'?timingSurahLoaded:0)),ayah=Number(item.ayah);
   const polygon=box.querySelector('.ayahPolygon[surah="'+surah+'"][ayah="'+ayah+'"]');
   if(polygon){const mode=typeof highlightMode!=='undefined'?highlightMode:'ayah-highlight';if(mode!=='none'&&mode!=='word-only'){const color=typeof getAyahDisplayColor==='function'?getAyahDisplayColor():'#168443';polygon.classList.add('auto-scroll-active');polygon.style.setProperty('fill',color,'important');polygon.style.setProperty('fill-opacity','0.28','important');polygon.style.setProperty('stroke',color,'important');polygon.style.setProperty('stroke-width','1.2','important');}}
   return;
  }
  const overlay=box&&box.querySelector('.aya-auto-scroll-highlight');
  if(lastPaintedOverlay&&lastPaintedOverlay!==overlay)lastPaintedOverlay.replaceChildren();
  if(!overlay){lastPaintedOverlay=null;return;}
  lastPaintedOverlay=overlay;overlay.replaceChildren();
  if(!item)return;
  const pts=polygonPoints(item);if(!pts.length)return;
  const mode=typeof highlightMode!=='undefined'?highlightMode:'ayah-highlight';if(mode==='none'||mode==='word-only')return;
  const ns='http://www.w3.org/2000/svg',points=pts.map(p=>p[0]+','+p[1]).join(' ');
  const color=typeof getAyahDisplayColor==='function'?getAyahDisplayColor():(typeof highlightColor!=='undefined'?highlightColor:'#168443');
  if(mode==='ayah-highlight'){const poly=document.createElementNS(ns,'polygon');poly.setAttribute('points',points);poly.setAttribute('fill',color+'80');poly.setAttribute('stroke',color+'55');poly.setAttribute('stroke-width','.8');overlay.appendChild(poly);return;}
  const defs=document.createElementNS(ns,'defs'),clip=document.createElementNS(ns,'clipPath'),id='autoAyahClip'+pg,fid='autoAyahFilter'+pg;
  clip.setAttribute('id',id);clip.setAttribute('clipPathUnits','userSpaceOnUse');const poly=document.createElementNS(ns,'polygon');poly.setAttribute('points',points);clip.appendChild(poly);
  const filter=document.createElementNS(ns,'filter');filter.setAttribute('id',fid);const matrix=document.createElementNS(ns,'feColorMatrix');matrix.setAttribute('type','matrix');
  const hex=String(color).replace('#','');const rgb=/^[0-9a-fA-F]{6}$/.test(hex)?[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255):[.086,.518,.263];
  matrix.setAttribute('values','0.299 0.587 0.114 0 '+rgb[0]+' 0.299 0.587 0.114 0 '+rgb[1]+' 0.299 0.587 0.114 0 '+rgb[2]+' 0 0 0 1 0');filter.appendChild(matrix);defs.appendChild(clip);defs.appendChild(filter);overlay.appendChild(defs);
  const vb=parseBox(box.dataset.viewBox),img=document.createElementNS(ns,'image');img.setAttribute('href',pageUrl(pg));img.setAttribute('x',vb.x);img.setAttribute('y',vb.y);img.setAttribute('width',vb.w);img.setAttribute('height',vb.h);img.setAttribute('preserveAspectRatio','none');img.setAttribute('clip-path','url(#'+id+')');img.setAttribute('filter','url(#'+fid+')');overlay.appendChild(img);
 }
 function updateTarget(force,dt){
  if(!enabled||!track||audio.paused||audio.seeking)return;
  const item=currentItem();if(!item)return;
  const pg=activePage(item);
  if(pg&&pg!==lastPage){lastPage=pg;const max=track?Math.max(0,...Array.from(track.querySelectorAll('.aya-auto-scroll-page')).map(x=>Number(x.dataset.page))):pg;if(pg+3>max){appendPromise=appendPromise.then(()=>appendThrough(Math.min(604,pg+5),generation));}}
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
  enabled=!!on;const b=button();b.setAttribute('aria-pressed',String(enabled));
  area.classList.toggle('aya-auto-scroll-mode',enabled);
  area.classList.toggle('aya-auto-scroll-madinah',enabled&&isMadinah());
  if(enabled){lastPage=0;const active=currentItem();rebuild(activePage(active)|| (typeof currentPage!=='undefined'?currentPage:1)).then(()=>{updateTarget(true,0);if(!audio.paused)start();});}
  else{stop();generation++;if(track){track.remove();track=null;}lastPaintedOverlay=null;image.style.display='';if(baseLayer)baseLayer.style.visibility='';const ml=document.getElementById('ayaMadinahLayer');if(ml)ml.style.visibility='';area.classList.remove('aya-auto-scroll-madinah');area.scrollTop=0;}
 }
 audio.addEventListener('playing',start);audio.addEventListener('pause',stop);audio.addEventListener('ended',stop);
 audio.addEventListener('seeking',stop);audio.addEventListener('seeked',()=>{if(enabled){updateTarget(true,0);if(!audio.paused)start();}});
 audio.addEventListener('ratechange',()=>{if(enabled&&!audio.paused){stop();start();}});
 audio.addEventListener('timeupdate',()=>{if(enabled){if(!audio.paused)start();else updateTarget(true,0);}});
 window.addEventListener('resize',()=>{if(enabled){stop();const y=targetY(currentItem());if(y!=null)updateTarget(true,0);if(!audio.paused)start();}});
 const observer=new MutationObserver(()=>{if(enabled&&isMadinah()&&!area.classList.contains('aya-auto-scroll-madinah')){stop();rebuild(activePage(currentItem())||1);area.classList.add('aya-auto-scroll-madinah');}else if(enabled&&!isMadinah()&&area.classList.contains('aya-auto-scroll-madinah')){stop();rebuild(activePage(currentItem())||1);area.classList.remove('aya-auto-scroll-madinah');}});observer.observe(area,{attributes:true,attributeFilter:['class']});
 button();
})();
