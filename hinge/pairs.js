/* Each pair keeps one frame and one signed opening error in common. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id),M=ProbePairs,V=ProbeView,P=HingeProbe;
  const set=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s;};
  const html=(tag,s)=>{const e=document.createElement(tag);e.textContent=s;return e;};
  const compact=matchMedia("(max-width:550px)");
  const controls=["x","y","z"],cases=[...document.querySelectorAll("[data-scene]")];
  const names={both:"Both pass",lost:"Reading lost",gained:"Reading gained",neither:"Both fail"};
  const keys={spot:"spot",range:"travel",tilt:"incidence"};
  const failures=r=>r.failures.map(k=>keys[k]).join(", ")||"Pass";
  let run,graph,angle,metric,printing=false,layer;
  const svg=(tag,attrs,value)=>{
    const e=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    if(value!==undefined)e.textContent=value;
    return e;
  };
  const line=(pts,cls)=>svg("polyline",{points:pts.map(p=>p.join(",")).join(" "),class:cls});
  const dot=([cx,cy],r,cls)=>svg("circle",{cx,cy,r,class:cls});
  const box=(x,y,width,height,cls)=>svg("rect",{x,y,width,height,class:cls});
  const text=(x,y,s,anchor="middle")=>svg("text",{x,y,"text-anchor":anchor},s);
  function draw(){
    const c=graph=M.chart(run,metric,angle,compact.matches&&!printing,$("zoom").checked);
    const {x,y,x0,x1,y0,y1,W,H,band}=c;
    const plot=$("plot"),g=document.createDocumentFragment();
    plot.setAttribute("viewBox","0 0 "+W+" "+H);
    if(band)g.append(box(x0,band[0],x1-x0,band[1]-band[0],"allowed"));
    for(const t of c.levels){
      g.append(line([[x0,y(t)],[x1,y(t)]],"grid"),text(x0-7,y(t)+5,t,"end"));
    }
    for(const t of c.ticks){
      g.append(line([[x(t),y0],[x(t),y1]],"grid"),text(x(t),y1+96,t));
    }
    for(const v of c.edges)g.append(line([[x0,v],[x1,v]],"bound"));
    g.append(text((x0+x1)/2,H-6,"Signed opening error (degrees)"));
    for(const [i,data] of c.lanes.entries()){
      g.append(text(data[0].x-7,data[0].y+12,i===0?"N":"S","end"));
      for(const r of data)g.append(box(r.x+.25,r.y,r.w-.5,r.h,r.pass?(i?"yes1":"yes0"):"off"));
    }
    for(const [i,pts] of [c.before,c.after].entries()){
      g.append(line(pts,i?"trace1":"trace0"));
      for(const p of pts)g.append(dot(p,1.55,i?"yes1":"yes0"));
    }
    layer=svg("g",{class:"pointer"});g.append(layer);
    plot.replaceChildren(g);
    const spec=M.metrics[metric];
    set("window-note","Showing "+M.format(c.left)+" to "+M.format(c.right)+". "+(!band?"The allowed interval is outside this view.":metric==="tilt"?"Incidence is unchanged, so the curves coincide.":""));
    set("title",spec.label+" · "+spec.unit);
    cursor();
  }
  function cursor(){
    const q=graph,i=M.key(angle)-M.key(q.left),u=q.x(angle);
    layer.replaceChildren(line([[u,q.y0-4],[u,q.y1+71]],"cursor"),
      dot(q.before[i],7,"sample0"),dot(q.after[i],4.5,"sample1"));
    set("cursor-value",M.format(angle)+" · test "+(M.key(angle)+1)+"/81");
  }
  function row(label,values){
    const tr=html("tr",""),h=html("th",label);h.scope="row";
    tr.append(h,...values.map(v=>html("td",v)));
    return tr;
  }
  function pairs(){
    const {counts:c,before,after,groups:g}=run;
    $("cross").replaceChildren(row("Pass",[c.both,c.lost,before]),
      row("Fail",[c.gained,c.neither,81-before]),row("Total",[after,81-after,81]));
    set("summary",before+" nominal passes, "+after+" shifted. Net change "+(after>before?"+":"")+(after-before)+
      ". The decision changes at "+g.changed.length+" of 81 angles.");
    $("groups").replaceChildren(...[["gained","Gained"],["lost","Lost"]].map(([k,s])=>{
      const e=html("div","");e.append(html("dt",s+" ("+g[k].length+")"),html("dd",M.describe(g[k])));return e;
    }));
    set("changed","Among "+c.neither+" joint failures, "+g.reasons.length+" have different failure labels.");
    for(const [id,k] of [["gain","gained"],["lose","lost"],["other","reasons"]]){
      $(id).disabled=!g[k].length;
      $(id).onclick=()=>chooseAngle(g[k][0],true);
    }
    set("ref","Relative to "+after+" shifted passes · ("+run.shift.join(", ")+") mm");
    $("reset-rows").replaceChildren(...run.reset.map((q,i)=>{
      const tr=row("",[q.pass,q.restored.length,q.removed.length]);
      const b=html("button","Zero "+controls[i]);
      b.disabled=run.shift[i]===0;
      b.onclick=()=>{configure(q.shift,angle,metric);$(controls[i]).focus();};
      tr.cells[0].append(b);
      return tr;
    }));
    set("overlap","The reset rows restore "+run.sum+" readings when added separately. They cover "+
      run.unique+" distinct angles. "+(run.sum>run.unique?"Some are counted more than once.":"No restored angle repeats."));
  }
  function chooseAngle(d,jump=false){
    const i=M.key(d),p=run.pairs[i],a=p.before,b=p.after;
    angle=d;
    $("angle").value=d;
    $("angle").setAttribute("aria-valuetext",M.format(d));
    set("sample","Signed error "+M.format(d));
    set("status",names[p.state]);
    set("why",p.state==="both"?"Both beams meet every limit at this angle.":
      p.state==="neither"?(failures(a)===failures(b)?"Both miss the same requirements.":"The decision stays fixed but the failed requirements change."):
      p.state==="lost"?"The nominal beam passes. The shifted one fails on "+failures(b)+".":
      "The shifted beam passes. The nominal one fails on "+failures(a)+".");
    const pair=[a,b];
    const values=[["Spot","radius"," mm"],["Travel","travel"," mm"],["Incidence","tilt","°"]].map(([label,key,unit])=>{
      const tr=row(label,pair.map(t=>t.hit[key].toFixed(4)+unit));
      if(metric===key)tr.className="plotted";
      return tr;
    });
    $("readings").replaceChildren(...values,row("Failures",pair.map(failures)));
    $("nominal").href=V.url(a);$("shifted").href=V.url(b);
    const list=run.groups.changed,prev=list.slice().reverse().find(k=>k<d),next=list.find(k=>k>d);
    for(const [id,v] of [["prev",prev],["next",next]]){
      $(id).disabled=v===undefined;
      $(id).onclick=v===undefined?null:()=>chooseAngle(v);
    }
    set("cli","python3 compare.py nominal.csv shifted.csv --at "+d+
      "\npython3 probe.py --sweep --save first.csv\npython3 probe.py --sweep --shift "+run.shift.join(" ")+" --save second.csv");
    set("setup","Frame 0 · shift ("+run.shift.join(", ")+") mm · test at "+M.format(angle));
    cases.forEach((e,i)=>{
      const c=M.cases[i];
      e.setAttribute("aria-pressed",String(c.delta===d&&c.metric===metric&&c.shift.every((x,j)=>x===run.shift[j])));
    });
    if($("zoom").checked)draw();else cursor();
    if(jump){
      $("angle").focus({preventScroll:true});
      $("trial").scrollIntoView({block:"start"});
    }
  }
  function configure(shift,d,key){
    run=M.compare(shift);
    metric=key;angle=d;
    $("metric").value=key;
    controls.forEach((id,i)=>{
      $(id).value=shift[i];
      set(id+"-out",shift[i]+" mm");
      $(id).setAttribute("aria-valuetext",shift[i]+" millimeters");
    });
    pairs();draw();chooseAngle(angle);
  }
  const preset=i=>{
    const p=M.cases[i];configure(p.shift,p.delta,p.metric);
  };
  function csv(key,name){
    const data=P.csv(run.pairs.map(p=>p[key]));
    const uri=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"}));
    const a=html("a","");a.href=uri;a.download=name;a.hidden=true;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(uri),10000);
  }
  $("csv0").onclick=()=>csv("before","nominal.csv");
  $("csv1").onclick=()=>csv("after","shifted.csv");
  controls.forEach(id=>$(id).oninput=()=>configure(controls.map(k=>Number($(k).value)),angle,metric));
  $("zoom").checked=false;$("zoom").onchange=draw;
  $("angle").oninput=()=>chooseAngle(Number($("angle").value));
  $("metric").onchange=()=>{metric=$("metric").value;draw();chooseAngle(angle);};
  cases.forEach((b,i)=>b.onclick=()=>preset(i));
  $("plot").addEventListener("click",ev=>{
    const m=$("plot").getScreenCTM();
    if(!m)return;
    const p=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(m.inverse());
    if(p.x>=graph.x0-5&&p.x<=graph.x1+5)chooseAngle(graph.sample(p.x));
  });
  compact.addEventListener("change",draw);
  window.addEventListener("beforeprint",()=>{printing=true;draw();});
  window.addEventListener("afterprint",()=>{printing=false;draw();});
  preset(0);$("experiment").hidden=false;$("fallback").hidden=true;
})();
