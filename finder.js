// Preserve a readable list and working disclosures when scripts are disabled.
(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const kind=get("kind"),lesson=get("related"),query=get("match"),level=get("level");
  const clean = s => s.toLowerCase().replace(/[.](py|ipynb|pdf)\b/g, "").replace(/[^a-z0-9]+/g," ").trim();
  const rows = [...document.querySelectorAll(".extension-list li")].map(row => {
    const files=[...row.querySelectorAll(".files a")].map(a=>a.getAttribute("href").split("/").pop());
    const text=clean([row.dataset.terms,row.querySelector("h3").textContent,
      row.querySelector("p").textContent,row.querySelector(".task-link code").textContent,
      row.querySelector("h3 a").getAttribute("href").split(".")[0]].join(" "));
    const extras=[...row.querySelectorAll(".follow-task")].map(node=>{
      const sheet=node.querySelector(".follow-paper")?.getAttribute("href");
      return {node,sheet,text:clean([node.dataset.function,node.dataset.terms,
        node.querySelector("summary").textContent,node.querySelector("p").textContent,
        ...[...node.querySelectorAll("pre")].map(el=>el.textContent),sheet||""].join(" "))};
    });
    return {row,lessons:row.dataset.lessons.split(" "),text,files,extras};
  });

  function show() {
    const raw=query.value.toLowerCase().trim();
    const names=raw.split(/\s+/).filter(k=>/[.](py|ipynb|pdf)$/.test(k));
    const keys=clean(raw).split(" ").filter(Boolean);
    const exact=rows.flatMap(row=>row.extras).find(item=>keys.join(" ")===clean(item.node.dataset.function));
    const primaryFunctions=rows.filter(({row})=>row.querySelector(".task-link").dataset.function+"()"===raw);
    const secondary=level.value!=="";
    let labs=0,total=0;
    for(const {row,lessons,text,files,extras} of rows){
      const allowed=(!primaryFunctions.length||primaryFunctions.some(i=>i.row===row))&&(!kind.value||kind.value===row.dataset.kind)&&
        (!lesson.value||lessons.includes(lesson.value))&&(!raw||keys.length);
      const primary=allowed&&!secondary&&!exact&&names.every(name=>files.includes(name))&&keys.every(k=>text.includes(k));
      let active=0;
      for(const {node,sheet,text:more} of extras){
        const match=allowed&&!primaryFunctions.length&&(!exact||exact.node===node)&&(level.value!=="paper"||sheet)&&names.every(k=>files.includes(k)||sheet===k)&&
          keys.every(k=>text.includes(k)||more.includes(k));
        const direct=names.includes(sheet)||(keys.length&&keys.every(k=>more.includes(k)))||keys.some(k=>more.includes(k)&&!text.includes(k))||
          raw.includes(node.dataset.function);
        node.hidden=!match;
        node.open=Boolean(match&&(secondary||direct));
        if(!node.open)node.querySelector(".follow-answer").open=false;
        if(match)active++;
      }
      row.querySelector(".task-link").hidden=Boolean(active&&!primary);
      row.hidden=!(primary||active);
      if(!row.hidden)labs++;
      total+=active;
    }
    const noun=(n,word)=>n+" "+word+(n===1?"":"s");
    get("match-count").textContent=labs ? secondary ?
      noun(total,"follow-up")+" in "+noun(labs,"lab") : labs+" of "+rows.length+" labs" :
      "No matching labs. Try a shorter term or reset the filters.";
  }
  query.addEventListener("input",show);
  for(const select of [kind,lesson,level])select.addEventListener("change",show);
  get("clear-finder").addEventListener("click",()=>{
    kind.value=lesson.value=level.value=query.value="";
    show();
    query.focus();
  });
  window.addEventListener("pageshow",show);
  if(location.protocol==="file:"){
    // Browser handling of file URLs can override download. Preserve the current filter state.
    for(const a of document.querySelectorAll('main a[download][href$=".py"]')){
      const name=a.getAttribute("href").split("/").pop();
      a.removeAttribute("download");
      a.target="_blank";
      a.rel="noopener";
      a.setAttribute("aria-label","Open "+name+" in a new tab");
      a.textContent=(a.closest(".field-link")?"Open "+name:".py")+" ↗";
    }
    get("finder-help").append(" Offline scripts open separately. Editable copies are in the labs folder.");
  }
  get("finder").hidden=false;
  show();
})();
