(() => {
"use strict";
const $=id=>document.getElementById(id);
const W=128,H=88,F=118,P=-.145;
const {sin,cos,abs,floor,max,min}=Math;
const add=(x,y)=>x.map((v,i)=>v+y[i]);
const sub=(x,y)=>x.map((v,i)=>v-y[i]);
const yaw=(a,[x,y,z])=>[cos(a)*x+sin(a)*z,y,-sin(a)*x+cos(a)*z];
const pitch=(a,[x,y,z])=>[x,cos(a)*y-sin(a)*z,sin(a)*y+cos(a)*z];
function world(k){
  const t=k/10-1;
  const eye=[.12*t,-.22,.035*cos(2*t)];
  const boxes=[
    {name:"part",o:[.49*t,.04,1.66],a:.42*t,h:[.24,.18,.14]},
    {name:"screen",o:[.046-.32*t,-.01,1.10],a:-.18+.2*t,h:[.115,.23,.07]}
  ];
  for(const b of boxes)b.origin=yaw(-b.a,sub(eye,b.o));
  return {eye,boxes,a:-.16*t};
}
function material(name,face,[x,y,z]){
  if(name==="part"){
    if(face===2&&z<0){
      const r=x*x+y*y;
      if(r<.019**2||(r>.052**2&&r<.066**2))return [255,247,207];
      if(abs(y)<.006||abs(x)<.006)return [165,57,16];
    }
    return [[166,60,23],[255,184,96],[230,102,43]][face];
  }
  if(face===2&&abs(y)<.172&&abs(x)<.088)
    return floor((x-y)*19)%2?[81,180,209]:[44,138,173];
  return [[18,74,104],[127,207,224],[25,107,147]][face];
}
function trace(s,u,v){
  const d=yaw(s.a,pitch(P,[(u-63.5)/F,(v-43.5)/F,1]));
  const [ox,oy,oz]=s.eye;
  const table=d[1]>0?(.22-oy)/d[1]:Infinity,wall=(2.7-oz)/d[2];
  let z=min(table,wall),name=table<wall?"table":"wall";
  const x=ox+z*d[0],y=oy+z*d[1];
  let color=name==="table"?((floor(5*x)+floor(5*(oz+z*d[2])))%2?[185,199,199]:[209,216,211]):
    (min(abs(5*x-Math.round(5*x)),abs(5*y-Math.round(5*y)))<.024?[188,201,207]:[230,237,238]);
  for(const b of s.boxes){
    const dir=yaw(-b.a,d);
    let lo=0,hi=Infinity,face=-1;
    for(let i=0;i<3;i++){
      const pos=b.origin[i],slope=dir[i],size=b.h[i];
      if(abs(slope)<1e-12){if(abs(pos)>size)hi=-1;continue}
      const x=(-size-pos)/slope,y=(size-pos)/slope;
      if(min(x,y)>lo){lo=min(x,y);face=i}
      hi=min(hi,max(x,y));
    }
    if(lo<=hi&&lo>0&&lo<z){
      z=lo;
      name=b.name;
      color=material(name,face,b.origin.map((a,i)=>a+dir[i]*z));
    }
  }
  return {z:z*1000,name,color};
}
const scenes=Array.from({length:21},(_,k)=>world(k));
function sample(s,offset){
  const b=s.boxes[0];
  const p=add(b.o,yaw(b.a,[offset/1000,0,-b.h[2]]));
  const [x,y,z]=pitch(-P,yaw(-s.a,sub(p,s.eye)));
  const u=63.5+F*x/z,v=43.5+F*y/z,i=floor(u),j=floor(v);
  const a=u-i,c=v-j;
  const corners=[0,1,2,3].map(n=>{
    const dx=n%2,dy=n>>1;
    return {u:i+dx,v:j+dy,z:Math.round(trace(s,i+dx,j+dy).z),w:(dx?a:1-a)*(dy?c:1-c)};
  });
  const actual=trace(s,u,v);
  const zs=corners.filter(row=>row.w>0).map(row=>row.z);
  return {u,v,z:z*1000,corners,actual,visible:abs(actual.z-z*1000)<.00001,
    span:max(...zs)-min(...zs),nearest:corners[+(a>=.5)+2*(c>=.5)].z,
    bilinear:corners.reduce((sum,row)=>sum+row.z*row.w,0)};
}
const grid=scenes.map(s=>Array.from({length:41},(_,i)=>sample(s,i*10-200)));
const frames=new Map();
function render(k){
  if(frames.has(k))return frames.get(k);
  const image=new ImageData(W,H),depth=new ImageData(W,H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=(y*W+x)*4,hit=trace(scenes[k],x,y);
    image.data.set([...hit.color,255],i);
    const intensity=Math.round(min(245,max(20,265-(Math.round(hit.z)-700)*.12)));
    depth.data.set([intensity,intensity,intensity,255],i);
  }
  frames.set(k,[image,depth]);
  return frames.get(k);
}
function shown(z){return z===null?"—":z.toFixed(2)}
function action(q,z,tol){return z===null?"Defer":abs(q.z-z)<=tol?"Accept":"Reject"}
function values(q,limit){return [q.nearest,q.bilinear,q.span>limit?null:q.bilinear]}
function draw(k,q){
  const pair=render(k);
  for(const [i,id] of ["color","depth"].entries()){
    const canvas=$(id);
    canvas.getContext("2d").putImageData(pair[i],0,0);
    const mark=canvas.parentNode.querySelector(".target");
    mark.style.left=((q.u+.5)*100/W)+"%";
    mark.style.top=((q.v+.5)*100/H)+"%";
  }
  const zoom=$("zoom");
  zoom.replaceChildren();
  const ns="http://www.w3.org/2000/svg";
  const put=(tag,attr,txt)=>{
    const el=document.createElementNS(ns,tag);
    for(const [key,val] of Object.entries(attr))el.setAttribute(key,val);
    if(txt)el.textContent=txt;
    zoom.append(el);
  };
  const i=floor(q.u),j=floor(q.v);
  put("rect",{x:68,y:50,width:146,height:146,stroke:"#98b7cb",fill:"#18354a"});
  q.corners.forEach(p=>{
    const x=68+(p.u-i)*146,y=50+(p.v-j)*146;
    put("circle",{cx:x,cy:y,r:6,fill:"#94ddff"});
    put("text",{x,y:y+(p.v===j?-28:25),fill:"white","text-anchor":"middle"},p.z+" mm");
    put("text",{x,y:y+(p.v===j?-11:42),fill:"#aad6ef","text-anchor":"middle"},(100*p.w).toFixed(1)+"%");
  });
  const x=68+(q.u-i)*146,y=50+(q.v-j)*146;
  put("circle",{cx:x,cy:y,r:8,fill:"none",stroke:"#ffe175","stroke-width":2.5});
  put("path",{d:"M"+(x-12)+" "+y+"h24M"+x+" "+(y-12)+"v24",stroke:"#ffe175","stroke-width":1.5});
}
function update(){
  const k=+$("k").value,offset=+$("offset").value,tol=+$("tol").value,limit=+$("limit").value;
  const q=grid[k][(offset+200)/10];
  for(const [id,s] of [["k",k+" · "+(k/10).toFixed(1)+" s"],["offset",offset+" mm"],["tol",tol+" mm"],["limit",limit+" mm"]]){
    $(id).setAttribute("aria-valuetext",s);
    $(id+"-value").textContent=s;
  }
  draw(k,q);
  $("uv").textContent=q.u.toFixed(3)+", "+q.v.toFixed(3);
  $("model").textContent=shown(q.z)+" mm";
  $("span").textContent=q.span+" mm";
  $("neighborhood").textContent=q.corners.map(p=>"("+p.u+", "+p.v+") gives "+p.z+" mm at "+(100*p.w).toFixed(2)+"%").join(". ")+".";
  const estimates=values(q,limit);
  const decisions=estimates.map(z=>action(q,z,tol));
  for(let i=0;i<3;i++){
    $("z"+i).textContent=shown(estimates[i]);
    $("out"+i).textContent=decisions[i];
  }
  $("summary").textContent="At frame "+k+" the candidate depth is "+shown(q.z)+" mm. Nearest and bilinear sampling "+
    (decisions[0]===decisions[1]?"agree.":"disagree.")+" The guarded method "+({Accept:"accepts.",Reject:"rejects.",Defer:"defers because the active span exceeds "+limit+" mm."})[decisions[2]];
  $("label").textContent=(q.visible?"Visible. The orange part":"Hidden. The blue screen")+" is first along the continuous ray at "+shown(q.actual.z)+" mm. "+(q.visible?"Rejecting loses a visible point.":"Accepting would report a hidden point.");
  const subset=$("scope").checked?grid.flat():grid.map(row=>row[(offset+200)/10]);
  const rows=[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]];
  let visible=0;
  for(const item of subset){
    visible+=item.visible;
    values(item,limit).forEach((v,i)=>{
      const d=action(item,v,tol),index=d==="Defer"?4:d==="Accept"?(item.visible?0:1):(item.visible?2:3);
      rows[i][index]++;
    });
  }
  rows.forEach((row,i)=>{
    [...$("counts"+i).querySelectorAll("td")].forEach((cell,j)=>cell.textContent=row[j]);
  });
  $("denominator").textContent=subset.length+" queries · "+visible+" visible · "+(subset.length-visible)+" hidden";
  $("command").textContent="python3 raster.py --frame "+k+" --offset "+offset+" --limit "+limit+" --tolerance "+tol+($("scope").checked?" --grid":"");
}
function snapshot(){
  const k=+$("k").value,x=+$("offset").value,q=grid[k][(x+200)/10];
  const root=document.createElementNS("http://www.w3.org/2000/svg","svg");
  const put=(tag,attrs={},value="")=>{
    const el=document.createElementNS(root.namespaceURI,tag);
    for(const [name,v] of Object.entries(attrs))el.setAttribute(name,v);
    if(value)el.textContent=value;
    root.append(el);return el;
  };
  root.setAttribute("viewBox","0 0 1120 750");
  root.setAttribute("width","1120");root.setAttribute("height","750");
  root.setAttribute("role","img");root.setAttribute("font-family","system-ui,sans-serif");
  const title="Depth at the edge · Frame "+k+" at "+(k/10).toFixed(1)+" s · Local x "+x+" mm";
  put("title",{},title);
  put("desc",{},$("summary").textContent+" "+$("neighborhood").textContent+" "+$("label").textContent);
  put("rect",{width:1120,height:750,fill:"#fcfcf9"});
  function line(x,y,t,size=20,bold=false,color="#132f46"){
    put("text",{x,y,"font-size":size,"font-weight":bold?680:440,fill:color},t);
  }
  line(36,40,title,26,true);
  for(const [i,id] of ["color","depth"].entries()){
    const left=36+536*i,rx=left+4*(q.u+.5),ry=98+4*(q.v+.5);
    line(left,81,i?"Optical depth · Near is light":"RGB · Ring marks predicted pixel",20,true);
    put("image",{href:$(id).toDataURL("image/png"),x:left,y:98,width:512,height:352,style:"image-rendering:pixelated"});
    for(const [stroke,sw] of [["#0f2538",7],["#ffe674",3]]){
      put("circle",{cx:rx,cy:ry,r:14,fill:"none",stroke,"stroke-width":sw});
    }
  }
  line(36,490,"Pixel ("+$("uv").textContent+")    ·    Predicted "+$("model").textContent+"    ·    Span "+q.span+" mm",21,true);
  line(36,529,"Samples in row order (mm)    "+q.corners.map(p=>p.z+" × "+p.w.toFixed(4)).join("   +   "),18);
  line(36,568,"Tolerance "+$("tol").value+" mm    ·    Span limit "+$("limit").value+" mm    ·    First hit on "+q.actual.name+" at "+q.actual.z.toFixed(2)+" mm",19);
  put("rect",{x:36,y:595,width:1048,height:89,rx:7,fill:"#e5eff2"});
  ["Nearest","Bilinear","Guarded"].forEach((name,i)=>{
    const z=$("z"+i).textContent;
    line(56+348*i,628,name+" · "+$("out"+i).textContent,19,true);
    line(56+348*i,662,z==="—"?"No estimate":z+" mm",21);
  });
  line(36,722,"4D Vision for Robotics    /    Synthetic RGB-D clip    /    128 × 88 pixel centers    /    Evaluation overlay",17,false,"#3a5d72");
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)],{type:"image/svg+xml"}));
  const link=document.createElement("a");
  link.download="depth-frame-"+k+"-x"+x+".svg";link.href=url;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$("save").addEventListener("click",snapshot);
for(const el of document.querySelectorAll("#raster input"))el.addEventListener("input",update);
for(const b of document.querySelectorAll("#raster button[data-pair]"))b.addEventListener("click",()=>{
  const [k,o]=b.dataset.pair.split(",");
  $("k").value=k;$("offset").value=o;
  if(b.id==="reset"){$("tol").value=12;$("limit").value=30;$("scope").checked=true}
  update();
});
update();
$("live").hidden=false;
})();
