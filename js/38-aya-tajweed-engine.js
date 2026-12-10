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
 function classifyQalqalah(word,options){
  const a=Array.from(String(word||'')),opt=options||{};
  const marks=/[ً-ٰٟۖ-ۭـ]/,sukun=/[ْۡ]/,out=[];
  let lastBase=-1;
  for(let i=a.length-1;i>=0;i--)if(!marks.test(a[i])){lastBase=i;break;}
  for(let i=0;i<a.length;i++){
   if(!AR.qalqalah.includes(a[i]))continue;
   let j=i+1,hasSukun=false,hasShadda=false;
   while(j<a.length&&marks.test(a[j])){
    if(sukun.test(a[j]))hasSukun=true;
    if(a[j]==='ّ')hasShadda=true;
    j++;
   }
   const isStoppedFinal=opt.stop===true&&i===lastBase;
   if(hasSukun){
    out.push({rule:'qalqalah',letter:a[i],index:i,
     source:isStoppedFinal?'explicit_sukun_and_stop':'explicit_sukun',
     strength:isStoppedFinal?(hasShadda?'akbar':'kubra'):'sughra_explicit'});
   } else if(isStoppedFinal){
    // A final consonant becomes sakin only when the caller explicitly confirms waqf.
    out.push({rule:'qalqalah',letter:a[i],index:i,source:'explicit_stop_context',
     strength:hasShadda?'akbar':'kubra'});
   }
  }
  return out;
 }
 function classifyIdghamLetters(left,right){
  const a=Array.from(String(left||'')),r=nextBase(right,0);
  let i=a.length-1;
  while(i>=0&&/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/.test(a[i]))i--;
  if(i<0||!r)return null;
  const from=a[i],to=r.char;
  const mutajanis=[['ت','د'],['ت','ط'],['د','ت'],['د','ط'],['ط','ت'],['ط','د'],['ث','ذ'],['ذ','ظ'],['ب','م']];
  if(mutajanis.some(p=>p[0]===from&&p[1]===to))return {rule:'idgham_mutajanisayn',from,to,source:'hafs_mutajanis_pair'};
  if((from==='ل'&&to==='ر')||(from==='ق'&&to==='ك'))return {rule:'idgham_mutaqaribayn',from,to,source:'hafs_mutaqarib_pair'};
  return null;
 }
 function classifySilah(word,nextWord){
  const a=Array.from(String(word||'')),next=nextBase(nextWord,0),out=[];
  // The final ه in the divine name الله is not the pronoun هاء الصلة.
  const plainWord=clean(word);
  if(['الله','ٱلله','اللهم','ٱللهم','لله','والله','فالله','بالله','تالله','فلله','ولله'].includes(plainWord))return out;
  let i=a.length-1;
  while(i>=0&&/[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(a[i]))i--;
  if(i<0||a[i]!=='ه'||!next)return out;
  const hm=marksAfter(a,i).marks;
  if(!hm.includes('ُ')&&!hm.includes('ِ'))return out;
  let p=i-1;
  while(p>=0&&/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/.test(a[p]))p--;
  if(p<0)return out;
  const pm=marksAfter(a,p).marks;
  if(!pm.some(x=>['َ','ُ','ِ','ً','ٌ','ٍ'].includes(x)))return out;
  out.push({rule:isHamza(next.char)?'madd_silah_tawilah':'madd_silah_qasirah',letter:'ه',index:i,source:'pronoun_ha_candidate'});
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
  if(plain==='الله'||plain==='ٱلله'||plain==='اللهم'||plain==='ٱللهم'||plain.startsWith('الله')||plain.startsWith('ٱلله'))return null;
  if(!plain.startsWith('ال')&&!plain.startsWith('ٱل'))return null;
  const a=Array.from(plain),letter=a[2];
  if(!letter)return null;
  if(AR.shamsi.includes(letter))return {rule:'lam_shamsiyyah',letter,index:2};
  if(AR.qamari.includes(letter))return {rule:'lam_qamariyyah',letter,index:2};
  return null;
 }

 // Madd analysis for Hafs. Offsets refer to Unicode code points in the supplied
 // Uthmani word. Stop-dependent madd is emitted only when options.stop is true.
 const isHamza=c=>['ء','أ','إ','ؤ','ئ','ٱ'].includes(c);
 const isSukunMark=c=>c==='ْ'||c==='ۡ';
 function marksAfter(a,i){let j=i+1,m=[];while(j<a.length&&/[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(a[j])){m.push(a[j]);j++;}return {next:j,marks:m};}
 function classifyMaddWord(word,nextWord,options){
  const a=Array.from(String(word||'')),opt=options||{},out=[];
  const markRe=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  const baseHaraka=(i)=>{for(let k=i-1;k>=0;k--){if(/[َُِ]/.test(a[k]))return a[k];if(markRe.test(a[k]))continue;break;}return '';};
  const lastBase=(()=>{for(let k=a.length-1;k>=0;k--)if(!markRe.test(a[k]))return k;return -1;})();
  const nextFirst=nextBase(nextWord,0);
  const nextIsHamzaQat=!!nextFirst&&['ء','أ','إ','ؤ','ئ'].includes(nextFirst.char);
  for(let i=0;i<a.length;i++){
   const ch=a[i],m=marksAfter(a,i),prev=baseHaraka(i);
   const carrier=(ch==='آ'||(ch==='ا'&&prev==='َ')||
    (ch==='و'&&prev==='ُ'&&!m.marks.some(x=>['َ','ُ','ِ','ً','ٌ','ٍ'].includes(x)))||
    (ch==='ي'&&prev==='ِ'&&!m.marks.some(x=>['َ','ُ','ِ','ً','ٌ','ٍ'].includes(x)))||
    ch==='ٰ'||m.marks.includes('ٓ'));
   if(!carrier)continue;
   let rule=ch==='آ'?'madd_badal':'madd_tabii',trigger=ch==='آ'?'hamza_madda':'natural';
   const k=m.next,following=a[k]||'',fm=following?marksAfter(a,k).marks:[];
   // A madd-lazim trigger must be a following consonant carrying sukun/shaddah.
   // Do not treat an orthographic alif (e.g. alif al-fariqah in كَفَرُواْ)
   // or a hamza as the sukun-bearing consonant after the madd letter.
   const isMaddLazimConsonant=!!following&&/[\\u0621-\\u064A]/.test(following)&&
    !['ا','آ','ٱ','ى','ء','أ','إ','ؤ','ئ'].includes(following);
   if(['ء','أ','إ','ؤ','ئ'].includes(following)){
    rule='madd_wajib_muttasil';trigger='hamza_same_word';
   } else if(isMaddLazimConsonant&&(fm.includes('ْ')||fm.includes('ۡ')||fm.includes('ّ'))){
    rule='madd_lazim';trigger='sukun_or_shadda_after_madd';
   } else if(i===lastBase&&nextIsHamzaQat){
    rule='madd_jaiz_munfasil';trigger='hamza_next_word';
   } else if(i>0&&['ء','أ','إ','ؤ','ئ'].includes(a[i-1])){
    rule='madd_badal';trigger='hamza_before_madd';
   }
   out.push({rule,letter:ch,index:i,trigger,source:'orthographic_candidate'});
  }
  // Madd al-leen is only emitted when an explicit stop context is supplied.
  if(opt.stop){
   for(let i=0;i<a.length;i++){
    const mm=marksAfter(a,i).marks;
    if((a[i]==='و'||a[i]==='ي')&&(mm.includes('ْ')||mm.includes('ۡ'))&&baseHaraka(i)==='َ')
     out.push({rule:'madd_leen',letter:a[i],index:i,trigger:'stop',source:'stop_context'});
   }
   if(opt.aridSukun)out.push({rule:'madd_arid_lissukun',source:'explicit_stop_context'});
  }
  return out;
 }

 // Ghunnah: explicit shaddah on noon/meem; contextual nasal rules are linked
 // by analyzeWords to the corresponding noon/meem rule candidates.
 function classifyGhunna(word){
  const a=Array.from(String(word||'')),out=[];
  for(let i=0;i<a.length;i++){
   if(a[i]==='ن'||a[i]==='م'){
    const m=marksAfter(a,i).marks;
    if(m.includes('ّ'))out.push({rule:'ghunnah_mushaddadah',letter:a[i],index:i,source:'explicit_shaddah'});
   }
  }
  return out;
 }
 const ISTI3LA=['خ','ص','ض','غ','ط','ق','ظ'];
 function classifyTafkhimLetters(word){
  const a=Array.from(String(word||'')),out=[];
  for(let i=0;i<a.length;i++)if(ISTI3LA.includes(a[i]))
   out.push({rule:'tafkhim_letter',letter:a[i],index:i,source:'isti3la_letter'});
  return out;
 }
 function classifyRa(word,options){
  const a=Array.from(String(word||'')),out=[];
  const markRe=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  for(let i=0;i<a.length;i++){
   if(a[i]!=='ر')continue;
   const m=marksAfter(a,i).marks;
   let state=null,reason='';
   if(m.includes('َ')||m.includes('ً')||m.includes('ُ')||m.includes('ٌ')){
    state='tafkhim';reason='ra_fatha_or_damma';
   } else if(m.includes('ِ')||m.includes('ٍ')){
    state='tarqiq';reason='ra_kasra';
   } else if(m.includes('ْ')||m.includes('ۡ')){
    let prevHaraka='',nextLetter='',nextMarks=[];
    for(let k=i-1;k>=0;k--){
     if(/[َُِ]/.test(a[k])){prevHaraka=a[k];break;}
     if(!markRe.test(a[k]))break;
    }
    let nextIndex=m.next;
    while(nextIndex<a.length){
     const cp=a[nextIndex].codePointAt(0);
     if((cp>=0x064B&&cp<=0x065F)||cp===0x0670||(cp>=0x06D6&&cp<=0x06ED)||cp===0x0640){nextIndex++;continue;}
     break;
    }
    nextLetter=a[nextIndex]||'';
    if(nextLetter)nextMarks=marksAfter(a,nextIndex).marks;
    const immediateAfterRa=a[i+2]||'';
    const afterKasraWithIsti3la=prevHaraka==='ِ'&&(ISTI3LA.includes(immediateAfterRa)||ISTI3LA.includes(nextLetter))&&!nextMarks.includes('ِ');
    if(afterKasraWithIsti3la){state='tafkhim';reason='sakin_ra_after_kasra_followed_by_isti3la';}
    else if(prevHaraka==='ِ'){state='tarqiq';reason='sakin_ra_after_kasra';}
    else if(prevHaraka==='َ'||prevHaraka==='ُ'||ISTI3LA.includes(nextLetter)){
     state='tafkhim';reason='sakin_ra_after_fatha_damma_or_before_isti3la';
    }
   }
   if(state)out.push({rule:'ra_'+state,letter:'ر',index:i,reason,source:'orthographic_candidate'});
  }
  return out;
 }
 function classifyLafzAllah(previousWord,word,options){
  const s=clean(word||'');
  if(!(s==='الله'||s==='اللهم'||s.startsWith('الله')))return null;
  const p=Array.from(String(previousWord||''));
  let lastIndex=-1,haraka='';
  for(let i=p.length-1;i>=0;i--)if(/[ء-ي]/.test(p[i])){lastIndex=i;break;}
  if(lastIndex>=0){
   for(let i=lastIndex+1;i<p.length;i++){
    if(p[i]==='ِ'){haraka='ِ';break;}
    if(/[ًٌٍَُ]/.test(p[i]))break;
   }
  }
  const tarqiq=lastIndex>=0&&haraka==='ِ';
  return {rule:tarqiq?'lafz_allah_tarqiq':'lafz_allah_tafkhim',
   source:tarqiq?'preceding_word_final_kasra':lastIndex>=0?'preceding_word_not_kasra':'ibtida_default_tafkhim',
   context:options&&options.stop?'ibtida':'wasl_or_default'};
 }
 function classifyInitialHamza(word){
  const a=Array.from(String(word||''));
  const firstIndex=a.findIndex(ch=>!/[ً-ٰٟۖ-ۭـ]/.test(ch));
  const first=a[firstIndex];
  // Bare alif is ambiguous without lexical/morphological context; do not guess.
  if(first==='ٱ')return {rule:'hamzat_wasl',letter:first,index:firstIndex,source:'explicit_wasla_sign'};
  if(['أ','إ','ؤ','ئ','ء'].includes(first))return {rule:'hamzat_qat',letter:first,index:firstIndex,source:'explicit_hamza_sign'};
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
   const idgham=classifyIdghamLetters(w,next);
   if(idgham)out.push({...idgham,wordIndex:i,nextWordIndex:i+1});
   for(const silah of classifySilah(w,next))out.push({...silah,wordIndex:i,nextWordIndex:i+1});
   for(const q of classifyQalqalah(w))out.push({...q,wordIndex:i});
   const lam=classifyLamArticle(w);
   if(lam)out.push({...lam,wordIndex:i});
   for(const md of classifyMaddWord(w,next))out.push({...md,wordIndex:i,nextWordIndex:md.trigger==='hamza_next_word'?i+1:undefined});
   for(const g of classifyGhunna(w))out.push({...g,wordIndex:i});
   for(const t of classifyTafkhimLetters(w))out.push({...t,wordIndex:i});
   for(const r of classifyRa(w))out.push({...r,wordIndex:i});
   const allah=classifyLafzAllah(i?String(words[i-1].text||words[i-1]):'',w);
   if(allah)out.push({...allah,wordIndex:i});
   const hamza=classifyInitialHamza(w);
   if(hamza)out.push({...hamza,wordIndex:i});
  }
  return out;
 }


 // Integrated SVG letter mapping (analysis only).
 const MAP_MARK_RE=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/;
 const BASE_RE=/[ء-يٱٰ]/;
 const RULE_SOURCE={
  izhar_halq:'noon',idgham_ghunnah:'noon',idgham_without_ghunnah:'noon',
  ikhfa_haqiqi:'noon',iqlab:'noon',izhar_mutlaq:'noon',
  ikhfa_shafawi:'meem',idgham_shafawi:'meem',izhar_shafawi:'meem',
  idgham_mutajanisayn:'boundary',idgham_mutaqaribayn:'boundary',
  lam_shamsiyyah:'lam',lam_qamariyyah:'lam',
  madd_tabii:'index',madd_wajib_muttasil:'index',madd_jaiz_munfasil:'index',
  madd_badal:'index',madd_lazim:'index',madd_arid_lissukun:'index',
  madd_leen:'index',madd_silah_qasirah:'index',madd_silah_tawilah:'index',qalqalah:'index',
  ghunnah_mushaddadah:'index',tafkhim_letter:'index',ra_tafkhim:'index',
  ra_tarqiq:'index',hamzat_wasl:'index',hamzat_qat:'index',
  lafz_allah_tafkhim:'allah',lafz_allah_tarqiq:'allah'
 };
 function codepoints(s){return Array.from(String(s||''));}
 function baseAt(qpc, fromEnd){
  const a=codepoints(qpc);
  if(fromEnd){for(let i=a.length-1;i>=0;i--)if(!MAP_MARK_RE.test(a[i])&&BASE_RE.test(a[i]))return i;}
  else {for(let i=0;i<a.length;i++)if(!MAP_MARK_RE.test(a[i])&&BASE_RE.test(a[i]))return i;}
  return -1;
 }
 function findNoon(qpc){
  const a=codepoints(qpc);
  for(let i=a.length-1;i>=0;i--){
   if(a[i]!=='ن')continue;
   let j=i+1,sukun=false;
   while(j<a.length&&/[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(a[j])){if(a[j]==='ْ'||a[j]==='ۡ')sukun=true;j++;}
   if(sukun||/[ًٌٍ]/.test(a.slice(i+1,j).join('')))return i;
  }
  return -1;
 }
 function findMeem(qpc){
  const a=codepoints(qpc);
  for(let i=a.length-1;i>=0;i--){
   if(a[i]!=='م')continue;
   let j=i+1;
   while(j<a.length&&/[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(a[j])){if(a[j]==='ْ'||a[j]==='ۡ')return i;j++;}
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
  if(role==='noon')return Number.isInteger(result.charIndex)?result.charIndex:(result.source==='tanwin'?baseAt(qpc,true):findNoon(qpc));
  if(role==='meem')return Number.isInteger(result.charIndex)?result.charIndex:findMeem(qpc);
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
  // Intra-word rules (for example noon/meem sakin inside one word) can identify
  // the following trigger letter explicitly; map it in the same SVG word too.
  if(Number.isInteger(result.triggerIndex)){
   const triggerLetter=letterAt(group,result.triggerIndex);
   if(triggerLetter)targets.push({role:'trigger',wordIndex:wi,wordKey:key,qpcOffset:result.triggerIndex,letterIndex:Number(triggerLetter.getAttribute('data-index')),letterText:triggerLetter.getAttribute('data-text')});
  }
  if(Number.isInteger(result.nextWordIndex)){
   const next=getWordRecord(words,result.nextWordIndex),nextKey=next&&(next.word_key||next.wordKey);
   const nextGroup=nextKey&&Array.from(svgRoot.querySelectorAll('g.word[data-word-key]')).find(g=>g.getAttribute('data-word-key')===nextKey);
   if(nextGroup){
    const nextOffset=baseAt(next.qpc,false),nextLetter=letterAt(nextGroup,nextOffset);
    if(nextLetter)targets.push({role:'trigger',wordIndex:result.nextWordIndex,wordKey:nextKey,qpcOffset:nextOffset,letterIndex:Number(nextLetter.getAttribute('data-index')),letterText:nextLetter.getAttribute('data-text')});
   }
  }
  const expectedTargets=1+(Number.isInteger(result.triggerIndex)?1:0)+(Number.isInteger(result.nextWordIndex)?1:0);
  return {status:targets.length===expectedTargets?'mapped':'partially_mapped',rule:result.rule,targets};
 }
 function mapAll(results,words,svgRoot){
  return (results||[]).map(r=>mapOne(r,words,svgRoot));
 }

 window.AyaTajweedEngine=Object.freeze({
  version:'0.14.0-integrated-letter-mapping',
  riwaya:'Hafs an Asim',
  analyzeWords,
  mapResultToLetters:mapOne,
  mapResultsToLetters:mapAll,
  classifyNoonOrTanwin,
  classifyIntraWordNoon,
  classifyIntraWordMeem,
  classifyQalqalah,
  classifyLamArticle,
  classifyMeemSakin,
  classifyIdghamLetters,
  classifySilah,
  classifyMaddWord,
  classifyGhunna,
  classifyTafkhimLetters,
  classifyRa,
  classifyLafzAllah,
  classifyInitialHamza,
  rules:Object.freeze({
   izhar_halq:'الإظهار الحلقي',
   izhar_mutlaq:'الإظهار المطلق',
   idgham_ghunnah:'الإدغام بغنة',
   idgham_without_ghunnah:'الإدغام بغير غنة',
   idgham_mutajanisayn:'إدغام المتجانسين',
   idgham_mutaqaribayn:'إدغام المتقاربين',
   iqlab:'الإقلاب',
   ikhfa_haqiqi:'الإخفاء الحقيقي',
   izhar_shafawi:'الإظهار الشفوي',
   idgham_shafawi:'الإدغام الشفوي',
   ikhfa_shafawi:'الإخفاء الشفوي',
   qalqalah:'القلقلة — عند السكون الصريح',
   lam_shamsiyyah:'اللام الشمسية',
   lam_qamariyyah:'اللام القمرية',
   madd_tabii:'المد الطبيعي (مرشح يحتاج ضبط الرسم)',
   madd_wajib_muttasil:'المد الواجب المتصل',
   madd_jaiz_munfasil:'المد الجائز المنفصل',
   madd_badal:'مد البدل',
   madd_lazim:'المد اللازم',
   madd_arid_lissukun:'المد العارض للسكون (يتطلب سياق الوقف)',
   madd_leen:'مد اللين (يتطلب الوقف)',
   madd_silah_qasirah:'مد الصلة الصغرى (مرشح لهاء الضمير)',
   madd_silah_tawilah:'مد الصلة الكبرى (مرشح لهاء الضمير قبل الهمز)',
   ghunnah_mushaddadah:'الغنة في النون والميم المشددتين',
   tafkhim_letter:'حروف الاستعلاء (التفخيم)',
   ra_tafkhim:'تفخيم الراء',
   ra_tarqiq:'ترقيق الراء',
   lafz_allah_tafkhim:'تفخيم لام لفظ الجلالة',
   lafz_allah_tarqiq:'ترقيق لام لفظ الجلالة',
   hamzat_wasl:'همزة الوصل',
   hamzat_qat:'همزة القطع'
  })
 });
})();