/* Interactive inspection of a fixed synthetic trajectory. No remote I/O. */
(function(){
  "use strict";
  const M=ReplayLab,P=ReplayPlot,R=HingeRegistration;
  const $=id=>document.getElementById(id);
  const put=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
  const el=(tag,t)=>{const a=document.createElement(tag);a.textContent=t;return a;};
  const mm=(v,d=4)=>v===null?"—":v.toFixed(d)+" mm";
  const stamp=x=>x<0?"Identity":String(x);
  const secs=x=>(x/M.hz).toFixed(2)+" s";
  const presets=[...M.presets,{...M.presets[2],group:"wide",omit:40}];
  const names={accept:"Accept",stale:"Stale",geometry:"Geometry",fit:"Fit",post:"Post",omitted:"Withheld",outside:"Past end"};
  const narrow=matchMedia("(max-width:550px)");
  let run,original,sequence,diff,loc,scale,playing=false,timer=0,printing=false;
  let at=64;
  const args=()=>({...run.config,omit:run.omit,at});
  function list(id,entries){
    $(id).replaceChildren(...entries.map(([key,value])=>{
      const row=document.createElement("div");row.append(el("dt",key),el("dd",value));return row;
    }));
  }
  function svg(tag,attrs,label){
    const e=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    if(label!==undefined)e.textContent=label;
    return e;
  }
  const line=(points,cls)=>svg("polyline",{points:points.map(p=>p.join(",")).join(" "),class:cls});
  const label=(x,y,s,cls="",anchor="middle")=>svg("text",{x,y,"text-anchor":anchor,class:cls},s);
  const dot=(x,y,r,cls)=>svg("circle",{cx:x,cy:y,r,class:cls});
  function draw(){
    const compact=narrow.matches&&!printing;
    const full=$("full").checked,stud=$("stud").checked;
    const c=scale=P.chart(run,at,{compact,full,stud,reference:diff?original:null});
    const {W,H,x0,x1,y0,y1,x,y,selected:s}=c;
    const layer=document.createDocumentFragment();
    $("chart").setAttribute("viewBox","0 0 "+W+" "+H);
    for(const v of c.levels){
      const text=Number(v.toFixed(3));
      layer.append(line([[x0,y(v)],[x1,y(v)]],"grid"),label(x0-7,y(v)+4,text,"","end"));
    }
    for(const n of c.ticks)layer.append(label(x(n),y1+36,n,"",n===c.left?"start":n===c.right?"end":"middle"));
    layer.append(label((x0+x1)/2,H-4,"Issue tick"));
    if(diff&&diff.changed){
      const a=Math.max(c.left,diff.first),b=Math.min(c.right,diff.last);
      if(a<=b)layer.append(svg("rect",{x:x(a),y:y0,width:Math.max(2,x(b)-x(a)),height:y1-y0,class:"diverged"}));
    }
    for(const e of c.events){
      if(e.state==="accept")layer.append(dot(e.x,y1+14,3.2,"accepted"));
      else layer.append(line([[e.x-3,y1+11],[e.x+3,y1+17],[e.x,y1+14],[e.x+3,y1+11],[e.x-3,y1+17]],"declined"));
    }
    layer.append(line(c.path,"issued"));
    if(stud)layer.append(line(c.target,"stud"));
    if(diff)layer.append(line(c.comparison,"reference"));
    for(const e of c.events)if(e.state==="accept"){
      layer.append(dot(e.x,e.a,full?2.6:4,"prior"));
    }
    layer.append(line([[s.x,y0],[s.x,y1+19]],"cursor"),dot(s.x,s.b,5,"now"));
    $("chart").replaceChildren(layer);
    $("stud-key").hidden=!stud;$("ref-key").hidden=!diff;
    put("chart-note","Ticks "+c.left+"–"+c.right+". The white dot marks the issued error. The scale adapts to the window. "+
      (run.scheduled?"A vertical line joins the prior and issued values at an update. Dots below mark acceptances, crosses mark rejections. ":"")+
      (diff?.changed?"Shading marks different active stamps. ":"")+"Lines connect discrete samples.");
  }
  function order(){
    $("route").hidden=!run.scheduled;$("raw-note").hidden=!!run.scheduled;
    if(!run.scheduled)return;
    const d=P.order(sequence,at,narrow.matches&&!printing);
    const {top,bottom,W,H,links}=d;
    const group=document.createDocumentFragment();
    $("order").setAttribute("viewBox","0 0 "+W+" "+H);
    const gap=(bottom-top)*.48;
    for(const q of [...links].sort((a,b)=>Number(a.selected)-Number(b.selected))){
      const {x,u,received,selected}=q;
      const cls=(selected?"chosen ":"")+(received?"arrives":"absent");
      const shape="M "+x+" "+top+" C "+x+" "+(top+gap)+" "+u+" "+(bottom-gap)+" "+u+" "+bottom;
      group.append(svg("path",{d:shape,class:"under"}),svg("path",{d:shape,class:cls}),
        dot(x,top,4,cls),svg("polygon",{points:[u+","+(bottom+6),(u-5)+","+(bottom-3),(u+5)+","+(bottom-3)].join(" "),class:cls}),
        label(x,top-13,q.stamp,cls),label(u,bottom+27,q.arrival,cls));
    }
    $("order").replaceChildren(group);
    const ordered=links.slice().sort((a,b)=>a.arrival-b.arrival);
    const key=ordered.map(e=>e.stamp+"."+e.state).join(",");
    const live=$("deliveries");
    // Keep a focused due-time button mounted while the visible rows agree.
    if(live.dataset.order!==key){
      const had=live.contains(document.activeElement);
      live.dataset.order=key;
      live.replaceChildren(...ordered.map(e=>{
        const tr=document.createElement("tr");tr.dataset.due=e.arrival;
        const start=el("th",e.stamp);start.scope="row";
        const due=el("td",e.arrival);
        if(e.arrival<=R.end){
          const b=el("button",e.arrival);
          b.setAttribute("aria-label","Inspect issue "+e.arrival+" for capture "+e.stamp);
          b.onclick=()=>seek(e.arrival);due.replaceChildren(b);
        }
        const latest=e.arrival<=R.end?run.rows[e.arrival].latest:null;
        tr.append(start,due,el("td",names[e.state]),el("td",latest===null?"—":latest<0?"I":latest));
        return tr;
      }));
      if(had)live.querySelector('[data-due="'+at+'"] button')?.focus({preventScroll:true});
    }
    for(const row of live.rows){
      if(Number(row.dataset.due)===at)row.setAttribute("aria-current","true");
      else row.removeAttribute("aria-current");
    }
    const focus=links.find(e=>e.selected);
    const reordered=links.some(e=>e.i!==e.j);
    put("order-note",(reordered?"The delivery schedule reverses at least one pair. ":"The order is unchanged here. ")+
      (focus?"Capture "+focus.stamp+" is due at "+at+" after "+(at-focus.stamp)+" ticks. "+names[focus.state]+".":"No packet is due at issue "+at+"."));
  }
  function verdict(){
    const {row:r,arrival:e,previous,age,raw,proposal,direct,link}=loc;
    put("issue","Issue "+at+" · clip "+r.k+(e?" · capture "+e.stamp:""));
    const omitted=diff?.removed?.arrival===at;
    let title=run.scheduled?"Hold the map":"Raw odometry";
    let reason=run.scheduled?"No packet arrives. The camera still produces a pose.":"Identity remains active throughout the route.";
    if(omitted){
      title="Packet withheld";reason="Capture "+run.omit+" would have arrived now. The installed map stays in place.";
    }
    if(e){
      const msg={
        accept:["Install capture "+e.stamp,e.outOfOrder?
          "This packet arrived out of order. It passes all checks because no newer capture is active and its scores qualify.":
          run.config.rule==="post"?"The fit and post checks pass. Replace the prior map.":"The fit passes. This rule ignores the post residual."],
        fit:["Reject the fit","The landmark RMS exceeds 2 mm. The previous map remains active."],
        post:["Post veto","The fit passes, but the control error exceeds 8 mm. Keep the previous map."],
        geometry:["Too few marks","Fewer than two landmarks are visible. A unique planar heading is unavailable."],
        stale:["Stale packet","Capture "+e.stamp+" is older than the active stamp "+previous+". Skip it before judging fit quality."]
      }[e.state];
      [title,reason]=msg;
    }
    put("status",title);put("why",reason);
    const values=[["Active stamp",stamp(previous)+" → "+stamp(r.latest)],["Age",age===null?"No update":age+" ticks · "+secs(age)]];
    if(e)values.push(["Marks · delay",e.count+" · "+e.delay+" ticks"],["Fit RMS",mm(e.rms)],["Post error",mm(e.control)]);
    values.push(["Camera before",mm(r.before)],["Camera issued",mm(r.after)],["Stud issued",mm(r.target)]);
    list("current",values);
    $("direct").hidden=!link;if(link)$("direct").href=link;else $("direct").removeAttribute("href");
    put("comparison",proposal!==null?(e.delay?"One proposal, two queries":"No delivery lag"):"Same issue, two maps");
    put("detail",proposal!==null?
      "Applied at capture "+e.stamp+", this proposal gives "+mm(direct)+" camera error. Applied at issue "+at+", it gives "+mm(proposal)+". "+
      (e.state==="accept"?"The second value was issued.":"Both values are diagnostic. The proposal was rejected."):
      "The uncorrected camera error is "+mm(raw)+". The active map gives "+mm(r.after)+". Both measurements use the same raw camera at issue "+at+".");
  }
  function totals(){
    const {rms,peak,both,target,counts}=run.stats;
    const summary=q=>mm(q.value,3)+" · "+q.n;
    list("peaks",[["Camera RMS",mm(rms,3)],["Issued peak · tick",summary(peak)],
      ["Either side · tick",summary(both)],["Stud peak · tick",summary(target)]]);
    put("received",run.scheduled?run.scheduled+" scheduled · "+run.events.length+" received · "+run.pending+
      " past the end · "+Number(!!diff)+" withheld. Each arrival counts once.":"No packets scheduled. Every pose uses raw odometry.");
    list("counts",run.scheduled?[["Accepted",counts.accept],["Unusable geometry",counts.geometry],
      ["Fit failed",counts.fit],["Post failed",counts.post],["Stale",counts.stale]]:[]);
    for(const id of ["peak","both","target"])$(id).onclick=()=>jump(run.stats[id].n);
  }
  function lossSummary(){
    const d=diff;
    $("restore").disabled=!d;$("paired").hidden=!d;$("intact").hidden=!d;
    if(!d){
      put("loss-result",run.scheduled?"All scheduled captures are intact. Select one to withhold.":"Choose a measured group to remove a packet.");
      return;
    }
    const e=d.removed;
    const header=e?"Capture "+run.omit+" originally arrived at "+e.arrival+" ("+names[e.state].toLowerCase()+"). ":
      "Capture "+run.omit+" would arrive outside the route. ";
    const change=d.switches[0];
    put("loss-result",header+(d.changed?"The active stamps differ on issues "+d.first+"–"+d.last+" inclusive ("+d.changed+"). "+
      (change?"At "+change.n+", capture "+change.stamp+" changes from "+names[change.from].toLowerCase()+" to "+names[change.to].toLowerCase()+".":"Later packets retain their verdicts."):
      "The active stamps and issued errors never differ."));
    let message="With no differing stamps, a changed-window RMS is unavailable.";
    if(d.rejoin!==null){
      const n=d.rejoin,x=original.rows[n],y=run.rows[n];
      message="At issue "+n+" both maps use capture "+x.latest+". The prior errors are "+mm(x.before)+" and "+mm(y.before)+". Both now issue "+mm(x.after)+".";
    }else if(d.changed)message="The active stamps still differ at the end. The next shared state lies outside the evidence.";
    put("join-note",message);
    for(const [id,n] of [["first",d.first],["altered",change?.n],["rejoin",d.rejoin]]){
      $(id).disabled=n==null;$(id).onclick=n==null?null:()=>jump(n);
    }
  }
  function lossTable(){
    if(!diff)return;
    const a=original.rows[at],b=run.rows[at];
    const verdict=r=>r.event?names[r.event.state]:"Hold";
    const label=diff.removed?.arrival===at?"Withheld":verdict(b);
    put("pair-title","Issue "+at+" · withhold capture "+run.omit);
    const entries=[["Decision",verdict(a),label],["Active stamp",stamp(a.latest),stamp(b.latest)],
      ["Prior error",mm(a.before),mm(b.before)],["Issued error",mm(a.after),mm(b.after)],
      ["Route RMS",mm(original.stats.rms),mm(run.stats.rms)],
      ["RMS · changed stamps",mm(diff.conditional?.baseline??null),mm(diff.conditional?.omitted??null)]];
    $("difference").replaceChildren(...entries.map(([k,x,y])=>{
      const tr=document.createElement("tr"),h=el("th",k);h.scope="row";tr.append(h,el("td",x),el("td",y));return tr;
    }));
  }
  function show(n){
    at=n;
    loc=M.location(run,at);
    $("at").value=n;
    $("at").setAttribute("aria-valuetext","Issue "+n+", "+secs(n));
    put("position",n+" / 960");put("time",secs(n)+" · tick "+n);
    $("prev").disabled=!loc.prev;$("next").disabled=!loc.next;
    put("play",playing?"Pause":n===960?"Replay":"Play");
    const p=args();
    const raw=p.group==="raw";
    const desc=raw?"Raw odometry":$("group").selectedOptions[0].text+" · "+$("rule").selectedOptions[0].text+" · "+p.clock+
      " · lag "+p.lag+" · limit "+p.noise+" mm"+(diff?" · no capture "+p.omit:"");
    put("setup",desc+" · issue "+n);
    for(const b of document.querySelectorAll("[data-scene]")){
      const preset=presets[Number(b.dataset.scene)];
      b.setAttribute("aria-pressed",Object.keys(preset).every(k=>preset[k]===p[k])?"true":"false");
    }
    verdict();draw();order();lossTable();
    put("cli",M.command(p));
    $("permalink").href=M.url(p);
  }
  function pause(){
    if(!playing)return;
    playing=false;cancelAnimationFrame(timer);
    $("decision").setAttribute("aria-live","polite");
    put("play",at===960?"Replay":"Play");
  }
  function seek(n){pause();show(n);}
  function jump(n){
    seek(n);$("at").focus({preventScroll:true});$("trial").scrollIntoView({block:"start"});
  }
  function play(){
    if(playing){pause();return;}
    if(at===960)show(0);
    const start=performance.now(),origin=at;
    playing=true;$("decision").setAttribute("aria-live","off");put("play","Pause");
    const frame=t=>{
      const n=Math.min(R.end,origin+Math.floor(Math.max(0,t-start)*M.hz/1000));
      if(n!==at)show(n);
      if(n===R.end){pause();return;}
      timer=requestAnimationFrame(frame);
    };
    timer=requestAnimationFrame(frame);
  }
  function setup(params){
    pause();
    const p=M.settings(params);
    const raw=p.group==="raw";
    for(const k of ["group","rule","clock","noise","lag","omit"]){
      $(k).value=p[k]??"";$(k).disabled=raw&&k!=="group";
    }
    for(const [id,label] of [["lag",p.lag+" ticks"],["noise",p.noise+" mm"]]){
      put(id+"-out",raw?"—":label);$(id).setAttribute("aria-valuetext",label);
    }
    run=M.run(p);
    original=p.omit===null?run:M.run({...p,omit:null});
    diff=run===original?null:M.compare(original,run);
    sequence=P.schedule(run);
    $("deliveries").dataset.order="";
    totals();lossSummary();
    put("audit-cli","python3 audit.py "+(diff?M.filename({...p,omit:null})+" ":"")+M.filename(p));
    show(p.at);
  }
  function revise(){
    const group=$("group").value;
    setup({group,rule:$("rule").value,clock:$("clock").value,lag:Number($("lag").value),
      noise:Number($("noise").value),at,omit:group==="raw"||!$("omit").value?null:Number($("omit").value)});
  }
  function download(source){
    pause();
    const url=URL.createObjectURL(new Blob([M.csv(source)],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;a.download=M.filename({...source.config,omit:source.omit});a.hidden=true;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  for(let n=0;n<=R.end;n+=R.step){
    const o=el("option","Capture "+n+" · "+secs(n));o.value=n;$("omit").append(o);
  }
  for(const b of document.querySelectorAll("[data-scene]"))b.onclick=()=>{
    $("full").checked=$("stud").checked=false;setup(presets[b.dataset.scene]);
  };
  for(const id of ["lag","noise"])$(id).oninput=revise;
  for(const id of ["group","rule","clock","omit"])$(id).onchange=revise;
  $("play").onclick=play;$("at").oninput=()=>seek(Number($("at").value));
  $("prev").onclick=()=>{if(loc.prev)seek(loc.prev.arrival);};
  $("next").onclick=()=>{if(loc.next)seek(loc.next.arrival);};
  for(const id of ["full","stud"])$(id).onchange=()=>{pause();draw();};
  $("chart").addEventListener("click",ev=>{
    const m=$("chart").getScreenCTM();
    if(!m)return;
    const point=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(m.inverse());
    if(point.x>=scale.x0-5&&point.x<=scale.x1+5)seek(scale.issue(point.x));
  });
  $("example").onclick=()=>setup(presets[5]);
  $("restore").onclick=()=>setup({...args(),omit:null});
  $("csv").onclick=()=>download(run);$("intact").onclick=()=>download(original);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
  document.addEventListener("focusin",e=>{if(e.target!==$("play"))pause();});
  const resize=()=>{draw();order();};
  narrow.addEventListener("change",resize);
  window.addEventListener("beforeprint",()=>{pause();printing=true;resize();});
  window.addEventListener("afterprint",()=>{printing=false;resize();});
  $("stud").checked=$("full").checked=false;
  setup(M.parse(window.location.search));
  $("fallback").hidden=true;$("experiment").hidden=false;
})();