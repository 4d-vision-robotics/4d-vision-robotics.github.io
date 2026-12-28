// Two calibrated screen observations. All screen distances in mm and all angles in radians.
"use strict";
const radToDeg=180/Math.PI;
function yaw(u,f){
  return Math.atan(u/600)-Math.atan(u/f);
}
function design(u,z,n){
  // Rows of the forward Jacobian at f=600, yaw=0. The second uncertainty is 1/sqrt(n).
  const a=-1000*120/(600*600), b=1000*(1+(120/600)**2);
  const c=-z*u/(600*600), d=z*(1+(u/600)**2);
  const p=1500*360/(600*600), q=1500*(1+(360/600)**2);
  if(u===120)return null;
  const det=a*d-b*c;
  const g=(p*d-q*c)/det, h=(q*a-p*b)/det;
  return {
    focal:Math.hypot(d,b/Math.sqrt(n))/Math.abs(det),
    angle:radToDeg*Math.hypot(c,a/Math.sqrt(n))/Math.abs(det),
    probe:Math.hypot(g,h/Math.sqrt(n)),g,h
  };
}

if(typeof module!=="undefined")module.exports={yaw,design};
if(typeof document!=="undefined"){
  const $=id=>document.getElementById(id);
  const fields=["pixel","depth","repeats","focal"].map($);
  const fixed=(v,n=3)=>v.toFixed(n).replace(/^-0\.000$/,"0.000");
  const signed=(v,n=3)=>(v>=0.5*10**(-n)?"+":"")+fixed(v,n);
  const put=(id,v)=>{$(id).textContent=v;};
  const series=(a,b,step)=>Array.from({length:Math.floor((b-a)/step)+1},(_,i)=>a+i*step);
  const line=(x,y,X,Y,k="guide")=>'<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" class="'+k+'"/>';
  const label=(x,y,s,anchor="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+s+'</text>';
  const dot=(x,y,k)=>'<circle cx="'+x+'" cy="'+y+'" r="4" class="'+k+'"/>';
  const path=(points,k)=>'<polyline points="'+points.map(p=>p.join(",")).join(" ")+'" class="'+k+'"/>';
  function base(xt,yt,x,y,xTitle,yTitle){
    let html=label(10,16,yTitle,"start");
    for(const v of yt)html+=line(46,y(v),320,y(v))+label(39,y(v)+5,String(v),"end");
    for(const v of xt)html+=line(x(v),36,x(v),192)+label(x(v),218,String(v));
    return html+label(184,241,xTitle);
  }
  function curves(u,f){
    const x=t=>46+274*(t-420)/480, y=a=>114-7.8*a*radToDeg;
    let s=base([420,540,660,780,900],[10,5,0,-5,-10],x,v=>y(v/radToDeg),"Focal length (px)","Required yaw (degrees)");
    const track=v=>series(420,900,3).map(t=>[x(t),y(yaw(v,t))]);
    s+=line(x(f),36,x(f),192,"cursor")+path(track(120),"one")+path(track(u),"two");
    s+=dot(x(f),y(yaw(120,f)),"mark-a")+dot(x(f),y(yaw(u,f)),"mark-b");
    $("yaw-plot").innerHTML=s;
  }
  function sweep(u,z,n){
    const x=v=>46+274*(v+300)/600,y=d=>192-39*(1+Math.log10(d));
    let s=base([-300,-150,0,150,300],[.1,1,10,100,1000],x,y,"Second pixel (px)","Probe SD (mm, log scale)");
    const rows=series(-300,300,10).map(v=>({v,model:design(v,z,n)}));
    const pathFor=list=>path(list.map(r=>[x(r.v),y(r.model.probe)]),"one");
    s+=line(46,y(3),320,y(3),"two")+line(x(120),36,x(120),192,"gap");
    s+=pathFor(rows.filter(r=>r.v<120))+pathFor(rows.filter(r=>r.v>120));
    const m=design(u,z,n);
    s+=line(x(u),36,x(u),192,"cursor");
    if(m)s+=dot(x(u),y(m.probe),"mark-b");
    $("error-plot").innerHTML=s;
    const regular=rows.filter(r=>r.model);
    const passed=regular.filter(r=>r.model.probe<=3).length;
    const best=regular.reduce((a,b)=>a.model.probe<b.model.probe?a:b);
    const summary=passed+" of 60 full-rank choices meet the 3 mm planning target. The smallest predicted SD on this grid is "+fixed(best.model.probe)+" mm at "+best.v+" px.";
    put("grid-summary",summary);
    $("error-plot").setAttribute("aria-label",summary+" The repeated bearing at 120 px is singular. "+(m?"Selected SD "+fixed(m.probe)+" mm.":"No unique fit at this selection."));
    $("grid-body").innerHTML=rows.map(r=>'<tr'+(r.v===u?' class="active"':'')+'><th scope="row">'+r.v+(r.v===u?" · chosen":"")+'</th><td>'+(r.model?fixed(r.model.focal):"—")+'</td><td>'+(r.model?fixed(r.model.probe):"—")+'</td><td>'+(r.model?(r.model.probe<=3?"Yes":"No"):"Rank 1")+'</td></tr>').join("");
  }
  function update(){
    const [u,z,n,f]=fields.map(input=>Number(input.value));
    const m=design(u,z,n),a=yaw(120,f),b=yaw(u,f);
    const mismatch=z*(Math.tan(Math.atan(u/f)+a)-u/600);
    const values=[u+" px",z+" mm",n+(n===1?" reading":" readings"),f+" px"];
    fields.forEach((input,i)=>{
      put(input.id+"-val",values[i]);
      input.setAttribute("aria-valuetext",values[i]);
    });
    put("probe",m?fixed(m.probe)+" mm":"Unknown");
    put("sigma-f",m?fixed(m.focal)+" px":"Unknown");
    put("sigma-y",m?fixed(m.angle,4)+"°":"Unknown");
    const result=m?"Rank 2. "+(m.probe<=3?"Meets":"Exceeds")+" the 3 mm SD target. A fixed +2 mm offset on the second screen would shift the probe by approximately "+signed(2*m.h)+" mm.":"Rank 1. Both measurements constrain the same angle. Changing the range or repeating the reading cannot remove the ambiguity.";
    put("result",result);
    const desc="At "+f+" px, ray A needs "+signed(a*radToDeg)+"° and ray B needs "+signed(b*radToDeg)+"°. Using A’s yaw gives a signed miss of "+signed(mismatch)+" mm on B.";
    put("fit-summary",desc);
    $("yaw-plot").setAttribute("aria-label",desc+" "+(m?"The curves cross once, at 600 px and zero yaw.":"The curves coincide for all displayed focal lengths."));
    curves(u,f);
    sweep(u,z,n);
    put("command","python3 raystudy.py --pixel "+u+" --depth "+z+" --repeats "+n+" --trials 2000");
  }
  fields.forEach(el=>el.addEventListener("input",update));
  for(const button of document.querySelectorAll("#presets button")){
    button.addEventListener("click",()=>{
      const values=button.dataset.set.split(",");
      fields.forEach((input,i)=>input.value=values[i]);
      update();
    });
  }
  update();
  $("live").hidden=false;
}
