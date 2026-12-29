/* Scheduled inspection in survey coordinates. The map available at issue
   time places the programmed carrier pose at the target time. No labels. */
(function(root,M,F){
  "use strict";
  const {sin,cos,hypot,PI}=Math;
  const {rad}=M;
  const travel=45,limits=Object.freeze({spot:4,range:5,tilt:6*rad});
  const modes=Object.freeze(["survey","raw","fixed","burst","arrival"]);
  const speed=hypot(.075+2/29,.045+1.7/47),turn=rad*(.005+.16/31);
  const add=(p,q)=>p.map((x,i)=>x+q[i]);
  const sub=(p,q)=>p.map((x,i)=>x-q[i]);
  const mul=(a,p)=>p.map(x=>a*x);
  const rotate=(angle,[x,y,z])=>[x*cos(angle)-y*sin(angle),x*sin(angle)+y*cos(angle),z];
  function drift(t) {
    return {p:[.075*t+2*sin(t/29),-.045*t+1.7*sin(t/47),0],
            yaw:rad*(.005*t+.16*sin(t/31))};
  }
  function registry(k,mode) {
    if(!Number.isInteger(k)||k<0||k>80||!modes.includes(mode))throw new Error("Invalid map query");
    const delayed=mode==="arrival"||mode==="burst";
    const log=[];
    // Only generate packets that have arrived by k, then sort by arrival.
    if(delayed||mode==="fixed"){
      for(let capture=0;capture<=k;capture+=20){
        const received=capture+4+(delayed&&capture%60===20?28:0);
        if(received<=k)log.push({capture,received});
      }
    }
    log.sort((a,b)=>a.received-b.received);
    let stamp=null;
    for(const msg of log){
      msg.previous=stamp;
      msg.applied=mode==="arrival"||stamp===null||msg.capture>stamp;
      if(msg.applied)stamp=msg.capture;
    }
    const received=log.filter(row=>row.received===k).map(row=>row.capture);
    const now=drift(mode==="survey"?0:k);
    const prior=drift(stamp??0);
    // D(stamp)^-1 D(k) expressed as a yaw and translation.
    const delta=rotate(-prior.yaw,sub(now.p,prior.p));
    const yaw=now.yaw-prior.yaw;
    const age=mode==="survey"?0:k-(stamp??0);
    return {mode,k,stamp,received,log,age,delta,yaw};
  }
  function face(rail,angle) {
    if(!Number.isFinite(angle)||angle<0||angle>M.limit||!Array.isArray(rail)||
       rail.length!==4||!rail.every(Number.isFinite))throw new RangeError("Invalid panel pose");
    const yaw=rail[3]*rad;
    const vector=p=>rotate(yaw,p);
    const mark=add(rail.slice(0,3),vector(M.location("stud",angle)));
    return {mark,normal:vector([0,sin(angle),cos(angle)]),
            u:vector([1,0,0]),v:vector([0,cos(angle),-sin(angle)])};
  }
  function envelope(angle,age,lever){
    if(!Number.isFinite(angle)||angle<0||angle>M.limit||!Number.isInteger(age)||age<0||age>80||
       !Number.isFinite(lever)||lever<0)throw new RangeError("Invalid bound inputs");
    const beta=turn*age;
    const shift=speed*age,chord=2*lever*sin(beta/2);
    const marker=shift+chord,tilt=angle+beta;
    const bound={angle,beta,lever,shift,chord,marker,tilt,range:null,spot:null};
    if(tilt>=PI/2)return bound;
    const loss=2*sin(angle/2)**2;
    const along=104*sin(angle)+8*loss+marker;
    const across=104*loss+8*sin(angle)+marker;
    bound.range=along/cos(tilt);
    bound.spot=across+bound.range*sin(tilt);
    return bound;
  }
  function admit(bound,reserve=0){
    if(!(typeof reserve==="number"&&reserve>=0&&reserve<=1))throw new RangeError("Reserve must be between zero and one");
    return !!bound&&Object.entries(limits).every(([name,limit])=>
      Number.isFinite(bound[name])&&bound[name]>=0&&bound[name]<=limit*(1-reserve));
  }
  function plan(f,rail,method,mapping) {
    if(!["hold","slope","speed","pair"].includes(method)) throw new Error("Unknown estimate");
    const map=registry(f.k,mapping);
    const proposal=f.proposals[method];
    if(!proposal&&Object.keys(f.proposals).length)throw new Error("Estimate needs a supported interval");
    const base={issue:f.k,target:f.n,method,map,proposal:proposal??null,
                beam:null,own:null,basic:null,joint:null,admitted:false};
    if(!proposal)return base;
    const nominal=face(rail,proposal.angle);
    const ink=add(rotate(map.yaw,nominal.mark),map.delta);
    const outward=rotate(map.yaw,nominal.normal);
    const origin=add(ink,mul(travel,outward));
    base.beam={origin,outward,ink};
    if(f.limits){
      const lever=hypot(nominal.mark[0],nominal.mark[1]);
      const bound=({band:[lo,hi]})=>envelope(Math.max(proposal.angle-lo,hi-proposal.angle),map.age,lever);
      base.basic=bound(f.limits.basic);
      base.joint=bound(f.limits.joint);
      base.own=method==="pair"?base.joint:base.basic;
      base.admitted=admit(base.own);
    }
    return base;
  }
  function* schedule(input,program,options) {
    const {method="slope",maps=modes}=options;
    if(!Array.isArray(program)||program.length!==81||!Array.isArray(maps)||!maps.length||
       new Set(maps).size!==maps.length||maps.some(m=>!modes.includes(m)))throw new Error("Check map list and carrier schedule");
    for(const f of F.replay(input,options)){
      const targetRail=program[f.n];
      const plans=Object.fromEntries(maps.map(m=>[m,plan(f,targetRail,method,m)]));
      yield {forecast:f,rail:targetRail,plans};
    }
  }
  const api={limits,travel,modes,registry,face,envelope,admit,plan,schedule};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.LidPlacement=api;
})(globalThis,typeof module!=="undefined"&&module.exports?require("./sensor-model.js"):globalThis.LidMeasure,
   typeof module!=="undefined"&&module.exports?require("./forecast-model.js"):globalThis.LidForecast);
