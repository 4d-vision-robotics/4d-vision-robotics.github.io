/* Retrospective scorer. It accepts completed proposals and never edits an
   aim, correction or admission rule. Positive travel along -outward only. */
(function(root,P){
  "use strict";
  const dot=(p,q)=>p.reduce((sum,x,i)=>sum+x*q[i],0);
  const difference=(p,q)=>p.map((x,i)=>x-q[i]);
  const eps=1e-8,angular=1e-10;
  function intersect(beam,surface){
    const {origin,outward}=beam;
    const {normal,mark,u,v}=surface;
    const numerator=dot(difference(origin,mark),normal);
    const denominator=dot(outward,normal);
    if(denominator<=angular||numerator<=eps)return null;
    const travel=numerator/denominator;
    const hit=origin.map((x,i)=>x-travel*outward[i]);
    const offset=difference(hit,mark);
    const dx=dot(offset,u),dy=dot(offset,v);
    const tilt=Math.atan2(Math.hypot(dot(outward,u),dot(outward,v)),denominator);
    return {dx,dy,travel,tilt,hit,spot:Math.hypot(dx,dy),range:Math.abs(travel-P.travel)};
  }
  function failure(hit){
    if(!hit)return ["no-ray"];
    return Object.keys(P.limits).filter(key=>hit[key]>P.limits[key]+(key==="tilt"?angular:eps));
  }
  function evaluate(row,target) {
    const rad=target.deg*Math.PI/180;
    const surface=P.face(row.rail,rad);
    const results={};
    for(const [mode,plan] of Object.entries(row.plans)){
      if(row.forecast.k!==plan.issue||row.forecast.n!==plan.target||plan.map.mode!==mode)
        throw new Error("Mismatched issue, target or correction policy");
      const hit=plan.beam?intersect(plan.beam,surface):null;
      const failures=plan.beam?failure(hit):["no-proposal"];
      const pass=failures.length===0;
      if(!pass&&plan.admitted)throw new Error("Admitted failure at issue "+plan.issue);
      results[mode]={hit,failures,pass};
    }
    return {...row,actual:rad,state:target.state,results};
  }
  function score(frozen,labels) {
    if(!Array.isArray(frozen)||!frozen.length||!Array.isArray(labels)||labels.length!==81||
       frozen.length!==81-frozen[0].forecast.h)throw new Error("Expected a full issue grid");
    return frozen.map((row,i)=>{
      if(row.forecast.k!==i||row.forecast.n!==i+frozen[0].forecast.h)
        throw new Error("Issue grid changed before evaluation");
      return evaluate(row,labels[row.forecast.n]);
    });
  }
  function matched(rows,left,right) {
    if(!rows.length||left===right)throw new Error("Select two distinct policies");
    const bins={both:[],left:[],right:[],neither:[]};
    for(const r of rows){
      const a=r.results[left],b=r.results[right];
      if(!a||!b)throw new Error("Missing comparison");
      const group=a.pass?(b.pass?"both":"left"):(b.pass?"right":"neither");
      bins[group].push(r.forecast.k);
    }
    return bins;
  }
  function summarize(rows,map,enclosure="own",reserve=0) {
    if(!["own","basic","joint"].includes(enclosure))throw new Error("Invalid enclosure");
    const totals={opportunities:rows.length,passes:0,admitted:0,wrong:0,held:0,absent:0,noRay:0};
    for(const row of rows){
      const trial=row.results[map],plan=row.plans[map];
      if(!trial||!plan)throw new Error("Unobserved map");
      const vote=P.admit(plan[enclosure],reserve);
      totals.passes+=Number(trial.pass);
      totals.admitted+=Number(vote);
      totals.wrong+=Number(vote&&!trial.pass);
      totals.held+=Number(!vote&&trial.pass);
      totals.absent+=Number(!plan.beam);
      totals.noRay+=Number(!!plan.beam&&!trial.hit);
    }
    return totals;
  }
  const api={intersect,failure,evaluate,score,matched,summarize};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.LidScore=api;
})(globalThis,typeof module!=="undefined"&&module.exports?require("./placement-model.js"):globalThis.LidPlacement);
