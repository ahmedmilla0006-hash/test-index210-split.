/* Warsh audio catalogue and safe reader switching. */
(function(){
  "use strict";
  if(typeof RECITERS === "undefined" || typeof selectedReader === "undefined") return;

  RECITERS.husaryWarsh = {
    name: "الشيخ محمود خليل الحصري — ورش",
    server: "https://cdn.mp3quran.net/audio/mahmoud-husary/r3/",
    complete: true,
    noTiming: true,
    rewaya: "warsh"
  };
  RECITERS.koshiWarsh = {
    name: "الشيخ العيون الكوشي — ورش",
    server: "https://cdn.mp3quran.net/audio/laayoun-kouchi/r1/",
    complete: true,
    noTiming: true,
    rewaya: "warsh"
  };

  const select = document.getElementById("readerSelect");
  if(!select) return;

  [ ["husaryWarsh", RECITERS.husaryWarsh.name],
    ["koshiWarsh", RECITERS.koshiWarsh.name] ].forEach(function(item){
      if(!Array.from(select.options).some(function(o){ return o.value === item[0]; })){
        const option = document.createElement("option");
        option.value = item[0];
        option.textContent = item[1];
        select.appendChild(option);
      }
    });

  function chooseReader(key){
    if(!RECITERS[key]) return;
    selectedReader = key;
    localStorage.setItem("quranReader", key);
    select.value = key;
    select.dispatchEvent(new Event("change", {bubbles:true}));
    const label = document.getElementById("readerPickerLabel");
    if(label && select.selectedOptions[0]) label.textContent = select.selectedOptions[0].textContent.trim();
  }

  function applyRewaya(rewaya, rememberCurrent){
    const isWarsh = rewaya === "warsh";
    const current = RECITERS[selectedReader];
    if(isWarsh){
      if(rememberCurrent && current && (current.rewaya || "hafs") === "hafs"){
        localStorage.setItem("quranReaderHafs", selectedReader);
      }
      if(!current || current.rewaya !== "warsh"){
        chooseReader("husaryWarsh");
      }
    }else{
      if(current && current.rewaya === "warsh"){
        const saved = localStorage.getItem("quranReaderHafs");
        chooseReader(saved && RECITERS[saved] && !RECITERS[saved].rewaya ? saved : "shatri");
      }
    }
    window.dispatchEvent(new CustomEvent("aya:readerlistrefresh"));
  }

  window.addEventListener("aya:qiraatchange", function(event){
    applyRewaya(event.detail && event.detail.rewaya, true);
  });

  /* Correct the selected voice on reload when the saved mushaf is Warsh. */
  if(localStorage.getItem("ayaQiraat") === "warsh"){
    applyRewaya("warsh", false);
  }else if(RECITERS[selectedReader] && RECITERS[selectedReader].rewaya === "warsh"){
    chooseReader("shatri");
  }
})();