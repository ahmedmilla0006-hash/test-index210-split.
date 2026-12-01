/* معاينة مصحف المدينة SVG - حفص، مستقلة عن نظام التلوين والصوت الحالي */
(function(){
  'use strict';
  const base='https://cdn.quran.ws/svg/pages/v1.1.1/hafs-kfqc/';
  const pageImage=document.getElementById('quranPage');
  const pageArea=document.getElementById('pageArea');
  if(!pageImage||!pageArea||document.getElementById('ayaMadinahToggle')) return;

  const toggle=document.createElement('button');
  toggle.id='ayaMadinahToggle';
  toggle.type='button';
  toggle.textContent='مصحف المدينة';
  toggle.setAttribute('aria-pressed','false');
  toggle.setAttribute('aria-label','التبديل إلى مصحف المدينة التجريبي');
  const layer=document.createElement('div');
  layer.id='ayaMadinahLayer';
  layer.setAttribute('aria-label','صفحة مصحف المدينة برواية حفص');
  pageArea.appendChild(layer);
  pageArea.appendChild(toggle);

  let enabled=false, requestId=0, activeAyah=null, loadedPage=0;
  function getPageNumber(){
    // اعتمد رقم الصفحة من مصدر الصفحة المعروض أولاً؛ currentPage قد يتأخر
    // عن تحديث الصورة أثناء التنقل السريع بين الصفحات.
    const src=pageImage.getAttribute('src')||'';
    const match=src.match(/(?:^|[^0-9])(\d{1,3})(?=\.(?:svg|png|jpe?g|webp)(?:[?#]|$))/i)
      ||src.match(/(?:page|pages)[/_-](\d{1,3})/i);
    if(match) return Math.max(1,Math.min(604,Number(match[1])));
    try{
      if(typeof currentPage!=='undefined' && Number.isFinite(Number(currentPage))) return Math.max(1,Math.min(604,Number(currentPage)));
    }catch(e){}
    return 1;
  }
  function setMode(on){
    enabled=!!on;
    pageArea.classList.toggle('aya-madinah-mode',enabled);
    layer.classList.toggle('active',enabled);
    pageImage.style.visibility=enabled?'hidden':'';
    const oldHighlight=document.getElementById('ayahHighlightLayer');
    if(oldHighlight) oldHighlight.style.visibility=enabled?'hidden':'';
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.textContent=enabled?'العودة للمصحف الحالي':'مصحف المدينة';
    if(enabled) loadPage(getPageNumber());
  }
  async function loadPage(number){
    const n=Math.max(1,Math.min(604,Number(number)||1));
    const token=++requestId;
    loadedPage=n;
    activeAyah=null;
    layer.replaceChildren();
    const label=document.createElement('div');
    label.textContent='جارٍ تحميل صفحة مصحف المدينة…';
    label.style.cssText='padding:20px;color:#555;font:14px Tahoma';
    layer.appendChild(label);
    try{
      const response=await fetch(base+String(n).padStart(3,'0')+'.svg');
      if(!response.ok) throw new Error('HTTP '+response.status);
      const source=await response.text();
      if(token!==requestId||!enabled) return;
      const doc=new DOMParser().parseFromString(source,'image/svg+xml');
      const svg=doc.documentElement;
      if(svg.localName!=='svg'||doc.querySelector('parsererror')) throw new Error('SVG غير صالح');
      svg.removeAttribute('width');svg.removeAttribute('height');
      svg.setAttribute('width','100%');
      svg.setAttribute('height','100%');
      svg.setAttribute('preserveAspectRatio','xMidYMid meet');
      svg.style.width='100%';
      svg.style.height='100%';
      svg.style.maxWidth='100%';
      svg.style.maxHeight='100%';
      svg.setAttribute('role','img');svg.setAttribute('aria-label','صفحة '+n+' من مصحف المدينة');
      const imported=document.importNode(svg,true);
      imported.querySelectorAll('.ayahPolygon').forEach(poly=>{
        poly.addEventListener('click',async()=>{
          imported.querySelectorAll('.ayahPolygon.active').forEach(x=>x.classList.remove('active'));
          poly.classList.add('active');
          activeAyah={surah:poly.getAttribute('surah'),ayah:poly.getAttribute('ayah')};
          renderMadinahAyahText(activeAyah.surah,activeAyah.ayah);

          // استخدم توقيت القارئ المحدد في مشغل آية لتشغيل الآية نفسها.
          const surahNumber=Number(activeAyah.surah);
          const ayahNumber=Number(activeAyah.ayah);
          if(!Number.isInteger(surahNumber)||!Number.isInteger(ayahNumber)) return;
          if(typeof fetchTimingForSurah!=='function'||typeof seekToAyahItem!=='function'){
            console.warn('Aya audio timing functions are not available yet.');
            return;
          }
          try{
            const timings=await fetchTimingForSurah(surahNumber);
            const item=timings.find(entry=>
              Number(entry.ayah)===ayahNumber &&
              Number(entry._surah||surahNumber)===surahNumber
            );
            if(!item){
              if(typeof setStatus==='function') setStatus('توقيت هذه الآية غير متوفر لهذا القارئ');
              return;
            }
            if(typeof currentTiming!=='undefined') currentTiming=timings;
            if(typeof timingSurahLoaded!=='undefined') timingSurahLoaded=surahNumber;
            seekToAyahItem(item,{autoPlay:true});
          }catch(error){
            console.error('Aya Madinah ayah playback failed:',error);
            if(typeof setStatus==='function') setStatus('تعذر تشغيل الآية؛ تحقق من اتصال الإنترنت');
          }
        });
      });
      layer.replaceChildren(imported);
      if(activeAyah) renderMadinahAyahText(activeAyah.surah,activeAyah.ayah);
      syncMadinahAyah();
    }catch(error){
      if(token===requestId) {
        layer.replaceChildren();
        const message=document.createElement('div');
        message.textContent='تعذّر تحميل صفحة مصحف المدينة. تحقق من اتصال الإنترنت.';
        message.style.cssText='padding:20px;color:#a22;font:14px Tahoma';
        layer.appendChild(message);
      }
    }
  }
  // تلوين حروف الآية نفسها: ننسخ مسارات خط الصفحة ونقصّ النسخة
  // على حدود الآية الحالية، بدلاً من وضع خلفية ملونة فوقها.
  function renderMadinahAyahText(surahValue,ayahValue){
    if(!enabled) return;
    const svg=layer.querySelector('svg');
    if(!svg) return;
    const surah=Number(surahValue), ayah=Number(ayahValue);
    const polygon=svg.querySelector('.ayahPolygon[surah="'+surah+'"][ayah="'+ayah+'"]');
    const pageDrawing=Array.from(svg.children).find(node=>node.localName==='g');
    if(!polygon||!pageDrawing) return;
    const overlayId='ayaMadinahColoredGlyphs';
    const previous=svg.querySelector('#'+overlayId);
    if(previous) previous.remove();
    let defs=svg.querySelector(':scope > defs');
    if(!defs){defs=document.createElementNS('http://www.w3.org/2000/svg','defs');svg.insertBefore(defs,svg.firstChild);}
    let clip=defs.querySelector('#ayaMadinahAyahClip');
    if(clip) clip.remove();
    clip=document.createElementNS('http://www.w3.org/2000/svg','clipPath');
    clip.setAttribute('id','ayaMadinahAyahClip');
    clip.setAttribute('clipPathUnits','userSpaceOnUse');
    const clipShape=document.createElementNS('http://www.w3.org/2000/svg','path');
    clipShape.setAttribute('d',polygon.getAttribute('d')||'');
    clip.appendChild(clipShape);
    defs.appendChild(clip);
    // طبقة القص تكون في إحداثيات SVG الأساسية، بينما تبقى مجموعة
    // الحروف داخلها محتفظة بتحويلاتها الأصلية؛ بذلك يطابق القص حدود الآية.
    const colored=document.createElementNS('http://www.w3.org/2000/svg','g');
    colored.setAttribute('id',overlayId);
    colored.setAttribute('clip-path','url(#ayaMadinahAyahClip)');
    const glyphCopy=pageDrawing.cloneNode(true);
    glyphCopy.querySelectorAll('path').forEach(path=>{
      path.setAttribute('fill','#168443');
      path.style.setProperty('fill','#168443','important');
    });
    colored.appendChild(glyphCopy);
    // وضع نسخة الحروف فوق الأصل مع بقاء بقية الصفحة كما هي.
    svg.insertBefore(colored,polygon);
    svg.querySelectorAll('.ayahPolygon.active').forEach(node=>node.classList.remove('active'));
    polygon.classList.add('active');
  }

  function syncMadinahAyah(){
    if(!enabled) return;
    const audioEl=document.getElementById('audio');
    if(!audioEl||typeof currentTiming==='undefined'||!Array.isArray(currentTiming)||!currentTiming.length) return;
    const now=audioEl.currentTime*1000;
    const item=currentTiming.find(entry=>{
      const start=Number(entry.start_time), end=Number(entry.end_time);
      return Number.isFinite(start)&&Number.isFinite(end)&&now>=start&&now<end;
    });
    if(!item) return;
    const surah=Number(item._surah||item.surah||(typeof timingSurahLoaded!=='undefined'?timingSurahLoaded:0));
    const ayah=Number(item.ayah);
    if(!Number.isInteger(surah)||!Number.isInteger(ayah)||surah<1||ayah<1) return;
    activeAyah={surah:String(surah),ayah:String(ayah)};
    renderMadinahAyahText(surah,ayah);
  }
  const recitationAudio=document.getElementById('audio');
  if(recitationAudio){
    ['timeupdate','seeked','play','loadedmetadata'].forEach(eventName=>
      recitationAudio.addEventListener(eventName,syncMadinahAyah)
    );
  }
  toggle.addEventListener('click',()=>setMode(!enabled));
  pageImage.addEventListener('load',()=>{if(enabled)loadPage(getPageNumber());});
  const observer=new MutationObserver(()=>{
    if(enabled){
      const next=getPageNumber();
      if(next!==loadedPage) loadPage(next);
    }
  });
  observer.observe(pageImage,{attributes:true,attributeFilter:['src']});
  // بعض إصدارات القارئ تحدّث رقم الصفحة قبل أن يتغيّر src للصورة.
  window.setInterval(()=>{
    if(enabled){
      const next=getPageNumber();
      if(next!==loadedPage) loadPage(next);
    }
  },350);
})();
