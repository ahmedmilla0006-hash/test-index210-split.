(function(){
  /*
    تجهيز ملف السورة التي اختارها المستخدم فقط:
    - لا يبدأ تلقائياً بتجهيز السورة التالية.
    - يجلب الملف في الخلفية مع استمرار التلاوة الحالية.
    - يحتفظ به مؤقتاً إذا كان حجمه لا يتجاوز 20MB.
    - عند الانتقال يسلّم Blob URL للمشغّل الأساسي.
    - إذا فشل الجلب أو لم يسمح الخادم بـ CORS يعود التطبيق للمسار الشبكي المعتاد.
  */
  var prepared = null;
  var pendingUrl = "";
  var pendingPromise = null;
  var activeObjectUrls = [];

  function prepareSpecificUrl(url){
    if(!url || typeof fetch !== "function" || typeof URL === "undefined" || !URL.createObjectURL){
      return Promise.resolve(false);
    }
    if(typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve(false);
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

  window.__ayaConsumePrefetchedAudio = function(url){
    try{
      if(!prepared || prepared.url !== url) return "";
      var objectUrl = URL.createObjectURL(prepared.blob);
      activeObjectUrls.push(objectUrl);
      prepared = null;
      setTimeout(function(){
        try{ URL.revokeObjectURL(objectUrl); }catch(e){}
        activeObjectUrls = activeObjectUrls.filter(function(x){ return x !== objectUrl; });
      }, 2 * 60 * 60 * 1000);
      return objectUrl;
    }catch(e){ return ""; }
  };
})();