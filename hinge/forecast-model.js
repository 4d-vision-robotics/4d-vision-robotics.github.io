/* Forecast from a prefix of camera packets. Works without target labels. */
(function (root,M) {
  "use strict";
  const speed=4*M.rad, change=.4*M.rad, margin=1e-12;
  const outage=k=>(10<=k&&k<=14)||(37<=k&&k<=41)||(60<=k&&k<=62);
  const valid=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  const clamp=x=>Math.max(0,Math.min(M.limit,x));
  const radius=b=>(b[1]-b[0])/2;
  function through(a,b,n) {
    const span=b.k-a.k, ahead=n-b.k;
    if(!(span>0&&ahead>=0&&a.band&&b.band)) throw new Error("Expected two dated intervals");
    const ratio=ahead/span;
    // Center and radius propagate separately. Both uncertain endpoints
    // add to the radius because the older mark has a negative weight.
    const center=(1+ratio)*M.midpoint(b.band)-ratio*M.midpoint(a.band);
    const measurement=(1+ratio)*radius(b.band)+ratio*radius(a.band);
    const curvature=change*ahead*(ahead+span)/2;
    const width=measurement+curvature;
    return {ticks:[a.k,b.k],band:[center-width,center+width],center,measurement,curvature};
  }
  function tighten(current,candidate,guard=margin) {
    let {band:[lo,hi],low,high}=current;
    const [a,b]=candidate.band;
    if(!Number.isFinite(a)||!Number.isFinite(b)||a>b) throw new Error("Invalid constraint");
    if(a-guard>lo){lo=a-guard;low=candidate.ticks;}
    if(b+guard<hi){hi=b+guard;high=candidate.ticks;}
    if(lo>hi) throw new Error("Opening constraints contradict one another");
    return {band:[lo,hi],low,high};
  }
  function enclose(history,n) {
    if(!history.length||history.some(r=>!r.band)) return null;
    const singles=history.map(r=>{
      const d=speed*(n-r.k);
      return {ticks:[r.k],band:[r.band[0]-d,r.band[1]+d]};
    });
    let basic={band:[0,M.limit],low:[],high:[]};
    for (const one of singles) basic=tighten(basic,one,one.ticks[0]===n?0:margin);
    const pairs=[];
    let joint=basic;
    for (let i=0;i<history.length;i++) for (let j=i+1;j<history.length;j++) {
      const two=through(history[i],history[j],n);
      joint=tighten(joint,two);
      pairs.push(two);
    }
    return {basic,joint,singles,pairs};
  }
  function estimate(history,k,h,status) {
    const n=k+h, last=history[history.length-1];
    const limits=enclose(history,n), predictions={};
    if (last) {
      predictions.hold=last.angle;
      const prev=history[history.length-2];
      predictions.slope=prev?last.angle+(n-last.k)*(last.angle-prev.angle)/(last.k-prev.k):last.angle;
      if (limits) {
        predictions.speed=M.midpoint(limits.basic.band);
        predictions.pair=M.midpoint(limits.joint.band);
      }
    }
    const proposals={};
    for(const [name,raw] of Object.entries(predictions)) {
      const angle=clamp(raw);
      const error=band=>Math.max(angle-band[0],band[1]-angle);
      const evidence=limits?(name==="pair"?limits.joint:limits.basic):null;
      proposals[name]={raw,angle,worst:evidence?error(evidence.band):null,
                       common:limits?error(limits.joint.band):null};
    }
    return {k,n,h,status,history:history.slice(),age:last?k-last.k:null,
            exposure:last?n-last.k:null,limits,proposals};
  }
  function* replay(stream,{mode="fine",rule="panel",horizon=3,gaps=true}={}) {
    if(!valid(horizon,0,8)||typeof gaps!=="boolean"||!["fine","coarse"].includes(mode)||
       !["circle","stud","panel"].includes(rule)) throw new Error("Invalid replay settings");
    const history=[];
    for(let k=0;k<=80-horizon;k++) {
      const lost=gaps&&outage(k);
      const reading=lost?null:M.decide(M.inspect(stream[k],mode),rule);
      if(reading) {
        history.push({...reading,k});
        if(history.length>8) history.shift();
      }
      yield estimate(history,k,horizon,reading?"accepted":lost?"lost":"unmatched");
    }
  }
  function prefix(stream,k,settings={}) {
    if(!valid(k,0,80-(settings.horizon??3))) throw new RangeError("Invalid issue time");
    const records=[];
    for (const r of replay(stream,settings)) {
      records.push(r);
      if(r.k===k) return records;
    }
    throw new RangeError("No scheduled inspection");
  }
  const api={speed,change,outage,through,enclose,replay,prefix};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.LidForecast=api;
})(globalThis,typeof module!=="undefined"&&module.exports?require("./sensor-model.js"):globalThis.LidMeasure);
