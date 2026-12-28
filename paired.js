// Local worksheet only. No form submission, network, clipboard or persistent storage.
"use strict";
function numberFrom(text) {
  const s=text.trim().replace(/^−/,"-");
  if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return NaN;
  return Number(s);
}
function collect(part){
  const lines=["4D Vision for Robotics",part.querySelector("h2").textContent];
  const read=input=>input.value.trim()||"[blank]";
  for (const item of part.querySelectorAll(".task,.check")){
    lines.push("",item.querySelector("h3").textContent);
    for (const row of item.querySelectorAll("tr")){
      const cells=[...row.cells].map(cell=>{
        const input=cell.querySelector("input");
        if(input)return read(input);
        return [...cell.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent).join("").trim();
      });
      lines.push(cells.join(" | "));
    }
    const reasons=item.querySelector("textarea");
    if(reasons)lines.push(read(reasons));
    for (const input of item.querySelectorAll(".answer")){
      lines.push(input.labels[0].firstChild.textContent.trim()+" = "+read(input));
    }
  }
  return lines.join("\n");
}
for(const part of document.querySelectorAll("article section")){
  const button=part.querySelector(".verify"),report=part.querySelector(".report");
  const answers=[...part.querySelectorAll(".answer")];
  const make=part.querySelector(".make"),draft=part.querySelector(".draft");
  function clearCheck(){
    report.textContent="";
    for(const field of answers){
      field.removeAttribute("aria-invalid");
      field.nextElementSibling.textContent="";
    }
  }
  function verify(){
    const result=[];
    let count=0;
    for (const field of answers){
      const n=numberFrom(field.value);
      const valid=Number.isFinite(n);
      const match=valid && Math.abs(n-Number(field.dataset.target))<=.005000001;
      const message=!valid?"Enter a finite number, for example −1.25.":match?"Matched.":"Revisit. "+field.dataset.hint;
      field.setAttribute("aria-invalid",String(!match));
      field.nextElementSibling.textContent=message;
      if(match)count++;
      result.push(field.labels[0].firstChild.textContent.trim()+". "+message);
    }
    report.textContent=count===2?"Both values match. Now test the changed assumption.":result.join(" ");
  }
  for(const field of answers){
    field.addEventListener("input",clearCheck);
    field.addEventListener("keydown",e=>{if(e.key==="Enter" && !e.isComposing)verify();});
  }
  button.addEventListener("click",verify);
  part.addEventListener("input",()=>{
    draft.hidden=true;
    draft.querySelector("textarea").value="";
  });
  make.addEventListener("click",()=>{
    const text=draft.querySelector("textarea");
    text.value=collect(part);
    draft.hidden=false;
    text.focus();
    text.select();
  });
  button.hidden=make.hidden=false;
}
