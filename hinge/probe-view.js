/* Display geometry for probe.html. All calculations use actual panel axes.
   The side projection intentionally drops x. The top display retains both
   in-plane displacements and applies the same scale to x and y. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const H=node?require("./model.js"):root.Hinge;
  const P=node?require("./probe-model.js"):root.HingeProbe;
  const {abs,hypot,max,min,ceil,sin,cos}=Math;
  const angles=Array.from({length:181},(_,i)=>(i-120)/4);
  angles.splice(angles.indexOf(9),0,P.second);
  const presets=[
    {k:0,delta:0,shift:[0,0,0]},
    {k:0,delta:P.second,shift:[0,0,0]},
    {k:0,delta:-2.75,shift:[0,0,0]},
    {k:0,delta:2.75,shift:[0,0,0]},
    {k:0,delta:0,shift:[3,-3,0]},
    {k:0,delta:-30,shift:[0,0,0]}];
  const initial=presets[1];
  function valid(k,delta,shift){
    if(!Number.isInteger(k)||k<0||k>80||!angles.includes(delta)||
      !Array.isArray(shift)||shift.length!==3||
      ![0,1,2].every(i=>Number.isInteger(4*shift[i])&&abs(shift[i])<=8&&typeof shift[i]==="number"))
      throw new RangeError("Outside the optical controls");
    return {k,delta,shift:shift.slice()};
  }
  function url({k,delta,shift}){
    valid(k,delta,shift);
    const [x,y,z]=shift;
    return "probe.html?"+new URLSearchParams({frame:k,delta:delta===P.second?"center":delta,x,y,z});
  }
  function parse(s){
    const data=new URLSearchParams(s);
    if(![...data.keys()].length)return valid(initial.k,initial.delta,initial.shift);
    const raw={frame:0,delta:0,x:0,y:0,z:0},seen=new Set();
    for(const [key,v] of data){
      if(!Object.hasOwn(raw,key)||seen.has(key))return null;
      if(key==="delta"&&v==="center")raw.delta=P.second;
      else if(/^-?(0|[1-9][0-9]?)(\.(0|25|50?|75))?$/.test(v))raw[key]=Number(v);
      else return null;
      seen.add(key);
    }
    try{return valid(raw.frame,raw.delta,[raw.x,raw.y,raw.z]);}catch{return null;}
  }
  function side(trial){
    const W=640,Ht=366;
    const [,,b]=P.mark;
    const yz=p=>p.slice(1);
    const y0=yz(trial.originL),v=yz(trial.axisL);
    const ray=t=>[y0[0]-t*v[0],y0[1]-t*v[1]];
    const top=[[0,b],[-136,b],[-136,0],[0,0]];
    const d=trial.delta*H.rad,c=cos(d),s=sin(d);
    const proposal=top.map(([y,z])=>[y*c+z*s,-y*s+z*c]);
    const all=[...top,...proposal,y0,ray(50),ray(45),ray(40)];
    if(trial.hit)all.push(yz(trial.hit.pointL));
    // Fit the entire sightline, including below-plane and displaced cases.
    // Use the same physical scale for both projected coordinates.
    const bottom=min(-12,...all.map(p=>p[1])),upper=max(82,...all.map(p=>p[1]));
    const scale=min((W-72)/146,(Ht-54)/(upper-bottom));
    const pivotX=W/2+66*scale;
    const pivotY=Ht/2+(upper+bottom)/2*scale;
    const map=([y,z])=>[pivotX+y*scale,pivotY-z*scale];
    const at=n=>map(ray(n));
    const tick=(p,r)=>[p[0]+r*v[1],p[1]+r*v[0]];
    const lead=trial.hit?min(8,trial.hit.travel*.75):8;
    const width=t=>[tick(at(t),-10),tick(at(t),10)];
    return {W,H:Ht,scale,map,at,top:top.map(map),pivot:map([0,0]),
      proposal:proposal.map(map),nominal:map(yz(P.mark)),head:at(0),
      aim:at(45),tip:trial.hit?at(trial.hit.travel):at(45),
      spot:trial.hit?map(yz(trial.hit.pointL)):null,
      arrow:lead>=5?[at(lead),tick(at(lead-4),-6),tick(at(lead-4),6)]:[],
      range:[tick(at(40),-10),tick(at(40),10),tick(at(50),10),tick(at(50),-10)],
      cap1:width(40),cap2:width(50)};
  }
  function face(t){
    const W=320,H=276,cx=160,cy=138;
    const extent=t.hit?max(abs(t.hit.dx),abs(t.hit.dy)):0;
    const radius=max(6,2*ceil((extent+.48)/2));
    const scale=111/radius;
    const map=(x,y)=>[cx+x*scale,cy-y*scale];
    const inverse=(u,v)=>[(u-cx)/scale,(cy-v)/scale];
    const center=map(0,0),spot=t.hit?map(t.hit.dx,t.hit.dy):null;
    return {W,H,scale,radius,map,inverse,center,spot};
  }
  // Change the two tangential head coordinates only. A click is resolved
  // using the scale of the plot that was visible before the interaction.
  function move(t,u,v){
    if(!t.hit||![u,v].every(Number.isFinite))return null;
    const f=face(t),[x,y]=f.inverse(u,v);
    if(max(abs(x),abs(y))>f.radius+1e-8)return null;
    const requested=[t.shift[0]+x-t.hit.dx,t.shift[1]+y-t.hit.dy];
    const xy=requested.map(z=>max(-8,min(8,Math.round(4*z)/4)));
    return {shift:[...xy,t.shift[2]],limited:requested.some(z=>abs(z)>8+1e-8)};
  }
  const api={angles,presets,initial,valid,url,parse,side,face,move};
  if(node)module.exports=api;
  else root.ProbeView=api;
})(globalThis);
