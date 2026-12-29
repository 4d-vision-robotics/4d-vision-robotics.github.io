/* Changing the reserve or inspected issue never runs another forecast. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const text=(id,s)=>{$(id).textContent=s;};
  const val=id=>Number($(id).value);
  const select=id=>$(id).selectedOptions[0].textContent;
  const degrees=(a,n=3)=>(a/LidMeasure.rad).toFixed(n)+"°";
  const fixed=(a,n=3)=>a===null?"—":a.toFixed(n);
  const percent=v=>v===null?"undefined":(v*100).toFixed(2)+"%";
  const program=LidPackets.map(row=>row.rail);
  const names={basic:"Speed",joint:"Pairs"};
  const colors={basic:"#90401a",joint:"#056866"};
  let run,d;
  function add(id,cells){
    const row=$(id).insertRow();
    for(const [i,s] of cells.entries()){
      const cell=document.createElement(i?"td":"th");
      if(!i)cell.scope="row";
      cell.textContent=s;
      row.append(cell);
    }
  }
  function svg(parent,tag,props,value){
    const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(props))el.setAttribute(k,v);
    if(value!==undefined)el.textContent=value;
    parent.append(el);
    return el;
  }
  const label=(g,x,y,s,anchor="middle")=>svg(g,"text",{x,y,"text-anchor":anchor},s);
  const line=(g,x1,y1,x2,y2,stroke="#bcb9ad",width=1)=>svg(g,"line",{x1,y1,x2,y2,stroke,"stroke-width":width});
  function intervals(c){
    const g=$("bars"),aim=c.plan.proposal.angle;
    g.replaceChildren();
    const [a,b]=c.limits.basic.band;
    const x=t=>68+285*(t-a)/Math.max(1e-13,b-a);
    label(g,4,15,"Aim "+degrees(aim,5),"start");
    label(g,360,15,"Issue "+c.k,"end");
    for(const [m,y] of [["basic",50],["joint",91]]){
      const [l,u]=c.limits[m].band.map(x);
      line(g,68,y,353,y);
      label(g,4,y+4,names[m],"start");
      line(g,l,y,u,y,colors[m],9);
      for(const end of [l,u])line(g,end,y-9,end,y+9,colors[m],2);
    }
    line(g,x(aim),26,x(aim),112,"#142b3e",1.8);
    for(const y of [50,91])svg(g,"circle",{cx:x(aim),cy:y,r:4,fill:"#fff",stroke:"#142b3e","stroke-width":1.8});
    line(g,68,122,353,122);
    for(const f of [0,.5,1]){
      const pos=68+285*f;
      line(g,pos,122,pos,127,"#142b3e");
      label(g,pos,143,degrees(a+(b-a)*f,2),f===0?"start":f===1?"end":"middle");
    }
    const descriptions=[];
    for(const m of ["basic","joint"]){
      const [u,v]=c.limits[m].band;
      const box=c[m];
      const desc=names[m]+" allows "+degrees(u,5)+" through "+degrees(v,5)+".";
      const pressure=Number.isFinite(box.cost.peak)?
        " The largest fraction of a tolerance used is "+percent(box.cost.peak)+" ("+box.cost.limiting.join(" and ")+").":
        " The tilt bound reaches grazing incidence. No finite optical error is guaranteed.";
      text(m,desc+pressure);
      descriptions.push(desc);
    }
    text("angleDesc","Fixed aim "+degrees(aim,5)+". "+descriptions.join(" "));
    text("distance","The vertical line fixes the aim at "+degrees(aim,5)+". The farthest allowed opening lies "+
      degrees(c.basic.bound.angle,5)+" away with Speed and "+degrees(c.joint.bound.angle,5)+" away with Pairs.");
  }
  function curves(){
    const g=$("paths");
    g.replaceChildren();
    const max=Math.max(4,Math.ceil(run.coverage[0].joint/4)*4);
    const x=r=>37+3.18*r,y=n=>143-125*n/max;
    for(const n of [0,max/4,max/2,max*.75,max]){
      label(g,27,y(n)+4,n,"end");
      line(g,x(0),y(n),x(100),y(n));
    }
    for(const r of [0,25,50,75,100]){
      line(g,x(r),143,x(r),148);
      label(g,x(r),165,r+"%",r===100?"end":"middle");
    }
    line(g,x(d.percent),7,x(d.percent),149,"#142b3e",1.8);
    for(const m of ["joint","basic"]){
      let path="M"+x(0)+" "+y(run.coverage[0][m]);
      for(const p of run.coverage.slice(1)){
        path+="H"+x(p.r)+"V"+y(p[m]);
      }
      svg(g,"path",{d:path,fill:"none",stroke:colors[m],"stroke-width":m==="basic"?2.8:3.8,
                    "stroke-dasharray":m==="basic"?"6 4":"none"});
      svg(g,"circle",{cx:x(d.percent),cy:y(d[m]),r:m==="basic"?3.5:6,fill:colors[m],stroke:"#fff","stroke-width":1.1});
    }
    const start=run.coverage[0];
    text("curveDesc","At 0% reserve, Speed admits "+start.basic+" and Pairs admits "+start.joint+
       ". At "+d.percent+"%, they admit "+d.basic+" and "+d.joint+". Both counts can only stay level or fall.");
    text("trend","The horizontal axis is reserve. The vertical axis counts admitted commands out of "+d.n+
      ". The dashed line sits on the solid line wherever the two counts agree.");
    $("curveData").querySelector("[aria-current]")?.removeAttribute("aria-current");
    $("curveData").rows[d.percent].setAttribute("aria-current","true");
  }
  function showIssue(){
    const k=val("k"),c=run.commands[k],result=run.results[k];
    text("kNow",k+" / "+(d.n-1));
    $("k").setAttribute("aria-valuetext","Issue "+k+", target "+c.n);
    text("clock","Issue "+k+" → target "+c.n+" · "+d.percent+"% reserve");
    intervals(c);
    text("mapInfo",select("map")+" gives a map age of "+c.plan.map.age+" ticks. The displacement allowance E is "+
        fixed(c.plan.joint.marker,5)+" mm for each bound. The yaw allowance is "+degrees(c.plan.joint.beta,5)+".");
    const scale=1-d.percent/100;
    const limits=LidPlacement.limits;
    const vote=d.decisions[k];
    $("errorTable").replaceChildren();
    for(const [key,unit] of [["spot","Spot (mm)"],["range","Range (mm)"],["tilt","Tilt"]]){
      const fmt=key==="tilt"?v=>degrees(v):v=>fixed(v);
      const limit=limits[key]*scale;
      add("errorTable",[unit,fmt(c.basic.bound[key]),fmt(c.joint.bound[key]),fmt(limit)]);
      const row=$("errorTable").rows[$("errorTable").rows.length-1];
      for(const [i,m] of ["basic","joint"].entries()){
        const v=c[m].bound[key];
        if(v===null||v>limit){
          const node=row.cells[i+1];
          node.className="over";
          const warning=document.createElement("span");
          warning.className="sr";
          warning.textContent=v===null?" No finite bound.":" Over the allowed limit.";
          node.append(warning);
        }
      }
    }
    add("errorTable",["Decision",vote.a?"Admit":"Withhold",vote.b?"Admit":"Withhold",""]);
    const span=(name,v)=>name+(v<0?" withholds even at zero reserve.":" admits through "+v+"% reserve.");
    const limited=c.joint.cost.limiting.join(" and ");
    text("cap",span("Speed",c.basic.last)+" "+span("Pairs",c.joint.last)+
      (Number.isFinite(c.joint.cost.peak)?" The tightest test for Pairs is "+limited+".":" Pairs cannot rule out grazing incidence."));
    text("real","After scoring · "+(result.pass?"Pass":"Miss"));
    const hit=result.hit;
    text("measured",hit?"Spot "+fixed(hit.spot,5)+" mm, range error "+fixed(hit.range,5)+" mm and tilt "+degrees(hit.tilt,5)+
      ". Compare with the original 4 mm, 5 mm and 6° limits.":"No forward crossing from the front side. This proposal counts as a miss.");
    text("announce",$("clock").textContent+". Speed "+(vote.a?"admits":"withholds")+". Pairs "+(vote.b?"admits":"withholds")+
      ". "+$("real").textContent+". "+$("gain").textContent);
  }
  function refresh(){
    d=LidDecision.decide(run,val("r"));
    text("rNow",d.percent+"%");
    $("r").setAttribute("aria-valuetext",d.percent+" percent held in reserve");
    text("shared",d.pass+" of "+d.n+" pass at every reserve");
    text("selected","With "+d.percent+"% set aside");
    $("scores").replaceChildren();
    for(const m of ["basic","joint"])add("scores",[names[m],d[m],d.pass-d[m]]);
    text("gain",d.gain+" extra "+(d.gain===1?"admission":"admissions")+" out of "+d.n+" opportunities. Coverage increases by "+
      (d.change*100).toFixed(2)+" percentage points.");
    text("ratios","Fraction of all passes newly admitted is "+percent(d.recognized)+
      ". Relative increase over Speed is "+percent(d.relative)+(d.basic?".":" because Speed admits zero."));
    $("next").disabled=!d.groups.extra.length;
    $("held").disabled=!d.groups.withheld.length;
    curves();
    showIssue();
  }
  function setup(){
    const horizon=val("h");
    $("k").max=80-horizon;
    text("hNow",horizon*50+" ms");
    $("h").setAttribute("aria-valuetext",horizon+" ticks, "+horizon*50+" milliseconds");
    const options={horizon,mode:$("depth").value,gaps:$("loss").checked,map:$("map").value};
    const frozen=LidDecision.freeze(LidPackets,program,options);
    run=LidDecision.assess(frozen,LidLabels);
    text("settings","Practice · "+select("map")+" · "+select("depth")+" depth · "+
      (options.gaps?"with":"without")+" outages · "+horizon*50+" ms lead");
    $("curveData").replaceChildren();
    for(const p of run.coverage)add("curveData",[p.r+"%",p.basic,p.joint,p.joint-p.basic]);
    refresh();
  }
  for(const id of ["depth","map","h","loss"])$(id).addEventListener("input",setup);
  $("k").addEventListener("input",showIssue);
  $("r").addEventListener("input",refresh);
  for(const [id,group] of [["next","extra"],["held","withheld"]]){
    $(id).addEventListener("click",()=>{
      const choices=d.groups[group];
      $("k").value=choices.find(k=>k>val("k"))??choices[0];
      showIssue();
      $("k").focus({preventScroll:true});
      $("k").scrollIntoView({block:"center"});
    });
  }
  for(const b of document.querySelectorAll("[data-case]")){
    b.addEventListener("click",()=>{
      const i=Number(b.dataset.case);
      $("k").value=52;
      $("h").value=[1,1,2,0][i];
      $("r").value=i===1?2:0;
      $("map").value="burst";
      $("depth").value="fine";
      $("loss").checked=true;
      setup();
    });
  }
  setup();
  $("proof").hidden=false;
  $("fallback").hidden=true;
})();
