(function(){
  var overlay = document.getElementById("helpOverlay");
  var btn = document.getElementById("helpButton");
  var closeBtn = document.getElementById("helpClose");
  function openHelp(){
    if(!overlay) return;
    overlay.classList.add("show");
    try{
      var menu = document.getElementById("sideMenu");
      var ov = document.getElementById("overlay");
      if(menu) menu.classList.remove("open");
      if(ov) ov.classList.remove("show");
    }catch(e){}
  }
  function closeHelp(){ if(overlay) overlay.classList.remove("show"); }
  if(btn) btn.onclick = openHelp;
  if(closeBtn) closeBtn.onclick = closeHelp;
  if(overlay) overlay.addEventListener("click", function(e){ if(e.target === overlay) closeHelp(); });

  // الاعتمادات والمصادر أصبحت مجمّعة في نافذة «حول»؛ أزل قسم شكر وعرفان القديم من المساعدة.
  if(overlay){
    var helpContent=document.getElementById("helpContent");
    if(helpContent){
      var headings=helpContent.querySelectorAll("div");
      for(var i=0;i<headings.length;i++){
        if(headings[i].textContent.trim()==="شكر وعرفان"){
          var node=headings[i];
          var next=node.nextElementSibling;
          node.remove();
          // فقرة المقدمة، قائمة المصادر، وفقرة حقوق الاستخدام.
          for(var j=0;j<3&&next;j++){
            var following=next.nextElementSibling;
            next.remove();
            next=following;
          }
          break;
        }
      }
    }
  }
})();