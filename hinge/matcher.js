(function(A,View){
  "use strict";
  if(!A||!View)return;
  const $=id=>document.getElementById(id);
  const put=(id,s)=>$(id).textContent=s;
  const n=(x,places=3)=>x===null?"NA":(Math.abs(x)<.5*10**(-places)?0:x).toFixed(places).replace("-","−");
  const xyz=p=>"("+p.map(q=>n(q)).join(", ")+")";
  const two=k=>String(k).padStart(2,"0");
  const codes={correct:"✓",wrong:"×",miss:"–",false:"!",quiet:"·"};
  const palette={correct:"#96e3d0",wrong:"#ffaf88",miss:"#e3edfa",false:"#ef9fca",quiet:"#aac1d2"};
  const actions={correct:"correct identity",wrong:"wrong identity",miss:"missed visible target",false:"false match during occlusion",quiet:"no match during occlusion"};
  const names={stud:"outer stud",rim:"lid rim",base:"base front",deck:"deck mark",inner:"inner mark",anchor:"table anchor",post:"post"};
  const trialName=r=>r.match===null?"skip":names[r.match];
  const describe=r=>r.match===null?"skip":"row "+r.decision.selected+" ("+names[r.match]+")";
  const presets=[
    ["stud","base","hold",20,10],["stud","base","slope",20,10],["rim","world","slope",10,15],
    ["rim","world","slope",58,10],["deck","camera","hold",20,74],["stud","base","hold",20,80]
  ];
  const viewer=new View($("scene"));
  const buttons=Array.from(document.querySelectorAll("[data-case]"));
  let experiment,key,basis,law,r,k,replay,inspect;
  const get=(rows,t)=>rows[t-experiment.start-1];
  const auto=t=>get(experiment.traces[key],t);
  const trial=t=>get(replay.trial,t);
  const opt=(id,value)=>$(id).value=value;
  function makeRows(){
    const d=r.decision;
    $("candidates").innerHTML=r.rays.map(([u,v,z],i)=>
      '<tr><th scope="row"><button type="button" data-row="'+i+'" aria-pressed="false" aria-label="Choose row '+i+'">'+i+'</button></th>'+
      [n(u,1),n(v,1),n(z,1),n(d.rows[i].distance)].map(s=>'<td>'+s+'</td>').join("")+"</tr>").join("");
    for(const b of $("candidates").querySelectorAll("button")){
      b.addEventListener("click",()=>attempt(+b.dataset.row));
    }
    const p=r.projection,location=p.depth<=1e-8?"Forecast behind camera.":"Forecast at ("+n(p.u,2)+", "+n(p.v,2)+") px"+(p.inside?".":", outside the image.");
    put("location","Numbers mark current detections. "+(p.inside?"The cross marks the forecast. ":"")+location);
    put("clock","Frame "+two(k)+" · "+(k/20).toFixed(2)+" s");
    put("seed","Seed "+two(experiment.start));
    viewer.render(r,null);
  }
  function calculation(){
    const {history,decision:d}=r;
    const past=history.map(p=>"Frame "+p.k+" "+xyz(p.xyz)).join(". ")+".";
    put("memory",past+" Records use "+basis+" coordinates in mm at the time of acceptance.");
    put("context","Target · "+names[experiment.target]+"     /     "+basis+" "+law+"     /     gate "+experiment.gate+" mm");
    put("worksheet-end",k<80?"Predict how skipping this update will affect the next forecast.":"What could you infer from the final measurement alone? Explain one ambiguity.");
    put("print-past",past+" Values in "+basis+" coordinates (mm).");
    const last=history[history.length-1];
    const gap=k-last.k;
    const formula=law==="hold"?"Hold the latest recorded position.":history.length===1?"Only the seed is available. Use its coordinates.":
      "A at "+history[0].k+", B at "+last.k+". B + ("+gap+" / "+(last.k-history[0].k)+") × (B − A).";
    put("equation",formula+"\nForecast "+xyz(d.y)+" mm");
    put("units","Coordinates in "+basis+" axes · mm");
    const row=(name,q)=>'<tr><th scope="row">'+name+'</th>'+q.map(e=>'<td>'+n(e)+'</td>').join("")+"</tr>";
    $("vectors").innerHTML=row("Forecast",d.y)+d.rows.map((c,i)=>row("Row "+i,c.xyz)).join("");
    put("gap","Elapsed "+gap+" frame steps ("+(gap/20).toFixed(2)+" s). Gap is Euclidean distance to the forecast. All decisions use the unrounded values.");
  }
  function clear(){
    replay=null;
    $("reset").hidden=$("trial").hidden=$("jump").hidden=true;
    $("skip").setAttribute("aria-pressed","false");
    for(const b of $("candidates").querySelectorAll("button"))b.setAttribute("aria-pressed","false");
    put("decision","");
    $("all").open=false;
    $("ledger").replaceChildren();
  }
  function update(t){
    const target=$("target").value,gate=$("gate").valueAsNumber;
    basis=$("basis").value;law=$("law").value;key=basis+"-"+law;
    if(!experiment||experiment.target!==target||experiment.gate!==gate)experiment=A.compare(target,gate);
    k=Math.max(experiment.start+1,Math.min(80,t));
    r=auto(k);
    $("frame").min=experiment.start+1;
    opt("frame",k);
    $("frame").setAttribute("aria-valuetext","Frame "+k+", "+(k/20).toFixed(2)+" seconds");
    $("gate").setAttribute("aria-valuetext",gate+" millimeters");
    $("back").disabled=k===experiment.start+1;
    $("forward").disabled=k===80;
    put("limit",gate+" mm");
    const config=[target,basis,law,gate,k];
    buttons.forEach((button,i)=>button.setAttribute("aria-pressed",String(presets[i].every((v,j)=>v===config[j]))));
    clear();makeRows();calculation();
  }

  function stream(){
    const end=81-k,unit=745/end;
    const x=t=>105+(t-k+.5)*unit;
    let html="";
    for(const [label,fn,y] of [["Auto",auto,41],["Trial",trial,84]]){
      html+='<text fill="white" x="5" y="'+(y+23)+'" font-size="24">'+label+'</text>';
      for(let t=k;t<=80;t++){
        const event=fn(t).event;
        html+='<rect x="'+(x(t)-unit/2)+'" y="'+y+'" width="'+unit+'" height="34" stroke="#0c1928" stroke-width="1" fill="'+palette[event]+'"/>';
        if(unit>=9)html+='<text x="'+x(t)+'" y="'+(y+22)+'" text-anchor="middle" fill="#0c1928" font-size="'+Math.min(22,unit*1.25)+'" font-weight="bold">'+codes[event]+'</text>';
      }
    }
    const at=x(inspect);
    html+='<rect x="'+(at-unit/2+1)+'" y="36" width="'+(unit-2)+'" height="87" stroke="white" stroke-width="3" fill="none"/>';
    html+='<text x="'+Math.min(830,Math.max(at,119))+'" y="27" font-size="23" text-anchor="middle" fill="white">'+two(inspect)+'</text>';
    for(let t=k;t<=80;t++){
      if(t!==k&&t!==80&&(t%10!==0||x(t)-x(k)<48||x(80)-x(t)<48))continue;
      html+='<text x="'+Math.min(834,x(t))+'" y="150" text-anchor="middle" font-size="21" fill="#d4e2f2">'+two(t)+'</text>';
    }
    $("strip").innerHTML=html;
  }
  function examine(t){
    inspect=Math.max(k,Math.min(80,t));
    opt("audit-time",inspect);
    put("cursor-read",two(inspect));
    const explain=v=>trialName(v)+" · "+actions[v.event]+" · forecast error "+n(v.forecast)+" mm";
    put("sample","Frame "+inspect+". Automatic · "+explain(auto(inspect))+". Trial · "+explain(trial(inspect))+".");
    stream();
    const clip=$("strip").parentElement;
    const at=(105+(inspect-k+.5)*745/(81-k))*$("strip").clientWidth/860;
    if(at<clip.scrollLeft+15 || at>clip.scrollLeft+clip.clientWidth-15)clip.scrollLeft=at-clip.clientWidth/2;
    if($("all").open)ledger();
  }
  function ledger(){
    let html="";
    for(let j=k;j<=80;j++){
      const a=auto(j),b=trial(j);
      html+='<tr'+(j===inspect?' aria-current="true"':'')+'><th scope="row">'+j+'</th><td>'+(a.visible?"Visible":"Hidden")+'</td>'+
        '<td>'+trialName(a)+'</td><td>'+trialName(b)+'</td><td>'+n(a.forecast)+'</td><td>'+n(b.forecast)+'</td></tr>';
    }
    $("ledger").innerHTML=html;
  }
  function metrics(){
    const fraction=(v,d)=>d?v+" / "+d:"NA";
    const data=[
      ["Correct / visible",s=>fraction(s.counts.correct,s.visible)],
      ["Accepted / visible",s=>fraction(s.covered,s.visible)],
      ["Wrong identities",s=>s.counts.wrong],["Missed visible",s=>s.counts.miss],
      ["False / hidden",s=>fraction(s.counts.false,s.hidden)],
      ["Quiet when hidden",s=>s.counts.quiet],
      ["Forecast error · mm",s=>n(s.forecast)],
      ["Accepted error · mm",s=>n(s.accepted)],
      ["Paired error · mm",s=>n(s.shared)]
    ];
    put("totals","Frames "+k+"–80 · counts and mean errors");
    $("counts").innerHTML=data.map(([name,f])=>'<tr><th scope="row">'+name+'</th><td>'+f(replay.original)+'</td><td>'+f(replay.alternative)+'</td></tr>').join("");
    put("paired","Forecast error uses every frame from "+k+" through 80. Accepted error uses visible times with a selection, including wrong identities. Paired error uses only the "+
      replay.support.length+" visible times when both runs accepted something. NA means no samples.");
  }
  function effect(row,next){
    const answer=describe(row)+" · "+actions[row.event]+".";
    const error=row.accepted===null?"No measurement stored.":"Selected point error "+n(row.accepted)+" mm.";
    return answer.charAt(0).toUpperCase()+answer.slice(1)+" "+error+(next?" At "+next.k+" the forecast error is "+n(next.forecast)+" mm and the action is "+describe(next)+".":"");
  }
  function attempt(index){
    replay=A.replay(experiment,key,k,index);
    $("trial").hidden=$("jump").hidden=$("reset").hidden=false;
    const current=trial(k);
    for(const b of $("candidates").querySelectorAll("button"))b.setAttribute("aria-pressed",String(+b.dataset.row===index));
    $("skip").setAttribute("aria-pressed",String(index===-1));
    viewer.mark(r,index);
    put("decision","You chose "+describe(current)+". Automatic · "+describe(r)+". Target "+(r.visible?"visible":"hidden")+".");
    put("identity","Frame "+k+" · "+r.ids.map((name,i)=>i+" = "+names[name]).join(", ")+". The "+names[experiment.target]+" is "+(r.visible?"visible.":"hidden."));
    const closest=r.decision.nearest;
    put("automatic","Nearest to the forecast is row "+closest.index+", gap "+n(closest.distance)+" mm. The gate is "+experiment.gate+" mm. Forecast error to the true point is "+n(r.forecast)+" mm.");
    put("ordinary",effect(r,k<80?auto(k+1):null));
    put("edited",effect(current,k<80?trial(k+1):null));
    const changes=replay.changed.filter(j=>j>k);
    put("conclusion",k===80?"The sequence ends here. Only this decision is scored.":
      changes.length?changes.length+" of "+(80-k)+" subsequent choices change. The first difference after the edit is at "+changes[0]+", the last at "+changes[changes.length-1]+".":
      "All subsequent choices agree. Forecasts can still differ after an edit.");
    put("range",two(k)+" → 80");
    $("audit-time").min=k;
    $("audit-time").disabled=k===80;
    examine(k);
    metrics();
    put("command","python3 follow.py --compare --target "+experiment.target+" --gate "+experiment.gate+" --at "+k+" --explain "+key+" --try-row "+(index===-1?"skip":index));
  }
  function preset(i){
    const [target,mode,rule,gate,t]=presets[i];
    opt("target",target);opt("basis",mode);opt("law",rule);opt("gate",gate);update(t);
  }
  buttons.forEach((button,i)=>button.addEventListener("click",()=>preset(i)));
  for(const id of ["target","basis","law"])$(id).addEventListener("change",()=>update(k));
  $("gate").addEventListener("input",()=>update(k));
  $("frame").addEventListener("input",()=>update($("frame").valueAsNumber));
  $("back").addEventListener("click",()=>update(k-1));
  $("forward").addEventListener("click",()=>update(k+1));
  $("reset").addEventListener("click",()=>{clear();viewer.mark(r,null);$("candidates").querySelector("button").focus();});
  $("skip").addEventListener("click",()=>attempt(-1));
  $("accept").addEventListener("click",()=>attempt(r.decision.policy??-1));
  $("audit-time").addEventListener("input",()=>examine($("audit-time").valueAsNumber));
  $("all").addEventListener("toggle",()=>{if(replay&&$("all").open)ledger();});
  $("strip").addEventListener("click",event=>{
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform($("strip").getScreenCTM().inverse());
    examine(k+Math.floor((point.x-105)*(81-k)/745));
  });
  window.addEventListener("beforeprint",()=>viewer.mark(r,null));
  window.addEventListener("afterprint",()=>viewer.mark(r,replay?trial(k).decision.selected:null));
  function openRequest(){
    const q=new URLSearchParams(location.search);
    const name=q.get("target"),id=q.get("model"),gate=Number(q.get("gate")),time=Number(q.get("frame"));
    if(![...$("target").options].some(o=>o.value===name)||!A.keys.includes(id)||
      !Number.isInteger(gate)||gate<1||gate>80||!Number.isInteger(time)||time<=A.seed(name).k||time>80){
      preset(0);return;
    }
    const [mode,rule]=id.split("-");
    opt("target",name);opt("basis",mode);opt("law",rule);opt("gate",gate);update(time);
  }
  openRequest();
  $("work").hidden=false;
  $("fallback").hidden=true;
})(globalThis.Association,globalThis.DetectorView);
