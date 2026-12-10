/* Aya Tajweed Engine — additive, analysis-only foundation.
 * Source text: Hafs/QPC orthography. This module does not alter the mushaf DOM.
 * Visual rendering is intentionally withheld until v2 letter geometry is mapped
 * to the currently displayed page SVG.
 */
(function(){
 'use strict';
 if(window.AyaTajweedEngine) return;
 const AR={
  noon:'ن', meem:'م', tanwin:['ً','ٌ','ٍ'],
  throat:['ء','أ','إ','آ','ٱ','ه','ع','ح','غ','خ'],
  idghamGhunnah:['ي','ن','م','و'],
  idghamNoGhunnah:['ل','ر'],
  ikhfa:['ت','ث','ج','د','ذ','ز','س','ش','ص','ض','ط','ظ','ف','ق','ك'],
  qalqalah:['ق','ط','ب','ج','د'],
  shamsi:['ت','ث','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ل','ن'],
  qamari:['ء','ا','ب','ج','ح','خ','ع','غ','ف','ق','ك','م','ه','و','ي']
 };
 const MARKS=/[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
 const clean=s=>String(s||'').replace(MARKS,'').replace(/[\u0640\s]/g,'');
 const chars=s=>Array.from(clean(s));
 function nextBase(text,start){
  const a=Array.from(String(text||''));
  for(let i=start;i<a.length;i++) if(!/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/.test(a[i])) return {char:a[i],index:i};
  return null;
 }
 function prevBase(text,start){
  const a=Array.from(String(text||''));
  for(let i=start;i>=0;i--) if(!/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/.test(a[i])) return {char:a[i],index:i};
  return null;
 }
 function hasTanwin(word){return /[\u064B\u064C\u064D]/.test(String(word||''));}
 function hasSakinNoon(word){
  const s=String(word||'');
  return /نْ/.test(s)||/ن[\u0652]/.test(s);
 }
 function finalTanwin(word){
  const s=String(word||'');
  return /[\u064B\u064C\u064D](?:[\u06D6-\u06ED]|[\u0640])*$/.test(s);
 }
 function finalSakinNoon(word){return /نْ(?:[\u06D6-\u06ED]|[\u0640])*$/.test(String(word||''));}
 function classifyNoonOrTanwin(left,right){
  const rightFirst=nextBase(right,0);
  if(!rightFirst) return null;
  const s=String(left||'');
  const isTanwin=finalTanwin(s)||hasTanwin(s);
  const isNoon=finalSakinNoon(s)||hasSakinNoon(s);
  if(!isTanwin&&!isNoon)return null;
  const c=rightFirst.char;
  if(AR.throat.includes(c))return {rule:'izhar_halq',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(c==='ب')return {rule:'iqlab',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(AR.idghamGhunnah.includes(c))return {rule:'idgham_ghunnah',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(AR.idghamNoGhunnah.includes(c))return {rule:'idgham_without_ghunnah',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(AR.ikhfa.includes(c))return {rule:'ikhfa_haqiqi',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  return null;
 }
 function classifyMeemSakin(left,right){
  const s=String(left||'');
  if(!/مْ(?:[\u06D6-\u06ED]|[\u0640])*$/.test(s))return null;
  const first=nextBase(right,0);if(!first)return null;
  if(first.char==='ب')return {rule:'ikhfa_shafawi',letter:'ب'};
  if(first.char==='م')return {rule:'idgham_shafawi',letter:'م'};
  return {rule:'izhar_shafawi',letter:first.char};
 }
 function analyzeWords(words){
  const out=[];
  for(let i=0;i<words.length;i++){
   const w=String(words[i]&&words[i].text||words[i]||'');
   const next=String(words[i+1]&&words[i+1].text||words[i+1]||'');
   const noon=classifyNoonOrTanwin(w,next);
   if(noon)out.push({rule:noon.rule,wordIndex:i,nextWordIndex:i+1,source:noon.source,trigger:noon.letter});
   const meem=classifyMeemSakin(w,next);
   if(meem)out.push({rule:meem.rule,wordIndex:i,nextWordIndex:i+1,trigger:meem.letter});
   if(/(?:^|[^\u0621-\u064A])[ققطبجدد](?:ْ|\u0652)/.test(w))out.push({rule:'qalqalah_candidate',wordIndex:i,reviewRequired:true});
   const plain=clean(w);
   if(/^ال/.test(plain)){
    const after=Array.from(plain)[2];
    if(after&&AR.shamsi.includes(after))out.push({rule:'lam_shamsiyyah',wordIndex:i,trigger:after});
    else if(after&&AR.qamari.includes(after))out.push({rule:'lam_qamariyyah',wordIndex:i,trigger:after});
   }
  }
  return out;
 }
 window.AyaTajweedEngine=Object.freeze({
  version:'0.1.0-foundation',
  riwaya:'Hafs an Asim',
  analyzeWords,
  classifyNoonOrTanwin,
  classifyMeemSakin,
  rules:Object.freeze({
   izhar_halq:'الإظهار الحلقي',
   idgham_ghunnah:'الإدغام بغنة',
   idgham_without_ghunnah:'الإدغام بغير غنة',
   iqlab:'الإقلاب',
   ikhfa_haqiqi:'الإخفاء الحقيقي',
   izhar_shafawi:'الإظهار الشفوي',
   idgham_shafawi:'الإدغام الشفوي',
   ikhfa_shafawi:'الإخفاء الشفوي',
   qalqalah_candidate:'مرشح القلقلة — يحتاج مراجعة السياق',
   lam_shamsiyyah:'اللام الشمسية',
   lam_qamariyyah:'اللام القمرية'
  })
 });
})();