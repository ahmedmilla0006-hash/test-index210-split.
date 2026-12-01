/* Independent Warsh/Hafs display switch; does not alter Hafs reader logic. */
(function(){
"use strict";
const KEY="ayaQiraat", image=document.getElementById("quranPage"), label=document.getElementById("readerPageNumber");
if(!image||!window.AyaWarshGeometry)return;
const hafsSrc=image.getAttribute("src"), hafsAlt=image.getAttribute("alt");
let warshPage=Number(localStorage.getItem("ayaWarshPage")||1),busy=false,pendingRestore=false;
const style=document.createElement("style");
style.textContent="#ayaQiraatSwitch{position:fixed;top:10px;right:12px;z-index:10050;background:#fff;color:#222;border:1px solid #bbb;border-radius:9px;padding:5px 8px;font:14px sans-serif;box-shadow:0 2px 8px #0002}#ayaQiraatSwitch select{font:inherit;border:0;background:transparent;color:inherit;max-width:130px}#ayaWarshNav{display:none;position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:10050;gap:10px;align-items:center;background:#fff;color:#222;border:1px solid #bbb;border-radius:12px;padding:7px;box-shadow:0 2px 8px #0003}#ayaWarshNav button{font:16px sans-serif;padding:7px 14px;border:1px solid #aaa;border-radius:8px;background:#f7f7f7;color:#222}#ayaWarshNav button:disabled{opacity:.4}";
document.head.appendChild(style);
const wrap=document.createElement("label");wrap.id="ayaQiraatSwitch";wrap.textContent="الرواية ";
const select=document.createElement("select");select.innerHTML='<option value="hafs">حفص</option><option value="warsh">ورش</option>';wrap.appendChild(select);document.body.appendChild(wrap);
const nav=document.createElement("div");nav.id="ayaWarshNav";
const prev=document.createElement("button");prev.type="button";prev.textContent="السابق";prev.setAttribute("aria-label","صفحة ورش السابقة");
const next=document.createElement("button");next.type="button";next.textContent="التالي";next.setAttribute("aria-label","صفحة ورش التالية");
nav.append(prev,next);document.body.appendChild(nav);
function syncNav(){nav.style.display=select.value==="warsh"?"flex":"none";prev.disabled=busy||warshPage<=1;next.disabled=busy||warshPage>=722;}
prev.addEventListener("click",()=>changeWarshPage(-1));next.addEventListener("click",()=>changeWarshPage(1));
async function changeWarshPage(delta){if(busy)return;warshPage=Math.max(1,Math.min(722,warshPage+delta));await showWarsh();syncNav();}
function restore(){image.src=hafsSrc;image.alt=hafsAlt;if(label)label.textContent="صفحة "+(Number(localStorage.getItem("quranPage"))||1);}
/* Keep the Warsh page visible if the original Hafs page loader changes quranPage.src
   (for example when playback/navigation refreshes the page image). */
let warshRestoreTimer=0;
const pageSourceObserver=new MutationObserver(function(records){
  if(select.value!=="warsh") return;
  const changed=records.some(function(record){
    return record.target===image && record.attributeName==="src";
  });
  if(!changed) return;
  const src=image.getAttribute("src")||"";
  if(src.indexOf("blob:")===0) return;
  if(busy){pendingRestore=true;return;}
  clearTimeout(warshRestoreTimer);
  warshRestoreTimer=setTimeout(function(){
    if(select.value==="warsh" && !busy) showWarsh();
  },40);
});
pageSourceObserver.observe(image,{attributes:true,attributeFilter:["src"]});
async function showWarsh(){
if(busy){pendingRestore=true;return;}busy=true;select.disabled=true;
try{await window.AyaWarshGeometry.renderPage(warshPage,image);image.style.visibility="";image.alt="صفحة القرآن الكريم — رواية ورش";if(label)label.textContent="ورش — صفحة "+warshPage+" / 722";localStorage.setItem("ayaWarshPage",String(warshPage));}
catch(e){image.style.visibility="";console.error("Warsh page load failed",e);select.value="hafs";localStorage.setItem(KEY,"hafs");restore();alert("تعذر تحميل صفحة ورش. تحقق من الاتصال بالإنترنت.");}
finally{busy=false;select.disabled=false;syncNav();if(pendingRestore && select.value==="warsh"){pendingRestore=false;showWarsh();}}
}
window.AyaWarshReader=Object.freeze({
  getPage:function(){return warshPage;},
  showSurah:async function(surahNumber){
    if(select.value!=="warsh") return false;
    image.style.visibility="hidden";
    try{
      const page=await window.AyaWarshGeometry.findPageForSurah(surahNumber);
      warshPage=page;
      await showWarsh();
      return page;
    }catch(error){
      image.style.visibility="";
      throw error;
    }
  }
});
select.addEventListener("change",()=>{localStorage.setItem(KEY,select.value);window.dispatchEvent(new CustomEvent("aya:qiraatchange",{detail:{rewaya:select.value}}));if(select.value==="warsh")showWarsh();else{nav.style.display="none";restore();}});
select.value=localStorage.getItem(KEY)==="warsh"?"warsh":"hafs";syncNav();if(select.value==="warsh")showWarsh();
})();