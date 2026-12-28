/* Exact uncertainty limits and their graphical witnesses for a hinge.
   Angles use degrees at this interface. The optical solver uses world rays. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const P=node?require("./probe-model.js"):root.HingeProbe;
  const {cos,sin,atan,abs,round,min,max,PI,hypot}=Math;
  const rad=PI/180;
  // The half-angle substitution reduces the crossover to
  // (191u - 1)(u - 1) = 0. Only the first root is in the lab domain.
  const change=2*atan(1/191)/rad;
  const last=2*atan(5/(104+Math.sqrt(104**2+25+80)))/rad;
  const tied=P.budget(change).allowance;
  const presets=[
    [2,1.5,90],[.5,3.9,.5],[2.6,.4,90],
    [change,tied,change],[last,0,90],[2.75,0,90]
  ];
  const valid=(x,limit)=>{
    if(!Number.isFinite(x)||x<0||x>limit)throw new RangeError("Control outside interval");
    return x;
  };
  function stops(limit,unit,extra){
    const arr=Array.from({length:round(limit*unit)+1},(_,i)=>i/unit);
    // Include special analytical values individually. Do not move the
    // actual boundary to the nearest hundredth of a degree or millimeter.
    for(const v of extra)if(!arr.includes(v))arr.push(valid(v,limit));
    return arr.sort((a,b)=>a-b);
  }
  const angles=stops(3,100,[change,last]);
  const tidy=v=>abs(v)<1e-12?0:v;
  const number=v=>String(Number(tidy(v).toFixed(13)));
  function shiftAt(e,phi){
    valid(e,5);valid(phi,360);
    return [0,tidy(-e*cos(phi*rad)),tidy(-e*sin(phi*rad))];
  }
  // The actuator specification is quantized, but every query certifies
  // an entire symmetric interval. Only the outer search is discrete.
  function inverse(e){
    valid(e,5);
    let lo=-1,hi=301;
    const log=[];
    while(hi-lo>1){
      const k=Math.floor((lo+hi)/2);
      const test=P.budget(k/100,e);
      log.push(k+(test.guaranteed?"+":"-"));
      if(test.guaranteed)lo=k;
      else hi=k;
    }
    return {best:lo<0?null:lo/100,next:hi>300?null:hi/100,log};
  }
  function study(d,e,phi){
    valid(d,3);valid(e,5);valid(phi,360);
    const limit=P.budget(d,e);
    const m=Math.floor(d*4);
    const grid=P.budget(m/4,e);
    const ray=p=>P.trial(40,-d,shiftAt(e,p));
    const spot=ray(d),travel=ray(90),probe=ray(phi);
    const lines=[d,grid.d].map(v=>"python3 probe.py --frame 40 --budget "+v+" --ball "+e);
    lines.push("python3 probe.py --frame 40 --delta "+number(-d)+" --shift "+probe.shift.map(number).join(" "));
    return {d,e,phi,limit,grid,count:2*m+1,spot,travel,probe,lines,
      eStops:stops(5,100,limit.allowance===null?[e]:[e,limit.allowance]),
      phiStops:stops(360,1,[d,phi])};
  }
  const curves=angles.map(d=>P.budget(d));
  function chart(data,compact=false){
    const {d,e,grid}=data;
    const W=compact?360:660,H=compact?319:388;
    const left=compact?35:46,right=W-19,top=16,bottom=H-58;
    const x=v=>left+(right-left)*v/3;
    const y=v=>top+(5-v)*(bottom-top)/6;
    const at=(u,v)=>[max(0,min(300,round((u-left)*300/(right-left))))/100,
                     max(0,min(500,round(500-(v-top)*600/(bottom-top))))/100];
    const points=k=>curves.map(b=>[x(b.d),y(b[k])]);
    const feasible=curves.filter(b=>b.allowance!==null).map(b=>[x(b.d),y(b.allowance)]);
    return {W,H,x,y,at,left,right,top,bottom,
      spot:points("lateral"),range:points("axial"),
      area:[[x(0),y(0)],...feasible],current:[x(d),y(e)],
      cross:[x(change),y(tied)],end:[x(last),y(0)],
      samples:Array.from({length:round(4*grid.d)+1},(_,i)=>[x(i/4),y(e)])};
  }
  function disk(data){
    const W=350,H=292,cx=175,cy=146,r=103;
    // Avoid hiding the most informative small displacements near the origin.
    const extent=data.e===0?5:[.01,.02,.05,.1,.2,.5,1,2,5].find(v=>v>=data.e);
    const map=(y,z)=>[cx+y*r/extent,cy-z*r/extent];
    const point=t=>map(t.shift[1],t.shift[2]);
    const bearing=(u,v)=>{
      const x=cx-u,y=v-cy;
      if(hypot(x,y)<4||!Number.isFinite(x+y))return null;
      return round((Math.atan2(y,x)/rad+360)%360)%360;
    };
    return {W,H,cx,cy,r,extent,ball:r*data.e/extent,map,bearing,
      spot:point(data.spot),range:point(data.travel),current:point(data.probe)};
  }
  const api={inverse,change,last,tied,presets,angles,shiftAt,study,chart,disk};
  if(node)module.exports=api;
  else root.ProbeTolerance=api;
})(globalThis);
