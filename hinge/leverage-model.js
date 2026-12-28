/* Error budget for a two-mark capture, after removing true rigid motion.
   Static marks only. Query bearings are angles about the survey midpoint.
   The constructed query can vary its bearing to attain the envelope. */
(function(root){
  "use strict";
  const R=typeof module!=="undefined" && module.exports?require("./registration.js"):root.HingeRegistration;
  const {plus,minus,distance,turn,average}=R;
  const {PI,cos,sin,sqrt,hypot,atan2,asin}=Math;
  const scale=(x,p)=>p.map(v=>x*v);
  const norm=p=>hypot(...p);
  const heading=([x,y])=>atan2(y,x);
  const polar=(r,a)=>[r*cos(a),r*sin(a)];
  const quarter=PI/2;
  const rad=PI/180;
  const within=(x,low,high)=>Number.isFinite(x)&&x>=low&&x<=high;

  function inputs(span,noise,lever) {
    if(!within(span,1,1000)||!within(noise,0,5)||!within(lever,0,2000))
      throw new RangeError("Use a 1–1000 mm span, 0–5 mm noise and a 0–2000 mm radius");
    return 2*noise<span;
  }
  function at(span,noise,lever,t) {
    // Split in radians. Keep the endpoints exact for zero-length vectors.
    if(!within(t,0,quarter))throw new RangeError("Split outside the first quadrant");
    if(!inputs(span,noise,lever))return null;
    const d=noise*sin(t), m=t===quarter?0:noise*cos(t);
    const alpha=asin(2*d/span);
    const chord=2*lever*sin(alpha/2);
    return {t,d,m,alpha,chord,total:m+chord};
  }
  function grid(span,noise,lever,steps) {
    if(!Number.isInteger(steps)||steps<1||steps>16384)throw new RangeError("Invalid interval count");
    if(!inputs(span,noise,lever))return null;
    const nodes=Array.from({length:steps+1},(_,j)=>at(span,noise,lever,quarter*(j/steps)));
    let best=0,worst=0,upper=-Infinity;
    const intervals=[];
    for(let j=0;j<steps;j++) {
      const cap=nodes[j].m+nodes[j+1].chord;
      intervals.push(cap);
      if(cap>upper){worst=j;upper=cap;}
      if(nodes[j+1].total>nodes[best].total)best=j+1;
    }
    const lower=nodes[best].total;
    const simple=noise+nodes[steps].chord;
    const cauchy=noise*hypot(1,2*lever/span/cos(nodes[steps].alpha/2));
    return {steps,nodes,intervals,lower,upper,gap:upper-lower,best,worst,simple,cauchy};
  }
  function measure(span,noise,errors,query) {
    // Reference orientation is +X. Raw positions share that frame before
    // detector errors are applied. The query has no detector noise.
    const length=norm(query);
    const lever=length>2000&&length<2000+1e-10?2000:length;
    if(!inputs(span,noise,lever))return null;
    if(errors.length!==2||errors.some(p=>p.length!==2||!(norm(p)<=noise+1e-8)))
      throw new RangeError("Endpoint noise exceeds the measurement bound");
    const left=plus([-span/2,0],errors[0]), right=plus([span/2,0],errors[1]);
    const c=average(errors), delta=scale(.5,minus(errors[1],errors[0]));
    const raw=minus(right,left);
    const alpha=heading(raw);
    const rotated=turn(-alpha,query);
    const corrected=turn(-alpha,minus(query,c));
    const split=noise===0?0:asin(Math.min(1,norm(delta)/noise));
    return {span,noise,lever,errors,query,left,right,c,delta,raw,alpha,rotated,corrected,
      chord:distance(rotated,query),error:distance(corrected,query),split,cap:at(span,noise,lever,split)};
  }
  function construct(span,noise,lever,t,mode="adverse") {
    // For the same pair of error vectors, changing only the query can
    // make the translation and rotation terms add or partially cancel.
    const terms=at(span,noise,lever,t);
    if(!terms)return null;
    const {d,m,alpha}=terms;
    const c=polar(m,alpha), delta=polar(d,alpha+quarter);
    const bearing=mode==="adverse"?alpha/2-quarter:mode==="opposite"?alpha/2+quarter:mode;
    if(!within(bearing,-PI,PI))throw new RangeError("Invalid query bearing");
    const out=measure(span,noise,[minus(c,delta),plus(c,delta)],polar(lever,bearing));
    return {...out,lever,split:t,cap:terms,bearing,mode};
  }
  function scene(stamp,noise,group) {
    if(!["wide","short"].includes(group)||!Number.isInteger(stamp)||stamp%R.step!==0)
      throw new RangeError("Use a scheduled capture and a matched static pair");
    const packet=R.capture(stamp,{group,noise,lag:0});
    const {pairs}=packet;
    const span=distance(...pairs.map(p=>p.survey));
    const middle=average(pairs.map(p=>p.survey));
    // Only the evaluator can undo D. This re-expression preserves the
    // registration error and exposes the actual error budget in XY.
    const D=R.slip(stamp);
    const errors=pairs.map(p=>turn(-D.angle,minus(p.raw,R.apply(D,p.survey))));
    const query=minus(R.diagnostic(stamp).camera,middle);
    const out=measure(span,noise,errors,query);
    return {...out,stamp,group,bearing:heading(query),mode:"observed"};
  }
  // Rotate both queries without changing the two measured marks.
  function compare(span,noise,lever,t,phi) {
    if(!within(phi,0,PI))throw new RangeError("Choose a query turn in [0,π]");
    const terms=at(span,noise,lever,t);
    if(!terms)return null;
    const bearing=terms.alpha/2-quarter+phi;
    const a=construct(span,noise,lever,t,bearing);
    const b=construct(span,noise,lever,t,bearing>0?bearing-PI:bearing+PI);
    const {m,chord:h}=terms;
    const invariant=2*(m*m+h*h);
    return {a,b,terms,phi,invariant};
  }
  // Translation falls and the chord rises with t. For r > 0, ε > 0
  // there is a unique interior split where the two magnitudes agree.
  function balance(span,noise,lever) {
    if(!inputs(span,noise,lever)||noise===0||lever===0)return null;
    let lo=0, hi=quarter;
    for(let i=0;i<55;i++){
      const mid=(lo+hi)/2, r=at(span,noise,lever,mid);
      if(r.m>r.chord)lo=mid;
      else hi=mid;
    }
    return (lo+hi)/2;
  }
  const api={compare,balance,at,grid,measure,construct,scene,rad,quarter,norm,heading,polar,scale};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  else root.Leverage=api;
})(globalThis);