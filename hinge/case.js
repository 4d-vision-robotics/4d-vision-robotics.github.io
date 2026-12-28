/* Local retrospective viewer. All inputs stay in this document. */
(function(H) {
  "use strict";
  if (!H || !window.CaseView) return;
  const $=id=>document.getElementById(id);
  const put=(id,value)=>{$(id).textContent=value;};
  const f=(n,d=2)=>n==null?"—":(Math.abs(n)<.5*10**(-d)?0:n).toFixed(d);
  const mm=n=>n==null?"—":f(n)+" mm";
  const xyz=p=>"("+p.map(n=>f(n)).join(", ")+")";
  const two=k=>String(k).padStart(2,"0");
  const label={table:"Table",occluder:"Post",panel:"Lid",handle:"Handle",carrier:"Base"};
  const states={visible:"Visible",outside:"Outside the image",covered:"Covered by the case",
    external:"Behind the post",self:"Self-occluded","other link":"Hidden by another link"};
  const models={base:"Base motion",stationary:"Fixed world",fixed:"Fixed pixel",nearest:"Nearest pixel"};
  const preset=[...document.querySelectorAll(".jumps button")];
  const refs={stud:0,inner:17,rim:0,base:0,deck:10,post:0,anchor:0};
  let series,k=40,saved,point="stud";
  const view=new CaseView($("sensor"),{onPick:pick,onCursor:(u,v)=>{
    $("u").value=u;
    $("v").value=v;
    const r=H.frame(k).measure(u,v);
    put("cursor","Cursor ("+u+", "+v+") · "+label[r.name]+" at "+mm(r.depth)+". Press Enter to track this surface.");
  }});
  $("sensor").addEventListener("blur",()=>put("cursor",""));

  function pick(u,v) {
    const hit=H.frame(k).measure(u,v);
    saved=H.track(hit.material,k);
    $("custom").hidden=false;
    put("custom","Pixel "+u+", "+v);
    $("u").value=u;
    $("v").value=v;
    select("custom");
  }
  function select(id) {
    point=id;
    $("target").value=id;
    series=id==="custom"?saved:H.track(H.targets[id],refs[id]);
    buildHistory();
    buildScores();
    render();
  }
  function buildHistory() {
    const segments=$("segments"),intervals=$("intervals");
    segments.replaceChildren();
    intervals.replaceChildren();
    for (const span of series.spans) {
      const {start,end,state}=span;
      const kind=state==="visible"||state==="outside"?state:"hidden";
      const bar=document.createElement("i");
      bar.style.flex=String(end-start+1);
      bar.dataset.kind=kind;
      segments.append(bar);
      const jump=document.createElement("button");
      jump.dataset.kind=kind;
      jump.textContent=(end===start?two(start):two(start)+"–"+two(end))+" · "+states[state];
      jump.addEventListener("click",()=>seek(start));
      intervals.append(jump);
    }
    put("interval-text",Array.from(intervals.children,b=>b.textContent).join("   /   ")+".");
    const counts=["visible","hidden","outside"].map(mask=>H.summarize(series.rows,"base",mask).requested+" "+mask);
    put("count",counts.join("  ·  "));
  }
  function buildScores() {
    const body=$("scores");
    body.replaceChildren();
    for (const [model,name] of Object.entries(models)) {
      const score=H.summarize(series.rows,model);
      const tr=document.createElement("tr"),th=document.createElement("th");
      th.scope="row";
      th.textContent=name;
      tr.append(th);
      for(const value of [score.count+"/"+score.requested,f(score.mean),f(score.peak)]){
        const cell=document.createElement("td");
        cell.textContent=value;
        tr.append(cell);
      }
      body.append(tr);
    }
    const masked=["visible","hidden","outside"].map(mask=>{
      const stat=H.summarize(series.rows,"base",mask);
      return stat.count?mm(stat.mean)+" over "+stat.count+" "+mask+" frames":null;
    });
    put("mask","With base motion, the mean 3D error is "+masked.filter(Boolean).join(", ")+".");
  }
  function explain(row) {
    const {obs,nearest}=row;
    const first=label[obs.front];
    if(!obs.pixel.inside) return "The point still has a world position. Its projected ray falls beyond this sensor, so there is no depth reading.";
    if(obs.state==="visible") return nearest.same ?
      "The ray reaches the chosen point. The nearest pixel hits the same face, though its depth can differ." :
      "The exact ray reaches the point. Rounding to a pixel crosses onto a different face.";
    if(obs.state==="self") return "The ray hits a nearer surface on the same rigid link. Matching the link alone would give the wrong point.";
    if(obs.state==="external") return "The fixed post blocks the ray. The diamond shows where the point would project through it.";
    return "The ray meets the "+first.toLowerCase()+" first. The diamond marks the projection of the hidden point.";
  }
  function render() {
    const s=H.frame(k),row=series.rows[k],{obs,nearest}=row,p=obs.pixel;
    const mode=$("prediction").value,estimate=mode?row[mode]:null;
    const name=$("target").selectedOptions[0].textContent;
    const source=series.material.link+" · reference "+two(series.reference);
    $("frame").value=k;
    $("frame").setAttribute("aria-valuetext","Frame "+k+" of 80, "+f(s.time)+" seconds");
    $("back").disabled=k===0;
    $("forward").disabled=k===80;
    put("clock","Frame "+two(k)+" / 80 · "+f(s.time)+" s");
    put("angle","Lid "+f(s.angle/H.rad,1)+"°");
    put("source",name+" · "+source);
    put("status",states[obs.state]);
    $("sensor").setAttribute("aria-label","Choose a pixel. Frame "+k+", "+name+", "+states[obs.state]+".");
    put("caption",explain(row));
    const glyph=!p.inside?"The query is off screen.":obs.state==="visible"?"Circle = visible query.":"Diamond = hidden query.";
    const predictionKey=!estimate?"":mode==="base"?" Square = base motion.":" Cross = fixed world.";
    put("legend-print",glyph+predictionKey+($("trail").checked?" Line segments connect visible times.":""));
    if (document.activeElement!==$("sensor")) put("cursor","");
    put("pixel",p.u==null?"Behind camera":f(p.u,3)+", "+f(p.v,3));
    put("query",mm(p.depth));
    put("front",obs.hit?label[obs.front]+" · "+mm(obs.hit.depth):"None");
    put("gap",mm(obs.gap));
    put("nearest",nearest?label[nearest.sample.name]+" · "+nearest.u+", "+nearest.v:"Outside");
    put("shift",nearest?(nearest.shift>=.005?"+":"")+mm(nearest.shift):"—");
    $("error-row").hidden=!estimate;
    put("error",estimate?mm(estimate.error):"");
    const key=$("overlay-key");
    key.hidden=!estimate;
    if(estimate){
      const icon=document.createElement("i");
      icon.textContent=mode==="base"?"□":"×";
      key.replaceChildren(icon,models[mode]);
    }
    const explanation=nearest ?
      "Gap = query minus first surface. Sample shift uses the rounded pixel’s depth ("+mm(nearest.sample.depth)+") minus the query." :
      "Use the timeline to find an in-view frame.";
    put("diagnosis",explanation+(estimate&&!estimate.pixel.inside?" The prediction is off screen.":""));
    put("coordinates","World position "+xyz(obs.point)+" mm. In the "+series.material.link+
      " frame this point remains at "+xyz(series.material.xyz)+" mm. Camera center "+xyz(s.camera.center)+" mm.");
    put("comparison","At frame "+two(k)+", carrying the point with the base gives "+mm(row.base.error)+
      " error. Keeping it fixed in the world gives "+mm(row.stationary.error)+". "+
      (nearest?"The rounded sample lies "+mm(nearest.error)+" from the true point in 3D.":"There is no rounded sample."));
    $("needle").style.left=(100*(k+.5)/81)+"%";
    const buttons=$("intervals").children;
    series.spans.forEach(({start,end},i)=>buttons[i].setAttribute("aria-current",String(k>=start&&k<=end)));
    for (const b of preset) b.setAttribute("aria-pressed",String(point===b.dataset.point && k===Number(b.dataset.k)));
    const summary=name+", frame "+k+". "+states[obs.state]+". "+
      (obs.hit?"Front surface "+label[obs.front]+", gap "+mm(obs.gap)+". ":"")+
      (estimate?models[mode]+" error "+mm(estimate.error)+".":"");
    put("live",summary);
    view.render(series,k,{prediction:mode,showTrail:$("trail").checked}).then(ok=>{
      if(!ok && $("sensor").dataset.frame==="unavailable") put("live","Image unavailable. Use the numeric fields. "+summary);
    });
  }
  function seek(n) {
    k=Math.min(H.last,Math.max(0,n));
    render();
  }
  $("frame").addEventListener("input",e=>seek(e.target.valueAsNumber));
  $("back").addEventListener("click",()=>seek(k-1));
  $("forward").addEventListener("click",()=>seek(k+1));
  $("target").addEventListener("change",e=>select(e.target.value));
  $("prediction").addEventListener("change",render);
  $("trail").addEventListener("change",render);
  $("pick").addEventListener("submit",event=>{
    event.preventDefault();
    pick($("u").valueAsNumber,$("v").valueAsNumber);
  });
  for (const button of preset) button.addEventListener("click",()=>{
    k=Number(button.dataset.k);
    $("pick").reset();
    $("prediction").value="base";
    $("trail").checked=true;
    select(button.dataset.point);
  });
  // A decision in a companion lab can open a particular sensor observation.
  // Require both validated fields. Ignore unknown targets or invalid frames.
  const params=new URLSearchParams(location.search);
  const requested=params.get("point"),stamp=params.get("frame");
  if(Object.prototype.hasOwnProperty.call(refs,requested) && stamp!==null &&
     /^(0|[1-9][0-9]?)$/.test(stamp) && Number(stamp)<=H.last){
    k=Number(stamp);point=requested;
    $("prediction").value="";
  }
  select(point);
  $("lab").hidden=false;
  $("fallback").hidden=true;
})(window.Hinge);
