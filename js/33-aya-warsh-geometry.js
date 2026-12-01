/* Aya — Warsh page geometry support (additive; does not alter Hafs rendering).
   Warsh source: quran-ws/quran-svg, mushafs/warsh/kfqc.
   Ayah geometry is represented as point polygons on early pages and SVG path data later.
*/
(function(global){
  "use strict";
  const SVG_NS = "http://www.w3.org/2000/svg";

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

    // Pages 1–2: point-list geometry.
    if(item.polygon && !/[a-zA-Z]/.test(String(item.polygon))){
      const points = parsePoints(item.polygon);
      if(points.length < 3) return null;
      node = document.createElementNS(SVG_NS, "polygon");
      node.setAttribute("points", points.map(function(p){return p[0]+","+p[1];}).join(" "));
    } else {
      // Later pages: preserve the original SVG path, including all subpaths.
      const d = String(item.path || item.d || item.polygon || "").trim();
      if(!/^M/i.test(d)) return null;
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

  global.AyaWarshGeometry = Object.freeze({
    parsePoints: parsePoints,
    createAyahShape: createAyahShape
  });
})(window);
