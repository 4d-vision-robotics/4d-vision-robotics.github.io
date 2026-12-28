(function(P) {
  "use strict";
  if (!P) return;
  const $=id=>document.getElementById(id);
  const put=(id,value)=>{$(id).textContent=value;};
  const fmt=(n,d=2)=>(Math.abs(n)<.5*10**(-d)?0:n).toFixed(d).replace("-","−");
  const offset=x=>String(x).replace("-","−");
  const signed=x=>(x>0?"+":"")+offset(x);
  const mm=x=>fmt(x,3)+" mm";
  const cases=[...document.querySelectorAll("[data-case]")];
  const field=$("grid"),plot=$("plot");
  const ax=73,ay=21,span=260;
  let which=2, data, i=0, j=4;
  const NS="http://www.w3.org/2000/svg";
  function draw(group,name,attrs,text) {
    const el=document.createElementNS(NS,name);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    if (text!=null) el.textContent=text;
    group.append(el);
    return el;
  }
  function line(group,x1,y1,x2,y2,cls) {
    return draw(group,"line",{x1,y1,x2,y2,"class":cls});
  }
  function text(group,x,y,t,anchor="middle") {
    return draw(group,"text",{x,y,"text-anchor":anchor},t);
  }
  function mark(svg,r,x,y,size) {
    const g=draw(svg,"g",{transform:"translate("+x+" "+y+")","class":"dot "+r.kind});
    if(r.same) draw(g,"circle",{r:size});
    else draw(g,"rect",{x:-size,y:-size,width:2*size,height:2*size,rx:1,
      transform:r.inside?"rotate(45)":"rotate(0)"});
  }
  const xPos=h=>ax+span*(h+data.r)/(2*data.r);
  const yPos=h=>ay+span*(h+data.r)/(2*data.r);
  function paintGrid() {
    const g=document.createDocumentFragment(), {r,half}=data;
    for(let h=-r;h<=r;h++) {
      const cls=h===0?"zero":"minor";
      line(g,ax,yPos(h),ax+span,yPos(h),cls);
      line(g,xPos(h),ay,xPos(h),ay+span,cls);
    }
    for (const h of [-1,0,1]) {
      text(g,ax-15,yPos(h*r)+4,offset(h*half),"end");
      text(g,xPos(h*r),ay+span+26,offset(h*half));
    }
    const vert=$("axis").value==="v";
    const x=xPos(i), y=yPos(j);
    if(vert) line(g,x,ay-8,x,ay+span+8,"cut");
    else line(g,ax-8,y,ax+span+8,y,"cut");
    for (const row of data.rows) for(const p of row)
      mark(g,p,xPos(p.i),yPos(p.j),r===4?5.8:3.6);
    draw(g,"circle",{cx:x,cy:y,r:r===4?12:7.5,"class":"ring"});
    field.replaceChildren(g);
  }
  function paintPlot(points,vertical) {
    const g=document.createDocumentFragment(), w=388, h=145, l=54, t=15;
    const extent=Math.max(.01,...points.flatMap(r=>[r.shift,r.plane,r.linear]).map(Math.abs));
    const unit=10**Math.floor(Math.log10(extent));
    const bound=Math.ceil(extent/unit*1.08*2)/2*unit;
    const y=z=>t+h/2-z/bound*h/2, x=d=>l+w*(1+d/data.half)/2;
    const value=r=>vertical?r.dv:r.du;
    for(const a of [-1,-.5,0,.5,1]) {
      const v=bound*a;
      line(g,l,y(v),l+w,y(v),a===0?"zero":"minor");
      if(Number.isInteger(a)) text(g,l-8,y(v)+5,offset(Number(v.toPrecision(4))),"end");
    }
    for(const a of [-1,0,1]){
      const v=data.half*a;
      text(g,x(v),t+h+24,offset(v),a===1?"end":a===-1?"start":"middle");
    }
    const selected=data.cell(i,j);
    line(g,x(value(selected)),t,x(value(selected)),t+h,"selected");
    // No lines between measured samples. A face change can be discontinuous.
    // Interpolate the supporting plane using affine inverse depth.
    const left=points[0],right=points[points.length-1];
    const path=[];
    for(let k=0;k<=100;k++){
      const ratio=k/100, inv=(1-ratio)/(left.plane+data.z)+ratio/(right.plane+data.z);
      path.push((l+w*ratio)+","+y(1/inv-data.z));
    }
    draw(g,"polyline",{points:path.join(" "),"class":"plane"});
    line(g,l,y(left.linear),l+w,y(right.linear),"tangent");
    for (const p of points) mark(g,p,x(value(p)),y(p.shift),4.5);
    draw(g,"circle",{cx:x(value(selected)),cy:y(selected.shift),r:9,"class":"ring"});
    plot.replaceChildren(g);
    const shifts=points.map(p=>p.shift);
    put("plot-alt",(vertical?"Vertical":"Horizontal")+" slice. Depth changes span "+
      mm(Math.min(...shifts))+" to "+mm(Math.max(...shifts))+". "+
      points.filter(p=>!p.same).length+" of "+points.length+" hit another face. Numeric readings follow in the slice table.");
  }
  function table(points,vert) {
    const rows=document.createDocumentFragment();
    for (const p of points) {
      const tr=document.createElement("tr");
      if (i===p.i && j===p.j) tr.setAttribute("aria-current","true");
      [signed(vert?p.dv:p.du),fmt(p.shift,3),fmt(p.plane,3),fmt(p.linear,3),
        p.same?"Same":p.inside?"In":"Out"].forEach((value,index)=>{
          const td=document.createElement(index?"td":"th");
          if (!index) td.scope="row";
          td.textContent=value;
          tr.append(td);
        });
      rows.append(tr);
    }
    $("table").replaceChildren(rows);
  }
  function update() {
    const p=data.cell(i,j), vert=$("axis").value==="v";
    for(const [id,n,v] of [["u",i,p.du],["v",j,p.dv]]){
      $(id).value=n;
      $(id).setAttribute("aria-valuetext",signed(v)+" pixels");
      put(id+"-val",signed(v)+" px");
    }
    const points=data.slice(i,j,$("axis").value);
    const fixed=vert?"Δu = "+signed(p.du):"Δv = "+signed(p.dv);
    put("line-name","mm vs "+(vert?"Δv":"Δu")+" (px)");
    put("slice-title",fixed+" px · varying "+(vert?"Δv":"Δu")+" (px), depth changes in mm");
    paintGrid();
    paintPlot(points,vert);
    table(points,vert);
    const state=p.same?"Same face":p.inside?"Face changed · inside bounds":"Face changed · outside bounds";
    put("chosen","Δu "+signed(p.du)+" px · Δv "+signed(p.dv)+" px");
    put("state",state);
    const reason="First hit at "+mm(p.depth)+" ("+p.face+"). "+
      (p.same?"Compare the tangent error with the curvature of the plane.":
      p.inside?"The interval test misses this change.":"The plane interval rules out this depth.");
    put("reason",reason);
    put("observed",mm(p.shift));
    const curve=p.plane-p.linear, surface=p.shift-p.plane;
    const precise=x=>fmt(x,6)+" mm";
    put("curve",precise(curve));
    put("surface",precise(surface));
    put("total",precise(p.shift-p.linear));
    put("account","The two signed contributions sum to the total before rounding. "+
      (p.same?"The hit stays on the center face, so perspective curvature accounts for the residual.":
       "The ray meets a different face. The second term compares its depth to the continuation of the center plane.")+
      " These are numerical differences in an ideal scene, not the precision of a physical sensor.");
    put("planar",mm(p.plane));
    put("linear",mm(p.linear));
    put("announce",data.info.name+", horizontal "+signed(p.du)+", vertical "+signed(p.dv)+
      " pixels. "+state+". "+reason+" Measured change "+mm(p.shift)+", plane "+mm(p.plane)+
      ", tangent "+mm(p.linear)+". "+data.changed+" changed of "+data.n**2+" rays.");
  }
  function refresh(reset) {
    const old=data;
    data=P.sample(which,Number($("half").value),Number($("size").value));
    if (reset || !old) {
      i=0;
      j=which===3?-data.r:data.r;
    } else {
      i=Math.round(i*data.r/old.r);
      j=Math.round(j*data.r/old.r);
    }
    for (const id of ["u","v"]) {
      $(id).min=-data.r;
      $(id).max=data.r;
    }
    for (const b of cases) b.setAttribute("aria-pressed",String(Number(b.dataset.case)===which));
    const {info,z,pixel,half,n,changed,missed,lo,hi,mae,gradient}=data;
    put("brief",info.note);
    $("edge").disabled=changed===0;
    put("center-info",info.name+" · center at ("+fmt(pixel.u,3)+", "+fmt(pixel.v,3)+") px on "+data.face+
      ". Depth "+mm(z)+". Slopes ("+fmt(gradient[0],3)+", "+fmt(gradient[1],3)+") mm/px.");
    const changes=changed ? "Of "+changed+" face changes, "+missed+" fall inside the bounds." :
      "All "+n*n+" rays hit the original face.";
    put("results","Plane interval "+fmt(lo,3)+" to "+mm(hi)+". "+changes+
      " Mean absolute tangent error over "+data.same+" same-face rays is "+fmt(mae,5)+" mm.");
    const args=" --target "+info.target+" --frame "+info.k+" --half "+half+" "+half+" --grid "+n;
    put("commands","python3 experiment.py"+args+"\npython3 experiment.py --study"+args);
    put("snapshot",info.name+" · "+half+" px half width · "+n+" × "+n+" samples");
    update();
  }
  for (const button of cases) button.addEventListener("click",()=>{
    which=Number(button.dataset.case);
    refresh(true);
  });
  for (const id of ["half","size"]) $(id).addEventListener("change",()=>refresh(false));
  $("axis").addEventListener("change",update);
  for (const id of ["u","v"]) $(id).addEventListener("input",()=>{
    i=$("u").valueAsNumber;
    j=$("v").valueAsNumber;
    update();
  });
  $("center").addEventListener("click",()=>{i=0;j=0;update();});
  $("edge").addEventListener("click",()=>{
    const all=data.rows.flat().filter(p=>!p.same);
    if (!all.length) return;
    const n=all.findIndex(p=>p.i===i && p.j===j);
    const next=all[(n+1)%all.length];
    i=next.i;
    j=next.j;
    update();
  });
  field.addEventListener("pointerup",event=>{
    if (event.button!==0 || !event.isPrimary) return;
    const matrix=field.getScreenCTM();
    if (!matrix) return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const round=x=>Math.round((2*x/span-1)*data.r);
    const a=round(p.x-ax), b=round(p.y-ay);
    if (Math.max(Math.abs(a),Math.abs(b))<=data.r) {i=a; j=b; update();}
  });
  refresh(true);
  $("study").hidden=false;
  $("fallback").hidden=true;
})(window.PixelStudy);
