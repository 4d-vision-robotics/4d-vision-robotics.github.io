(() => {
"use strict";
const $=id=>document.getElementById(id),set=(id,s)=>$(id).textContent=s;
const M=60;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mul=(k,p)=>[k*p[0],k*p[1]];
const norm=p=>Math.hypot(...p);
const dist=(a,b)=>norm(sub(a,b));
const dot=p=>p[0]*p[0]+p[1]*p[1];
const zeros=()=>[0,0];
const num=(n,places=2)=>n.toFixed(places);
const txt=p=>"("+p.map(v=>num(v,1)).join(", ")+")";
const bits=i=>[0,1,2].map(b=>i&(1<<b)?"ABC"[b]:"").join("")||"None";
const colors=["#879fb1","#ffb77d","#a0b5ff","#62e5d0"];
const methods=["Odometry","Online","All links","Capped"];
function experiment(bias,bend,offset,copies,cap){
  const raw=[zeros()],truth=[zeros()];
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]],wobble=[[0,1],[0,-1],[1,0],[-1,0]];
  for(let i=0;i<120;i++){
    const side=Math.floor((i%M)/15),sg=i<M?1:-1;
    const delta=mul(100*sg,dirs[side]);
    const sensor=add(mul(bias,i<M?[1,.5]:[.6,-.3]),mul(sg*bend,wobble[side]));
    raw.push(add(raw[i],add(delta,sensor)));
    truth.push(add(truth[i],delta));
  }
  const d1=raw[M],d2=sub(raw[120],raw[M]);
  const links=[zeros(),zeros(),[offset,0]],weights=[1,1,copies];
  function solve(mask){
    const [u,v,w]=weights.map((k,i)=>mask&(1<<i)?k:0);
    // Solve in terms of p60 and p120 directly, unlike the Python lap formulation.
    const t=1/M+u,l=1/M+v;
    const g=add(mul(1/M,d1),mul(u,links[0]));
    const h=add(mul(1/M,d2),mul(v,links[1]));
    const b1=sub(g,h),b2=add(h,mul(w,links[2]));
    const m=t+l,n=l+w;
    const p2=mul(1/(n-l*l/m),add(b2,mul(l/m,b1)));
    const p1=mul(1/m,add(b1,mul(l,p2)));
    const a=p1,b=sub(p2,p1);
    const diff1=sub(a,d1),diff2=sub(b,d2);
    const drive=(dot(diff1)+dot(diff2))/M;
    const res=[a,b,p2].map((x,i)=>dist(x,links[i]));
    const cost=drive+res.reduce((sum,r,i)=>sum+weights[i]*(mask&(1<<i)?r*r:cap*cap),0);
    const path=raw.map((point,k)=>add(point,add(mul(Math.min(k,M)/M,diff1),mul(Math.max(0,k-M)/M,diff2))));
    return {mask,cost,drive,res,path};
  }
  const rows=Array.from({length:8},(_,mask)=>solve(mask));
  const best=Math.min(...rows.map(row=>row.cost));
  const solution=rows.find(r=>r.cost<=best+1e-7);
  const online=raw.map((p,i)=>i<M?p:i<120?add(sub(p,d1),mul(1/61,d1)):mul(1/61,add(d1,d2)));
  const paths=[raw,online,rows[7].path,solution.path];
  const errors=paths.map(path=>path.map((p,k)=>dist(p,truth[k])));
  return {raw,truth,paths,errors,rows,solution,d1,d2};
}
function put(svg,tag,attrs,text){
  const el=document.createElementNS(svg.namespaceURI,tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  if(text!==undefined)el.textContent=text;
  svg.append(el);
}
function stroke(svg,x1,y1,x2,y2,color="#38576e",w=1,dash="none"){
  put(svg,"line",{x1,x2,y1,y2,stroke:color,"stroke-width":w,"stroke-dasharray":dash});
}
function label(svg,x,y,text,anchor="middle"){
  put(svg,"text",{x,y,fill:"#e1eff7","font-size":14,"font-family":"system-ui,sans-serif","text-anchor":anchor},text);
}
function line(svg,pts,color,w,dash="none"){
  put(svg,"polyline",{points:pts.map(p=>p.join(",")).join(" "),stroke:color,fill:"none","stroke-width":w,"stroke-linejoin":"round","stroke-dasharray":dash});
}
function marker(svg,p,color,ring=false){
  put(svg,"circle",{cx:p[0],cy:p[1],r:ring?7:4,stroke:ring?color:"#132c41","stroke-width":2,fill:ring?"none":color});
}
function map(r,k,j){
  const svg=$("route");svg.replaceChildren();
  const pts=[...r.truth,...r.paths[j],...r.paths[3]];
  const lo=[0,1].map(d=>Math.min(...pts.map(p=>p[d])));
  const hi=[0,1].map(d=>Math.max(...pts.map(p=>p[d])));
  const scale=292/Math.max(...sub(hi,lo));
  const xy=([x,y])=>[184+(x-(lo[0]+hi[0])/2)*scale,165-(y-(lo[1]+hi[1])/2)*scale];
  for(let n=-3;n<=4;n++){
    const [x,y]=xy([n*1000,n*1000]);
    if(x>19&&x<348)stroke(svg,x,13,x,323);
    if(y>13&&y<323)stroke(svg,19,y,348,y);
  }
  line(svg,r.truth.map(xy),"#ffffff",4);
  line(svg,r.paths[j].map(xy),colors[j],3.6,"6 4");
  line(svg,r.paths[3].map(xy),colors[3],2.2);
  const p=xy(r.paths[3][k]),t=xy(r.truth[k]);
  stroke(svg,...t,...p,"#ffffff",1.7);
  marker(svg,t,"#ffffff",true);
  marker(svg,xy(r.paths[j][k]),colors[j],true);
  marker(svg,p,colors[3]);
  stroke(svg,25,342,25+1000*scale,342,"#ffffff",2);
  label(svg,33+1000*scale,347,"1 m","start");
  label(svg,342,347,"x right · y up","end");
}
function profile(r,k,j){
  const svg=$("profile");svg.replaceChildren();
  const peak=Math.max(...r.errors[j],...r.errors[3]);
  const cap=[10,20,40,80,100,200,400,600,800,1000,1500,2000].find(n=>n>=peak)||3000;
  const X=i=>51+i*2.44,Y=v=>231-202*v/cap;
  for(const v of [0,cap/2,cap]){
    label(svg,44,Y(v)+5,v,"end");stroke(svg,51,Y(v),345,Y(v));
  }
  for(const i of [0,30,60,90,120]){
    label(svg,X(i),254,i);stroke(svg,X(i),27,X(i),232,i===60?"#c4deed":"#38576e",1,i===60?"3 3":"none");
  }
  for(const m of [j,3])line(svg,r.errors[m].map((v,i)=>[X(i),Y(v)]),colors[m],m===3?2.4:3,m===3?"none":"6 4");
  stroke(svg,X(k),18,X(k),232,"#ffea9e",1.4);
  marker(svg,[X(k),Y(r.errors[j][k])],colors[j],true);
  marker(svg,[X(k),Y(r.errors[3][k])],colors[3]);
  label(svg,198,278,"Step");
}
function update(){
  const read=id=>Number($(id).value);
  const bias=read("bias")/2,bend=read("bend"),offset=read("offset"),copies=read("copies"),cap=read("cap"),k=read("time"),j=read("compare");
  for(const [id,value] of Object.entries({bias:bias+" mm",bend:bend+" mm",offset:offset+" mm",copies:copies+" ×",cap:cap+" mm",time:k+" of 120"})){
    set(id+"-value",value);$(id).setAttribute("aria-valuetext",value);
  }
  const r=experiment(bias,bend,offset,copies,cap);
  map(r,k,j);profile(r,k,j);
  set("dash",methods[j]);$("dash").style.color=colors[j];
  set("point-note","Step "+k+" · Reference "+txt(r.truth[k])+" mm. "+methods[j]+" "+txt(r.paths[j][k])+" mm. Capped "+txt(r.paths[3][k])+" mm.");
  set("winner","Branch "+r.solution.mask+" · "+bits(r.solution.mask));
  set("held",num(r.errors[3][k])+" mm");
  set("other",num(r.errors[j][k])+" mm");
  set("against",methods[j]);
  set("choice","Quadratic links · "+bits(r.solution.mask)+". Capped links · "+bits(7-r.solution.mask)+". The three residuals in A, B, C order are "+r.solution.res.map(x=>num(x)).join(", ")+" mm.");
  set("summary","At step "+k+" the capped estimate is "+num(r.errors[3][k])+" mm from the reference. "+methods[j]+" error is "+num(r.errors[j][k])+" mm. "+(k<60?"Neither return was available at this step.":k<120?"Only A was available at this step.":"All three reports have arrived."));
  for(let i=0;i<4;i++){
    const e=r.errors[i],peak=Math.max(...e);
    const fields=[Math.sqrt(e.reduce((v,x)=>v+x*x,0)/121),peak,e[120],e[k]];
    [...$("metrics"+i).querySelectorAll("td")].forEach((td,n)=>td.textContent=num(fields[n]));
  }
  for(const item of r.rows){
    const row=$("branch"+item.mask);
    const fields=[bits(item.mask),num(item.drive),num(item.cost)];
    row.classList.toggle("win",item.mask===r.solution.mask);
    row.querySelector("th").textContent=item.mask===r.solution.mask?item.mask+" ✓":item.mask;
    [...row.querySelectorAll("td")].forEach((td,i)=>td.textContent=fields[i]);
  }
  set("observed","Odometry totals in mm · First lap "+txt(r.d1)+". Second lap "+txt(r.d2)+".");
  set("command","python3 loops.py --robust --bias "+bias+" --bend "+bend+" --offset "+offset+" --copies "+copies+" --cap "+cap+" --step "+k);
}
for(const el of document.querySelectorAll("#loops input,#loops select"))el.addEventListener("input",update);
for(const btn of document.querySelectorAll("#loops button[data-run]")){
  btn.addEventListener("click",()=>{
    btn.dataset.run.split(",").forEach((v,i)=>$(["bias","bend","offset","copies","cap","time","compare"][i]).value=v);
    update();
  });
}
update();
$("model").hidden=false;
})();
