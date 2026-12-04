/* تجربة تلوين أحكام التجويد على صفحة مصحف المدينة فقط */
(function(){
  'use strict';
  if(window.__ayaTajweedPageColorLoaded) return;
  window.__ayaTajweedPageColorLoaded=true;
  const apiCache=new Map();
  const palette={
    ham_wasl:'#9e9e9e', slnt:'#9e9e9e', laam_shamsiyah:'#e6a700',
    madda_normal:'#2196f3', madda_permissible:'#03a9f4',
    madda_necessary:'#7e57c2', madda_obligatory:'#673ab7',
    qalaqah:'#009688', ikhafa:'#ff9800', ikhafa_shafawi:'#ff7043',
    idgham_ghunnah:'#4caf50', idgham_wo_ghunnah:'#8bc34a',
    iqlab:'#e91e63', ghunnah:'#26a69a'
  };
  function getTagColor(text){
    // Quran.com يضع اسم الحكم داخل class في وسم <tajweed>،
    // وليس اسم الحكم كاسم للوسم نفسه.
    const source=String(text||'');
    const tags=[...source.matchAll(/<tajweed\\b[^>]*\\bclass\\s*=\\s*["']?([a-z_]+)/gi)]
      .map(m=>m[1].toLowerCase());
    for(const tag of tags) if(palette[tag]) return palette[tag];
    return null;
  }
  async function getChapter(chapter){
    if(apiCache.has(chapter)) return apiCache.get(chapter);
    const task=fetch('https://api.quran.com/api/v4/verses/by_chapter/'+chapter+
      '?language=ar&words=false&per_page=300&fields=text_uthmani_tajweed')
      .then(r=>{if(!r.ok) throw new Error('Quran.com '+r.status);return r.json();})
      .then(data=>{
        const map=new Map();
        (data.verses||[]).forEach(v=>map.set(String(v.verse_key),getTagColor(v.text_uthmani_tajweed)));
        return map;
      });
    apiCache.set(chapter,task);
    try{return await task;}catch(e){apiCache.delete(chapter);throw e;}
  }
  async function paint(){
    const layer=document.getElementById('ayaMadinahLayer');
    if(!layer||!layer.classList.contains('active')) return;
    const svg=layer.querySelector('svg');
    if(!svg) return;
    const polygons=[...svg.querySelectorAll('.ayahPolygon[surah][ayah]')];
    if(!polygons.length) return;
    const chapters=[...new Set(polygons.map(p=>Number(p.getAttribute('surah'))).filter(n=>n>0))];
    try{
      const maps=new Map();
      await Promise.all(chapters.map(async n=>maps.set(n,await getChapter(n))));
      if(!layer.classList.contains('active')||!layer.contains(svg)) return;
      polygons.forEach(poly=>{
        const key=String(poly.getAttribute('surah'))+':'+String(poly.getAttribute('ayah'));
        const color=maps.get(Number(poly.getAttribute('surah')))?.get(key);
        poly.classList.remove('aya-tajweed-colored');
        poly.style.removeProperty('fill');
        poly.style.removeProperty('fill-opacity');
        poly.style.removeProperty('stroke');
        if(!color) return;
        poly.classList.add('aya-tajweed-colored');
        poly.style.setProperty('fill',color,'important');
        poly.style.setProperty('fill-opacity','0.20','important');
        poly.style.setProperty('stroke',color,'important');
        poly.style.setProperty('stroke-width','0.65','important');
      });
    }catch(error){console.warn('Aya Tajweed coloring:',error);}
  }
  let queued=false;
  function schedule(){
    if(queued)return;queued=true;
    setTimeout(()=>{queued=false;paint();},250);
  }
  const observer=new MutationObserver(schedule);
  function start(){
    const layer=document.getElementById('ayaMadinahLayer');
    if(!layer){setTimeout(start,400);return;}
    observer.observe(layer,{childList:true,subtree:true});
    schedule();
    document.addEventListener('click',schedule,true);
    window.addEventListener('resize',schedule);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();