/* Optical inspection controls. Measurements are computed before drawing. */
(function(){
  "use strict";
  const H=Hinge,P=HingeProbe,V=ProbeView;
  const $=id=>document.getElementById(id);
  const put=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  const fmt=(v,d=4)=>(abs(v)<.5*10**(-d)?0:v).toFixed(d);
  const abs=Math.abs;
  const short=v=>Number(fmt(v,5)).toString().replace("-","−");
  const mm=(x,d=4)=>fmt(x,d)+" mm";
  const vector=(xyz,d=2)=>xyz.map(x=>fmt(x,d)).join(", ");
  const labelAngle=d=>d===P.second?"8.79741°":short(d)+"°";
  let current;
  function svg(tag,attr,t){
    const e=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(attr))e.setAttribute(k,v);
    if(t!==undefined)e.textContent=t;
    return e;
  }
  const path=(pts,cls,closed=false)=>svg(closed?"polygon":"polyline",{points:pts.map(p=>p.join(",")).join(" "),class:cls});
  const disc=([cx,cy],r,cls)=>svg("circle",{cx,cy,r,class:cls});
  const text=(x,y,s,cls="",anchor="middle")=>svg("text",{x,y,"text-anchor":anchor,class:cls},s);
  const diamond=([x,y],d,cls)=>path([[x-d,y],[x,y-d],[x+d,y],[x,y+d]],cls,true);
  function side(t){
    const q=V.side(t),g=document.createDocumentFragment();
    const right=22+20*q.scale;
    g.append(path(q.top,"plate",true),path(q.proposal,"proposed",true),
       disc(q.pivot,9,"hinge"),disc(q.pivot,3,"bolt"),
       disc(q.nominal,10,"target"),path(q.range,"window",true),
       path(q.cap1,"end"),path(q.cap2,"end"),path([q.head,q.aim],"extent"),
       path([q.head,q.tip],t.hit?"beam":"invalid"));
    if(q.arrow.length)g.append(path(q.arrow,"arrow",true));
    g.append(disc(q.head,9,"origin"),diamond(q.aim,10,"intended"));
    if(q.spot)g.append(disc(q.spot,5,"landed"));
    const x=q.pivot[0],y=q.pivot[1];
    g.append(text(x-16,t.delta<0?y-44:y+30,"Hinge","","end"),
      path([[22,29],[22,37],[right,37],[right,29]],"ruler"),
      text(Math.max(47,(right+22)/2),24,"20 mm"),
      text(615,25,"+z","","end"),text(615,75,"+y","","end"),
      path([[573,24],[573,48],[606,48]],"ruler"),
      path([[568,30],[573,22],[578,30]],"ruler"),
      path([[600,43],[608,48],[600,53]],"ruler"));
    $("side").replaceChildren(g);
    put("side-tag",t.hit?"Travel "+mm(t.hit.travel,4):"No forward hit");
  }
  function face(t){
    const f=V.face(t),g=document.createDocumentFragment();
    const r=f.radius;
    g.append(svg("rect",{x:49,y:27,width:222,height:222,class:"box"}),
       disc(f.center,4.81*f.scale,"ink"),
       path([f.map(-r,0),f.map(r,0)],"cross"),
       path([f.map(0,-r),f.map(0,r)],"cross"),
       disc(f.center,4*f.scale,"limit"),
       text(160,19,"+y"),text(279,143,"+x","","start"),
       text(49,269,"−"+r,"","start"),text(160,269,"0"),text(271,269,"+"+r,"","end"));
    for(const y of [-4,4]){
      const [x,v]=f.map(-r,y);
      g.append(text(x-6,v+5,y<0?"−4":"+4","","end"),path([[x,v],[x+6,v]],"ruler"));
    }
    if(t.hit){
      g.append(path([f.center,f.spot],"radius"),disc(f.center,4,"center"),disc(f.spot,7,"landed"));
    }else g.append(text(160,143,"No reading","missing"));
    $("face").replaceChildren(g);
    $("face").classList.toggle("inactive",!t.hit);
    put("face-tag","±"+r+" mm");
    put("touch-note",t.hit?"Select a spot here or adjust x and y above. The dashed circle is the 4 mm limit.":
      "The head is behind the printed face. Increase the opening error to bring it back above the lid.");
  }
  function list(id,entries){
    $(id).replaceChildren(...entries.map(([name,value])=>{
      const tr=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=name;dd.textContent=value;tr.append(dt,dd);return tr;
    }));
  }
  function evaluate(t){
    const h=t.hit;
    const grades=[
      ["spot","Spot",h&&mm(h.radius),"≤ 4 mm"],
      ["range","Travel",h&&mm(h.travel),"40–50 mm"],
      ["tilt","Incidence",h&&fmt(h.tilt)+"°","≤ 6°"]];
    const failed=grades.filter(g=>t.failures.includes(g[0])).map(g=>g[1].toLowerCase());
    $("scores").replaceChildren(...grades.map(([key,title,value,limit])=>{
      const r=document.createElement("div"),name=document.createElement("span"),
            b=document.createElement("b"),p=document.createElement("span");
      const state=!h?"Unavailable":t.failures.includes(key)?"Fail":"Pass";
      r.dataset.result=state;
      name.textContent=title+" · "+state;b.textContent=value??"—";p.textContent=limit;
      r.append(name,b,p);return r;
    }));
    put("reason",!h?"No reading":t.ok?"All three pass":"Failed · "+failed.join(" + "));
    put("status",!h?"The ray starts behind the face":t.ok?"The reading qualifies":
       h.radius<1e-8?"Centered, but outside tolerance":failed.length>1?"Multiple limits exceeded":
       failed[0]==="travel"?(h.travel<40?"Travel is too short":"Travel is too long"):
       failed[0]==="spot"?"The beam misses the disk":"The angle is too steep");
    put("caption",!h?"The beam has no forward intersection from the printed side. A dash means no measurement.":
      "The aim point is "+mm(t.aimError)+" from the true stud in space. The spot on the plane is "+mm(h.radius)+" from its center.");
  }
  function record(t){
    const f=H.frame(t.k),obs=f.observe(H.targets.stud);
    const view=obs.state==="visible"?"The original camera sees the stud.":obs.state==="self"?
      "The lid hides its own outer stud.":"The post blocks the stud.";
    put("camera",view+" Actual opening "+fmt(f.angle/H.rad,2)+"°.");
    put("frame-note","Frame "+t.k+" at "+fmt(f.time,2)+" s.");
    list("world",[["Stud · mm",vector(t.target)],["Head · mm",vector(t.origin)],
      ["Outward vector",vector(t.outward,3)],["Head error",mm(t.headError)]]);
    $("scene").href="index.html?point=stud&frame="+t.k;
    put("local","The hinge is at the origin. The true stud is at (60, −104, 8) mm.");
    list("values",[["Head · mm",vector(t.originL)],["Outward vector",vector(t.axisL,3)],
      ["Spot Δx",t.hit?mm(t.hit.dx):"Unavailable"],["Spot Δy",t.hit?mm(t.hit.dy):"Unavailable"]]);
    put("placement","Proposed opening "+fmt(f.angle/H.rad+t.delta,3)+"°. "+
      (f.angle/H.rad+t.delta<0||f.angle/H.rad+t.delta>100?"This stress test leaves the normal 0–100° program.":""));
    put("cli",P.commandLine(t));
    $("permalink").href=V.url(t);
  }
  const buttons=[...document.querySelectorAll("button[data-case]")];
  function select(q){
    const {k,delta,shift}=V.valid(q.k,q.delta,q.shift);
    const t=current=P.trial(k,delta,shift);
    for(const [key,v,label] of [["angle",V.angles.indexOf(delta),labelAngle(delta)],
      ...["x","y","z"].map((key,i)=>[key,shift[i],short(shift[i])+" mm"]),
      ["frame",k,k+" / 80"]]){
      $(key).value=v;put(key+"-v",label);$(key).setAttribute("aria-valuetext",label);
    }
    buttons.forEach((b,i)=>{
      const p=V.presets[i];
      b.setAttribute("aria-pressed",String(p.k===k&&p.delta===delta&&p.shift.every((v,j)=>v===shift[j])));
    });
    $("zero").disabled=shift.every(v=>v===0);
    put("setup","Frame "+k+" · opening error "+labelAngle(delta)+" · head shift ("+vector(shift)+") mm");
    side(t);face(t);evaluate(t);record(t);
    $("invalid").hidden=true;
  }
  function controls(){
    select({k:Number($("frame").value),delta:V.angles[Number($("angle").value)],
      shift:["x","y","z"].map(id=>Number($(id).value))});
  }
  for(const key of ["angle","frame","x","y","z"])$(key).oninput=controls;
  buttons.forEach((b,i)=>b.onclick=()=>select(V.presets[i]));
  $("hidden").onclick=()=>select({...current,k:40});
  $("reset").onclick=()=>select({...current,k:0});
  $("zero").onclick=()=>select({...current,shift:[0,0,0]});
  $("face").addEventListener("click",ev=>{
    const m=$("face").getScreenCTM();
    if(!m)return;
    const point=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(m.inverse());
    const r=V.move(current,point.x,point.y);
    if(!r)return;
    select({...current,shift:r.shift});
    if(r.limited)put("touch-note","The requested shift exceeds 8 mm. The nearest allowed shift is shown.");
  });
  const fromURL=V.parse(location.search);
  select(fromURL||V.initial);
  $("invalid").hidden=!!fromURL;
  $("fallback").hidden=true;$("experiment").hidden=false;$("measure-link").hidden=false;
})();
