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
    if(project)project.hidden=all||typeof document.createElement("dialog").showModal!=="function";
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
  // A projection view of the student pages. No access to private teaching notes.
  const project=node("#project");
  if(project&&typeof document.createElement("dialog").showModal==="function"){
    const phases=["Predict","Explain","New case","Check"];
    project.hidden=false;
    project.addEventListener("click",()=>{
      const panel=document.createElement("dialog");
      panel.className="projection";
      panel.setAttribute("aria-labelledby","deck-title");
      panel.innerHTML=`
        <div class="deck-shell">
          <div class="deck-tools">
            <strong id="deck-counter"></strong>
            <button id="deck-jump" type="button" aria-controls="deck-reading">Text ↓</button>
            <button class="deck-close" type="button">Close</button>
          </div>
          <div class="deck-body" id="deck-reading" role="region" aria-label="Diagram and discussion" tabindex="0">
            <h2 id="deck-title"></h2>
            <div class="deck-layout">
              <div class="deck-figure"></div>
              <div class="deck-text">
                <p id="deck-prompt"></p>
                <div id="deck-copy"></div>
              </div>
            </div>
          </div>
          <div class="deck-bottom">
            <button id="deck-back" type="button">Back</button>
            <div class="deck-phases" role="group" aria-label="Choose a stage"></div>
            <button id="deck-forward" type="button" autofocus>Continue</button>
          </div>
          <p class="deck-help">← and → change stages · Home and End jump to the first and last question · Esc closes</p>
          <p class="deck-announce" role="status" aria-atomic="true"></p>
        </div>`;
      document.body.append(panel);
      const part=s=>panel.querySelector(s);
      const close=part(".deck-close"),forward=part("#deck-forward"),back=part("#deck-back");
      const title=part("#deck-title"),copy=part("#deck-copy"),plot=part(".deck-figure");
      const body=part(".deck-body"),jump=part("#deck-jump");
      const inText=()=>body.scrollTop>8;
      function hint(){
        const label=inText()?"Top ↑":"Text ↓";
        if(jump.textContent!==label)jump.textContent=label;
      }
      body.addEventListener("scroll",hint,{passive:true});
      jump.addEventListener("click",()=>{
        if(inText())body.scrollTop=0;
        else part(".deck-text").scrollIntoView({block:"start"});
        hint();
        body.focus({preventScroll:true});
      });
      let position=index*4;
      const stageButtons=phases.map((label,j)=>{
        const choice=document.createElement("button");
        choice.type="button";
        choice.textContent=label;
        choice.addEventListener("click",()=>show(position-position%4+j));
        part(".deck-phases").append(choice);
        return choice;
      });
      function show(pos){
        if(pos<0||pos>=total*4)return;
        position=pos;
        const i=Math.floor(pos/4),phase=pos%4;
        const page=steps[i],reason=page.querySelector(".reason");
        const from=s=>reason.querySelector(s);
        const figure=page.querySelector("figure").cloneNode(true);
        figure.querySelector("title").id="deck-description";
        figure.querySelector("svg").setAttribute("aria-labelledby","deck-description");
        plot.replaceChildren(figure);
        title.textContent=page.querySelector("h2").textContent;
        const counter="Lesson "+page.querySelector(".kicker").textContent.slice(0,2)+" · Step "+(i+1)+" of "+total;
        const prefix=document.createElement("span");
        prefix.textContent="Lesson ";
        part("#deck-counter").replaceChildren(prefix,counter.slice(prefix.textContent.length));
        if(phase>=2){
          const reminder=document.createElement("strong");
          reminder.className="deck-original";
          reminder.textContent="Original example · ";
          figure.querySelector("figcaption").prepend(reminder);
        }
        part("#deck-prompt").textContent=phases[phase]+" · "+(phase+1)+" / 4";
        const fragments=[
          [":scope > p:first-child",".math",".question"],
          [".question",":scope > details p"],
          [".variant > p"],
          [".variant > p",".variant details p"]
        ][phase];
        const leavingLink=copy.contains(document.activeElement);
        copy.replaceChildren(...fragments.map(s=>from(s).cloneNode(true)));
        if(phase===1||phase===3)copy.lastElementChild.classList.add("deck-result");
        if(phase===3){
          const resource=from("a.try").cloneNode(true);
          copy.append(resource);
        }
        stageButtons.forEach((button,j)=>{
          if(j===phase)button.setAttribute("aria-current","step");
          else button.removeAttribute("aria-current");
        });
        forward.textContent=pos===total*4-1?"Finish":phase===3?"Next step":phase===0?"Explain":phase===1?"New case":"Check";
        const restore=document.activeElement===back&&pos===0;
        back.disabled=pos===0;
        if(restore||leavingLink)forward.focus({preventScroll:true});
        part(".deck-announce").textContent=counter+". "+title.textContent+". "+phases[phase]+". "+copy.innerText;
        panel.scrollTop=0;
        body.scrollTop=0;
        hint();
      }
      panel.addEventListener("keydown",event=>{
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        const destination={ArrowLeft:position-1,ArrowRight:position+1,Home:0,End:4*(total-1)}[event.key];
        if(Number.isInteger(destination)){
          event.preventDefault();
          show(destination);
        }
      });
      close.addEventListener("click",()=>panel.close());
      forward.addEventListener("click",()=>{
        if(position===4*total-1)panel.close();
        else show(position+1);
      });
      back.addEventListener("click",()=>show(position-1));
      panel.addEventListener("close",()=>{
        panel.remove();
        document.body.classList.remove("projecting");
        go(Math.floor(position/4));
        project.focus({preventScroll:true});
      },{once:true});
      document.body.classList.add("projecting");
      show(position);
      panel.showModal();
      if(typeof ResizeObserver==="function"){
        const observer=new ResizeObserver(()=>{
          jump.hidden=body.scrollHeight<=body.clientHeight+8;
        });
        [body,title,part(".deck-layout")].forEach(el=>observer.observe(el));
        panel.addEventListener("close",()=>observer.disconnect(),{once:true});
      }
    });
  }
  node("nav").hidden=false;
  const initial=current();
  display(Math.max(0,initial),initial>=0);
})();
