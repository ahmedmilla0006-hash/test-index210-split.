/* Independent Warsh/Hafs display switch; does not alter Hafs reader logic. */
(function(){
"use strict";
const KEY="ayaQiraat", image=document.getElementById("quranPage"), label=document.getElementById("readerPageNumber");
if(!image||!window.AyaWarshGeometry)return;
const hafsSrc=image.getAttribute("src"), hafsAlt=image.getAttribute("alt");
let warshPage=Number(localStorage.getItem("ayaWarshPage")||1),busy=false;
const style=document.createElement("style");
style.textContent="#ayaQiraatSwitch{position:fixed;top:10px;right:12px;z-index:10050;background:#fff;color:#222;border:1px solid #bbb;border-radius:9px;padding:5px 8px;font:14px sans-serif;box-shadow:0 2px 8px #0002}#ayaQiraatSwitch select{font:inherit;border:0;background:transparent;color:inherit;max-width:130px}";
document.head.appendChild(style);
const wrap=document.createElement("label");wrap.id="ayaQiraatSwitch";wrap.textContent="الرواية ";
const select=document.createElement("select");select.innerHTML='<option value="hafs">حفص</option><option value="warsh">ورش</option>';wrap.appendChild(select);document.body.appendChild(wrap);
function restore(){image.src=hafsSrc;image.alt=hafsAlt;if(label)label.textContent="صفحة "+(Number(localStorage.getItem("quranPage"))||1);}
async function showWarsh(){
if(busy)return;busy=true;select.disabled=true;
try{await window.AyaWarshGeometry.renderPage(warshPage,image);image.alt="صفحة القرآن الكريم — رواية ورش";if(label)label.textContent="ورش — صفحة "+warshPage+" / 722";localStorage.setItem("ayaWarshPage",String(warshPage));}
catch(e){console.error("Warsh page load failed",e);select.value="hafs";localStorage.setItem(KEY,"hafs");restore();alert("تعذر تحميل صفحة ورش. تحقق من الاتصال بالإنترنت.");}
finally{busy=false;select.disabled=false;}
}
select.addEventListener("change",()=>{localStorage.setItem(KEY,select.value);if(select.value==="warsh")showWarsh();else restore();});
select.value=localStorage.getItem(KEY)==="warsh"?"warsh":"hafs";if(select.value==="warsh")showWarsh();
})();