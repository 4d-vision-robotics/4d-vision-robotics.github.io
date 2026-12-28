// Formative practice only. Rebuild the study plan from current choices in memory.
(() => {
  "use strict";
  const find=id=>document.getElementById(id);
  const node=(tag,text="",cls="")=>{
    const el=document.createElement(tag);
    el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  const link=(target,text)=>{
    const a=node("a",text);
    a.href=target;
    return a;
  };
  const questions=Array.from(document.querySelectorAll(".item"));
  const states=new Map();
  const labels=["Revisit the assumption","Work through the figure","Explain the prediction","Try a variation"];
  const attr=(a)=>a.getAttribute("href");
  const entries=()=>questions.filter(q=>states.has(q)).map(q=>{
    const {answer,sure}=states.get(q);
    const right=answer===q.dataset.key;
    const priority=right?(sure?3:2):(answer==="?"||!sure?1:0);
    return {q,answer,sure,right,priority};
  }).sort((a,b)=>a.priority-b.priority);
  const title=q=>q.querySelector("h3").textContent.trim();
  const reason=(q,answer)=>q.querySelectorAll(".analysis li")["ABC".indexOf(answer)].textContent.slice(4).trim();
  const report=()=>{
    const selected=entries();
    const remaining=questions.filter(q=>!states.has(q));
    const queue=find("queue");
    queue.replaceChildren();
    find("progress").textContent=selected.length+" of "+questions.length+" reviewed";
    const correct=selected.filter(e=>e.right).length;
    const uncertain=selected.filter(e=>e.answer==="?").length;
    find("stats").textContent=correct+" matched the key · "+(selected.length-uncertain-correct)+" differed · "+uncertain+" unsure · "+remaining.length+" untried";
    find("save").disabled=find("reset").disabled=!selected.length;
    if(remaining.length)queue.append(link("#"+remaining[0].id,"Next untried question · "+title(remaining[0])));
    for(const {q,priority} of selected){
      const row=node("div");
      row.append(link("#"+q.id,title(q)));
      row.append(node("p",labels[priority]+" · "+q.querySelector(".probe").textContent));
      for(const a of q.querySelectorAll(".jump a")){
        if(!attr(a).startsWith("labs/"))row.append(a.cloneNode(true));
      }
      queue.append(row);
    }
    find("message").textContent="";
    find("confirm").hidden=true;
  };
  for(const q of questions){
    const opts=q.querySelector(".options");
    const result=node("p","","response");
    result.setAttribute("role","status");
    result.setAttribute("aria-atomic","true");
    const confidence=node("label","","sure");
    const box=node("input");
    box.type="checkbox";
    box.autocomplete="off";
    confidence.append(box,"I can explain my prediction");
    opts.before(confidence);
    opts.after(result);
    const details=q.querySelector(".analysis");
    const uncertain=node("li","I’m unsure. Show the reasoning.");
    opts.append(uncertain);
    const respond=answer=>{
      const key=q.dataset.key;
      for(const b of opts.querySelectorAll("button"))b.setAttribute("aria-pressed",b.dataset.choice===answer);
      // Keep the selected explanation only once, in the live region.
      const described=answer==="?"?key:answer;
      q.querySelectorAll(".analysis li").forEach((li,i)=>li.hidden="ABC"[i]===described);
      if(!answer){
        details.open=false;
        box.checked=false;
        result.textContent="";
        return;
      }
      if(answer==="?")box.checked=false;
      const right=key===answer;
      states.set(q,{answer,sure:box.checked});
      const lead=answer==="?"?"Start with "+key+".":right?key+" is correct.":"Reconsider "+answer+".";
      result.textContent=lead+" "+reason(q,answer==="?"?key:answer);
      details.open=true;
      report();
    };
    Array.from(opts.children).forEach((li,i)=>{
      const letter="ABC?"[i];
      const b=node("button","","ABC".includes(letter)?"":"unsure");
      b.type="button";
      b.dataset.choice=letter;
      b.append(node("b",letter),node("span",li.textContent));
      b.setAttribute("aria-pressed","false");
      b.addEventListener("click",()=>respond(letter));
      li.replaceChildren(b);
    });
    box.addEventListener("change",()=>{
      const s=states.get(q);
      if(!s)return;
      if(s.answer==="?"){
        states.delete(q);
        respond(null);
        box.checked=true;
      }else s.sure=box.checked;
      report();
    });
    q.addEventListener("resetcheck",()=>respond(null));
  }
  find("save").addEventListener("click",()=>{
    const lines=["# 4D Vision for Robotics · My study plan","",find("stats").textContent,"",
        "Start with confident mismatches, then other uncertainties. Paths are relative to the course home page. Keep this file beside index.html for local links.",""];
    for(const {q,priority,answer,sure} of entries()){
      const key=q.dataset.key;
      const [figure,model,script]=Array.from(q.querySelectorAll(".jump a"));
      lines.push("## "+title(q),"",labels[priority]+". "+q.querySelector(".question").textContent,"",
        "Choice "+answer+(sure?" (confident)":"")+". "+(answer==="?"||key===answer?"":reason(q,answer)+" "),
        "Key "+key+". "+reason(q,key),"",
        "["+figure.textContent+"]("+attr(figure)+") · [Model]("+attr(model)+") · [Python]("+attr(script)+")","",
        q.querySelector(".probe").textContent,"","    "+q.querySelector("code").textContent,"",
        "Check — "+q.querySelector(".finding").textContent,"",
        "My counterexample or prediction change: ____________________","");
    }
    const remaining=questions.filter(q=>!states.has(q));
    if(remaining.length)lines.push("## Still to try","",...remaining.map(q=>"- ["+title(q)+"](checkin.html#"+q.id+")"));
    const url=URL.createObjectURL(new Blob([lines.join("\n")+"\n"],{type:"text/markdown;charset=utf-8"}));
    const a=link(url,"Save plan");
    a.download="vision-study-plan.md";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    find("message").textContent="Download requested. If your browser blocks it, allow this file or copy the list.";
  });
  find("reset").addEventListener("click",()=>{
    find("confirm").hidden=false;
    find("cancel").focus();
  });
  find("cancel").addEventListener("click",()=>{
    find("confirm").hidden=true;
    find("reset").focus();
  });
  find("clear").addEventListener("click",()=>{
    states.clear();
    for(const q of questions)q.dispatchEvent(new Event("resetcheck"));
    report();
    questions[0].querySelector("h3").focus();
  });
  // A file URL can display a script inline despite its download attribute.
  // Keep the in-memory answers alive while reading the linked experiment.
  for(const a of document.querySelectorAll("main a[href]")){
    if(attr(a).startsWith("#")||(a.hasAttribute("download")&&location.protocol!=="file:"))continue;
    if(a.hasAttribute("download")){
      a.removeAttribute("download");
      a.textContent="Open "+attr(a).split("/").pop();
      a.classList.add("offline-source");
    }
    a.target="_blank";
    a.rel="noopener";
    a.setAttribute("aria-label",a.textContent+" (opens in a new tab)");
    a.append(" ↗");
  }
  find("privacy").hidden=find("progress").hidden=find("results").hidden=false;
  find("method").textContent="Start with confident mismatches. Next, work through uncertain answers. The list uses your latest selection for each check, in topic order within each group. Before trying a variation, state one result that would disprove your explanation.";
  document.body.classList.add("live");
  report();
})();