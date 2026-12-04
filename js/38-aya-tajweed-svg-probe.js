/* تشخيص مستقل لتوافق وسوم التجويد مع SVG مصحف المدينة — لا يغيّر العرض أو التلوين */
(function(){
  'use strict';
  if(window.__ayaTajweedSvgProbeLoaded) return;
  window.__ayaTajweedSvgProbeLoaded=true;
  let lastPage='';
  async function inspect(){
    const layer=document.getElementById('ayaMadinahLayer');
    const svg=layer&&layer.querySelector('svg');
    if(!svg) return;
    const page=(svg.getAttribute('aria-label')||'').match(/(\\d+)/)?.[1]||'؟';
    if(lastPage===page) return;
    lastPage=page;
    try{
      const response=await fetch('https://api.quran.com/api/v4/verses/by_chapter/1?language=ar&words=false&fields=text_uthmani_tajweed');
      if(!response.ok) throw new Error('Quran.com HTTP '+response.status);
      const data=await response.json();
      const verses=data.verses||[];
      const tagged=verses.map(v=>({verse:v.verse_key,text:v.text_uthmani_tajweed||''}));
      const tags=[...new Set(tagged.flatMap(v=>[...v.text.matchAll(/<([a-z_]+)>/g)].map(m=>m[1])))];
      const paths=[...svg.querySelectorAll('path')];
      const groups=[...svg.querySelectorAll('g')];
      const texts=[...svg.querySelectorAll('text,tspan')];
      const ids=[...svg.querySelectorAll('[id]')].map(x=>x.id);
      console.group('آية | تشخيص تجويد SVG | الصفحة '+page);
      console.log('وسوم التجويد في Quran.com للسورة الأولى:',tags);
      console.log('عدد الآيات في بيانات Quran.com:',tagged.length);
      console.log('عناصر SVG:',{paths:paths.length,groups:groups.length,texts:texts.length,ids:ids.length});
      console.log('نماذج IDs:',ids.slice(0,35));
      console.log('نماذج path:',paths.slice(0,8).map(p=>({id:p.id,class:p.getAttribute('class'),d:(p.getAttribute('d')||'').slice(0,90)})));
      console.log('نماذج مجموعات g:',groups.slice(0,8).map(g=>({id:g.id,class:g.getAttribute('class'),children:g.children.length,text:(g.textContent||'').slice(0,70)})));
      console.log('نصوص SVG:',texts.slice(0,12).map(t=>(t.textContent||'').trim()).filter(Boolean));
      console.groupEnd();
    }catch(error){console.warn('تعذر تشخيص بيانات التجويد:',error);}
  }
  const observer=new MutationObserver(()=>inspect());
  function start(){
    const layer=document.getElementById('ayaMadinahLayer');
    if(layer) observer.observe(layer,{childList:true,subtree:true});
    inspect();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
  document.addEventListener('click',()=>setTimeout(inspect,500),true);
})();
