(() => {
"use strict";
const {data,images}=window.pairClip;
const {poses,tiles,tracks}=data;
const $=id=>document.getElementById(id);
const set=(id,t)=>$(id).textContent=t;
const {cos,sin,hypot,abs}=Math;
const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
const fmt=(x,n=3)=>x===null?"—":x.toFixed(n);
const pair=p=>p?p.map(x=>fmt(x,2)).join(", "):"—";
const ns="http://www.w3.org/2000/svg";
const axes=poses.map(([x,y,z,a,b])=>[
  [cos(a),0,-sin(a)],
  [sin(a)*sin(b),cos(b),cos(a)*sin(b)],
  [sin(a)*cos(b),-sin(b),cos(a)*cos(b)]
]);
const forward=(k,vec)=>[0,1,2].map(i=>dot(vec,axes[k].map(e=>e[i])));
const back=(k,vec)=>axes[k].map(axis=>dot(vec,axis));
function sample(k,mode){
  return tiles.filter(([t,u,v,mm,p])=>k===t&&(mode==="mixed"||mode===p||(mode==="row"&&v===84)));
}
function equations(rows,gain,shift){
  return rows.map(([k,u,v,mm,p])=>{
    const table=p==="table",n=table?1:2,h=table ? .22+shift/1000:2.7,z=gain*mm/1000;
    const [ex,ey,ez]=axes[k];
    return [z*ez[n],z*((u-63.5)*ex[n]+(v-43.5)*ey[n])/100,h-poses[k][n]];
  });
}
function calibrate(rows){
  // Remove the projection onto the first column before fitting the second.
  const A=rows.map(r=>r[0]),B=rows.map(r=>r[1]),h=rows.map(r=>r[2]);
  const aa=dot(A,A),bb=dot(B,B);
  if(aa===0||bb===0)return null;
  const p=dot(A,B)/aa,perp=B.map((b,i)=>b-p*A[i]);
  const energy=dot(perp,perp);
  if(energy<=1e-10*bb)return null;
  const g=dot(perp,h)/energy,s=dot(A,h)/aa-p*g;
  return s>0&&g>0?[s,100*s/g]:null;
}
function rms(rows,[s,f]){
  return 1000*Math.sqrt(rows.reduce((t,[a,b,h])=>t+(a*s+b*100*s/f-h)**2,0)/rows.length);
}
function query(j,k,lens,gain){
  const [u,v,mm,obs]=tracks[j],match=obs[k];
  if(!lens)return {predicted:null,match,r:null};
  const [s,f]=lens,z=s*mm*gain/1000;
  const p=forward(0,[(u-63.5)*z/f,(v-43.5)*z/f,z]);
  const [x,y,d]=back(k,p.map((a,i)=>a+poses[0][i]-poses[k][i]));
  const predicted=[63.5+f*x/d,43.5+f*y/d];
  return {predicted,match,r:match?hypot(...match.map((v,i)=>v-predicted[i])):null};
}
function draw(svg,tag,attr,value){
  const el=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attr))el.setAttribute(k,v);
  if(value!==undefined)el.textContent=value;
  svg.append(el);
  return el;
}
function mark(root,[x,y],predicted=false){
  for(const [stroke,w] of [["#051729",2.1],[predicted?"#ffdf68":"#f9ffff",1.05]]){
    const style={stroke,"stroke-width":w,fill:"none"};
    if(predicted)draw(root,"path",{d:"M"+(x-5)+" "+y+"h10M"+x+" "+(y-5)+"v10",...style});
    else draw(root,"circle",{cx:x,cy:y,r:3.8,...style});
  }
}
function panels(j,k,shown,a){
  const left=$("src-layer"),right=$("dst-layer");
  $("src-pic").style.backgroundImage="url("+images[0]+")";
  $("dst-pic").style.backgroundImage="url("+images[k]+")";
  left.replaceChildren();right.replaceChildren();
  for(const [,u,v] of shown)draw(left,"rect",{x:u-1.2,y:v-1.2,width:2.4,height:2.4,fill:"#106381",stroke:"#fff","stroke-width":.4});
  mark(left,tracks[j]);
  if(a.match&&a.predicted){
    for(const [color,w] of [["#102233",1.5],["#ffdf68",.7]]){
      draw(right,"line",{x1:a.predicted[0],y1:a.predicted[1],x2:a.match[0],y2:a.match[1],stroke:color,"stroke-width":w});
    }
  }
  if(a.match)mark(right,a.match);
  if(a.predicted)mark(right,a.predicted,true);
}
function timeline(points,k,tau){
  const svg=$("residuals");
  svg.replaceChildren();
  const x=i=>51+19*(i-1),top=22,bottom=146;
  const peak=Math.max(tau,...points.map(q=>q.r||0));
  const cap=[.1,.25,.5,1,2,5,10,20,40,80,120].find(c=>c>peak)||160;
  const y=r=>bottom-(bottom-top)*r/cap;
  function stroke(x1,y1,x2,y2,color="#405d74",width=1,dash="none"){
    draw(svg,"line",{x1,y1,x2,y2,stroke:color,"stroke-width":width,"stroke-dasharray":dash});
  }
  const text=(x,y,t,anchor)=>draw(svg,"text",{x,y,"text-anchor":anchor,fill:"#e6f1fa","font-size":13},t);
  for(const v of [0,cap/2,cap]){
    text(40,y(v)+4,String(v),"end");stroke(46,y(v),420,y(v));
  }
  for(const i of [1,5,10,15,20])text(x(i),168,String(i),"middle");
  stroke(46,y(tau),420,y(tau),"#ffbe82",1.6,"5 4");
  stroke(x(k),13,x(k),150,"#b7d4e3",1.5);
  let prev=null;
  points.forEach((q,i)=>{
    if(q.r===null){
      text(x(i+1),87,"×","middle");
      prev=null;
    }else{
      if(prev!==null)stroke(x(i),y(prev),x(i+1),y(q.r),"#9cddfa",2.3);
      draw(svg,"circle",{cx:x(i+1),cy:y(q.r),r:i+1===k?5:3.5,fill:q.r>tau?"#ffbe82":"#a4e6ed",stroke:"#0b273b"});
      prev=q.r;
    }
  });
}
function update(){
  const mode=$("planes").value,k=+$("end").value,j=+$("pick").value;
  const shift=+$("shift").value,gain=+$("gain").value/100,tau=+$("tau").value/10;
  const fit=$("usefit").checked;
  const rays=sample(0,mode),train=equations(rays,gain,shift),test=equations(sample(20,"mixed"),gain,0);
  const estimated=calibrate(train);
  const lens=fit?estimated:[1,118];
  for(const [name,value] of Object.entries({end:k+" · "+(k/10).toFixed(1)+" s",shift:shift+" mm",gain:gain.toFixed(2)+" ×",tau:tau.toFixed(1)+" px"})){
    set(name+"-read",value);$(name).setAttribute("aria-valuetext",value);
  }
  set("fit-note",rays.length+" fitting rays. "+(estimated?"Two independent columns.":"One independent column. A single table row cannot separate scale from focal length.")+
       (fit?(lens?" Using fitted parameters.":" Motion estimates are unavailable."):" Using nominal scale and focal length."));
  set("scale",lens?fmt(lens[0],6):"—");
  set("focal",lens?fmt(lens[1]):"—");
  set("train",lens?fmt(rms(train,lens)):"—");
  set("test",lens?fmt(rms(test,lens)):"—");
  const A=train.map(r=>r[0]),B=train.map(r=>r[1]);
  const separation=Math.max(0,1-dot(A,B)**2/(dot(A,A)*dot(B,B)));
  set("rank","Column separation (squared sine) = "+fmt(separation,6)+". A value of zero means the two columns carry just one independent constraint.");
  const split=["wall","table"].map(m=>lens?rms(equations(sample(20,m),gain,0),lens):null);
  set("separate",lens?"Wall RMS "+fmt(split[0])+" mm. Table RMS "+fmt(split[1])+" mm.":"Use a valid calibration to compute the two test errors.");
  const records=tracks.map((t,index)=>Array.from({length:20},(_,i)=>query(index,i+1,lens,gain)));
  const series=records[j],q=series[k-1];
  const [u,v,mm]=tracks[j];
  panels(j,k,rays,q);
  set("source",u+", "+v+" · "+mm+" mm");
  set("dst-name","Frame "+k+" · Target");
  set("prediction",pair(q.predicted));set("observation",pair(q.match));
  set("residual",fmt(q.r));
  set("decision",!lens?"No fit":q.match?(q.r>tau?"Flag":"Quiet"):"Missing");
  set("status",!lens?"Collect another scanline or include the wall.":!q.match?
     "The target point is hidden. A static prediction alone cannot establish motion.":
     "The image moved "+hypot(q.match[0]-u,q.match[1]-v).toFixed(3)+" px. After compensating the camera, "+fmt(q.r)+" px remain. "+
     (q.r>tau?"The residual exceeds the threshold.":"The residual is at or below the threshold."));
  $("chart-area").hidden=!lens;
  if(lens)timeline(series,k,tau);
  set("sequence",series.map((p,i)=>(i+1)+" · "+(p.r===null?"—":fmt(p.r))).join(" / "));
  const values=[0,0,0,0,0];
  records.forEach((row,index)=>row.forEach(p=>{
    if(!p.match)values[4]++;
    else if(lens)values[(index<3?0:2)+(p.r>tau?0:1)]++;
  }));
  values.forEach((n,i)=>set("n"+i,lens||i===4?n:"—"));
  set("command","python3 reproject.py"+(fit?" --fit":"")+" --planes "+mode+" --gain "+gain.toFixed(2)+" --survey "+shift+" --track "+j+" --frame "+k+" --threshold "+tau.toFixed(1));
}
for(const el of document.querySelectorAll("#paired input,#paired select"))el.addEventListener("input",update);
for(const button of document.querySelectorAll("#paired button[data-mode]")){
  button.addEventListener("click",()=>{
    const [mode,shift,gain,t,k]=button.dataset.mode.split(",");
    $("planes").value=mode;$("shift").value=shift;$("gain").value=gain;
    $("pick").value=t;$("end").value=k;$("usefit").checked=true;$("tau").value=10;
    update();
  });
}
update();
$("model").hidden=false;
})();
