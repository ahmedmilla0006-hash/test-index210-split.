/* Aya Tajweed preview launcher — isolated test mode; leaves the reader/player untouched. */
(function(){
  'use strict';
  function mount(){
    if(document.getElementById('aya-tajweed-launcher')) return;
    const style=document.createElement('style');
    style.textContent=`
      #aya-tajweed-launcher{position:fixed;z-index:1200;left:12px;bottom:118px;border:1px solid rgba(255,255,255,.3);border-radius:24px;padding:11px 15px;background:#176b3a;color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 3px 14px #0004;cursor:pointer}
      #aya-tajweed-modal{position:fixed;inset:0;z-index:99999;background:#111e;display:none;flex-direction:column}
      #aya-tajweed-modal.aya-open{display:flex}
      #aya-tajweed-modal header{height:52px;min-height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;background:#176b3a;color:#fff;font:600 15px system-ui,sans-serif}
      #aya-tajweed-modal button{border:1px solid #ffffff66;border-radius:9px;background:#ffffff18;color:#fff;padding:7px 13px;font-size:15px}
      #aya-tajweed-frame{width:100%;height:calc(100% - 52px);border:0;background:#e9e7df}
      @media(max-width:600px){#aya-tajweed-launcher{bottom:112px;left:9px;padding:10px 12px;font-size:13px}}
    `;
    document.head.appendChild(style);
    const launch=document.createElement('button');
    launch.id='aya-tajweed-launcher';
    launch.type='button';
    launch.textContent='🎨 تلوين الكلمات';
    launch.setAttribute('aria-label','فتح وضع تلوين الكلمات أثناء التلاوة');
    const modal=document.createElement('section');
    modal.id='aya-tajweed-modal';
    modal.setAttribute('role','dialog');
    modal.setAttribute('aria-modal','true');
    modal.setAttribute('aria-label','تلوين الكلمات أثناء التلاوة');
    modal.innerHTML='<header><span>تلوين الكلمات — مصحف المدينة</span><button type="button" id="aya-tajweed-close">إغلاق ✕</button></header><iframe id="aya-tajweed-frame" title="اختبار تلوين الكلمات" loading="lazy"></iframe>';
    document.body.append(launch,modal);
    const frame=modal.querySelector('iframe');
    function close(){modal.classList.remove('aya-open');frame.src='about:blank';launch.focus();}
    launch.addEventListener('click',function(){
      document.querySelectorAll('audio').forEach(function(a){try{a.pause();}catch(e){}});
      if(!frame.src || frame.src==='about:blank') frame.src='tajweed-all-pages-test.html';
      modal.classList.add('aya-open');
    });
    modal.querySelector('#aya-tajweed-close').addEventListener('click',close);
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal.classList.contains('aya-open'))close();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();