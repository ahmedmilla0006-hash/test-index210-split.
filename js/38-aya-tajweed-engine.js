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
  const isTanwin=finalTanwin(s);
  const isNoon=finalSakinNoon(s);
  if(!isTanwin&&!isNoon)return null;
  const c=rightFirst.char;
  if(AR.throat.includes(c))return {rule:'izhar_halq',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(c==='ب')return {rule:'iqlab',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(AR.idghamGhunnah.includes(c))return {rule:'idgham_ghunnah',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(AR.idghamNoGhunnah.includes(c))return {rule:'idgham_without_ghunnah',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  if(AR.ikhfa.includes(c))return {rule:'ikhfa_haqiqi',letter:c,source:isTanwin?'tanwin':'noon_sakin'};
  return null;
 }
 // Scan a single word for a written noon with sukun followed by a rule letter.
 // The returned offsets are Unicode code-point offsets in the original word.
 function classifyIntraWordNoon(word){
  const a=Array.from(String(word||''));
  const mark=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  const sukun=/[\u0652\u06E1]/;
  for(let i=0;i<a.length;i++){
   if(a[i]!==AR.noon)continue;
   let j=i+1,hasSukun=false;
   while(j<a.length && mark.test(a[j])){if(sukun.test(a[j]))hasSukun=true;j++;}
   if(!hasSukun)continue;
   while(j<a.length && /[\u06D6-\u06ED\u0640\s]/.test(a[j]))j++;
   if(j>=a.length)continue;
   const c=a[j];
   // Hafs: the four well-known words are izhar mutlaq, not idgham.
   if((c==='ي'||c==='و') && ['الدنيا','بنيان','صنوان','قنوان'].some(x=>clean(word).startsWith(x)))
    return {rule:'izhar_mutlaq',letter:c,source:'noon_sakin_in_word',index:i,triggerIndex:j};
   if(AR.throat.includes(c))return {rule:'izhar_halq',letter:c,source:'noon_sakin_in_word',index:i,triggerIndex:j};
   if(c==='ب')return {rule:'iqlab',letter:c,source:'noon_sakin_in_word',index:i,triggerIndex:j};
   // Do not infer a rule for arbitrary intra-word ya/waw sequences; only the four
   // established Hafs exception words above are classified as izhar mutlaq.
   if(AR.idghamGhunnah.includes(c)||AR.idghamNoGhunnah.includes(c))continue;
   if(AR.ikhfa.includes(c))return {rule:'ikhfa_haqiqi',letter:c,source:'noon_sakin_in_word',index:i,triggerIndex:j};
  }
  return null;
 }
 function classifyIntraWordMeem(word){
  const a=Array.from(String(word||''));
  const mark=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  const sukun=/[\u0652\u06E1]/;
  for(let i=0;i<a.length;i++){
   if(a[i]!==AR.meem)continue;
   let j=i+1,hasSukun=false;
   while(j<a.length && mark.test(a[j])){if(sukun.test(a[j]))hasSukun=true;j++;}
   if(!hasSukun)continue;
   while(j<a.length && /[\u06D6-\u06ED\u0640\s]/.test(a[j]))j++;
   if(j>=a.length)continue;
   const c=a[j];
   const rule=c==='ب'?'ikhfa_shafawi':c==='م'?'idgham_shafawi':'izhar_shafawi';
   return {rule,letter:c,source:'meem_sakin_in_word',index:i,triggerIndex:j};
  }
  return null;
 }
 function classifyQalqalah(word){
  const a=Array.from(String(word||''));
  const marks=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  const sukun=/[\u0652\u06E1]/;
  const out=[];
  for(let i=0;i<a.length;i++){
   if(!AR.qalqalah.includes(a[i]))continue;
   let j=i+1,hasSukun=false,hasShadda=false;
   while(j<a.length && marks.test(a[j])){
    if(sukun.test(a[j]))hasSukun=true;
    if(a[j]==='ّ')hasShadda=true;
    j++;
   }
   if(hasSukun)out.push({rule:'qalqalah',letter:a[i],index:i,source:'explicit_sukun',strength:hasShadda?'akbar':'sughra_explicit'});
  }
  return out;
 }
 function classifyMeemSakin(left,right){
  const s=String(left||'');
  if(!/مْ(?:[\u06D6-\u06ED]|[\u0640])*$/.test(s))return null;
  const first=nextBase(right,0);if(!first)return null;
  if(first.char==='ب')return {rule:'ikhfa_shafawi',letter:'ب'};
  if(first.char==='م')return {rule:'idgham_shafawi',letter:'م'};
  return {rule:'izhar_shafawi',letter:first.char};
 }
 function classifyLamArticle(word){
  const plain=clean(word);
  if(plain==='الله'||plain==='اللهم'||plain.startsWith('الله'))return null;
  if(!plain.startsWith('ال')&&!plain.startsWith('ٱل'))return null;
  const a=Array.from(plain),letter=a[2];
  if(!letter)return null;
  if(AR.shamsi.includes(letter))return {rule:'lam_shamsiyyah',letter,index:2};
  if(AR.qamari.includes(letter))return {rule:'lam_qamariyyah',letter,index:2};
  return null;
 }
 function analyzeWords(words){
  const out=[];
  for(let i=0;i<words.length;i++){
   const w=String(words[i]&&words[i].text||words[i]||'');
   const next=String(words[i+1]&&words[i+1].text||words[i+1]||'');
   const noon=classifyNoonOrTanwin(w,next);
   if(noon)out.push({rule:noon.rule,wordIndex:i,nextWordIndex:i+1,source:noon.source,trigger:noon.letter});
   const innerNoon=classifyIntraWordNoon(w);
   if(innerNoon)out.push({rule:innerNoon.rule,wordIndex:i,source:innerNoon.source,trigger:innerNoon.letter,charIndex:innerNoon.index,triggerIndex:innerNoon.triggerIndex});
   const innerMeem=classifyIntraWordMeem(w);
   if(innerMeem)out.push({rule:innerMeem.rule,wordIndex:i,source:innerMeem.source,trigger:innerMeem.letter,charIndex:innerMeem.index,triggerIndex:innerMeem.triggerIndex});
   const meem=classifyMeemSakin(w,next);
   if(meem)out.push({rule:meem.rule,wordIndex:i,nextWordIndex:i+1,trigger:meem.letter});
   for(const q of classifyQalqalah(w))out.push({...q,wordIndex:i});
   const lam=classifyLamArticle(w);
   if(lam)out.push({...lam,wordIndex:i});
  }
  return out;
 }
 window.AyaTajweedEngine=Object.freeze({
  version:'0.5.0-lam-article',
  riwaya:'Hafs an Asim',
  analyzeWords,
  classifyNoonOrTanwin,
  classifyIntraWordNoon,
  classifyIntraWordMeem,
  classifyQalqalah,
  classifyLamArticle,
  classifyMeemSakin,
  rules:Object.freeze({
   izhar_halq:'الإظهار الحلقي',
   izhar_mutlaq:'الإظهار المطلق',
   idgham_ghunnah:'الإدغام بغنة',
   idgham_without_ghunnah:'الإدغام بغير غنة',
   iqlab:'الإقلاب',
   ikhfa_haqiqi:'الإخفاء الحقيقي',
   izhar_shafawi:'الإظهار الشفوي',
   idgham_shafawi:'الإدغام الشفوي',
   ikhfa_shafawi:'الإخفاء الشفوي',
   qalqalah:'القلقلة — عند السكون الصريح',
   lam_shamsiyyah:'اللام الشمسية',
   lam_qamariyyah:'اللام القمرية'
  })
 });
})();