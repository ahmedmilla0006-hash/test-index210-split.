/* التفسير: الطبري · ابن كثير · البغوي — spa5k/tafsir_api */
(function(){
  const EDITIONS = {
    "ar-tafsir-al-tabari": "جامع البيان — تفسير الطبري",
    "ar-tafsir-ibn-kathir": "تفسير ابن كثير",
    "ar-tafsir-al-baghawi": "تفسير البغوي"
  };
  const BASE = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/";
  const SURAH_AYAHS = [0,7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,16,17,13,12,11,11,10,8,9,5,8,8,5,6,5,6,5,5,6,3,5,4,5,6,3,5,3,5,4,5,6];

  const overlay = document.getElementById("tafsirOverlay");
  const btn = document.getElementById("tafsirButton");
  const closeBtn = document.getElementById("tafsirClose");
  const editionSel = document.getElementById("tafsirEdition");
  const refEl = document.getElementById("tafsirRef");
  const ayahTextEl = document.getElementById("tafsirAyahText");
  const bodyEl = document.getElementById("tafsirBody");
  const statusEl = document.getElementById("tafsirStatus");
  const prevBtn = document.getElementById("tafsirPrev");
  const nextBtn = document.getElementById("tafsirNext");
  const playBtn = document.getElementById("tafsirPlay");
  const currentBtn = document.getElementById("tafsirCurrent");

  if(!document.getElementById("ayaTafsirWordStyle")){
    const wordStyle=document.createElement("style");
    wordStyle.id="ayaTafsirWordStyle";
    wordStyle.textContent="#tafsirAyahText .aya-tafsir-word{display:inline-block;border:0;background:transparent;color:inherit;font:inherit;line-height:2.1;padding:0 2px;margin:0 1px;border-radius:7px;cursor:pointer}#tafsirAyahText .aya-tafsir-word:focus-visible{outline:2px solid #1687ff}#tafsirAyahText .aya-tafsir-word.aya-tafsir-word-active{color:#1687ff;background:rgba(22,135,255,.13);outline:1px solid rgba(22,135,255,.7)}";
    document.head.appendChild(wordStyle);
  }

  let tafsirSurah = 1, tafsirAyah = 1;
  const cache = {};
  let wordAudio = null, activeWordButton = null, wordRequestToken = 0;
  let reciterWasPlayingForWord = false;

  try{
    const saved = localStorage.getItem("aya_tafsir_edition");
    if(saved && editionSel && EDITIONS[saved]) editionSel.value = saved;
  }catch(e){}

  function surahName(n){
    try{ if(typeof surahs !== "undefined" && surahs[n-1]) return surahs[n-1][0]; }catch(e){}
    return "سورة " + n;
  }
  function maxAyah(s){ return SURAH_AYAHS[Number(s)||1] || 7; }
  function setStatus(m){ if(statusEl) statusEl.textContent = m || ""; }

  function getPlayingRef(){
    try{
      if(typeof getActiveTiming === "function"){
        const a = getActiveTiming();
        if(a && a.ayah){
          const s = Number(a._surah || a.surah || (typeof timingSurahLoaded !== "undefined" ? timingSurahLoaded : 0) || (typeof currentAudioSurah !== "undefined" ? currentAudioSurah : 0) || (typeof getSurahNumberForPage === "function" ? getSurahNumberForPage(currentPage) : 1));
          if(s) return { surah: s, ayah: Number(a.ayah) };
        }
      }
    }catch(e){}
    if(window.__lastTafsirRef && window.__lastTafsirRef.surah){
      return { surah: Number(window.__lastTafsirRef.surah), ayah: Number(window.__lastTafsirRef.ayah)||1 };
    }
    try{
      const s = (typeof currentAudioSurah !== "undefined" && currentAudioSurah) ? Number(currentAudioSurah) : (typeof getSurahNumberForPage === "function" ? getSurahNumberForPage(currentPage) : 1);
      return { surah: s||1, ayah: 1 };
    }catch(e){}
    return { surah: 1, ayah: 1 };
  }

  function stripTafsirNoise(text){
    return String(text||"")
      .replace(/\[\[[\s\S]*?\]\]/g, "")
      .replace(/\\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  async function fetchTafsirJson(edition, surah, ayah){
    const path = "tafsir/" + edition + "/" + surah + "/" + ayah + ".json";
    const urls = [
      "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/" + path,
      "https://raw.githubusercontent.com/spa5k/tafsir_api/main/" + path
    ];
    let lastError = null;
    for(const url of urls){
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(()=>controller.abort(), 10000) : null;
      try{
        const response = await fetch(url, {
          cache: "no-store",
          signal: controller ? controller.signal : undefined
        });
        if(!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        if(!data || !(data.text || data.tafsir || data.content)) throw new Error("بيانات التفسير غير صالحة");
        return data;
      }catch(error){
        lastError = error;
      }finally{
        if(timer) clearTimeout(timer);
      }
    }
    throw lastError || new Error("تعذر الوصول إلى مصادر التفسير");
  }

  async function loadTafsir(surah, ayah){
    surah = Math.max(1, Math.min(114, Number(surah)||1));
    ayah = Math.max(1, Math.min(maxAyah(surah), Number(ayah)||1));
    tafsirSurah = surah; tafsirAyah = ayah;
    const edition = (editionSel && editionSel.value) || "ar-tafsir-al-tabari";
    try{ localStorage.setItem("aya_tafsir_edition", edition); }catch(e){}
    if(refEl) refEl.textContent = surahName(surah) + " — الآية " + ayah;
    if(ayahTextEl) ayahTextEl.textContent = "";
    if(bodyEl) bodyEl.textContent = "";
    setStatus("جاري تحميل التفسير…");

    const key = edition + ":" + surah + ":" + ayah;
    if(cache[key]){ render(cache[key]); return; }

    try{
      const ayahUrl = "https://api.alquran.cloud/v1/ayah/" + surah + ":" + ayah + "/quran-uthmani";
      const wordsUrl = "https://api.quran.com/api/v4/verses/by_key/" + surah + ":" + ayah + "?words=true&word_fields=text_uthmani,position";
      const [tr, ar, wordData] = await Promise.all([
        fetchTafsirJson(edition, surah, ayah),
        fetch(ayahUrl, { cache: "force-cache" }).then(r=>r.ok?r.json():null).catch(()=>null),
        fetch(wordsUrl, { headers:{Accept:"application/json"}, cache:"force-cache" }).then(r=>r.ok?r.json():null).catch(()=>null)
      ]);
      let uthmani = "";
      try{ uthmani = (ar && ar.data && ar.data.text) || ""; }catch(e){}
      const text = stripTafsirNoise((tr && (tr.text || tr.tafsir || tr.content)) || "");
      const verseWords = wordData && wordData.verse && Array.isArray(wordData.verse.words) ? wordData.verse.words.filter(w=>w && w.text_uthmani && Number(w.position)>0) : [];
      const payload = { uthmani: uthmani, words: verseWords, tafsir: text, edition: edition };
      cache[key] = payload;
      render(payload);
    }catch(e){
      setStatus("تعذر تحميل التفسير. تأكد من الإنترنت.");
      if(bodyEl) bodyEl.textContent = "";
    }
  }

  function resumeReciterAfterWord(){
    if(!reciterWasPlayingForWord) return;
    reciterWasPlayingForWord = false;
    try{
      const reciterAudio = document.getElementById("audio");
      if(reciterAudio && reciterAudio.paused) reciterAudio.play().catch(function(){});
    }catch(e){}
  }

  function clearWordAudio(){
    wordRequestToken++;
    if(wordAudio){ try{ wordAudio.pause(); wordAudio.removeAttribute("src"); wordAudio.load(); }catch(e){} }
    wordAudio = null;
    if(activeWordButton) activeWordButton.classList.remove("aya-tafsir-word-active");
    activeWordButton = null;
    resumeReciterAfterWord();
  }

  function renderAyahWords(p){
    if(!ayahTextEl) return;
    clearWordAudio();
    ayahTextEl.replaceChildren();
    const pageArea = document.getElementById("pageArea");
    const isMadinah = !!(pageArea && pageArea.classList.contains("aya-madinah-mode"));
    if(!isMadinah || !Array.isArray(p.words) || !p.words.length){
      ayahTextEl.textContent = p.uthmani || "";
      return;
    }
    p.words.forEach(function(word,index){
      const button = document.createElement("button");
      button.type = "button";
      button.className = "aya-tafsir-word";
      button.textContent = word.text_uthmani;
      button.dataset.wordPosition = String(Number(word.position));
      button.setAttribute("aria-label","استمع إلى كلمة " + word.text_uthmani);
      ayahTextEl.appendChild(button);
      if(index < p.words.length-1) ayahTextEl.appendChild(document.createTextNode(" "));
    });
  }

  function render(p){
    renderAyahWords(p);
    if(bodyEl) bodyEl.textContent = p.tafsir || "لا يتوفر نص لهذه الآية.";
    setStatus(EDITIONS[p.edition] || "");
  }

  function openTafsir(ref){
    ref = ref || getPlayingRef();
    if(overlay) overlay.classList.add("show");
    try{
      const menu = document.getElementById("sideMenu");
      const ov = document.getElementById("overlay");
      if(menu) menu.classList.remove("open");
      if(ov) ov.classList.remove("show");
    }catch(e){}
    loadTafsir(ref.surah, ref.ayah);
  }
  function closeTafsir(){ clearWordAudio(); if(overlay) overlay.classList.remove("show"); }

  if(ayahTextEl){
    ayahTextEl.addEventListener("click", async function(e){
      const button = e.target && e.target.closest ? e.target.closest("button.aya-tafsir-word") : null;
      if(!button || !ayahTextEl.contains(button)) return;
      const position = Number(button.dataset.wordPosition);
      if(!position) return;
      const token = ++wordRequestToken;
      if(wordAudio){ try{ wordAudio.pause(); wordAudio.removeAttribute("src"); wordAudio.load(); }catch(err){} }
      if(activeWordButton) activeWordButton.classList.remove("aya-tafsir-word-active");
      // أوقف القارئ مؤقتاً فقط إذا كان يعمل، لنستأنفه بعد انتهاء صوت الكلمة.
      try{
        const reciterAudio = document.getElementById("audio");
        if(reciterAudio && !reciterAudio.paused) {
          reciterWasPlayingForWord = true;
          reciterAudio.pause();
        }
      }catch(err){}
      activeWordButton = button;
      wordAudio = new Audio("https://audio.qurancdn.com/wbw/" + String(tafsirSurah).padStart(3,"0") + "_" + String(tafsirAyah).padStart(3,"0") + "_" + String(position).padStart(3,"0") + ".mp3");
      wordAudio.preload = "auto";
      button.classList.add("aya-tafsir-word-active");
      const currentAudio = wordAudio;
      currentAudio.addEventListener("ended", function(){
        if(token===wordRequestToken){
          button.classList.remove("aya-tafsir-word-active");
          activeWordButton=null;
          wordAudio=null;
          resumeReciterAfterWord();
        }
      }, {once:true});
      currentAudio.addEventListener("error", function(){
        if(token===wordRequestToken){
          button.classList.remove("aya-tafsir-word-active");
          activeWordButton=null;
          wordAudio=null;
          setStatus("تعذر تشغيل صوت هذه الكلمة.");
          resumeReciterAfterWord();
        }
      }, {once:true});
      try{ await currentAudio.play(); }
      catch(err){
        if(token===wordRequestToken){
          button.classList.remove("aya-tafsir-word-active");
          activeWordButton=null;
          wordAudio=null;
          setStatus("تعذر تشغيل صوت هذه الكلمة.");
          resumeReciterAfterWord();
        }
      }
    });
  }

  if(btn) btn.onclick = function(){ openTafsir(); };
  if(closeBtn) closeBtn.onclick = closeTafsir;
  if(overlay) overlay.addEventListener("click", function(e){ if(e.target===overlay) closeTafsir(); });
  if(editionSel) editionSel.onchange = function(){ loadTafsir(tafsirSurah, tafsirAyah); };
  if(prevBtn) prevBtn.onclick = function(){
    let s=tafsirSurah, a=tafsirAyah-1;
    if(a<1){ s=Math.max(1,s-1); a=maxAyah(s); }
    loadTafsir(s,a);
  };
  if(nextBtn) nextBtn.onclick = function(){
    let s=tafsirSurah, a=tafsirAyah+1;
    if(a>maxAyah(s)){ s=Math.min(114,s+1); a=1; }
    loadTafsir(s,a);
  };
  if(currentBtn) currentBtn.onclick = function(){ openTafsir(getPlayingRef()); };
  if(playBtn) playBtn.onclick = async function(){
    try{
      // لا تستخدم توقيت سورة أخرى قد يكون المشغل قد تركها؛ اجلب توقيت
      // السورة المعروضة في نافذة التفسير ثم شغّل رقم الآية المطابق.
      if(typeof seekToAyahItem === "function" && typeof fetchTimingForSurah === "function"){
        const items = await fetchTimingForSurah(tafsirSurah);
        const item = (items||[]).find(function(it){
          return Number(it.ayah)===Number(tafsirAyah) &&
            (it._surah==null || Number(it._surah)===Number(tafsirSurah));
        });
        if(item){
          if(typeof currentTiming !== "undefined") currentTiming=items;
          if(typeof timingSurahLoaded !== "undefined") timingSurahLoaded=Number(tafsirSurah);
          seekToAyahItem(item,{autoPlay:true});
          return;
        }
      }
      if(typeof loadPage === "function" && typeof surahs !== "undefined" && surahs[tafsirSurah-1]){
        loadPage(Number(surahs[tafsirSurah-1][1])||1, { surahNumber: tafsirSurah, autoContinue: true });
      }
    }catch(e){}
  };

  window.__ayaOpenTafsir = openTafsir;
  window.__ayaSetTafsirRef = function(surah, ayah){
    window.__lastTafsirRef = { surah: Number(surah), ayah: Number(ayah) };
  };
})();
