/* Synchronized point samples in millimeters. The left observer is fixed.
   The right observer translates on a rail and looks toward the work area. */
(() => {
  "use strict";
  const el=id=>document.getElementById(id);
  const stage=document.querySelector(".hero-scene");
  const slider=el("t"),start=el("motion-play"),clock=stage.querySelector("output");
  const views=["world-view","eye-view"].map(id=>el(id).getContext("2d"));
  if(views.some(v=>!v))return;
  views.forEach(g=>g.scale(2,2));
  const {cos,sin,atan2,hypot,PI}=Math,turn=2*PI;
  const mix=(a,b,s)=>a+(b-a)*s;
  const dots=[],block=[];
  let seed=13;
  function add(list,x,y,z,c,r){
    seed=seed*16807%2147483647;
    list.push([x+.28*(seed%7-3),y,z,c,r]);
  }
  const steel=["#386083","#43759c","#6197bb","#9aceea","#d1eaf4","#e9faff"];
  const trim=["#163750","#1d486c","#346d94","#4794bb","#5ca6c6","#84bddc"];
  const sample=(phi,tones)=>tones[Math.min(5,Math.floor((1+sin(phi+.6))*3))];
  function tube(a,b,r,tones=steel,end=r) {
    const u=atan2(b[2]-a[2],b[0]-a[0]),L=hypot(b[0]-a[0],b[2]-a[2]);
    for(let i=0;i<=L;i+=2.55){
      const radius=mix(r,end,i/L);
      for(let j=0;j<turn;j+=2.4/radius){
        const h=cos(j)*radius;
        add(dots,a[0]+i*cos(u)-h*sin(u),a[1]+sin(j)*radius,a[2]+i*sin(u)+h*cos(u),sample(j,tones),1.85);
      }
    }
  }
  function hub([x,y,z],r){
    for(let j=0;j<turn;j+=.06) for(let k=-32;k<=32;k+=2.5)
      add(dots,x+r*cos(j),y+k,z+r*sin(j),sample(j,steel),1.8);
    for(let r0=.5;r0<=r+1;r0+=2.1){
      for(let j=0;j<turn;j+=2.1/r0){
        const color=r0>r-6||r0<8?"#e6f6fb":r0<10?"#183f61":"#427799";
        add(dots,x+r0*cos(j),y+33,z+r0*sin(j),color,1.9);
      }
    }
    for(let j=0;j<turn;j+=PI/4)
      add(dots,x+(r-12)*cos(j),y+34,z+(r-12)*sin(j),"#e5f4ff",3.8);
  }
  const A=[-144,0,0],B=[-144,0,86],C=[-67,0,252],D=[94,0,206],E=[94,0,143];
  tube(A,[-144,0,15],62,trim);
  tube([-144,0,15],[-144,0,26],61,steel,46);
  tube([-144,0,26],B,39,steel,32);
  tube(B,C,28,steel,23);
  tube(C,D,24,steel,19);
  tube(D,E,16,trim);
  tube([94,0,164],[94,0,147],20);
  tube([55,0,140],[133,0,140],8);
  for(const x of [57,131]){
    tube([x,0,140],[x,0,90],6,trim);
    tube([x,0,107],[x,0,88],6);
  }
  hub(B,37);hub(C,33);hub(D,26);
  for(let i=-25;i<=25;i+=2.25)for(let j=-25;j<=25;j+=2.25){
    add(block,i,j,25,"#ffda94",2.3);
    add(block,i,25,j,"#ff8540",2.3);
    add(block,25,i,j,"#fba552",2.3);
    add(block,-25,i,j,"#ec6125",2.3);
  }
  const pos=s=>[94,125*(1-s),27+68*s];
  const world=(x,y,z)=>[336+x*.91-y*.55,330+x*.23+y*.32-z*.94,1];
  function camera(s){
    // Image x right, image y down, optical z forward. Track a fixed aim point.
    // Geometry is stored with the second axis pointing toward the viewer.
    // Reflect it to obtain a right-handed, z-up world before projecting.
    const x0=260-690*s,y0=-666,z0=308,dx=-18-x0,dy=-16-y0,dz=126-z0;
    const h=hypot(dx,dy),l=hypot(h,dz);
    return (x,y,z)=>{
      x-=x0;y=-y-y0;z-=z0;
      const X=(dy*x-dx*y)/h,Y=(dz*(dx*x+dy*y)/h-h*z)/l,Z=(dx*x+dy*y+dz*z)/l;
      return [320+679*X/Z,221+679*Y/Z,630/Z];
    };
  }
  function stroke(g,project,a,b,color,w=1){
    const p=project(...a),q=project(...b);
    g.beginPath();g.strokeStyle=color;g.lineWidth=w;g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.stroke();
  }
  function cloud(g,f,points,dx=0,dy=0,dz=0){
    for(const [x,y,z,color,w] of points){
      const [u,v,r]=f(x+dx,y+dy,z+dz);
      g.fillStyle=color;g.fillRect(u,v,r*w,r*w);
    }
  }
  function paint(g,f,s,moving){
    const bg=g.createLinearGradient(0,0,0,430);
    bg.addColorStop(0,"#0d1824");bg.addColorStop(1,"#132b3c");
    g.fillStyle=bg;g.fillRect(0,0,640,430);
    for(let i=-275;i<=275;i+=25){
      stroke(g,f,[i,-200,0],[i,200,0],i%100?"#243f53":"#314e5f",1);
      if(Math.abs(i)<=200)stroke(g,f,[-275,i,0],[275,i,0],i%100?"#243f53":"#314e5f",1);
    }
    for(const [x,y] of [[-215,-130],[-215,140],[206,-130],[206,140]]){
      const [u,v,a]=f(x,y,0);
      if(u<18||u>622||v>410)continue;
      g.strokeStyle="#7b9cab";g.lineWidth=1.7;
      g.beginPath();g.ellipse(u,v,9*a,4*a,0,0,turn);g.stroke();
      g.fillStyle="#88a9b8";g.fillRect(u-1,v-1,3,3);
    }
    cloud(g,f,dots);
    const p=pos(s);
    stroke(g,f,p,[p[0],p[1],0],"#ffd19777",1.5);
    for(let k=0;k<=4;k++){
      const xyz=pos(k/4);
      for(const a of [-25,25])for(const b of [-25,25])for(let i=0;i<3;i++){
        const low=[a,b];low.splice(i,0,-25);
        const high=low.slice();high[i]=25;
        stroke(g,f,low.map((v,j)=>v+xyz[j]),high.map((v,j)=>v+xyz[j]),"#f7a86566",1.35);
      }
    }
    cloud(g,f,block,...p);
    const [u,v]=f(...p);
    g.strokeStyle="#ffbf84";g.lineWidth=1.4;
    g.beginPath();g.moveTo(u+26,v-21);g.lineTo(u+56,v-51);g.lineTo(u+72,v-51);g.stroke();
    g.fillStyle="#ffce9e";g.font="20px monospace";g.fillText(moving?"p(t)":"P(t)",u+78,v-45);
  }
  // Work in 640 × 430 image coordinates, before high-DPI canvas scaling.
  // The simulation stores +y toward the viewer, so camera() reverses it.
  const split=el("split"),mirror=el("split-time");
  const startPoint=camera(0)(...pos(0));
  const delta=(a,b)=>[a[0]-b[0],a[1]-b[1]];
  const signed=n=>Math.abs(n)<.005?"0.00":(n<0?"−":"+")+Math.abs(n).toFixed(2);
  function compare(t){
    const time=(2*t).toFixed(2);
    mirror.value=slider.value;
    el("split-clock").textContent=time+" s";
    mirror.setAttribute("aria-valuetext",time+" seconds");
    const a=startPoint,b=camera(t)(...pos(0)),c=camera(0)(...pos(t)),d=camera(t)(...pos(t));
    const net=delta(d,a);
    const changes=[delta(b,a),delta(d,b),delta(c,a),delta(d,c),net];
    split.querySelector("caption").textContent="Block center at "+time+" s · pixels";
    split.querySelectorAll("td").forEach((cell,i)=>{
      cell.textContent=signed(changes[Math.floor(i/2)][i%2]);
    });
    const xy=point=>[54+2*(point[0]-a[0]),270+2*(point[1]-a[1])];
    const dots=[xy(b),xy(c),xy(d)];
    for(const [j,id] of ["split-a","split-b"].entries()){
      el(id).setAttribute("d","M54 270 L"+dots[j].join(" ")+" L"+dots[2].join(" "));
    }
    for(const [j,id] of ["split-mid","split-alt","split-end"].entries()){
      const dot=el(id);
      const box=j===1;
      dot.setAttribute(box?"x":"cx",dots[j][0]-(box?4:0));
      dot.setAttribute(box?"y":"cy",dots[j][1]-(box?4:0));
    }
    const direction=(v,neg,pos)=>Math.abs(v)<.005?"under 0.005 px "+(neg==="left"?"horizontally":"vertically"):
      (v<0?neg:pos)+" "+Math.abs(v).toFixed(2)+" px";
    const text=t===0?"At 0.00 s all four projections coincide.":"At "+time+" s the projected center has moved "+
      direction(net[0],"left","right")+" and "+direction(net[1],"up","down")+".";
    el("split-readout").textContent=text;
    el("split-desc").textContent=text+" The solid line moves the camera first. The dashed line moves the block first. Segment values are listed in the table to two decimal places.";
  }
  split.querySelector(".split-controls").hidden=false;
  function seek(v){
    pause();
    slider.value=v;
    draw();
  }
  mirror.addEventListener("input",()=>seek(mirror.value));
  el("split-last").addEventListener("click",()=>seek(100));
  split.addEventListener("toggle",()=>{
    if(split.open){
      pause();compare(Number(slider.value)/100);
    }
  });
  let raf=null;
  function draw(){
    const t=Number(slider.value)/100;
    clock.value=(2*t).toFixed(2)+" s";
    slider.setAttribute("aria-valuetext",(2*t).toFixed(2)+" seconds");
    paint(views[0],world,t,false);
    paint(views[1],camera(t),t,true);
    if(split.open)compare(t);
  }
  function playing(on){
    const name=on?"Pause trajectory":"Play trajectory";
    start.setAttribute("aria-label",name);start.title=name;
    start.querySelector("path").setAttribute("d",on?"M5 3H10V21H5ZM14 3H19V21H14Z":"M6 3L21 12 6 21Z");
  }
  function pause(){
    if(raf!==null)cancelAnimationFrame(raf);
    raf=null;playing(false);
  }
  start.addEventListener("click",()=>{
    if(raf!==null){pause();return}
    if(slider.value==="100")slider.value=0;
    const epoch=performance.now()-Number(slider.value)*20;
    function tick(now){
      const v=Math.min(100,Math.max(0,Math.round((now-epoch)/20)));
      if(v!==Number(slider.value)){slider.value=v;draw()}
      if(v>=100){pause();return}
      raf=requestAnimationFrame(tick);
    }
    playing(true);draw();raf=requestAnimationFrame(tick);
  });
  slider.addEventListener("input",()=>{pause();draw()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  draw();stage.classList.add("interactive");

  const menu=el("contents"),wide=matchMedia("(min-width:1400px)");
  const fit=()=>{menu.open=wide.matches};
  fit();wide.addEventListener("change",fit);
  const links=Array.from(menu.querySelectorAll("a"));
  const sections=links.map(a=>el(a.hash.slice(1)));
  let pending=false;
  function update(){
    pending=false;
    let i=0;
    sections.forEach((section,j)=>{if(section.getBoundingClientRect().top<120)i=j});
    if(window.scrollY+innerHeight>=document.documentElement.scrollHeight-2)i=sections.length-1;
    links.forEach((a,j)=>{if(i===j)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")});
  }
  document.addEventListener("scroll",()=>{if(!pending){pending=true;requestAnimationFrame(update)}},{passive:true});
  update();
  document.addEventListener("pointerdown",e=>{if(!wide.matches&&!menu.contains(e.target))menu.open=false});
  menu.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&menu.open){menu.open=false;menu.querySelector("summary").focus()}
  });
  menu.addEventListener("click",e=>{
    if(!wide.matches&&e.target.closest("a"))menu.open=false;
  });
})();
