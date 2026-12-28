// Separate browser implementation of the wrist sequence using 3x3 matrices.
(() => {
  "use strict";
  const el=id=>document.getElementById(id);
  const form=el("shield"), fields=Array.from(form.querySelectorAll("input,select"));
  const plus=(a,b)=>a.map((x,i)=>x+b[i]), minus=(a,b)=>a.map((x,i)=>x-b[i]);
  const scale=(c,a)=>a.map(x=>c*x), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const mv=(R,v)=>R.map(row=>dot(row,v)), tr=R=>R.map((_,j)=>R.map(row=>row[j]));
  const mag=v=>Math.hypot(...v), distance=(x,y)=>mag(minus(x,y));
  const {sin,cos}=Math, mark=[-.22,-.14,1.12];
  function matrix([a,b]){
    return [[cos(a),sin(a)*sin(b),sin(a)*cos(b)],[0,cos(b),-sin(b)],[-sin(a),cos(a)*sin(b),cos(a)*cos(b)]];
  }
  function camera(k,drift=false){
    const t=k/20;
    let center=[.07*sin(1.5*t),-.012+.015*cos(2*t),.02*cos(t)];
    if(drift)center=plus(center,scale(t,[.012,-.004,.002]));
    return [...center,.16*sin(2.2*t),.08*cos(1.3*t)];
  }
  function project(pose,p){
    const [x,y,z]=mv(tr(matrix(pose.slice(3))),minus(p,pose));
    return [320+510*x/z,240+510*y/z,z];
  }
  function lift(pose,[u,v,z]){
    const q=[(u-320)*z/510,(v-240)*z/510,z];
    return plus(mv(matrix(pose.slice(3)),q),pose);
  }
  function measure(pose,p,quantize){
    const r=(.7-pose[2])/(p[2]-pose[2]);
    const [x,y]=plus(scale(r,minus(p,pose)),pose);
    if(r>0&&r<1&&Math.abs(x)<=.035&&y>=-.002&&y<=.055)return null;
    const q=project(pose,p);
    if(q[0]<0||q[0]>=640||q[1]<0||q[1]>=480||q[2]<=0)return null;
    return quantize?q.map((v,i)=>Math.round(v*(i===2?500:4))/(i===2?500:4)):q;
  }
  function scene(k,lag,period,quantize){
    const t=k/20, pose=camera(k), target=[.14*(t-2),.026,1+.02*sin(t)];
    const items=[target,[-.14*(t-2),-.035,1.045]].map((p,j)=>({q:measure(pose,p,quantize),j})).filter(x=>x.q);
    items.sort((a,b)=>a.q[0]-b.q[0]||a.q[1]-b.q[1]||a.q[2]-b.q[2]);
    const slot=items.findIndex(x=>x.j===0);
    const input={k,lag,latest:camera(k-lag,true),prior:camera(k-lag-1,true),
                 marker:k%period===0?measure(pose,mark,quantize):null,
                 detections:items.map(x=>x.q),seed:k===0?slot:-1};
    return {input,truth:{target,slot,pose}};
  }
  // The estimator receives no labels and has no access to the next exposure.
  function tracker(gate,policy,advance,anchor){
    let correction=[0,0,0], history=[];
    return function({k,lag,latest,prior,marker,detections,seed}){
      const pose=plus(latest,scale(advance?lag:0,minus(latest,prior)));
      if(anchor&&marker)correction=minus(mark,lift(pose,marker));
      correction.forEach((x,j)=>pose[j]+=x);
      const points=detections.map(q=>lift(pose,q));
      const last=history[history.length-1], first=history[0];
      const mu=!last?null:first===last?last.p:
          plus(last.p,scale((k-last.k)/(last.k-first.k),minus(last.p,first.p)));
      const distances=points.map(p=>mu?distance(p,mu):Infinity);
      let slot=seed;
      if(k>0){
        if(policy==="left")slot=points.length?0:-1;
        else{
          const best=Math.min(...distances);
          slot=best<=gate/1000?distances.indexOf(best):-1;
        }
      }
      const p=points[slot]||null;
      if(p){
        history.push({k,p});
        if(history.length>6)history.shift();
      }
      return {pose,p,slot,mu,points};
    };
  }
  function run(lag,period,gate,policy,advance,anchor,quantize){
    const step=tracker(gate,policy,advance,anchor);
    let previous,frames=[],errors=[],hidden=0,wrong=0,success=0,visible=0;
    for(let k=0;k<=80;k++){
      const {input,truth}=scene(k,lag,period,quantize);
      const a=step(input);
      const r=previous&&a.p?minus(input.detections[a.slot].slice(0,2),project(a.pose,previous)):null;
      previous=a.p;
      const e=a.p?1000*distance(a.p,truth.target):null;
      if(truth.slot>=0)visible++;
      let state="Abstain";
      if(a.p){
        errors.push(e);
        if(truth.slot<0){hidden++;state="Hidden call"}
        else if(truth.slot!==a.slot){wrong++;state="Wrong ID"}
        else if(e<=15){success++;state="Hit"}
        else state="Over 15 mm";
      }
      frames.push({input,truth,...a,e,r,state});
    }
    errors.sort((a,b)=>a-b);
    return {frames,visible,answered:errors.length,success,wrong,hidden,p95:errors[Math.ceil(.95*errors.length)-1]};
  }
  const white="#ecf6ff", cyan="#75dfed", warm="#ffb380", muted="#b7cad8";
  const text=(x,y,s,c=white,anchor="start",size=15)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${c}" font-size="${size}">${s}</text>`;
  const line=(x,y,u,v,c="#41586c",dash="none")=>`<path d="M${x} ${y} L${u} ${v}" stroke="${c}" stroke-dasharray="${dash}" fill="none"/>`;
  const circle=(x,y,r,c,stroke=c,width=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="${width}"/>`;
  const fmt=(v,d=2)=>v===null?"—":v.toFixed(d);
  function sensor(f){
    const {input,truth}=f;
    let s=text(4,18,"Sensor · 640 × 480 px")+text(356,18,"k = "+input.k,warm,"end");
    s+='<rect x="4" y="30" width="352" height="264" fill="#162f45" stroke="#718da2"/>';
    const X=u=>4+.55*u,Y=v=>30+.55*v;
    for(let j=1;j<4;j++)s+=line(X(j*160),30,X(j*160),294)+line(4,Y(j*120),356,Y(j*120));
    const panel=[[-1,-.002],[1,-.002],[1,.055],[-1,.055]].map(([m,y])=>{
      const [u,v]=project(truth.pose,[m*.035,y,.7]);
      return X(u)+","+Y(v);
    });
    s+=`<polygon points="${panel.join(" ")}" fill="#7b96a9" stroke="#d8e4ef"/>`;
    if(input.marker){
      const [u,v]=input.marker;
      s+=`<rect x="${X(u)-5}" y="${Y(v)-5}" width="10" height="10" fill="${warm}"/>`;
    }
    input.detections.forEach(([u,v],j)=>{
      s+=circle(X(u),Y(v),5,cyan);
      if(f.slot===j)s+=circle(X(u),Y(v),11,"none",white,2.5);
      s+=text(X(u),Y(v)+(j===0?-19:29),j,white,"middle",16);
    });
    el("sensor").innerHTML=s;
  }
  function chart(frames,k){
    const X=j=>48+j*3.75,Y=m=>105-m*212;
    let s=text(3,18,"Base x (m)")+text(348,18,"frame",muted,"end");
    const gaps=frames.filter(f=>f.truth.slot<0);
    if(gaps.length)s+=`<rect x="${X(gaps[0].input.k-.5)}" y="30" width="${3.75*gaps.length}" height="150" fill="#35485d"/>`;
    for(const x of [-.3,0,.3])s+=text(42,Y(x)+5,x.toFixed(1),muted,"end")+line(48,Y(x),348,Y(x));
    for(const j of [0,20,40,60,80])s+=text(X(j),200,j,muted,"middle");
    s+=line(X(0),Y(-.28),X(80),Y(.28),warm,"5 4");
    for(const f of frames)if(f.p)s+=circle(X(f.input.k),Y(f.p[0]),2.1,cyan);
    s+=line(X(k),30,X(k),180,white);
    const p=frames[k].p;
    if(p)s+=circle(X(k),Y(p[0]),5,"none",white,2);
    el("trail").innerHTML=s;
  }
  function update(){
    const [k,lag,period,gate]=fields.slice(0,4).map(e=>Number(e.value));
    const policy=el("policy").value, advance=!el("stale").checked, anchor=!el("free").checked, quantize=!el("exact").checked;
    [k+" · "+(k/20).toFixed(2)+" s",lag*50+" ms",period+" frames",gate+" mm"].forEach((s,j)=>{
      fields[j].setAttribute("aria-valuetext",s);
      fields[j].parentElement.querySelector(".reading").textContent=s;
    });
    el("radius").disabled=policy==="left";
    const {frames,visible,answered,success,wrong,hidden,p95}=run(lag,period,gate,policy,advance,anchor,quantize);
    const f=frames[k];
    sensor(f);chart(frames,k);
    const labels=[success+"/"+visible,answered+"/81",hidden+" / "+wrong];
    form.querySelectorAll(".stats strong").forEach((node,j)=>node.textContent=labels[j]);
    el("total").textContent="95th percentile error across all answers · "+fmt(p95,3)+" mm";
    const detail=f.input.detections.map(([u,v,z],j)=>"Slot "+j+" · ("+u.toFixed(2)+", "+v.toFixed(2)+") px at "+z.toFixed(4)+" m"+(f.mu?" · "+(1000*distance(f.mu,f.points[j])).toFixed(2)+" mm from prediction":"")).join(". ");
    const evidence=f.truth.slot<0?"Target hidden":"Target slot "+f.truth.slot;
    el("readout").textContent="Frame "+k+" · "+f.state+". "+evidence+". "+(f.slot<0?"No selection.":"Selected "+f.slot+" with "+fmt(f.e)+" mm error.")+" "+(f.input.marker?"Marker sampled.":"No marker sample.")+" "+detail+".";
    el("command").textContent="python3 shield.py --lag "+lag+" --period "+period+" --policy "+policy+(policy==="gate"?" --gate "+gate:"")+(advance?"":" --stale")+(anchor?"":" --no-anchor")+(quantize?"":" --exact");
    el("events").innerHTML=frames.map(b=>`<tr><th scope="row">${b.input.k}</th><td>${b.state}</td><td>${b.p?fmt(b.p[0],5):"—"}</td><td>${fmt(b.e,3)}</td><td>${b.r?b.r.map(d=>fmt(d,3)).join(", "):"—"}</td></tr>`).join("");
  }
  const presets=[
    [50,2,8,40,"gate",false,false,false],[40,2,8,80,"gate",false,false,false],
    [50,2,8,40,"left",false,false,false],[16,2,8,40,"gate",true,false,false],
    [80,2,8,40,"gate",false,true,false],[50,5,8,40,"gate",false,false,false]
  ];
  form.querySelectorAll("[data-preset]").forEach(button=>button.addEventListener("click",()=>{
    presets[Number(button.dataset.preset)].forEach((value,j)=>{
      if(typeof value==="boolean")fields[j].checked=value;
      else fields[j].value=value;
    });
    update();
  }));
  form.addEventListener("input",update);
  update();
})();
