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

  let enabled=false, requestId=0, activeAyah=null;
  function getPageNumber(){
    try{
      if(typeof currentPage!=='undefined' && Number.isFinite(Number(currentPage))) return Math.max(1,Math.min(604,Number(currentPage)));
    }catch(e){}
    const match=(pageImage.getAttribute('src')||'').match(/(\d{3})\.svg(?:[?#]|$)/);
    return match?Math.max(1,Math.min(604,Number(match[1]))):1;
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
      if(activeAyah){
        const same=imported.querySelector('.ayahPolygon[surah="'+activeAyah.surah+'"][ayah="'+activeAyah.ayah+'"]');
        if(same) same.classList.add('active');
      }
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
  // تلوين الآية الحالية تلقائياً وفق توقيت التلاوة، مثل المصحف العادي.
  function syncMadinahAyah(){
    if(!enabled) return;
    const svg=layer.querySelector('svg');
    const audioEl=document.getElementById('audio');
    if(!svg||!audioEl||typeof currentTiming==='undefined'||!Array.isArray(currentTiming)||!currentTiming.length) return;
    const now=audioEl.currentTime*1000;
    const item=currentTiming.find(entry=>{
      const start=Number(entry.start_time), end=Number(entry.end_time);
      return Number.isFinite(start)&&Number.isFinite(end)&&now>=start&&now<end;
    });
    if(!item) return;
    const surah=Number(item._surah||item.surah|| (typeof timingSurahLoaded!=='undefined'?timingSurahLoaded:0));
    const ayah=Number(item.ayah);
    if(!Number.isInteger(surah)||!Number.isInteger(ayah)||surah<1||ayah<1) return;
    activeAyah={surah:String(surah),ayah:String(ayah)};
    svg.querySelectorAll('.ayahPolygon.active').forEach(poly=>poly.classList.remove('active'));
    const current=svg.querySelector('.ayahPolygon[surah="'+surah+'"][ayah="'+ayah+'"]');
    if(current) current.classList.add('active');
  }
  const recitationAudio=document.getElementById('audio');
  if(recitationAudio){
    ['timeupdate','seeked','play','loadedmetadata'].forEach(eventName=>
      recitationAudio.addEventListener(eventName,syncMadinahAyah)
    );
  }
  toggle.addEventListener('click',()=>setMode(!enabled));
  pageImage.addEventListener('load',()=>{if(enabled)loadPage(getPageNumber());});
  const observer=new MutationObserver(()=>{if(enabled)loadPage(getPageNumber());});
  observer.observe(pageImage,{attributes:true,attributeFilter:['src']});
})();
