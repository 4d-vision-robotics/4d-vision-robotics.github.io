/* Make the correction choice at issue. Reveal scores only after planning. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const text=(id,t)=>{$(id).textContent=t;};
  const modes=["burst","arrival"], labels=["Stamp","Arrival"];
  const program=LidPackets.map(r=>r.rail);
  const degrees=x=>(x/LidMeasure.rad).toFixed(3)+"°";
  const issue=() => Number($("issue").value);
  const plots=InspectionPlots;
  let frozen,rows,different=[];
  function line(id,cells){
    const row=$(id).insertRow();
    cells.forEach((value,i)=>{
      const node=document.createElement(i?"td":"th");
      if(!i)node.scope="row";
      node.textContent=value;
      row.append(node);
    });
  }
  function bounds(row){
    const f=row.forecast;
    const estimate=row.plans.burst.proposal;
    const recent=f.history.at(-1);
    const source=f.status==="lost"?"Packet lost":f.status==="accepted"?"New measurement":"No unique match";
    const method=$("method").selectedOptions[0].textContent;
    text("setup","Issue "+f.k+" → target "+f.n+" · "+(50*f.h)+" ms lead");
    text("configuration","Practice · "+method+" · "+$("precision").selectedOptions[0].textContent+
        " depth · "+($("loss").checked?"with":"without")+" outages · panel matching");
    text("opening",source+". "+(estimate?method+" predicts "+degrees(estimate.angle)+
        " from data through tick "+recent.k+" ("+50*f.exposure+" ms before target).":"No estimate.")+
        " Both policies use the same opening.");
    plots.route(row.plans.burst);
    $("policies").replaceChildren();
    const messages=[];
    modes.forEach((m,i)=>{
      const p=row.plans[m],a=p.own;
      line("policies",[labels[i],p.map.stamp??"—",p.map.age,p.admitted?"Admit":"Withhold"]);
      const failed=Object.keys(LidPlacement.limits).filter(t=>!a||a[t]===null||a[t]>LidPlacement.limits[t]);
      messages.push(labels[i]+(!a?" lacks a bound.":!failed.length?" fits all limits.":
        " cannot guarantee "+failed.join(", ")+"."));
    });
    text("guarantee",messages.join(" "));
    $("estimateBounds").replaceChildren();
    const bound=(key,v)=>v===null||v===undefined?"—":key==="tilt"?degrees(v):v.toFixed(3);
    for(const [key,display] of [["spot","Spot ≤ 4 mm"],["range","Range ≤ 5 mm"],["tilt","Tilt ≤ 6°"]]){
      line("estimateBounds",[display,...modes.map(m=>bound(key,row.plans[m].own?.[key]))]);
    }
  }
  const verdict=r=>r.pass?"Pass":r.failures.map(f=>f.replace("-"," ")).join(", ");
  function reveal(row) {
    const pair=modes.map(m=>row.results[m]);
    const state={visible:"mark visible",self:"mark hidden by case",external:"mark behind occluder"};
    text("truth","Target "+row.forecast.n+" · "+degrees(row.actual)+" · camera view, "+state[row.state]);
    plots.travel(row);
    $("outcomes").replaceChildren();
    for(const [key,title] of [["spot","Spot (mm)"],["range","|t − 45| (mm)"],["tilt","Tilt"]]){
      line("outcomes",[title,...pair.map(({hit})=>!hit?"—":key==="tilt"?degrees(hit.tilt):hit[key].toFixed(5))]);
    }
    line("outcomes",["Result",...pair.map(verdict)]);
    const [a,b]=pair;
    let message;
    if(a.pass!==b.pass)message=(a.pass?"Only Stamp":"Only Arrival")+" passes. Compare the violated limit with its threshold.";
    else if(!a.hit||!b.hit)message="No qualifying forward crossing for at least one proposal. A dash is a missing measurement.";
    else if(row.plans.burst.map.stamp===row.plans.arrival.map.stamp)message="Same correction and same opening give identical rays.";
    else message="The corrections change the rays, but both "+(a.pass?"pass.":"miss.");
    if(pair.some((r,i)=>r.pass&&!row.plans[modes[i]].admitted))message+=" A withheld proposal would have passed.";
    text("meaning",message);
    plots.strip(rows,issue());
    for(const b of $("different").querySelectorAll("button"))b.setAttribute("aria-pressed",String(Number(b.dataset.tick)===issue()));
    $("listing").querySelector("[aria-current]")?.removeAttribute("aria-current");
    $("listing").rows[issue()].setAttribute("aria-current","true");
    return labels.map((l,i)=>l+" "+verdict(pair[i])).join(". ");
  }
  function select(k){
    $("issue").value=k;
    render();
  }
  function render(){
    const k=issue(),f=frozen[k].forecast;
    text("issueValue",k+" / "+$("issue").max);
    text("leadValue",f.h+" · "+50*f.h+" ms");
    $("issue").setAttribute("aria-valuetext","Issue "+k+", target "+f.n);
    $("lead").setAttribute("aria-valuetext",f.h+" ticks, "+50*f.h+" milliseconds");
    bounds(frozen[k]);
    const result=rows?reveal(rows[k]):"Scores hidden.";
    text("announcement",$("setup").textContent+". "+$("guarantee").textContent+" "+result);
  }
  function score(){
    $("review").hidden=!$("show").checked;
    rows=null;
    different=[];
    for(const id of ["truth","meters","margin","outcomes","meaning","g-desc","totals","strip","listing","different","both","left","right","neither"])$(id).replaceChildren();
    if($("show").checked){
      rows=LidScore.score(frozen,LidLabels);
      const match=LidScore.matched(rows,...modes);
      for(const [name,ticks] of Object.entries(match))text(name,ticks.length);
      const totals=modes.map((m,i)=>{
        const a=LidScore.summarize(rows,m);
        return labels[i]+" passes "+a.passes+" of "+rows.length+" and admits "+a.admitted+" in advance.";
      });
      text("totals",totals.join(" ")+" Each denominator includes the full issue grid, even withheld commands.");
      different=[...match.left,...match.right].sort((a,b)=>a-b);
      $("pick").setAttribute("aria-label","Select an issue on the comparison strip. Press Enter to move to the next "+(different.length?"disagreement.":"issue."));
      for(const k of different){
        const b=document.createElement("button");
        b.type="button";
        b.textContent="Issue "+k+" · "+(rows[k].results.burst.pass?"Stamp":"Arrival")+" only";
        b.dataset.tick=k;
        b.addEventListener("click",()=>select(k));
        $("different").append(b);
      }
      if(!different.length)text("different","The pass decisions agree on every issue in this run.");
      for(const row of rows)line("listing",[row.forecast.k,row.forecast.n,...modes.map(m=>verdict(row.results[m]))]);
    }
    render();
  }
  function run(){
    const horizon=Number($("lead").value);
    $("issue").max=80-horizon;
    frozen=Array.from(LidPlacement.schedule(LidPackets,program,{
      horizon,gaps:$("loss").checked,mode:$("precision").value,method:$("method").value,
      rule:"panel",maps:modes
    }));
    score();
  }
  function resize(){if(rows)plots.strip(rows,issue());}
  $("issue").addEventListener("input",render);
  $("show").addEventListener("input",score);
  for(const id of ["method","precision","lead","loss"])$(id).addEventListener("input",run);
  $("pick").addEventListener("click",event=>{
    if(!rows)return;
    const next=different.find(k=>k>issue())??different[0]??(issue()+1)%rows.length;
    select(event.detail===0?next:plots.index(event,rows.length));
  });
  for(const b of document.querySelectorAll("[data-example]")){
    b.addEventListener("click",()=>{
      const i=Number(b.dataset.example);
      $("method").value="slope";
      $("precision").value=i===3?"fine":"coarse";
      $("lead").value=i===3?0:1;
      $("loss").checked=i!==3;
      $("issue").value=[52,56,64,52][i];
      run();
    });
  }
  $("replay").hidden=false;
  run();
  $("fallback").hidden=true;
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(resize).observe($("pick"));
  else window.addEventListener("resize",resize);
})();
