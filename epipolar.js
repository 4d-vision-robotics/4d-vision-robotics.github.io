// The UI constructs the epipolar line from two depth probes.
// The Python control uses the cross product in camera coordinates instead.
(() => {
 "use strict";
 const get=id=>document.getElementById(id);
 const root=get("pair-plane"),inputs=[...root.querySelectorAll("input:not(#probe)")];
 const buttons=[...root.querySelectorAll(".presets button")];
 const settings=[
   [120,0,0,0,0,0,1],[120,0,0,60,0,0,1],[120,0,8,60,24,0,1],
   [120,0,0,16,20,400,1],[120,0,0,120,0,0,1],[120,0,0,160,0,0,1],
   [0,0,8,0,0,0,1],[120,90,0,60,0,0,1]
 ];
 const units=[" mm","°","°"," mm"," mm"," mm"," px"];
 const pi=Math.PI,eps=1e-9;
 const fmt=(v,n=3)=>v==null?"—":v===Infinity?"∞":Number(v.toFixed(n)).toString();
 const xy=pt=>"("+pt.map(x=>fmt(x)).join(", ")+")";
 const c="#77ead0",pale="#c3d4e1",gold="#ffb377",blue="#9cd3ff",grid="#45647b";
 const line=(x,y,a,b,color=grid,w=1,dashes="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="'+color+'" stroke-width="'+w+'" stroke-dasharray="'+dashes+'"/>';
 const dot=(x,y,r,col,fill=col)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="'+col+'" stroke-width="1.8" fill="'+fill+'"/>';
 const label=(x,y,t,col=pale,a="middle")=>'<text x="'+x+'" y="'+y+'" fill="'+col+'" text-anchor="'+a+'">'+t+'</text>';
 const box=(x,y,r,col)=>'<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+(2*r)+'" height="'+(2*r)+'" fill="none" stroke="'+col+'" stroke-width="2"/>';
 function camera(X,Y,Z,yaw){
   const a=yaw*pi/180,u=Math.cos(a),v=Math.sin(a),z=X*v+Z*u;
   return [320+500*(X*u-Z*v)/z,240+500*Y/z];
 }
 function bounds(B,d,r,t){
   if(!B)return Math.hypot(d,r)<=t+eps?[0,Infinity]:null;
   if(Math.abs(r)>t+eps)return null;
   const h=Math.sqrt(Math.max(0,t*t-r*r));
   if(d+h<=eps)return null;
   return [500*B/(d+h),d-h<=eps?Infinity:500*B/(d-h)];
 }
 function update(){
   const values=inputs.map(el=>Number(el.value));
   inputs.forEach((el,i)=>{
      const str=el.value+units[i];el.setAttribute("aria-valuetext",str);
      el.labels[0].querySelector("span").textContent=str;
   });
   buttons.forEach((b,i)=>b.setAttribute("aria-pressed",settings[i].every((v,j)=>v===values[j])));
   const [B,heading,yaw,dx,dy,dz,t]=values;
   const e=B?[Math.cos(heading*pi/180),Math.sin(heading*pi/180)]:[1,0];
   const X=B*e[0],Y=B*e[1];
   const point=z=>camera(.1*z-X,.05*z-Y,z,yaw);
   const target=camera(200+dx-X,100+dy-Y,2000+dz,yaw);
   const ref=point(2000),alt=point(4000);
   const du=target[0]-ref[0],dv=target[1]-ref[1],residual=Math.hypot(du,dv);
   const angle=Math.atan2(alt[1]-ref[1],alt[0]-ref[0]);
   const tx=Math.cos(angle),ty=Math.sin(angle);
   const along=du*tx+dv*ty;
   const distance=B?Math.abs(dv*tx-du*ty):null;
   const rect=camera(200+dx-X,100+dy-Y,2000+dz,0);
   const u=370-rect[0],v=265-rect[1];
   const d=u*e[0]+v*e[1],r=u*e[1]-v*e[0];
   const z=B&&d>eps?500*B/d:null;
   const range=bounds(B,d,r,t);
   const data=[...target,...rect,d,r,distance,residual,z,range?.[0],range?.[1]];
   root.querySelectorAll("[data-result]").forEach((el,i)=>el.textContent=fmt(data[Number(el.dataset.result)]));
   const decision=!range?"No finite positive static depth passes.":!B?"All positive depths pass.":
     range[1]===Infinity?"From "+fmt(range[0])+" mm with no upper bound.":
     Math.abs(range[0]-range[1])<eps?"Only "+fmt(range[0])+" mm passes.":
     "Static depths from "+fmt(range[0])+" to "+fmt(range[1])+" mm pass.";
   get("decision").textContent=decision;
   get("warning").textContent=B?"The fitted line uses the 2 m and 4 m projections. An along-line depth can still miss in the cross direction.":
     "Zero translation. There is no unique epipolar line. The rectified axes use image X and Y and the static displacement must vanish.";
   let g=label(10,18,"Image 2 · enlarged crop",pale,"start");
   const size=Math.max(10,Math.ceil(Math.max(residual,Math.hypot(alt[0]-ref[0],alt[1]-ref[1]))*1.24));
   const s=105/size;
   const at=(a,b)=>[172+s*a,142+s*b];
   for(const k of [-105,-52.5,0,52.5,105]){
     g+=line(67,142+k,277,142+k);
     g+=line(172+k,37,172+k,247);
   }
   const q=at(du,dv);
   if(B){
     const span=size/Math.max(Math.abs(tx),Math.abs(ty));
     g+=line(...at(-span*tx,-span*ty),...at(span*tx,span*ty),c,2.1);
     g+=line(...q,...at(tx*along,ty*along),gold,2,"3 3");
     g+=dot(...at(alt[0]-ref[0],alt[1]-ref[1]),7,blue,"none");
   }
   g+=line(172,142,...q,pale,1.6,"5 3");
   g+=box(172,142,8,"white")+dot(...q,3.8,gold);
   g+=label(172,270,"±"+size+" px around "+xy(ref));
   g+=label(172,294,B?"Line miss "+fmt(distance)+" px":"Line unavailable",c);
   get("epi-image").innerHTML=g;
   get("epi-image").setAttribute("aria-label","Known-depth projection "+xy(ref)+", observation "+xy(target)+". "+(B?"Line distance "+fmt(distance)+" pixels.":"No epipolar line."));
   const radius=Math.max(12,Math.ceil(1.14*Math.max(Math.abs(d)+t,Math.abs(r)+t,B/4)));
   const k=108/radius,px=x=>172+x*k,py=y=>142+y*k;
   g=label(10,18,B?"Rectified disparity and cross":"Rectified X and Y components",pale,"start");
   for(const j of [-108,-54,0,54,108]){
     g+=line(64,142+j,280,142+j)+line(172+j,34,172+j,250);
   }
   g+=line(64,142,280,142,pale,1.2,"4 4");
   if(B)g+=line(172,142,280,142,c,2.3);
   g+=dot(px(d),py(r),k*t,gold,"#ffb37726");
   if(range&&B){
     const lo=range[1]===Infinity?0:500*B/range[1],hi=500*B/range[0];
     g+=line(px(lo),142,px(hi),142,"white",5);
   }
   g+=box(px(B/4),142,7,"white")+dot(px(d),py(r),3.6,gold);
   g+=label(172,271,"Axes ±"+radius+" px · tolerance "+fmt(t)+" px");
   g+=label(172,294,B?"Positive disparity →":"Static prediction at origin",c);
   get("epi-fit").innerHTML=g;
   get("epi-fit").setAttribute("aria-label","Rectified disparity "+fmt(d)+" pixels, cross "+fmt(r)+" pixels. "+decision);
   // Positive inverse depth maps disparity to a line. Zero is only a limit.
   const probe=get("probe"),qInv=Number(probe.value),cost=v=>Math.hypot(d-B*v/2,r);
   const ymax=Math.ceil(1.12*Math.max(1,t,cost(0),cost(1)));
   const col=v=>35+290*v,row=a=>202-164*a/ymax;
   let plot=label(8,17,"Pixel error",pale,"start")+label(335,17,"Limit "+fmt(t)+" px",gold,"end");
   if(range){
      const lo=range[1]===Infinity?0:1000/range[1],hi=Math.min(1,range[0]===0?1:1000/range[0]);
      if(lo<=hi){
         plot+='<rect x="'+col(lo)+'" y="38" width="'+Math.max(1,col(hi)-col(lo))+'" height="164" fill="#78eaca4d"/>';
      }
   }
   for(const x of [0,.25,.5,.75,1]){
      plot+=line(col(x),38,col(x),202)+label(col(x),223,String(x));
   }
   for(const y of [0,ymax])plot+=line(35,row(y),325,row(y))+label(28,row(y)+4,String(y),pale,"end");
   plot+=line(35,row(t),325,row(t),gold,2,"6 3");
   const curve=Array.from({length:201},(_,i)=>col(i/200)+","+row(cost(i/200))).join(" ");
   plot+='<polyline points="'+curve+'" fill="none" stroke="'+c+'" stroke-width="2.5"/>';
   plot+=line(col(qInv),38,col(qInv),202,pale,1.5,"3 3")+dot(col(qInv),row(cost(qInv)),4.5,"white");
   plot+=label(180,249,"Inverse depth (1/m)");
   const read=fmt(qInv)+" per meter";
   const status=qInv===0?"Only the infinite-depth limit. It is excluded.":fmt(1000/qInv)+" mm · "+(cost(qInv)<=t+eps?"passes":"outside tolerance");
   const report=status+" · "+fmt(cost(qInv))+" px error.";
   get("depth-plot").innerHTML=plot;
   get("depth-plot").setAttribute("aria-label","Error over inverse depths 0 to 1 per meter. "+decision+" Current probe "+report);
   probe.setAttribute("aria-valuetext",read);
   probe.labels[0].querySelector("span").textContent=read;
   get("probe-note").textContent=report;
   const trials=[500,1000,1500,2000,3000,4000,8000,60000];
   if(z&&trials.every(a=>Math.abs(a-z)>1e-5))trials.push(z);
   const err=a=>Math.hypot(d-500*B/a,r);
   get("trial-body").innerHTML=trials.sort((a,b)=>a-b).map(a=>'<tr><th scope="row">'+fmt(a)+'</th><td>'+fmt(500*B/a)+'</td><td>'+fmt(err(a))+'</td><td>'+(err(a)<=t+eps?"Yes":"No")+'</td></tr>').join("");
   get("epi-compare").textContent="Static 2 m "+xy(ref)+" · Static 4 m "+xy(alt)+" · Observed "+xy(target)+" px.";
 }
 get("probe").addEventListener("input",update);
 inputs.forEach(el=>el.addEventListener("input",update));
 buttons.forEach((b,i)=>b.addEventListener("click",()=>{inputs.forEach((el,j)=>el.value=settings[i][j]);update()}));
 update();
 get("epi-active").hidden=false;
 const shifts=[0,20,-20],steps=[...get("witness").querySelectorAll("button")];
 const slide=get("advance"),separation=get("spacing");
 function testWitness(){
   const a=Number(slide.value)/100,w=Number(separation.value);
   for(const [el,unit] of [[slide,"%"],[separation," mm"]]){
     el.setAttribute("aria-valuetext",el.value+unit);
     el.labels[0].querySelector("span").textContent=el.value+unit;
   }
   steps.forEach((b,i)=>b.setAttribute("aria-pressed",a===shifts[i]/100&&w===120));
   // A and W have equal z. W = A + (-w, w, 0).
   const p=[200,100,2000],q=[200+80*a,100+100*a,2000*(1+a)];
   const view=([x,y,z],offset)=>camera(x-120+offset,y-offset,z,0);
   const first=view(p,0),same=view(q,0),old=view(p,w),now=view(q,w);
   const dx=now[0]-old[0],dy=now[1]-old[1];
   const range=Math.hypot(...q.map((x,i)=>x-p[i]));
   const vals=[range,same[0]-first[0],same[1]-first[1],dx,dy,Math.hypot(dx,dy),q[2]];
   get("witness").querySelectorAll("[data-check]").forEach((el,i)=>el.textContent=fmt(vals[i]));
   const mark=(x,y,z)=>[172+(x-120)*.68-y*.44,250-z*.061-y*.46];
   const A=mark(120,0,0),W=mark(120-w,w,0),P=mark(...p),T=mark(...q);
   let g=label(172,18,"Camera rays · oblique view");
   g+=line(...A,...W,pale,1.4,"3 4");
   g+=line(...A,...mark(224,130,2600),c,2.2);
   g+=line(...W,...P,blue,1.8,"5 3")+line(...W,...T,gold,1.7);
   g+=box(...P,6,"white")+dot(...T,3.6,gold);
   g+=dot(...A,5,c)+box(...W,6,blue);
   g+=label(A[0]+10,A[1]+5,"A",c,"start");
   g+=label(W[0]-10,W[1]+4,"W",blue,"end");
   g+=label(172,284,"Travel "+fmt(range)+" mm",gold);
   get("w-rays").innerHTML=g;
   get("w-rays").setAttribute("aria-label","A sees one ray through both positions. The two W rays differ only when travel and camera separation are both nonzero.");
   const scale=104/Math.max(3,Math.ceil(1.3*Math.max(Math.abs(dx),Math.abs(dy))));
   const Q=[172+scale*dx,142+scale*dy];
   g=label(172,18,"Witness camera W · pixel shift");
   for(const y of [-104,-52,0,52,104])g+=line(68,142+y,276,142+y)+line(172+y,38,172+y,246);
   g+=line(172,142,...Q,gold,2)+box(172,142,8,"white")+dot(...Q,4,gold);
   g+=label(172,267,"Δu "+fmt(dx)+" px · Δv "+fmt(dy)+" px",gold)+label(172,289,"Scale ±"+fmt(104/scale)+" px");
   get("w-pixels").innerHTML=g;
   get("w-pixels").setAttribute("aria-label","Witness pixel for the stationary point "+xy(old)+", after the motion "+xy(now)+".");
   get("w-msg").textContent=!w?"The cameras coincide. A second copy of the same ray adds no parallax.":
     !a?"There is no object motion. Both views agree with the static prediction.":
     "A sees no residual. W measures a residual of "+fmt(Math.hypot(dx,dy))+" px against its own static prediction.";
 }
 steps.forEach((b,i)=>b.addEventListener("click",()=>{slide.value=shifts[i];separation.value=120;testWitness()}));
 slide.addEventListener("input",testWitness);
 separation.addEventListener("input",testWitness);
 testWitness();
 get("w-active").hidden=false;
})();
