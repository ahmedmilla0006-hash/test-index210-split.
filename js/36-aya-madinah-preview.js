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
  // التبديل أصبح من القائمة الجانبية فقط.
  toggle.hidden=true;

  let enabled=false, requestId=0, activeAyah=null, loadedPage=0, displayedPage=0, lastRenderedAyahKey='';
  // احتفظ بآخر الصفحات في الذاكرة، وجهّز الصفحات المجاورة مسبقاً لتسريع التقليب.
  const pageSourceCache=new Map();
  const pageSourceRequests=new Map();
  async function getPageSource(number){
    const n=Math.max(1,Math.min(604,Number(number)||1));
    if(pageSourceCache.has(n)) return pageSourceCache.get(n);
    if(pageSourceRequests.has(n)) return pageSourceRequests.get(n);
    const task=fetch(base+String(n).padStart(3,'0')+'.svg',{cache:'force-cache'})
      .then(response=>{
        if(!response.ok) throw new Error('HTTP '+response.status);
        return response.text();
      })
      .then(source=>{
        pageSourceCache.set(n,source);
        // حدّ الذاكرة حتى لا تتراكم صفحات المصحف كلها أثناء جلسة طويلة.
        while(pageSourceCache.size>9) pageSourceCache.delete(pageSourceCache.keys().next().value);
        return source;
      })
      .finally(()=>pageSourceRequests.delete(n));
    pageSourceRequests.set(n,task);
    return task;
  }
  function prefetchPage(number){
    const n=Number(number);
    if(n<1||n>604||pageSourceCache.has(n)||pageSourceRequests.has(n)) return;
    getPageSource(n).catch(()=>{});
  }
  // احسب إطار صفحة المدينة من أبعاد SVG ومساحة القارئ نفسها،
  // دون قراءة موضع/حجم صورة المصحف العادي.
  function alignMadinahLayer(){
    if(!enabled) return;
    const svg=layer.querySelector('svg');
    if(!svg) return;
    const areaWidth=pageArea.clientWidth;
    const areaHeight=pageArea.clientHeight;
    if(!areaWidth||!areaHeight) return;
    let ratio=1;
    const viewBox=(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
    if(viewBox.length===4&&viewBox[2]>0&&viewBox[3]>0) ratio=viewBox[2]/viewBox[3];
    else{
      const width=parseFloat(svg.getAttribute('width'));
      const height=parseFloat(svg.getAttribute('height'));
      if(width>0&&height>0) ratio=width/height;
    }
    const style=getComputedStyle(pageArea);
    const padL=parseFloat(style.paddingLeft)||0;
    const padR=parseFloat(style.paddingRight)||0;
    const padT=parseFloat(style.paddingTop)||0;
    const padB=parseFloat(style.paddingBottom)||0;
    const availableWidth=Math.max(1,areaWidth-padL-padR);
    const availableHeight=Math.max(1,areaHeight-padT-padB-8);
    let height=Math.min(availableHeight,availableWidth/ratio);
    let width=height*ratio;
    const userScale=Math.max(0.7,Math.min(2.2,Number(localStorage.getItem('quranPageScale'))||1));
    width*=userScale;height*=userScale;
    const centerX=padL+(availableWidth/2);
    const centerY=padT+(availableHeight/2);
    layer.style.left=(centerX-width/2+pageArea.scrollLeft-pageArea.clientLeft)+'px';
    layer.style.top=(centerY-height/2+pageArea.scrollTop-pageArea.clientTop)+'px';
    layer.style.width=width+'px';
    layer.style.height=height+'px';
  }
  function getPageNumber(){
    // currentPage هو المرجع الفوري بعد التقليب؛ لا نعتمد على src للصورة
    // المخفية في وضع المدينة، فقد يتأخر تحديثها أو يصل طلب صورة قديم.
    try{
      if(typeof currentPage!=='undefined' && Number.isFinite(Number(currentPage))){
        return Math.max(1,Math.min(604,Number(currentPage)));
      }
    }catch(e){}
    const src=pageImage.getAttribute('src')||'';
    const match=src.match(/(?:^|[^0-9])(\d{1,3})(?=\.(?:svg|png|jpe?g|webp)(?:[?#]|$))/i)
      ||src.match(/(?:page|pages)[/_-](\d{1,3})/i);
    if(match) return Math.max(1,Math.min(604,Number(match[1])));
    return 1;
  }
  function setMode(on){
    enabled=!!on;
    try{localStorage.setItem('ayaMushafMode',enabled?'madinah':'standard');}catch(e){}
    pageArea.classList.toggle('aya-madinah-mode',enabled);
    layer.classList.toggle('active',enabled);
    pageImage.style.visibility=enabled?'hidden':'';
    const oldHighlight=document.getElementById('ayahHighlightLayer');
    if(oldHighlight) oldHighlight.style.visibility=enabled?'hidden':'';
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.textContent=enabled?'العودة للمصحف الحالي':'مصحف المدينة';
    if(enabled){alignMadinahLayer();loadPage(getPageNumber());}
  }
  async function loadPage(number){
    const n=Math.max(1,Math.min(604,Number(number)||1));
    const token=++requestId;
    loadedPage=n;
    activeAyah=null;
    lastRenderedAyahKey='';
    // لا نمسح الصفحة الحالية ولا نظهر رسالة تحميل؛ نستبدلها فور جهوز الصفحة الجديدة.
    try{
      const source=await getPageSource(n);
      // لا تعرض نتيجة طلب صفحة قديمة إذا تغيّر رقم التنقل الأساسي أثناء انتظار الشبكة.
      // requestId يحمي من الطلبات الأحدث داخل هذه الطبقة، وهذا الفحص يحمي أيضاً
      // من أي طلب قديم لم يصل إشعار تحديثه إلى طبقة المدينة بعد.
      let navigationPage=n;
      try{if(typeof currentPage!=='undefined'&&Number.isFinite(Number(currentPage))) navigationPage=Number(currentPage);}catch(e){}
      if(token!==requestId||!enabled||navigationPage!==n) return;
      const doc=new DOMParser().parseFromString(source,'image/svg+xml');
      const svg=doc.documentElement;
      if(svg.localName!=='svg'||doc.querySelector('parsererror')) throw new Error('SVG غير صالح');
      svg.setAttribute('preserveAspectRatio','xMidYMid meet');
      svg.style.width='100%';
      svg.style.height='100%';
      svg.style.maxWidth='100%';
      svg.style.maxHeight='100%';
      svg.setAttribute('role','img');svg.setAttribute('aria-label','صفحة '+n+' من مصحف المدينة');
      const imported=document.importNode(svg,true);
      // طبّق التكبير قبل إظهار الصفحة لتفادي ظهورها لحظة بالحجم القديم.
      const initialFactor=n<=2?1.5:1;
      const initialScale=Math.max(0.7,Math.min(2.2,Number(localStorage.getItem('quranPageScale'))||1));
      imported.style.transform=initialFactor>1?'translateY(-33.333%) scale('+(initialScale*initialFactor)+')':'scale('+initialScale+')';
      imported.style.transformOrigin='center top';
      imported.style.transition='none';
      // تظل الآيات قابلة للاختيار، وتُدار اللمسات من معالج موحد أدناه.
      layer.replaceChildren(imported);
      // loadedPage يتغير عند بدء الطلب، أما displayedPage فيتغير بعد عرض SVG فعلياً؛
      // هذا يمنع تطبيق قياس الصفحة التالية على الصفحة القديمة أثناء انتظار التحميل.
      displayedPage=n;
      alignMadinahLayer();
      // كل صفحة SVG جديدة تحتاج إعادة تطبيق التكبير المحفوظ حتى لو لم تتغير قيمته.
      lastMadinahScale='';
      syncMadinahDisplaySettings();
      if(activeAyah) renderMadinahAyahText(activeAyah.surah,activeAyah.ayah);
      syncMadinahAyah();
      // جهّز الصفحتين المجاورتين بالخلفية، دون تعطيل عرض الصفحة الحالية.
      setTimeout(()=>{if(enabled&&loadedPage===n){
        // جهّز عدة صفحات في الاتجاهين لتكون جاهزة قبل أن يطلبها المستخدم.
        [n-1,n+1,n-2,n+2,n-3,n+3].forEach(prefetchPage);
      }},0);
    }catch(error){
      let navigationPage=n;
      try{if(typeof currentPage!=='undefined'&&Number.isFinite(Number(currentPage))) navigationPage=Number(currentPage);}catch(e){}
      if(token===requestId&&enabled&&navigationPage===n) {
        layer.replaceChildren();
        const message=document.createElement('div');
        message.textContent='تعذّر تحميل صفحة مصحف المدينة. تحقق من اتصال الإنترنت.';
        message.style.cssText='padding:20px;color:#a22;font:14px Tahoma';
        layer.appendChild(message);
      }
    }
  }
  // التقاط أزرار السابق والتالي قبل أي معالج آخر وتوجيهها إلى التنقل الموحد.
  document.addEventListener('click',function(event){
    const button=event.target&&event.target.closest?event.target.closest('#prevButton,#nextButton'):null;
    if(!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const delta=button.id==='prevButton'?-1:1;
    if(typeof window.__ayaNavigateMushafPage==='function') window.__ayaNavigateMushafPage(delta);
  },true);

  // استقبال رقم الصفحة مباشرة من دالة التنقل الأساسية، دون انتظار مراقبة src.
  window.__ayaMadinahPageChanged=function(pageNumber){
    if(!enabled) return;
    const n=Math.max(1,Math.min(604,Number(pageNumber)||1));
    if(n!==displayedPage || !layer.querySelector('svg')) loadPage(n);
  };

  // نفس إيماءات المصحف العادي: نقرة سريعة للمشغل، متوسطة للتفسير،
  // ومطوّلة لبدء التلاوة من الآية المحددة.
  let ayahPressTimer=null, ayahPressStart=null, ayahPressLong=false, ayahPressTafsir=false, suppressMadinahClick=false, madinahTouchHandled=false;
  const TAFSIR_PRESS_MS=200, LONG_PRESS_MS=700, TAP_MOVE_MAX=12;
  function clearAyahPress(){
    if(ayahPressTimer){clearTimeout(ayahPressTimer);ayahPressTimer=null;}
  }
  function getPressedPolygon(target){
    return target&&target.closest?target.closest('.ayahPolygon'):null;
  }
  function selectPolygon(poly){
    if(!poly) return null;
    activeAyah={surah:poly.getAttribute('surah'),ayah:poly.getAttribute('ayah')};
    window.__lastTafsirRef={surah:Number(activeAyah.surah),ayah:Number(activeAyah.ayah)};
    renderMadinahAyahText(activeAyah.surah,activeAyah.ayah);
    return {surah:Number(activeAyah.surah),ayah:Number(activeAyah.ayah)};
  }
  async function playSelectedAyah(poly){
    const ref=selectPolygon(poly);
    if(!ref||!Number.isInteger(ref.surah)||!Number.isInteger(ref.ayah)) return;
    if(typeof setReadingUIHidden==='function') setReadingUIHidden(true);
    if(typeof fetchTimingForSurah!=='function'||typeof seekToAyahItem!=='function') return;
    try{
      const timings=await fetchTimingForSurah(ref.surah);
      const item=timings.find(entry=>Number(entry.ayah)===ref.ayah&&Number(entry._surah||ref.surah)===ref.surah);
      if(!item){
        if(typeof setStatus==='function') setStatus('توقيت هذه الآية غير متوفر لهذا القارئ');
        return;
      }
      if(typeof currentTiming!=='undefined') currentTiming=timings;
      if(typeof timingSurahLoaded!=='undefined') timingSurahLoaded=ref.surah;
      seekToAyahItem(item,{autoPlay:true});
      try{if(navigator.vibrate)navigator.vibrate(18);}catch(e){}
    }catch(error){
      console.error('Aya Madinah ayah playback failed:',error);
      if(typeof setStatus==='function') setStatus('تعذر تشغيل الآية؛ تحقق من اتصال الإنترنت');
    }
  }
  layer.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch') return; // اللمس على Android يعالج بأحداث touch أدناه
    // امنع معالج المصحف العادي على pageArea من ابتلاع اللمسة أو تشغيل مؤقتاته بالتوازي.
    e.stopPropagation();
    const poly=getPressedPolygon(e.target);
    if(!enabled||!poly||e.button!==0) return;
    ayahPressStart={x:e.clientX,y:e.clientY,time:Date.now(),poly};
    ayahPressLong=false;ayahPressTafsir=false;clearAyahPress();
    ayahPressTimer=setTimeout(()=>{
      ayahPressTimer=null;ayahPressLong=true;ayahPressTafsir=false;
      playSelectedAyah(poly);
    },LONG_PRESS_MS);
    // بلوغ 200ms يؤهل الضغط للتفسير عند رفع الإصبع، ما لم يبلغ 700ms.
    ayahPressStart.tafsirTimer=setTimeout(()=>{
      ayahPressTafsir=true;
      try{if(navigator.vibrate)navigator.vibrate(8);}catch(err){}
    },TAFSIR_PRESS_MS);
  },{passive:true});
  layer.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch') return;
    if(!ayahPressStart||!ayahPressTimer) return;
    if(Math.abs(e.clientX-ayahPressStart.x)>TAP_MOVE_MAX||Math.abs(e.clientY-ayahPressStart.y)>TAP_MOVE_MAX){
      clearAyahPress();
      if(ayahPressStart.tafsirTimer)clearTimeout(ayahPressStart.tafsirTimer);
      ayahPressStart=null;
    }
  },{passive:true});
  // نعتمد حدث click الأصلي للنقرة السريعة؛ بعض أجهزة Android لا تُكمل
  // pointerup بالطريقة المتوقعة فوق مسارات SVG الشفافة.
  layer.addEventListener('click',e=>{
    e.stopPropagation();
    if(!enabled) return;
    if(suppressMadinahClick){
      suppressMadinahClick=false;
      return;
    }
    if(typeof toggleReadingUI==='function') toggleReadingUI();
  });
  layer.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch') return;
    e.stopPropagation();
    if(!ayahPressStart) return;
    clearAyahPress();
    if(ayahPressStart.tafsirTimer)clearTimeout(ayahPressStart.tafsirTimer);
    const press=ayahPressStart;ayahPressStart=null;
    const moved=Math.abs(e.clientX-press.x)>=TAP_MOVE_MAX||Math.abs(e.clientY-press.y)>=TAP_MOVE_MAX;
    if(moved||ayahPressLong){suppressMadinahClick=true;setTimeout(()=>{suppressMadinahClick=false;},500);ayahPressLong=false;ayahPressTafsir=false;return;}
    if(ayahPressTafsir){
      const ref=selectPolygon(press.poly);
      if(ref&&typeof window.__ayaOpenTafsir==='function'){
        window.__lastTafsirRef={surah:ref.surah,ayah:ref.ayah};
        window.__ayaOpenTafsir({surah:ref.surah,ayah:ref.ayah});
      }
      suppressMadinahClick=true;setTimeout(()=>{suppressMadinahClick=false;},500);
      ayahPressTafsir=false;
      return;
    }
  },{passive:true});
  layer.addEventListener('pointercancel',e=>{
    if(e.pointerType==='touch') return;
    e.stopPropagation();
    clearAyahPress();
    if(ayahPressStart&&ayahPressStart.tafsirTimer)clearTimeout(ayahPressStart.tafsirTimer);
    ayahPressStart=null;ayahPressLong=false;ayahPressTafsir=false;
  },{passive:true});

  // Android WebView: نعالج اللمس الأصلي مباشرة لأن pointerup قد لا يصل
  // بصورة مستقرة فوق مسارات SVG الشفافة.
  let touchStart=null, touchLong=false, touchTafsir=false, touchSwipe=false, touchSwipeDirection=0, touchLongTimer=null, touchTafsirTimer=null;
  function clearMadinahTouchTimers(){
    if(touchLongTimer){clearTimeout(touchLongTimer);touchLongTimer=null;}
    if(touchTafsirTimer){clearTimeout(touchTafsirTimer);touchTafsirTimer=null;}
  }
  layer.addEventListener('touchstart',e=>{
    // اسمح لمعالج pageArea الأصلي باستلام بداية الإيماءة؛ هو المسؤول الوحيد عن تقليب الصفحة.
    // اترك WebView يولّد click الطبيعي بعد اللمسة؛ هو المسؤول عن إظهار المشغّل.
    const t=e.changedTouches&&e.changedTouches[0];
    if(!enabled||!t) return;
    const poly=getPressedPolygon(e.target);
    // النقرة السريعة تُظهر المشغّل حتى لو لم يقع الهدف مباشرة داخل مضلع آية.
    // التفسير والتلاوة المطوّلة يظلان مرتبطين بآية محددة فقط.
    madinahTouchHandled=true;
    touchStart={x:t.clientX,y:t.clientY,time:Date.now(),poly};
    touchLong=false;touchTafsir=false;touchSwipe=false;touchSwipeDirection=0;clearMadinahTouchTimers();
    if(poly){
      touchTafsirTimer=setTimeout(()=>{touchTafsir=true;try{if(navigator.vibrate)navigator.vibrate(8);}catch(err){}},TAFSIR_PRESS_MS);
      touchLongTimer=setTimeout(()=>{touchLong=true;touchTafsir=false;playSelectedAyah(poly);},LONG_PRESS_MS);
    }
  },{passive:false});
  layer.addEventListener('touchmove',e=>{
    e.stopPropagation();
    if(!touchStart)return;
    const t=e.changedTouches&&e.changedTouches[0];
    if(!t)return;
    const dx=t.clientX-touchStart.x, dy=t.clientY-touchStart.y;
    // اتبع شرط السحب نفسه المستخدم في المصحف العادي؛ لا تثبّت الاتجاه أثناء الحركة.
    if(Math.abs(dx)>=60){
      clearMadinahTouchTimers();touchLong=false;touchTafsir=false;
      return;
    }
    if(Math.abs(dy)>TAP_MOVE_MAX && Math.abs(dy)>Math.abs(dx)){
      clearMadinahTouchTimers();touchStart=null;touchLong=false;touchTafsir=false;
    }
  },{passive:true});
  layer.addEventListener('touchend',e=>{
    // لا نوقف انتشار الحدث: معالج المصحف الأساسي على pageArea ينفذ التقليب مرة واحدة.
    if(!touchStart)return;
    const t=e.changedTouches&&e.changedTouches[0], press=touchStart;
    clearMadinahTouchTimers();touchStart=null;
    const dx=t?t.clientX-press.x:0, dy=t?t.clientY-press.y:0;
    // نفس آلية المصحف العادي: حدّ أفقي 60px والاتجاه حسب موضع الإصبع عند الرفع.
    if(Math.abs(dx)>=60){
      // السحب الأفقي يُترك لمعالج pageArea الأصلي حتى لا تنفذ الإيماءة مرتين.
      touchSwipe=false;touchSwipeDirection=0;touchLong=false;touchTafsir=false;madinahTouchHandled=false;
      return;
    }
    const moved=t&&(Math.abs(dx)>=TAP_MOVE_MAX||Math.abs(dy)>=TAP_MOVE_MAX);
    if(moved||touchLong){touchLong=false;touchTafsir=false;return;}
    if(touchTafsir){
      const ref=selectPolygon(press.poly);
      if(ref&&typeof window.__ayaOpenTafsir==='function'){
        window.__lastTafsirRef={surah:ref.surah,ayah:ref.ayah};
        window.__ayaOpenTafsir({surah:ref.surah,ayah:ref.ayah});
      }
      touchTafsir=false;return;
    }
    if(!touchTafsir && typeof toggleReadingUI==='function') toggleReadingUI();
  },{passive:true});
  layer.addEventListener('touchcancel',e=>{
    e.stopPropagation();clearMadinahTouchTimers();touchStart=null;touchLong=false;touchTafsir=false;touchSwipe=false;touchSwipeDirection=0;
  },{passive:true});
  // النقرة السريعة تعتمد على click الطبيعي في WebView، مثل المصحف العادي.
  // نترك معالج click الأساسي أعلاه يتولى إظهار/إخفاء المشغّل مرة واحدة.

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
    const mode=localStorage.getItem('highlightMode')||'word-color';
    const color=typeof getAyahDisplayColor==='function'
      ? getAyahDisplayColor()
      : (localStorage.getItem('highlightColor')||'#168443');
    const renderKey=loadedPage+':'+surah+':'+ayah+':'+mode+':'+color;
    // timeupdate fires repeatedly during playback؛ لا ننسخ SVG الصفحة
    // إلا عندما تتغير الآية أو الصفحة أو وضع/لون التمييز.
    if(renderKey===lastRenderedAyahKey) return;
    lastRenderedAyahKey=renderKey;
    const previous=svg.querySelector('#'+overlayId);
    if(previous) previous.remove();
    svg.querySelectorAll('.ayahPolygon.active').forEach(node=>{
      node.classList.remove('active');
      node.style.removeProperty('fill');
      node.style.removeProperty('fill-opacity');
      node.style.removeProperty('stroke');
    });
    if(mode==='none') return;
    if(mode==='ayah-highlight'){
      polygon.classList.add('active');
      polygon.style.setProperty('fill',color,'important');
      polygon.style.setProperty('fill-opacity','0.28','important');
      polygon.style.setProperty('stroke',color,'important');
      polygon.style.setProperty('stroke-width','1.2','important');
      return;
    }
    polygon.classList.add('active');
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
    const ns='http://www.w3.org/2000/svg';
    // استخدم نفس لون التمييز الفعلي في المصحف العادي، بما فيه لون التكرار.
    const displayColor=color;
    const hex=String(displayColor||'#168443').replace('#','');
    const rgb=/^[0-9a-fA-F]{6}$/.test(hex)
      ? [parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16)]
      : [22,132,67];
    const filterId='ayaMadinahInkTone';
    let inkFilter=defs.querySelector('#'+filterId);
    if(inkFilter) inkFilter.remove();
    inkFilter=document.createElementNS(ns,'filter');
    inkFilter.setAttribute('id',filterId);
    inkFilter.setAttribute('x','-5%');inkFilter.setAttribute('y','-5%');
    inkFilter.setAttribute('width','110%');inkFilter.setAttribute('height','110%');
    const tone=document.createElementNS(ns,'feComponentTransfer');
    tone.setAttribute('color-interpolation-filters','sRGB');
    ['R','G','B'].forEach(ch=>{
      const fn=document.createElementNS(ns,'feFunc'+ch);
      fn.setAttribute('type','gamma');fn.setAttribute('amplitude','1');
      fn.setAttribute('exponent','2.8');fn.setAttribute('offset','0');
      tone.appendChild(fn);
    });
    inkFilter.appendChild(tone);
    const matrix=document.createElementNS(ns,'feColorMatrix');
    matrix.setAttribute('type','matrix');
    matrix.setAttribute('values',[
      '0.299 0.587 0.114 0 '+(rgb[0]/255).toFixed(6),
      '0.299 0.587 0.114 0 '+(rgb[1]/255).toFixed(6),
      '0.299 0.587 0.114 0 '+(rgb[2]/255).toFixed(6),
      '0 0 0 1 0'
    ].join(' '));
    inkFilter.appendChild(matrix);defs.appendChild(inkFilter);
    const colored=document.createElementNS(ns,'g');
    colored.setAttribute('id',overlayId);
    colored.setAttribute('clip-path','url(#ayaMadinahAyahClip)');
    colored.setAttribute('filter','url(#'+filterId+')');
    const glyphCopy=pageDrawing.cloneNode(true);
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
  // مزامنة وضع التمييز والتكبير مع إعدادات المصحف العادي دون إعادة تحميل الصفحة.
  let lastMadinahMode='',lastMadinahScale='',lastMadinahColor='',lastMadinahNight='';
  function syncMadinahDisplaySettings(){
    const mode=localStorage.getItem('highlightMode')||'word-color';
    const scale=localStorage.getItem('quranPageScale')||'1';
    const color=localStorage.getItem('highlightColor')||'#168443';
    // تكبير صفحتي الافتتاح في مصحف المدينة فقط بمقدار 1.5.
    const pageFactor=(displayedPage||loadedPage)<=2?1.5:1;
    const scaleKey=scale+'|'+pageFactor;
    // حافظ على مظهر الوضع الليلي نفسه المستخدم في صفحة المصحف الأصلية.
    const night=document.body.classList.contains('night-mode')?'1':'0';
    if(night!==lastMadinahNight){
      lastMadinahNight=night;
      const svg=layer.querySelector('svg');
      if(svg){
        const pageFilter=getComputedStyle(pageImage).filter;
        svg.style.filter=night==='1'&&pageFilter&&pageFilter!=='none'?pageFilter:'';
        layer.style.background=night==='1'?'#171717':'#fff';
      }
    }
    if(scaleKey!==lastMadinahScale){
      lastMadinahScale=scaleKey;
      const userScale=Math.max(0.7,Math.min(2.2,Number(scale)||1));
      const value=userScale*pageFactor;
      const svg=layer.querySelector('svg');
      if(svg){
        svg.style.transform=pageFactor>1?'translateY(-33.333%) scale('+value+')':'scale('+value+')';
        svg.style.transformOrigin='center top';
        svg.style.transition='none';
      }
    }
    if(mode!==lastMadinahMode||color!==lastMadinahColor){
      lastMadinahMode=mode;lastMadinahColor=color;
      if(activeAyah) renderMadinahAyahText(activeAyah.surah,activeAyah.ayah);
      else if(mode==='none'){
        const svg=layer.querySelector('svg');
        if(svg) svg.querySelectorAll('.ayahPolygon.active').forEach(node=>{
          node.classList.remove('active');
          node.style.removeProperty('fill');
          node.style.removeProperty('fill-opacity');
          node.style.removeProperty('stroke');
        });
      }
    }
  }
  // واجهة موحدة للبحث والعلامات المرجعية: افتح صفحة SVG وحدد الآية دون تشغيل الصوت.
  window.__ayaMadinahGoToAyah=async function(pageNumber,surahNumber,ayahNumber){
    if(!enabled) return false;
    const page=Math.max(1,Math.min(604,Number(pageNumber)||getPageNumber()));
    const surah=Number(surahNumber), ayah=Number(ayahNumber);
    if(!Number.isInteger(surah)||!Number.isInteger(ayah)||surah<1||ayah<1) return false;
    if(page!==loadedPage || !layer.querySelector('svg')) await loadPage(page);
    if(!enabled) return false;
    const polygon=Array.from(layer.querySelectorAll('.ayahPolygon')).find(node=>
      Number(node.getAttribute('surah'))===surah &&
      Number(node.getAttribute('ayah'))===ayah
    );
    if(!polygon) return false;
    selectPolygon(polygon);
    try{polygon.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});}catch(e){}
    return true;
  };
  window.addEventListener('storage',syncMadinahDisplaySettings);
  window.setInterval(()=>{if(enabled){alignMadinahLayer();syncMadinahDisplaySettings();}},400);
  window.addEventListener('resize',()=>{if(enabled){alignMadinahLayer();syncMadinahDisplaySettings();}});
  pageArea.addEventListener('scroll',()=>{if(enabled)alignMadinahLayer();},{passive:true});
  const madinahSettingsObserver=new MutationObserver(()=>{if(enabled)syncMadinahDisplaySettings();});
  madinahSettingsObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  toggle.addEventListener('click',()=>setMode(!enabled));
  const mushafMenuButton=document.getElementById('mushafModeMenuButton');
  function updateMushafMenuLabel(){
    if(mushafMenuButton) mushafMenuButton.textContent=enabled?'📖 المصحف: المدينة':'📖 المصحف: العادي';
  }
  // أظهر خيار التبديل في القائمة الجانبية، واسمح بالعودة للمصحف العادي.
  if(mushafMenuButton){
    mushafMenuButton.hidden=false;
    mushafMenuButton.style.display='';
    mushafMenuButton.addEventListener('click',()=>{
      setMode(!enabled);
      updateMushafMenuLabel();
    });
  }
  // استعد آخر وضع اختاره المستخدم؛ الوضع الافتراضي هو المصحف العادي.
  let savedMode='standard';
  try{savedMode=localStorage.getItem('ayaMushafMode')||'standard';}catch(e){}
  setMode(savedMode==='madinah');
  updateMushafMenuLabel();
  pageImage.addEventListener('load',()=>{if(enabled){const n=getPageNumber();if(n!==loadedPage)loadPage(n);}});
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
