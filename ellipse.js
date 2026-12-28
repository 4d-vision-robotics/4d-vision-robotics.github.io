// Original two-dimensional camera error model. All graphic distances are in mm.
(() => {
 "use strict";
 const get=id=>document.getElementById(id);
 const root=get("ellipse"),inputs=[...root.querySelectorAll("input")];
 const presets=[[200,1,20,0,-45,25],[200,1,20,0,45,25],[-200,1,20,0,45,25],[0,10,200,.95,0,80]];
 const units=["px","px","mm","","°","mm"];
 const buttons=[...root.querySelectorAll(".presets button")];
 const Q=1.959963984540054,R=Math.sqrt(-2*Math.log(.05));
 const pale="#c5d8e9",mint="#78e7c9",warm="#ffb67a",grid="#506c82";
 const fmt=(x,n=2)=>Number(x.toFixed(n)).toString();
 const line=(x,y,u,v,c=grid,w=1,dash="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
 const label=(x,y,s,a="middle",c=pale)=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+a+'">'+s+'</text>';
 const curve=(points,c,w=2,dash="none",fill="none")=>'<path d="M'+points.map(p=>p.map(v=>v.toFixed(3)).join(" ")).join(" L")+'" stroke="'+c+'" fill="'+fill+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
 const disk=(x,y,c,r=3.5)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
 const beam=(a)=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];
 const circle=Array.from({length:181},(_,i)=>beam(2*i));
 // Equal-probability annuli in an independent standard normal plane.
 const gridSamples=[];
 for(let j=0;j<160;j++){
   const r=Math.sqrt(-2*Math.log(1-(j+.5)/160));
   for(let k=0;k<128;k++){
     const [x,z]=beam(360*(k+.5)/128);
     gridSamples.push([r*x,r*z]);
   }
 }
 function draw(){
   const v=inputs.map(i=>Number(i.value));
   inputs.forEach((el,i)=>{
     const reading=el.value+(units[i]==="°"?"°":units[i]?" "+units[i]:"");
     el.setAttribute("aria-valuetext",reading);
     el.labels[0].querySelector("span").textContent=reading;
   });
   buttons.forEach((b,i)=>b.setAttribute("aria-pressed",presets[i].every((t,j)=>v[j]===t)));
   const [offset,pu,dz,rho,angle,limit]=v;
   const b=offset/500,cc=pu*dz*rho;
   const xx=16*pu*pu+8*b*cc+b*b*dz*dz;
   const xz=4*cc+b*dz*dz, zz=dz*dz;
   const determinant=16*pu*pu*zz*(1-rho*rho);
   const sigma=(a,diagonal=false)=>{
     const [x,z]=beam(a);
     return Math.sqrt(xx*x*x+(diagonal?0:2*xz*x*z)+zz*z*z);
   };
   const [nx,nz]=beam(angle),s=sigma(angle),diagonal=sigma(angle,true);
   const accepts=h=>h<=limit?"Within limit":"Over limit";
   const padded=Math.ceil(Math.max(R*Math.max(Math.sqrt(xx),dz),limit)*1.12);
   const scale=128/padded;
   const xy=(x,z)=>[170+scale*x,157-scale*z];
   const onAxis=d=>xy(d*nx,d*nz);
   // Apply a triangular square root of the output covariance to a circle.
   const contour=(r,diagonal=false)=>circle.map(([u,v])=>xy(r*Math.sqrt(xx)*u,
     r*(diagonal?dz*v:(xz*u+Math.sqrt(determinant)*v)/Math.sqrt(xx))));
   const titles="X right, Z up. Equal axis limits ±"+padded+" mm. ";
   let plot=label(10,20,"ΔZ ↑","start")+label(329,20,"±"+padded+" mm","end");
   for(const d of [-128,-64,0,64,128]){
     plot+=line(42,157+d,298,157+d,grid,d===0?1.7:.6);
     plot+=line(170+d,29,170+d,285,grid,d===0?1.7:.6);
   }
   plot+=curve(contour(R,true),pale,1.7,"4 4");
   plot+=curve(contour(R),mint,2.3,"none","#78e7c923");
   const reach=padded/Math.max(Math.abs(nx),Math.abs(nz));
   plot+=line(...onAxis(-reach),...onAxis(reach),warm,1.25,"5 4");
   plot+=line(...onAxis(-Q*s),...onAxis(Q*s),warm,4);
   for(const sign of [-1,1]){
     const [x,y]=onAxis(sign*limit);
     plot+=line(x-7*nz,y-7*nx,x+7*nz,y+7*nx,"white",2.5);
     plot+=disk(...onAxis(sign*Q*s),warm);
   }
   plot+=disk(170,157,"white",2.8)+label(328,309,"ΔX →","end")+label(12,309,"Axis "+angle+"°","start",warm);
   const outline=get("contour");
   outline.innerHTML=plot;
   outline.setAttribute("aria-label",titles+"Covariance entries "+[xx,xz,zz].map(x=>fmt(x,3)).join(", ")+" square mm. Directional 95 percent half-width "+fmt(Q*s,3)+" mm at "+angle+" degrees.");
   const upper=Math.ceil(Math.max(limit,Q*Math.sqrt(xx+zz))*1.1);
   const X=a=>28+284*(a+90)/180, Y=y=>216-178*y/upper;
   let sweep=label(5,19,"Half-width (mm)","start")+label(330,19,"Scale 0–"+upper,"end");
   for(const a of [-90,-45,0,45,90]){
     sweep+=line(X(a),38,X(a),216)+label(X(a),236,a+"°");
   }
   sweep+=line(28,216,312,216,pale)+line(28,Y(limit),312,Y(limit),"white",1.6,"2 4");
   const deg=Array.from({length:181},(_,i)=>i-90);
   sweep+=curve(deg.map(a=>[X(a),Y(Q*sigma(a,true))]),pale,1.8,"5 4");
   sweep+=curve(deg.map(a=>[X(a),Y(Q*sigma(a))]),mint,2.7);
   sweep+=line(X(angle),38,X(angle),216,warm,1.3)+disk(X(angle),Y(Q*s),warm,4);
   sweep+=label(170,274,"Selected "+fmt(Q*s)+" mm","middle",warm)+label(170,303,"Limit "+limit+" mm");
   get("sweep").innerHTML=sweep;
   get("sweep").setAttribute("aria-label","Directional intervals from −90 through +90 degrees. Table follows. "+accepts(Q*s)+" at "+angle+" degrees.");
   get("table-body").innerHTML=[...new Set([-90,-60,-45,-30,0,30,45,60,90,angle])].sort((a,b)=>a-b).map(a=>{
     const width=Q*sigma(a);
     return '<tr><th scope="row">'+a+'°</th><td>'+fmt(width,3)+'</td><td>'+fmt(Q*sigma(a,true),3)+'</td><td>'+accepts(width)+'</td></tr>';
   }).join("");
   const exactX=Math.sqrt(xx+(pu*dz/500)**2*(1+rho*rho));
   const bias=cc/500;
   const hits=[0,0,0,0];
   for(const [a,h] of gridSamples){
     const u=pu*a,z=dz*(rho*a+Math.sqrt(1-rho*rho)*h);
     const x=4*u+b*z,full=x+u*z/500;
     const contains=t=>zz*t*t-2*xz*t*z+xx*z*z<=R*R*determinant;
     hits[0]+=Math.abs(nx*x+nz*z)<=Q*s;
     hits[1]+=Math.abs(nx*full+nz*z)<=Q*s;
     hits[2]+=contains(x);
     hits[3]+=contains(full);
   }
   const rates=hits.map(n=>100*n/gridSamples.length);
   const fields=[s,Q*s,Q*diagonal,xx,xz,zz,bias,Math.sqrt(xx),exactX,...rates];
   root.querySelectorAll("[data-number]").forEach((e,i)=>{
     e.textContent=fmt(fields[i],i<9?3:2);
   });
   get("result").textContent=accepts(Q*s)+" on the "+angle+"° axis at ±"+limit+" mm. Discarding XZ gives “"+accepts(Q*diagonal)+"”.";
   get("range-note").textContent=titles+"The full joint ellipse projects to ±"+fmt(R*s,3)+" mm on the selected axis.";
 }
 inputs.forEach(el=>el.addEventListener("input",draw));
 buttons.forEach((b,i)=>b.addEventListener("click",()=>{inputs.forEach((el,j)=>el.value=presets[i][j]);draw()}));
 draw();
 get("ell-model").hidden=false;

 // A fixed camera model viewed in the jaw basis (n, perpendicular to n).
 const dial=get("cut-angle"),switches=[...get("cuts").querySelectorAll("button")];
 const canonical=[-45,-22.5,67.5];
 function rotate(){
   const angle=Number(dial.value);
   dial.setAttribute("aria-valuetext",angle+"°");
   dial.labels[0].querySelector("span").textContent=angle+"°";
   switches.forEach((b,i)=>b.setAttribute("aria-pressed",canonical[i]===angle));
   const [x,z]=beam(angle);
   const along=80*x*x+320*x*z+400*z*z;
   const across=80*z*z-320*x*z+400*x*x;
   const cross=320*x*z+160*(x*x-z*z);
   const cut=R*80/Math.sqrt(across);
   const width=Q*Math.sqrt(along),shadow=R*Math.sqrt(along);
   const Y=R*cross/Math.sqrt(along);
   const scale=2.24,X=t=>180+t*scale;
   const coords=(a,b)=>[X(a),145-b*scale];
   let g=label(180,16,"Perpendicular error ↑");
   g+=line(X(-55),145,X(55),145,pale)+line(180,24,180,266,grid);
   for(const x0 of [X(-55),X(55)])g+=line(x0,139,x0,151,pale,2);
   // Parametrize the original ellipse, then rotate its points directly.
   const shape=circle.map(([u,v])=>{
      const h=R*Math.sqrt(80)*u, k=R*(160*u+80*v)/Math.sqrt(80);
      return coords(h*x+k*z,-h*z+k*x);
   });
   g+=curve(shape,mint,2.2,"none","#78e7c91f");
   for(const sign of [-1,1]){
     const [a,b]=coords(sign*shadow,sign*Y);
     g+=line(a,b,a,289,mint,1.3,"4 4")+disk(a,b,mint,4);
   }
   for(const [d,y,c] of [[cut,145,warm],[shadow,289,mint],[width,333,"white"]]){
     g+=line(X(-d),y,X(d),y,c,3.5)+disk(X(-d),y,c)+disk(X(d),y,c);
   }
   g+=label(180,310,"Projected ellipse","middle",mint)+label(180,355,"95% along jaws","middle","white");
   get("slice").innerHTML=g;
   get("slice").setAttribute("aria-label","Horizontal jaw direction "+angle+" degrees from X. Positive support point at "+fmt(shadow,3)+" mm along and "+fmt(Y,3)+" mm perpendicular.");
   get("length").textContent=fmt(cut,3);
   get("interval").textContent=fmt(width,3);
   get("extent").textContent=fmt(shadow,3);
   get("cut-result").textContent=Math.abs(Y)<1e-8?"A principal axis. The projection and intersection coincide.":
      "At the rightmost point the perpendicular error is "+fmt(Y,3)+" mm. The projection extends "+fmt(shadow-cut,3)+" mm beyond the intersection on each side.";
 }
 switches.forEach((b,i)=>b.addEventListener("click",()=>{dial.value=canonical[i];rotate()}));
 dial.addEventListener("input",rotate);
 rotate();
 get("cut-panel").hidden=false;
})();
