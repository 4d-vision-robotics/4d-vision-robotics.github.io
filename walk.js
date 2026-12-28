// Guided view is progressive enhancement over the complete offline reading.
(() => {
  "use strict";
  const steps=Array.from(document.querySelectorAll(".step"));
  const node=s=>document.querySelector(s);
  const contents=node(".contents"),mode=node("#mode"),prev=node("#prev"),next=node("#next");
  const count=node("#count"),meter=node(".meter"),help=node(".help");
  const total=steps.length;
  let index=0,all=false,saved=null;
  function current(){
    return steps.findIndex(el=>"#"+el.id===location.hash);
  }
  function display(i,focus=false){
    index=i;
    steps.forEach((el,j)=>{el.hidden=!all&&j!==i});
    count.textContent=(i+1)+" of "+total;
    meter.style.setProperty("--position",(i+1)*100/total+"%");
    prev.disabled=i===0;
    next.disabled=i===total-1;
    for(const el of [prev,next,meter,count,help])el.hidden=all;
    mode.textContent=all?"Step by step":"Read all";
    contents.querySelectorAll("a").forEach((link,j)=>{
      if(j===i&&!all)link.setAttribute("aria-current","step");
      else link.removeAttribute("aria-current");
    });
    if(focus){
      contents.open=false;
      steps[i].querySelector("h2").focus({preventScroll:true});
      if(all)steps[i].scrollIntoView();
      else window.scrollTo(0,0);
    }
  }
  function go(i){
    if(i<0||i>=total)return;
    display(i,true);
    if(location.hash!=="#"+steps[i].id){
      try{history.replaceState(null,"","#"+steps[i].id)}
      catch{location.hash=steps[i].id}
    }
  }
  prev.addEventListener("click",()=>go(index-1));
  next.addEventListener("click",()=>go(index+1));
  mode.addEventListener("click",()=>{
    all=!all;
    display(index,true);
  });
  contents.querySelectorAll("a").forEach((link,i)=>link.addEventListener("click",event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();
    go(i);
  }));
  document.querySelectorAll('.follow a[href^="#step-"]').forEach(link=>link.addEventListener("click",event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();
    go(Number(link.hash.slice(6))-1);
  }));
  window.addEventListener("hashchange",()=>{
    const i=current();
    if(i>=0)display(i,true);
  });
  document.addEventListener("keydown",event=>{
    if(all||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.defaultPrevented||
       event.target.isContentEditable||event.target.closest("input,select,textarea"))return;
    const i={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:total-1}[event.key];
    if(Number.isInteger(i)){
      event.preventDefault();
      go(i);
    }
  });
  window.addEventListener("beforeprint",()=>{
    if(saved)return;
    saved=steps.map(el=>[el.hidden,el.querySelector("details").open]);
    for(const el of steps){el.hidden=false;el.querySelector("details").open=true}
  });
  window.addEventListener("afterprint",()=>{
    if(!saved)return;
    steps.forEach((el,i)=>{el.hidden=saved[i][0];el.querySelector("details").open=saved[i][1]});
    saved=null;
  });
  node("nav").hidden=false;
  const initial=current();
  display(Math.max(0,initial),initial>=0);
})();
