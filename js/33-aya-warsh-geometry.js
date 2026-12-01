/* Aya — Warsh page source and ayah geometry support.
   Additive only: Hafs source, page counter and reader state are untouched.
   Source: quran-ws/quran-svg, warsh/kfqc, immutable CDN release v1.1.1.
*/
(function(global){
  "use strict";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const BASE = "https://cdn.quran.ws/svg/pages/v1.1.1/warsh-kfqc/";
  const TOTAL_PAGES = 722;
  const pageCache = new Map();

  function pageFile(page){
    const n = Math.max(1, Math.min(TOTAL_PAGES, Number(page) || 1));
    return String(n).padStart(3, "0");
  }

  function pageSvgUrl(page){ return BASE + pageFile(page) + ".svg"; }
  function pageDataUrl(page){ return BASE + pageFile(page) + ".json"; }

  function parsePoints(value){
    return String(value || "").trim().split(/\\s+/).map(function(pair){
      const xy = pair.split(",").map(Number);
      return xy.length === 2 && xy.every(Number.isFinite) ? xy : null;
    }).filter(Boolean);
  }

  function createAyahShape(item, options){
    if(!item || typeof item !== "object") return null;
    const opts = options || {};
    let node = null;
    const polygon = String(item.polygon || "").trim();

    // Pages 1–2 use a plain x,y point list.
    if(polygon && !/[a-zA-Z]/.test(polygon)){
      const points = parsePoints(polygon);
      if(points.length < 3) return null;
      node = document.createElementNS(SVG_NS, "polygon");
      node.setAttribute("points", points.map(function(p){return p[0]+","+p[1];}).join(" "));
    } else {
      // Later pages contain SVG path data; retain every subpath unchanged.
      const d = String(item.path || item.d || polygon).trim();
      if(!/^M\\s*[-+0-9.]/i.test(d)) return null;
      node = document.createElementNS(SVG_NS, "path");
      node.setAttribute("d", d);
      node.setAttribute("fill-rule", "evenodd");
    }

    node.setAttribute("fill", opts.fill || "rgba(70,190,110,.22)");
    node.setAttribute("stroke", opts.stroke || "rgba(70,190,110,.45)");
    node.setAttribute("stroke-width", String(opts.strokeWidth || 0.8));
    node.setAttribute("pointer-events", "none");
    node.setAttribute("data-aya-warsh-ayah", String(item.ayahNumber || item.ayah || ""));
    node.setAttribute("data-aya-warsh-surah", String(item.surahNumber || item.surah || ""));
    return node;
  }

  async function fetchPageData(page){
    const n = Math.max(1, Math.min(TOTAL_PAGES, Number(page) || 1));
    if(pageCache.has(n)) return pageCache.get(n);
    const task = Promise.all([
      fetch(pageSvgUrl(n), {cache:"force-cache"}).then(function(r){
        if(!r.ok) throw new Error("Warsh SVG HTTP " + r.status);
        return r.text();
      }),
      fetch(pageDataUrl(n), {cache:"force-cache"}).then(function(r){
        if(!r.ok) throw new Error("Warsh JSON HTTP " + r.status);
        return r.json();
      })
    ]).then(function(result){
      return {page:n, svgText:result[0], ayahs:Array.isArray(result[1]) ? result[1] : (result[1].ayahs || [])};
    }).catch(function(error){
      pageCache.delete(n);
      throw error;
    });
    pageCache.set(n, task);
    return task;
  }

  async function findPageForSurah(surahNumber){
    const target = Number(surahNumber);
    if(!target || target < 1 || target > 114) throw new Error("Invalid Warsh surah");
    // Find the first Warsh page whose final ayah belongs to this surah.
    let low = 1, high = TOTAL_PAGES, answer = 0;
    while(low <= high){
      const mid = Math.floor((low + high) / 2);
      const data = await fetchPageData(mid);
      const ayahs = data.ayahs || [];
      if(!ayahs.length) throw new Error("Warsh page has no ayah metadata: " + mid);
      const last = ayahs[ayahs.length - 1];
      const lastSurah = Number(last.surahNumber || last.surah || 0);
      if(lastSurah >= target){
        answer = mid;
        high = mid - 1;
      }else{
        low = mid + 1;
      }
    }
    if(!answer) throw new Error("Warsh page not found for surah " + target);
    const data = await fetchPageData(answer);
    const firstAyah = (data.ayahs || []).find(function(item){
      return Number(item.surahNumber || item.surah) === target &&
             Number(item.ayahNumber || item.ayah) === 1;
    });
    if(!firstAyah) throw new Error("Warsh first ayah not found for surah " + target);
    return answer;
  }

  async function renderPage(pageNumber, imageElement){
    if(!imageElement) throw new Error("Warsh render target image is missing");
    const data = await fetchPageData(pageNumber);
    const blob = new Blob([data.svgText], {type:"image/svg+xml"});
    const nextUrl = URL.createObjectURL(blob);
    const previousUrl = imageElement.getAttribute("data-aya-warsh-object-url");
    imageElement.src = nextUrl;
    imageElement.setAttribute("data-aya-warsh-object-url", nextUrl);
    if(previousUrl) URL.revokeObjectURL(previousUrl);
    return data;
  }

  global.AyaWarshGeometry = Object.freeze({
    totalPages: TOTAL_PAGES,
    pageSvgUrl: pageSvgUrl,
    pageDataUrl: pageDataUrl,
    fetchPageData: fetchPageData,
    findPageForSurah: findPageForSurah,
    renderPage: renderPage,
    parsePoints: parsePoints,
    createAyahShape: createAyahShape
  });
})(window);
