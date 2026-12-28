// Shared controls for the optional quantitative studies embedded in core lessons.
function studyPanel(config){
  const root=document.querySelector("figure.study-plot");
  if(!root)return;
  const {title,variables,presets,calculate,caption,chartName,tableTitle}=config;
  const settings=variables.map(([key,name,min,max,step,value])=>
      `<label for="study-${key}">${name} <span class="reading" aria-hidden="true"></span><input id="study-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`).join("");
  const buttons=presets.map(([name],j)=>`<button type="button" data-example="${j}">${name}</button>`).join("");
  const block=document.createElement("div");
  block.innerHTML=`<div class="bench-head"><strong>${title}</strong><button type="button" data-reset>Reset</button></div>
    <div class="presets">${buttons}</div>
    <svg role="img" aria-label="${chartName}" viewBox="${config.viewBox||'0 0 480 292'}"></svg>
    <div class="params">${settings}</div>
    <div class="study-out" aria-live="polite" aria-atomic="true"></div>
    <div class="study-grid"></div>
    <details><summary>${tableTitle}</summary><div class="more"></div><p>Reproduce these settings with the lesson script.</p><pre></pre></details>`;
  const cap=document.createElement("figcaption");
  cap.textContent=caption;
  const fields=Array.from(block.querySelectorAll("input"));
  const bind=selector=>block.querySelector(selector);
  function paint(){
    const state=fields.map(el=>Number(el.value));
    fields.forEach((el,i)=>{
      const formatter=variables[i][6];
      const text=formatter?formatter(state[i]):String(state[i]);
      el.setAttribute("aria-valuetext",text);
      el.parentNode.querySelector(".reading").textContent=text;
    });
    const result=calculate(...state);
    bind("svg").innerHTML=result.svg;
    bind(".study-out").textContent=result.report;
    bind(".study-grid").innerHTML=result.grid;
    bind(".more").innerHTML=result.more;
    bind("pre").textContent=result.command;
  }
  function choose(values){
    fields.forEach((el,i)=>el.value=values[i]);
    paint();
  }
  block.addEventListener("input",paint);
  bind("[data-reset]").addEventListener("click",()=>choose(variables.map(v=>v[5])));
  block.querySelectorAll("[data-example]").forEach((el,i)=>el.addEventListener("click",()=>choose(presets[i][1])));
  paint();
  root.replaceChildren(block,cap);
}
