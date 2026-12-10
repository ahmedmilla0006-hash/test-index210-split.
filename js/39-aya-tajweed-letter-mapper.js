/* Aya Tajweed Letter Mapper v1.0
 * Maps analysis-only rule candidates to Quran SVG Elements v2 letter groups.
 * No DOM mutation, no coloring, no guessing when a character cannot be resolved.
 */
(function (root) {
 'use strict';
 if (root.AyaTajweedLetterMapper) return;
 const MARK_RE=/[\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\u0640\\s]/;
 const BASE_RE=/[ء-يٱٰ]/;
 const RULE_SOURCE={
  izhar_halq:'noon',idgham_ghunnah:'noon',idgham_without_ghunnah:'noon',
  ikhfa_haqiqi:'noon',iqlab:'noon',izhar_mutlaq:'noon',
  ikhfa_shafawi:'meem',idgham_shafawi:'meem',izhar_shafawi:'meem',
  idgham_mutajanisayn:'boundary',idgham_mutaqaribayn:'boundary',
  lam_shamsiyyah:'lam',lam_qamariyyah:'lam',
  madd_tabii:'index',madd_wajib_muttasil:'index',madd_jaiz_munfasil:'index',
  madd_badal:'index',madd_lazim:'index',madd_arid_lissukun:'index',
  madd_leen:'index',madd_silah_qasirah:'index',madd_silah_tawilah:'index',
  ghunnah_mushaddadah:'index',tafkhim_letter:'index',ra_tafkhim:'index',
  ra_tarqiq:'index',hamzat_wasl:'index',hamzat_qat:'index',
  lafz_allah_tafkhim:'allah',lafz_allah_tarqiq:'allah'
 };
 function codepoints(s){return Array.from(String(s||''));}
 function baseAt(qpc, fromEnd){
  const a=codepoints(qpc);
  if(fromEnd){for(let i=a.length-1;i>=0;i--)if(!MARK_RE.test(a[i])&&BASE_RE.test(a[i]))return i;}
  else {for(let i=0;i<a.length;i++)if(!MARK_RE.test(a[i])&&BASE_RE.test(a[i]))return i;}
  return -1;
 }
 function findNoon(qpc){
  const a=codepoints(qpc);
  for(let i=a.length-1;i>=0;i--){
   if(a[i]!=='ن')continue;
   let j=i+1,sukun=false;
   while(j<a.length&&/[\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]/.test(a[j])){if(a[j]==='ْ'||a[j]==='ۡ')sukun=true;j++;}
   if(sukun||/[ًٌٍ]/.test(a.slice(i+1,j).join('')))return i;
  }
  return -1;
 }
 function findMeem(qpc){
  const a=codepoints(qpc);
  for(let i=a.length-1;i>=0;i--){
   if(a[i]!=='م')continue;
   let j=i+1;
   while(j<a.length&&/[\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]/.test(a[j])){if(a[j]==='ْ'||a[j]==='ۡ')return i;j++;}
  }
  return -1;
 }
 function getWordRecord(words,index){
  const w=words&&words[index];
  if(!w)return null;
  return typeof w==='string'?{qpc:w,text:w}:w;
 }
 function resolveOffset(result,record,role){
  const qpc=record&&record.qpc;
  if(!qpc)return -1;
  if(role==='index')return Number.isInteger(result.charIndex)?result.charIndex:(Number.isInteger(result.index)?result.index:-1);
  if(role==='noon')return result.source==='tanwin'?baseAt(qpc,true):findNoon(qpc);
  if(role==='meem')return findMeem(qpc);
  if(role==='lam')return /^(?:ٱ|ا)ل/.test(qpc)?baseAt(qpc,false)+1:-1;
  if(role==='boundary')return baseAt(qpc,true);
  if(role==='allah')return baseAt(qpc,false)+2;
  return -1;
 }
 function letterAt(wordGroup,offset){
  if(!wordGroup||offset<0)return null;
  const groups=Array.from(wordGroup.querySelectorAll(':scope > g.letter'));
  let exact=groups.find(g=>Number(g.getAttribute('data-at'))===offset);
  if(exact)return exact;
  // A mark can carry its own offset; resolve it to the letter group containing it.
  const mark=wordGroup.querySelector('[data-at="'+offset+'"]');
  if(mark){const parent=mark.closest('g.letter');if(parent&&wordGroup.contains(parent))return parent;}
  return null;
 }
 function mapOne(result,words,svgRoot){
  const role=RULE_SOURCE[result&&result.rule];
  if(!role)return {status:'unsupported_rule',rule:result&&result.rule,targets:[]};
  const wi=Number.isInteger(result.wordIndex)?result.wordIndex:-1;
  const record=getWordRecord(words,wi);
  if(!record)return {status:'missing_word_record',rule:result.rule,wordIndex:wi,targets:[]};
  const key=record.word_key||record.wordKey;
  const group=key&&svgRoot?Array.from(svgRoot.querySelectorAll('g.word[data-word-key]')).find(g=>g.getAttribute('data-word-key')===key):null;
  if(!group)return {status:'missing_svg_word',rule:result.rule,wordIndex:wi,wordKey:key||null,targets:[]};
  const offset=resolveOffset(result,record,role);
  if(offset<0)return {status:'unresolved_text_offset',rule:result.rule,wordIndex:wi,wordKey:key,targets:[]};
  const letter=letterAt(group,offset);
  if(!letter)return {status:'unresolved_svg_letter',rule:result.rule,wordIndex:wi,wordKey:key,qpcOffset:offset,targets:[]};
  const targets=[{role:'source',wordIndex:wi,wordKey:key,qpcOffset:offset,letterIndex:Number(letter.getAttribute('data-index')),letterText:letter.getAttribute('data-text')}];
  if(Number.isInteger(result.nextWordIndex)){
   const next=getWordRecord(words,result.nextWordIndex),nextKey=next&&(next.word_key||next.wordKey);
   const nextGroup=nextKey&&Array.from(svgRoot.querySelectorAll('g.word[data-word-key]')).find(g=>g.getAttribute('data-word-key')===nextKey);
   if(nextGroup){
    const nextOffset=baseAt(next.qpc,false),nextLetter=letterAt(nextGroup,nextOffset);
    if(nextLetter)targets.push({role:'trigger',wordIndex:result.nextWordIndex,wordKey:nextKey,qpcOffset:nextOffset,letterIndex:Number(nextLetter.getAttribute('data-index')),letterText:nextLetter.getAttribute('data-text')});
   }
  }
  return {status:targets.length===((Number.isInteger(result.nextWordIndex))?2:1)?'mapped':'partially_mapped',rule:result.rule,targets};
 }
 function mapAll(results,words,svgRoot){
  return (results||[]).map(r=>mapOne(r,words,svgRoot));
 }
 root.AyaTajweedLetterMapper=Object.freeze({version:'1.0.1',mapOne,mapAll,rules:Object.freeze(Object.keys(RULE_SOURCE))});
})(window);
