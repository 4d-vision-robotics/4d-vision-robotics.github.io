/* Translate a continuous tolerance request into two constructed rays. */
(function(){
  "use strict";
  const T=ProbeTolerance,$=id=>document.getElementById(id);
  const put=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s;};
  const html=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
  const fmt=(n,d=5)=>String(Number(n.toFixed(d))).replace("-","−");
  const mm=(n,d=6)=>fmt(n,d)+" mm",deg=d=>fmt(d,7)+"°";
  const buttons=[...document.querySelectorAll("[data-case]")];
  const compact=matchMedia("(max-width:550px)");
  let study,graph,disk,printing=false;
  function svg(tag,attrs,label){
    const n=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(label!==undefined)n.textContent=label;
    return n;
  }
  const line=(pts,cls,closed=false)=>svg(closed?"polygon":"polyline",{points:pts.map(p=>p.join(",")).join(" "),class:cls});
  const dot=([cx,cy],r,cls)=>svg("circle",{cx,cy,r,class:cls});
  const word=(x,y,s,anchor="middle")=>svg("text",{x,y,"text-anchor":anchor},s);
  function plot(){
    const c=graph=T.chart(study,compact.matches&&!printing);
    const {W,H,left,right,top,bottom,x,y}=c;
    const g=document.createDocumentFragment();
    $("plot").setAttribute("viewBox","0 0 "+W+" "+H);
    g.append(line(c.area,"allowed",true));
    for(let v=-1;v<=5;v++)g.append(line([[left,y(v)],[right,y(v)]],v===0?"axis":"grid"),word(left-7,y(v)+5,fmt(v),"end"));
    for(let t=0;t<=6;t++)g.append(line([[x(t/2),top],[x(t/2),bottom]],"grid"),word(x(t/2),bottom+23,t/2));
    g.append(word((left+right)/2,H-5,"Angle bound d (degrees)"));
    g.append(line(c.spot,"trace0"),line(c.range,"trace1"),dot(c.cross,4.5,"special"),dot(c.end,4.5,"special"));
    const [u,v]=c.current;
    g.append(line([[u,bottom],[u,top]],"cursor"),line([[left,v],[u,v]],"request"));
    for(const p of c.samples)g.append(dot(p,3,"sample"));
    g.append(dot(c.current,6.25,"current"));
    $("plot").replaceChildren(g);
    put("tag",deg(study.d)+" · "+mm(study.e));
  }
  function dial(){
    const c=disk=T.disk(study);
    const {map,cx,cy,current,spot,range,extent:L}=c;
    const g=document.createDocumentFragment();
    g.append(dot([cx,cy],c.r,"outer"),dot([cx,cy],c.ball,"inner"),
      line([map(-L,0),map(L,0)],"axis"),line([map(0,-L),map(0,L)],"axis"));
    for(let p=0;p<360;p+=15){
      const a=p*Math.PI/180,s=Math.sin(a),v=Math.cos(a);
      g.append(line([map(.96*L*v,.96*L*s),map(L*v,L*s)],"axis"));
    }
    g.append(word(cx,25,"+z"),word(cx,278,"−z"),word(50,cy+5,"−y"),word(300,cy+5,"+y"));
    if(study.e>0){
      g.append(line([[cx,cy],spot],"trace0"),line([[cx,cy],range],"trace1"),
        line([[cx,cy],current],"direction"));
    }
    const [x,y]=range;
    g.append(svg("rect",{x:x-8,y:y-8,width:16,height:16,class:"square"}),
      dot(spot,10.5,"spot"),dot(current,5.5,"current"));
    $("dial").replaceChildren(g);
    put("dial-tag",deg(study.phi));
    put("scale","Outer ring · "+mm(L));
    put("disk-note",study.e===0?"Zero shift. All directions coincide at the center.":"The disk has radius "+mm(study.e,8)+". The outer ring represents "+mm(L)+".");
  }
  function summary(){
    const {d,e,limit:b,grid:g,count}=study;
    const cap=b.allowance;
    put("setup","Angle bound "+deg(d)+" · shift radius "+mm(e,8)+" · direction "+deg(study.phi));
    put("limiter",b.active==="both"?"Both limits bind":b.active==="spot"?"Spot limits the shift":"Travel limits the shift");
    put("status",cap===null?"No feasible radius":b.guaranteed?
      (cap===0?"Only zero shift passes":"All allowed poses pass"):"A failure is possible");
    put("why",cap===null?"The angle interval already contains a failure at zero displacement.":
      cap===0?"Zero displacement just meets the travel limit. Any larger radius includes a failure.":
      Math.abs(e-cap)<1e-12?"The radius is at the inclusive boundary.":
      b.guaranteed?"You could increase the radius by "+mm(cap-e)+" and still satisfy both limits.":
      "The requested radius exceeds the allowance by "+mm(e-cap)+". Inspect the two adverse shifts below.");
    const data=[["Spot margin",mm(b.lateral)],["Travel margin",mm(b.axial)],
      ["Allowed radius",cap===null?"None":mm(cap)],["Max. spot radius",mm(b.maxRadius)],["Max. travel error",mm(b.maxRangeError)]];
    $("details").replaceChildren(...data.map(([key,value])=>{
      const r=html("div","");r.append(html("dt",key),html("dd",value));return r;
    }));
    $("limit").disabled=cap===null;
    $("exceed").disabled=e>4.99;
    put("grid-title",count+" "+(count===1?"angle":"angles")+" · "+(g.guaranteed?"pass":"fail"));
    let info="Test every displacement at each sampled angle from "+deg(-g.d)+" to "+deg(g.d)+". ";
    info+=g.allowance===null?"Even the sampled interval includes an infeasible case. ":
      "Those samples permit a radius of "+mm(g.allowance)+". ";
    put("grid-text",info+(g.guaranteed&&!b.guaranteed?"The grid misses a failure at "+deg(-d)+".":
      d===g.d?"The grid includes both endpoints. The proof shows why this suffices here.":
      "The grid skips the endpoints. The two decisions agree for this request."));
    put("endpoint","Signed angle "+deg(-d)+" · radius "+mm(e)+" · bearing "+deg(study.phi));
    put("compare","At "+deg(-d)+" · lengths in mm");
    put("shift","Your (x, y, z) shift in mm is ("+study.probe.shift.map(n=>fmt(n,6)).join(", ")+").");
    const cases=[["Spot",study.spot],["Travel",study.travel],["Yours",study.probe]];
    $("rows").replaceChildren(...cases.map(([name,t])=>{
      const r=html("tr",""),start=html("th",name);start.scope="row";
      const result=t.ok?"Pass":"Fail";
      const end=html("td",result);end.className=t.ok?"good":"fail";
      r.append(start,html("td",fmt(t.hit.radius,6)),html("td",fmt(t.hit.travel,6)),end);
      return r;
    }));
    const p=study.probe;
    put("meaning",p.ok?(b.guaranteed?"Your shift passes. The separate worst cases show that all allowed shifts pass.":
      "Your shift passes, yet a different allowed direction fails. Compare the two marked shifts."):
      "This direction violates "+p.failures.map(k=>k==="range"?"travel":k).join(" and ")+". One failure disproves the guarantee.");
    const inv=T.inverse(e);
    $("apply").disabled=inv.best===null;
    put("choice",inv.best===null?"Even 0° fails at "+mm(e,8)+".":
      "At "+mm(e,8)+", specify at most "+deg(inv.best)+". The next tick, "+deg(inv.next)+", admits a failed reading.");
    put("query","python3 sizing.py --ball "+e);
    put("cli",study.lines.join("\n"));
  }
  function setSlider(id,stops,value,label){
    const slider=$(id);
    slider.max=stops.length-1;
    slider.value=stops.indexOf(value);
    slider.setAttribute("aria-valuetext",label);
    if(id!=="bearing")put(id+"-out",label);
  }
  function render(d,e,phi){
    study=T.study(d,e,phi);
    setSlider("d",T.angles,d,deg(d));
    setSlider("e",study.eStops,e,mm(e,8));
    setSlider("bearing",study.phiStops,phi,deg(phi));
    buttons.forEach((button,i)=>{
      const [a,b,c]=T.presets[i];
      button.setAttribute("aria-pressed",String(d===a&&e===b&&phi===c));
    });
    summary();plot();dial();
  }
  buttons.forEach((button,i)=>button.addEventListener("click",()=>render(...T.presets[i])));
  $("d").addEventListener("input",()=>render(T.angles[+$("d").value],study.e,study.phi));
  $("e").addEventListener("input",()=>render(study.d,study.eStops[+$("e").value],study.phi));
  const rotate=p=>render(study.d,study.e,p);
  $("bearing").addEventListener("input",()=>rotate(study.phiStops[+$("bearing").value]));
  $("apply").addEventListener("click",()=>{
    const {best}=T.inverse(study.e);
    if(best!==null){
      render(best,study.e,study.phi);
      $("d").focus();
    }
  });
  $("spot").addEventListener("click",()=>rotate(study.d));
  $("travel").addEventListener("click",()=>rotate(90));
  $("limit").addEventListener("click",()=>{
    if(study.limit.allowance!==null)render(study.d,study.limit.allowance,study.phi);
  });
  $("exceed").addEventListener("click",()=>render(study.d,Math.min(5,Number((study.e+.01).toFixed(13))),study.phi));
  function point(evt){
    const m=evt.currentTarget.getScreenCTM();
    if(m)return new DOMPoint(evt.clientX,evt.clientY).matrixTransform(m.inverse());
  }
  $("plot").addEventListener("click",evt=>{
    const p=point(evt);
    if(p)render(...graph.at(p.x,p.y),study.phi);
  });
  $("dial").addEventListener("click",evt=>{
    const p=point(evt);
    if(!p)return;
    const phi=disk.bearing(p.x,p.y);
    if(phi!==null)rotate(phi);
  });
  compact.addEventListener("change",plot);
  window.addEventListener("beforeprint",()=>{printing=true;plot();});
  window.addEventListener("afterprint",()=>{printing=false;plot();});
  render(...T.presets[2]);
  $("experiment").hidden=false;
  $("fallback").hidden=true;
})();
