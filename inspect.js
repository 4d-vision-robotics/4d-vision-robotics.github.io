// Exact integer cost units for the controls. Weights have denominator 60000,
// losses have denominator 4, and the fee advances in thousandths.
"use strict";
const denominator=240000, names=["Left","Right","Absent"], actions=["0 mm","20 mm","40 mm","Defer"];
function costRows(radius){
  return [0,20,40].map(x=>[x+radius<30?0:4,40-x+radius<30?0:4,4]).concat([[1,1,0]]);
}
function best(weights,rows){
  const scores=rows.map(r=>r.reduce((sum,v,i)=>sum+v*weights[i],0));
  const risk=Math.min(...scores);
  return {risk,scores,action:scores.indexOf(risk)};
}
function policy(e,g,k,fee){
  const prior=[55,30,15], base=prior.map(p=>600*p), later=costRows(e+g);
  const now=best(base,costRows(e)), fixed=best(base,later);
  const branches=names.map((_,y)=>{
    const w=prior.map((p,s)=>p*(s===y?2*k:300-k));
    return {w,mass:w.reduce((x,v)=>x+v,0),...best(w,later)};
  });
  const sensed=branches.reduce((s,b)=>s+b.risk,0);
  const wait=sensed+Math.round(fee*denominator), net=now.risk-wait;
  return {now,fixed,branches,sensed,wait,net,info:fixed.risk-sensed,delay:fixed.risk-now.risk,
          decision:net>0?"Look":net<0?"Stop":"Tie"};
}
if(typeof module!=="undefined")module.exports={policy,costRows,denominator};
if(typeof document!=="undefined"){
  const $=id=>document.getElementById(id), put=(id,value)=>$(id).textContent=value;
  const ids=["radius","growth","hits","fee"];
  const num=v=>v.toFixed(6).replace(/0+$/,"").replace(/\.$/,"").replace("-","−");
  const fmt=v=>num(v/denominator);
  const line=(x,y,X,Y,k="guide")=>'<line class="'+k+'" x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'"/>';
  const dot=(x,y,k)=>'<circle class="'+k+'" cx="'+x+'" cy="'+y+'" r="4"/>';
  const label=(x,y,value,a="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+a+'">'+value+'</text>';
  const ratio=k=>(k/3).toFixed(2)+"%";
  function intervals(e,g){
    const x=t=>173+(t-20)*2.8;
    let s=label(12,19,"Guaranteed reports (mm)","start");
    for(const v of [-30,0,20,40,70]){
      for(const base of [55,144])s+=line(x(v),base,x(v),base+56);
      s+=label(x(v),226,v);
    }
    const descriptions=[];
    for(const [j,r] of [e,e+g].entries()){
      const base=46+j*89;
      s+=label(12,base,(j?"Later":"Now")+" · e = "+r+" mm","start");
      if(r>=30){
        s+=label(173,base+46,"No guaranteed hit");
        descriptions.push("No guaranteed hit.");
      }else{
        let left=30-r,right=40-left;
        for(const [i,c] of [0,40].entries()){
          const y=base+23+i*27,lo=x(c-30+r),hi=x(c+30-r);
          s+=line(lo,y,hi,y,i?"two":"one");
          for(const v of [lo,hi])s+='<circle cx="'+v+'" cy="'+y+'" r="'+Math.min(3.6,(hi-lo)/3)+'" class="open '+(i?"right":"left")+'"/>';
        }
        descriptions.push("Left ("+(-left)+", "+left+") mm. Right ("+right+", "+(40+left)+") mm. "+(right<left?"Overlap ("+right+", "+left+") mm.":"No shared report."));
      }
    }
    const alt="Now · "+descriptions[0]+" Later · "+descriptions[1];
    $("gates").innerHTML=s;$("gates").setAttribute("aria-label",alt);
    put("intervals",alt);
  }
  function curve(e,g,k,fee,selected){
    const x=t=>52+(t-100)*1.31, y=u=>198-280*u/denominator;
    let s=label(12,18,"Expected loss","start");
    for(const v of [0,.1,.2,.3,.4,.5])s+=line(52,y(v*denominator),314,y(v*denominator))+label(43,y(v*denominator)+5,v,"end");
    for(const t of [100,150,200,250,300])s+=line(x(t),40,x(t),198)+label(x(t),224,t);
    const rows=Array.from({length:201},(_,j)=>policy(e,g,100+j,fee));
    const pts=rows.map((r,j)=>x(100+j)+","+y(r.wait)).join(" ");
    s+=label(180,245,"Accuracy numerator k");
    s+=line(52,y(selected.now.risk),314,y(selected.now.risk),"one");
    s+='<polyline class="two" points="'+pts+'"/>';
    s+=line(x(k),40,x(k),198,"cursor")+dot(x(k),y(selected.now.risk),"mark-a")+dot(x(k),y(selected.wait),"mark-b");
    const wins=rows.map((r,i)=>r.net>0?i+100:null).filter(v=>v!==null);
    const desc=(wins.length?"Looking first costs less at "+wins[0]+"/300 ("+ratio(wins[0])+") and all higher settings.":"No accuracy setting makes looking strictly cheaper.")+" At the selection, stopping costs "+fmt(selected.now.risk)+" and looking costs "+fmt(selected.wait)+".";
    put("threshold",desc);
    $("risks").innerHTML=s;$("risks").setAttribute("aria-label",desc);
    const same=(a,b)=>a.decision===b.decision&&a.branches.every((r,i)=>r.action===b.branches[i].action);
    let bands="",begin=0;
    for(let j=1;j<=rows.length;j++){
      const r=rows[begin];
      if(j<rows.length&&same(rows[j],r))continue;
      const lo=100+begin,hi=99+j;
      bands+='<tr'+(lo<=k&&k<=hi?' class="active"':'')+'><th scope="row">'+(lo===hi?lo:lo+"–"+hi)+'</th><td>'+r.decision+'</td><td>'+r.branches.map(b=>actions[b.action]).join(" / ")+'</td></tr>';
      begin=j;
    }
    $("bands").innerHTML=bands;
  }
  function showReading(d){
    const j=$("reading").selectedIndex,b=d.branches[j];
    put("branch","Given “"+names[j]+"”, the best report or deferral is "+actions[b.action]+". Its conditional loss is "+num(b.risk/(4*b.mass))+". This branch contributes "+fmt(b.risk)+" before adding the observation fee.");
    $("weights").innerHTML=names.map((n,i)=>'<tr><th scope="row">'+n+'</th><td>'+num(b.w[i]/60000)+'</td><td>'+num(b.w[i]/b.mass)+'</td></tr>').join("");
    $("decisions").innerHTML=actions.map((n,i)=>'<tr'+(i===b.action?' class="active"':'')+'><th scope="row">'+n+(i===b.action?' ✓':'')+'</th><td>'+fmt(d.now.scores[i])+'</td><td>'+fmt(d.fixed.scores[i])+'</td><td>'+num(b.scores[i]/(4*b.mass))+'</td></tr>').join("");
  }
  const replies=[0,1,2].map(j=>$("reply-"+j));
  function scorePlan(d){
    const plan=replies.map(el=>el.selectedIndex);
    const parts=d.branches.map((b,i)=>b.scores[plan[i]]);
    const delta=parts.map((x,j)=>x-d.branches[j].risk);
    const gap=delta.reduce((a,b)=>a+b,0),total=d.wait+gap;
    const pivot=delta.indexOf(Math.max(...delta));
    const choice=total<d.now.risk?"It beats stopping now by "+fmt(d.now.risk-total)+".":total===d.now.risk?"It ties the best immediate choice.":"Stopping now saves "+fmt(total-d.now.risk)+".";
    put("plan-summary","Your policy costs "+fmt(total)+" with the fee. "+choice);
    put("plan-feedback",gap===0?"All three responses minimize their branch losses. Compare the total with stopping before committing to a reading.":"Your policy costs "+fmt(gap)+" more than the best policy that takes a reading. Revisit the "+names[pivot]+" branch first.");
    $("plan-body").innerHTML=d.branches.map((b,j)=>'<tr><th scope="row">'+names[j]+'</th><td>'+fmt(parts[j])+'</td><td>'+fmt(b.risk)+'</td><td>'+fmt(delta[j])+'</td></tr>').join("");
    put("plan-command",$("command").textContent+" --plan "+plan.join(" "));
  }
  function refreshPlan(){
    scorePlan(policy(...ids.map(id=>Number($(id).value))));
  }
  replies.forEach(el=>el.addEventListener("change",refreshPlan));
  $("follow").addEventListener("click",()=>{
    replies.forEach((el,j)=>el.selectedIndex=[0,2,3][j]);
    refreshPlan();
  });
  $("reset-plan").addEventListener("click",()=>{
    replies.forEach(el=>el.selectedIndex=3);
    refreshPlan();
  });
  function update(){
    const [e,g,k,fee]=ids.map(id=>Number($(id).value)),d=policy(e,g,k,fee);
    const labels=[e+" mm",g+" mm",k+"/300 · "+ratio(k),num(fee)];
    ids.forEach((id,i)=>{
      put(id+"-val",labels[i]);$(id).setAttribute("aria-valuetext",labels[i]);
    });
    put("now",fmt(d.now.risk));put("wait",fmt(d.wait));put("net",fmt(d.net));
    const conclusion=d.net>0?"Take the reading.":d.net<0?"Finish now.":"The two choices tie.";
    put("outcome",conclusion+" Without a new reading, the best immediate action is "+actions[d.now.action]+".");
    put("balance","Information saves "+fmt(d.info)+" at the later time. The extra uncertainty costs "+fmt(d.delay)+" and the reading costs "+num(fee)+".");
    $("branches").innerHTML=d.branches.map((b,i)=>'<tr><th scope="row">'+names[i]+'</th><td>'+num(b.mass/60000)+'</td><td>'+actions[b.action]+'</td><td>'+fmt(b.risk)+'</td></tr>').join("");
    put("before-fee","Minimum expected loss after using the reading, before the fee, is "+fmt(d.sensed)+". Ignoring it at that same time would cost "+fmt(d.fixed.risk)+".");
    intervals(e,g);curve(e,g,k,fee,d);
    showReading(d);
    put("command","python3 lookahead.py --radius "+e+" --growth "+g+" --hits "+k+" --fee "+fee);
    scorePlan(d);
  }
  ids.forEach(id=>$(id).addEventListener("input",update));
  $("reading").addEventListener("change",()=>showReading(policy(...ids.map(id=>Number($(id).value)))));
  for(const b of document.querySelectorAll("#presets button")){
    b.addEventListener("click",()=>{
      const vals=b.dataset.set.split(",");
      ids.forEach((id,i)=>$(id).value=vals[i]);
      $("reading").selectedIndex=1;
      update();
    });
  }
  update();$("live").hidden=false;
}
