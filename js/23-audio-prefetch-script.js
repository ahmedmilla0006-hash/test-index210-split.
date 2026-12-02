(function(){
  /*
    تجهيز ملف السورة التالية في الخلفية:
    - يجلب ملفاً واحداً فقط وبأولوية منخفضة.
    - يحتفظ به مؤقتاً إذا كان حجمه لا يتجاوز 20MB.
    - عند الانتقال تُسلَّم النسخة الجاهزة للمشغّل نفسه عبر Blob URL.
    - إذا فشل الجلب أو لم يسمح الخادم بـ CORS يعود التطبيق للمسار المعتاد.
  */
  var prepared = null;
  var pendingUrl = "";
  var lastRequestedUrl = "";
  var activeObjectUrls = [];
  var pendingPromise = null;

  function prepareSpecificUrl(url){
    if(!url || typeof fetch !== "function" || typeof URL === "undefined" || !URL.createObjectURL){
      return Promise.resolve(false);
    }
    if((navigator && navigator.onLine === false)) return Promise.resolve(false);
    if(prepared && prepared.url === url) return Promise.resolve(true);
    if(pendingUrl === url) return pendingPromise || Promise.resolve(false);

    pendingUrl = url;
    pendingPromise = fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "force-cache"
    }).then(function(response){
      if(!response || !response.ok) throw new Error("audio prepare failed");
      var length = Number(response.headers && response.headers.get("content-length")) || 0;
      if(length > 20 * 1024 * 1024) throw new Error("audio file too large");
      return response.blob();
    }).then(function(blob){
      if(!blob || !blob.size || blob.size > 20 * 1024 * 1024) throw new Error("audio blob too large");
      prepared = {url:url, blob:blob};
      return true;
    }).catch(function(){ return false; }).finally(function(){
      if(pendingUrl === url) pendingUrl = "";
      pendingPromise = null;
    });
    return pendingPromise;
  }

  window.__ayaPrepareSpecificAudio = prepareSpecificUrl;

  function prefetchUrl(url){
    if(!url || typeof fetch !== "function" || typeof URL === "undefined" || !URL.createObjectURL) return;
    if((navigator && navigator.onLine === false) || lastRequestedUrl === url) return;
    if(prepared && prepared.url === url) return;
    if(pendingUrl === url) return;

    lastRequestedUrl = url;
    pendingUrl = url;

    fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "force-cache",
      priority: "low"
    }).then(function(response){
      if(!response || !response.ok) throw new Error("audio prefetch failed");
      var length = Number(response.headers && response.headers.get("content-length")) || 0;
      if(length > 20 * 1024 * 1024) throw new Error("audio file too large to prepare");
      return response.blob();
    }).then(function(blob){
      if(!blob || !blob.size || blob.size > 20 * 1024 * 1024) return;
      prepared = {url:url, blob:blob};
    }).catch(function(){
      /* الفشل لا يؤثر في التشغيل العادي */
    }).finally(function(){
      if(pendingUrl === url) pendingUrl = "";
    });
  }

  window.__ayaConsumePrefetchedAudio = function(url){
    try{
      if(!prepared || prepared.url !== url) return "";
      var objectUrl = URL.createObjectURL(prepared.blob);
      activeObjectUrls.push(objectUrl);
      prepared = null;
      lastRequestedUrl = "";
      /* تحرير عنوان Blob بعد مدة طويلة لتجنب الاحتفاظ به إلى الأبد */
      setTimeout(function(){
        try{ URL.revokeObjectURL(objectUrl); }catch(e){}
        activeObjectUrls = activeObjectUrls.filter(function(x){ return x !== objectUrl; });
      }, 2 * 60 * 60 * 1000);
      return objectUrl;
    }catch(e){ return ""; }
  };

  function maybePrefetchNext(){
    try{
      if(typeof currentAudioSurah === "undefined" || !currentAudioSurah) return;
      if(typeof selectedReader === "undefined" || typeof getAudioUrl !== "function") return;
      var nextSurah = Number(currentAudioSurah) + 1;
      if(nextSurah > 114) return;
      var nextUrl = getAudioUrl(selectedReader, currentPage || 1, nextSurah);
      if(nextUrl) prefetchUrl(nextUrl);
    }catch(e){}
  }

  var audio = document.getElementById("audio");
  if(audio){
    audio.addEventListener("playing", function(){
      /* ابدأ التجهيز مبكراً بعد بدء الصوت الحالي، لا عند نهايته */
      setTimeout(maybePrefetchNext, 1200);
    });
    audio.addEventListener("timeupdate", function(){
      if(!audio.__ayaNextAudioPrefetchTick){
        audio.__ayaNextAudioPrefetchTick = true;
        setTimeout(function(){
          audio.__ayaNextAudioPrefetchTick = false;
          maybePrefetchNext();
        }, 2500);
      }
    });
  }
})();