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

  var warmPrepared = null;
  var warmPendingUrl = "";
  var warmPendingPromise = null;

  function prepareSpecificUrl(url){
    if(!url || typeof Audio === "undefined") return Promise.resolve(false);
    if((navigator && navigator.onLine === false)) return Promise.resolve(false);
    if(prepared && prepared.url === url) return Promise.resolve(true);
    if(warmPrepared && warmPrepared.url === url) return Promise.resolve(true);
    if(warmPendingUrl === url) return warmPendingPromise || Promise.resolve(false);
    if(pendingUrl === url && pendingPromise){
      return pendingPromise.then(function(ok){ return !!(ok || (prepared && prepared.url === url)); });
    }

    warmPendingUrl = url;
    warmPendingPromise = new Promise(function(resolve){
      var warm = new Audio();
      var settled = false;
      var timer = setTimeout(function(){ finish(false); }, 10000);
      function finish(ok){
        if(settled) return;
        settled = true;
        clearTimeout(timer);
        warm.removeEventListener("canplay", onReady);
        warm.removeEventListener("loadeddata", onReady);
        warm.removeEventListener("error", onError);
        if(ok){
          warmPrepared = {url:url, audio:warm};
        }else{
          try{ warm.pause(); warm.removeAttribute("src"); warm.load(); }catch(e){}
        }
        resolve(ok);
      }
      function onReady(){ finish(true); }
      function onError(){ finish(false); }
      warm.preload = "auto";
      warm.addEventListener("canplay", onReady, {once:true});
      warm.addEventListener("loadeddata", onReady, {once:true});
      warm.addEventListener("error", onError, {once:true});
      try{ warm.src = url; warm.load(); }catch(e){ finish(false); }
    }).finally(function(){
      if(warmPendingUrl === url) warmPendingUrl = "";
      warmPendingPromise = null;
    });
    return warmPendingPromise;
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
      if(prepared && prepared.url === url){
        var objectUrl = URL.createObjectURL(prepared.blob);
        activeObjectUrls.push(objectUrl);
        prepared = null;
        lastRequestedUrl = "";
        setTimeout(function(){
          try{ URL.revokeObjectURL(objectUrl); }catch(e){}
          activeObjectUrls = activeObjectUrls.filter(function(x){ return x !== objectUrl; });
        }, 2 *  60 * 60 * 1000);
        return objectUrl;
      }
      if(warmPrepared && warmPrepared.url === url){
        var warm = warmPrepared.audio;
        warmPrepared = null;
        /* احتفظ بتحميل عنصر التهيئة قليلاً حتى يبدأ المشغّل الرئيسي بالاستفادة من كاش الشبكة. */
        setTimeout(function(){
          try{ warm.pause(); warm.removeAttribute("src"); warm.load(); }catch(e){}
        }, 15000);
        lastRequestedUrl = "";
        return url;
      }
      return "";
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