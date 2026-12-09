/* قوائم القارئ والسورة الزجاجية بدل الـ select الأصلي */
(function(){
  function $(id){ return document.getElementById(id); }

  function openOverlay(el){
    if(!el) return;
    el.classList.add("show");
    el.classList.add("picker-fullscreen");
    try{
      /* قائمة القارئ/السورة في المشغّل: 90% من الشاشة وليس 100% */
      el.style.setProperty("display", "flex", "important");
      el.style.setProperty("align-items", "center", "important");
      el.style.setProperty("justify-content", "center", "important");
      el.style.setProperty("padding", "0", "important");
      el.style.setProperty("inset", "0", "important");
      el.style.setProperty("z-index", "400", "important");
      el.style.setProperty("pointer-events", "auto", "important");
      el.style.setProperty("background", "rgba(0,0,0,0.55)", "important");
      el.style.setProperty("backdrop-filter", "none", "important");
      el.style.setProperty("-webkit-backdrop-filter", "none", "important");
      var box = el.querySelector(".popup-box");
      if(box){
        box.style.setProperty("width", "90%", "important");
        box.style.setProperty("max-width", "90%", "important");
        box.style.setProperty("min-width", "0", "important");
        box.style.setProperty("height", "90%", "important");
        box.style.setProperty("max-height", "90%", "important");
        box.style.setProperty("min-height", "0", "important");
        box.style.setProperty("border-radius", "18px", "important");
        box.style.setProperty("margin", "0", "important");
        box.style.setProperty("display", "flex", "important");
        box.style.setProperty("flex-direction", "column", "important");
        box.style.setProperty("box-sizing", "border-box", "important");
        box.style.setProperty("pointer-events", "auto", "important");
        box.style.setProperty("padding", "14px 12px 16px", "important");
      }
      var list = el.querySelector(".popup-list");
      if(list){
        list.style.setProperty("flex", "1 1 auto", "important");
        list.style.setProperty("min-height", "0", "important");
        list.style.setProperty("overflow-y", "auto", "important");
        list.style.setProperty("pointer-events", "auto", "important");
      }
    }catch(e){}
  }
  function closeOverlay(el){
    if(!el) return;
    el.classList.remove("show");
    el.classList.remove("picker-fullscreen");
    try{
      el.removeAttribute("style");
      var box = el.querySelector(".popup-box");
      if(box) box.removeAttribute("style");
      var list = el.querySelector(".popup-list");
      if(list) list.removeAttribute("style");
    }catch(e){}
  }

  function syncReaderLabel(){
    const sel = $("readerSelect");
    const label = $("readerPickerLabel");
    if(!sel || !label) return;
    const opt = sel.options[sel.selectedIndex];
    label.textContent = (opt && opt.textContent)
      ? opt.textContent.replace(/\s*\(يدعم تظليل الكلمة\)/g, "").trim()
      : "اختر القارئ";
  }

  function syncSurahLabel(){
    const sel = $("surahSelect");
    const label = $("surahPickerLabel");
    if(!sel || !label) return;
    const opt = sel.options[sel.selectedIndex];
    if(opt && opt.value){
      label.textContent = opt.textContent.trim();
    }else{
      /* حاول من currentAudioSurah أو رقم الصفحة */
      try{
        let n = Number(typeof currentAudioSurah !== "undefined" && currentAudioSurah
          ? currentAudioSurah
          : (typeof getSurahNumberForPage === "function"
              ? getSurahNumberForPage(typeof currentPage !== "undefined" ? currentPage : 1)
              : 0));
        if(n >= 1 && typeof surahs !== "undefined" && surahs[n-1]){
          label.textContent = n + " - " + surahs[n-1][0];
          return;
        }
      }catch(e){}
      label.textContent = "اختر السورة";
    }
  }

  function ensureSurahOptions(){
    const sel = $("surahSelect");
    if(!sel) return;
    /* إن كانت القائمة ناقصة أعد تعبئتها من surahs */
    if(typeof surahs === "undefined" || !Array.isArray(surahs)) return;
    if(sel.options.length >= 114) return;
    if(typeof populateDirectSurahSelector === "function"){
      try{ populateDirectSurahSelector(); }catch(e){}
    }
    if(sel.options.length < 114){
      sel.innerHTML = '<option value="">اختر السورة</option>';
      surahs.forEach(function(s, i){
        const o = document.createElement("option");
        o.value = String(i + 1);
        o.textContent = (i + 1) + " - " + s[0];
        sel.appendChild(o);
      });
    }
  }

  function cleanReaderName(value){
    return String(value || "").replace(/^\s*(?:الشيخ|شيخ)\s+/,"").trim();
  }
  function normalizeReaderSearch(value){
    return String(value || "").toLowerCase().replace(/[\u064B-\u065F\u0670]/g,"")
      .replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")
      .replace(/الشيخ|شيخ/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  }
  function getReaderFavorites(){
    try{ const v=JSON.parse(localStorage.getItem("ayaFavoriteReaders") || "[]"); return new Set(Array.isArray(v)?v.map(String):[]); }
    catch(e){ return new Set(); }
  }
  function saveReaderFavorites(favorites){
    try{ localStorage.setItem("ayaFavoriteReaders", JSON.stringify(Array.from(favorites))); }catch(e){}
  }
  function buildReaderList(){
    const list=$("readerPickerList"), sel=$("readerSelect"), search=$("readerPickerSearch");
    if(!list || !sel) return;
    list.innerHTML="";
    const current=selectedReader || sel.value;
    const activeRewaya=(localStorage.getItem("ayaQiraat")==="warsh")?"warsh":"hafs";
    const wordHighlightReaders=new Set(["ajmy","idrees","islamSobhi","khalidJalil","afasyCaliforniaTrial","yasser","shatri","husary","shuraim","minshawi","afasy"]);
    const favorites=getReaderFavorites(), query=normalizeReaderSearch(search?search.value:"");
    const keys=Object.keys(RECITERS||{}).filter(key=>{
      const r=RECITERS[key]; return !!r && !r.listenOnly && (r.rewaya||"hafs")===activeRewaya;
    });
    keys.sort((a,b)=>cleanReaderName(RECITERS[a].name||a).localeCompare(cleanReaderName(RECITERS[b].name||b),"ar"));
    let visible=0;
    keys.forEach(key=>{
      const r=RECITERS[key], name=cleanReaderName(r.name||key);
      if(query && !normalizeReaderSearch(name).includes(query)) return;
      let opt=Array.from(sel.options).find(o=>o.value===key);
      if(!opt){ opt=document.createElement("option"); opt.value=key; opt.textContent=name; sel.appendChild(opt); }
      const row=document.createElement("div");
      row.className="reader-picker-row"+(key===current?" is-current":"");
      const choose=document.createElement("button");
      choose.type="button"; choose.className="reader-picker-choice"; choose.setAttribute("aria-label","اختيار "+name);
      const wrap=document.createElement("span"); wrap.className="reader-picker-name-wrap";
      const nameEl=document.createElement("span"); nameEl.className="reader-picker-name"; nameEl.textContent=name; wrap.appendChild(nameEl);
      if(wordHighlightReaders.has(key)){
        const badge=document.createElement("span"); badge.className="reader-picker-word-support"; badge.textContent="يدعم تظليل الكلمة"; wrap.appendChild(badge);
      }
      choose.appendChild(wrap);
      choose.onclick=function(){
        selectedReader=key; try{localStorage.setItem("quranReader",key);}catch(e){}
        sel.value=key;
        try{sel.dispatchEvent(new Event("change",{bubbles:true}));}
        catch(e){try{const ev=document.createEvent("HTMLEvents");ev.initEvent("change",true,false);sel.dispatchEvent(ev);}catch(e2){}}
        try{syncReaderLabel();}catch(e){} closeOverlay($("readerPickerOverlay"));
      };
      const star=document.createElement("button");
      star.type="button"; star.className="reader-picker-favorite"+(favorites.has(key)?" is-favorite":"");
      star.textContent=favorites.has(key)?"★":"☆";
      star.setAttribute("aria-label",favorites.has(key)?"إزالة من المفضلة":"إضافة إلى المفضلة");
      star.setAttribute("aria-pressed",favorites.has(key)?"true":"false");
      star.onclick=function(e){
        e.preventDefault();e.stopPropagation();
        if(favorites.has(key))favorites.delete(key);else favorites.add(key);
        saveReaderFavorites(favorites);star.classList.toggle("is-favorite",favorites.has(key));
        star.textContent=favorites.has(key)?"★":"☆";
        star.setAttribute("aria-label",favorites.has(key)?"إزالة من المفضلة":"إضافة إلى المفضلة");
        star.setAttribute("aria-pressed",favorites.has(key)?"true":"false");
      };
      row.appendChild(star);row.appendChild(choose);list.appendChild(row);visible++;
    });
    if(!visible){const empty=document.createElement("div");empty.className="reader-picker-empty";empty.textContent="لا يوجد قارئ بهذا الاسم";list.appendChild(empty);}
    requestAnimationFrame(()=>{list.scrollTop=0;const active=list.querySelector(".reader-picker-row.is-current");if(active&&!query){try{active.scrollIntoView({block:"nearest"});}catch(e){}}});
  }

  function buildSurahList(){
    ensureSurahOptions();
    const list = $("surahPickerList");
    const sel = $("surahSelect");
    if(!list || !sel) return;
    list.innerHTML = "";
    const current = String(sel.value || "");
    let fallback = current;
    if(!fallback){
      try{
        fallback = String(
          (typeof currentAudioSurah !== "undefined" && currentAudioSurah)
            ? currentAudioSurah
            : (typeof getSurahNumberForPage === "function"
                ? getSurahNumberForPage(typeof currentPage !== "undefined" ? currentPage : 1)
                : "")
        );
      }catch(e){ fallback = ""; }
    }

    /* قائمة ثابتة من 1 إلى 114 — الفاتحة أولاً دائماً */
    var names = null;
    if(typeof surahs !== "undefined" && Array.isArray(surahs) && surahs.length >= 114){
      names = surahs.map(function(s){ return s[0]; });
    }
    if(!names || names.length < 114){
      names = [];
      for(var oi = 0; oi < sel.options.length; oi++){
        var op = sel.options[oi];
        if(!op.value) continue;
        names[parseInt(op.value, 10) - 1] = (op.textContent || "").replace(/^\d+\s*[-–—.]\s*/, "").trim();
      }
    }
    /* أسماء احتياطية إن نقصت */
    var fallbackNames = ["الفاتحة","البقرة","آل عمران","النساء","المائدة"];
    for(var n = 1; n <= 114; n++){
      var label = (names && names[n - 1]) ? names[n - 1] : (fallbackNames[n - 1] || ("سورة " + n));
      var num = String(n);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "popup-item" + (num === String(fallback) ? " glass-selected" : "");
      btn.textContent = num + " - " + label;
      btn.setAttribute("data-surah", num);
      (function(surahNum){
        btn.onclick = function(){
          ensureSurahOptions();
          sel.value = surahNum;
          try{ sel.dispatchEvent(new Event("change", { bubbles: true })); }catch(e){}
          syncSurahLabel();
          closeOverlay($("surahPickerOverlay"));
        };
      })(num);
      list.appendChild(btn);
    }
    /* ابدأ من أعلى القائمة حتى تظهر الفاتحة */
    list.scrollTop = 0;
    requestAnimationFrame(function(){
      list.scrollTop = 0;
      try{
        var first = list.querySelector('.popup-item[data-surah="1"]');
        if(first) first.scrollIntoView({ block: "start" });
        list.scrollTop = 0;
      }catch(e){}
    });
  }

  function bind(){
    const rBtn = $("readerPickerBtn");
    const sBtn = $("surahPickerBtn");
    const rOv = $("readerPickerOverlay");
    const sOv = $("surahPickerOverlay");
    const rClose = $("readerPickerClose");
    const sClose = $("surahPickerClose");
    const rSel = $("readerSelect");
    const sSel = $("surahSelect");
    const readerSearch = $("readerPickerSearch");

    if(rBtn) rBtn.onclick = function(){
      if(readerSearch) readerSearch.value = "";
      buildReaderList();
      openOverlay(rOv);
    };
    if(sBtn) sBtn.onclick = function(){
      buildSurahList();
      openOverlay(sOv);
    };
    if(rClose) rClose.onclick = function(){ closeOverlay(rOv); };
    if(sClose) sClose.onclick = function(){ closeOverlay(sOv); };
    if(rOv) rOv.addEventListener("click", function(e){ if(e.target === rOv) closeOverlay(rOv); });
    if(sOv) sOv.addEventListener("click", function(e){ if(e.target === sOv) closeOverlay(sOv); });

    if(readerSearch) readerSearch.addEventListener("input", buildReaderList);
    if(rSel) rSel.addEventListener("change", syncReaderLabel);
    if(sSel) sSel.addEventListener("change", syncSurahLabel);

    const recitersBtn = $("recitersButton");
    if(recitersBtn){
      recitersBtn.onclick = function(){
        try{ if(typeof closeSideMenu === "function") closeSideMenu(); }catch(e){}
        if(readerSearch) readerSearch.value = "";
        buildReaderList();
        openOverlay(rOv);
      };
    }

    ensureSurahOptions();
    syncReaderLabel();
    syncSurahLabel();
    setTimeout(function(){ ensureSurahOptions(); syncSurahLabel(); }, 300);
    setTimeout(function(){ ensureSurahOptions(); syncSurahLabel(); }, 1000);
  }

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", bind);
  }else{
    bind();
  }
  window.addEventListener("load", function(){
    setTimeout(function(){
      ensureSurahOptions();
      syncReaderLabel();
      syncSurahLabel();
    }, 80);
  });
})();
