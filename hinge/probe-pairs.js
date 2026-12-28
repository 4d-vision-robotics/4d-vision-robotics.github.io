/* Compare repeated optical trials on a fixed quarter-degree grid. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const P=node?require("./probe-model.js"):root.HingeProbe;
  const V=node?require("./probe-view.js"):root.ProbeView;
  const cases=[
    {title:"Same total",shift:[3,-2,1],delta:-2.75,metric:"travel"},
    {title:"Only z",shift:[0,0,1],delta:2.25,metric:"travel"},
    {title:"New reasons",shift:[3,-2,0],delta:-10,metric:"radius"},
    {title:"Double count",shift:[3,-3,0],delta:0,metric:"radius"},
    {title:"Boundary",shift:[4,0,0],delta:0,metric:"radius"},
    {title:"No shift",shift:[0,0,0],delta:0,metric:"tilt"}
  ];
  function key(p){
    if(!Number.isInteger(p*4)||p< -10||p>10||!Number.isFinite(p))throw new RangeError("Invalid sample");
    return p*4+40;
  }
  function compare(shift,k=0){
    V.valid(k,0,shift);
    const {pairs,counts}=P.matched(k,shift);
    const groups={both:[],lost:[],gained:[],neither:[],reasons:[],changed:[]};
    for(const {delta,state,before,after} of pairs){
      groups[state].push(delta);
      if(before.ok!==after.ok)groups.changed.push(delta);
      if(state==="neither"&&before.failures.join()!==after.failures.join())groups.reasons.push(delta);
    }
    const reset=shift.map((s,j)=>{
      const e=shift.slice();e[j]=0;
      const rows=s===0?pairs.map(r=>r.after):P.sweep(k,e);
      const restored=[],removed=[];
      rows.forEach((r,i)=>{
        const prior=pairs[i].after;
        if(r.ok&&!prior.ok)restored.push(r.delta);
        if(!r.ok&&prior.ok)removed.push(r.delta);
      });
      return {shift:e,rows,pass:rows.filter(r=>r.ok).length,restored,removed};
    });
    const unique=new Set(reset.flatMap(row=>row.restored));
    const sum=reset.reduce((s,r)=>s+r.restored.length,0);
    return {shift:shift.slice(),k,pairs,groups,counts,reset,unique:unique.size,sum,
      before:counts.both+counts.lost,after:counts.both+counts.gained};
  }
  function spans(angles){
    const blocks=[];
    for(const x of angles){
      const prev=blocks[blocks.length-1];
      if(prev&&prev.last+.25===x)prev.last=x;
      else blocks.push({first:x,last:x});
    }
    return blocks;
  }
  const format=d=>String(d).replace("-","−")+"°";
  function describe(angles){
    return spans(angles).map(({first,last})=>first===last?format(first):format(first)+" to "+format(last)).join(", ")||"None";
  }
  const metrics={travel:{label:"Travel",unit:"mm",lo:40,hi:50},radius:{label:"Spot",unit:"mm",lo:0,hi:4},
    tilt:{label:"Incidence",unit:"°",lo:0,hi:6}};
  function chart(run,metric,delta,compact=false,focus=false){
    const i=key(delta);
    if(!Object.hasOwn(metrics,metric))throw new RangeError("Unknown plot");
    const {lo,hi}=metrics[metric];
    const mid=focus?Math.max(-8,Math.min(8,Math.round(delta))):0;
    const left=mid-(focus?2:10),right=2*mid-left;
    const visible=run.pairs.slice(key(left),key(right)+1);
    const W=compact?360:700,H=compact?343:382;
    const x0=compact?39:58,x1=W-(focus?25:18),y0=18,y1=H-131;
    const values=visible.flatMap(r=>[r.before.hit[metric],r.after.hit[metric]]);
    const floor=metric==="travel"?(focus?Math.floor(Math.min(...values)-1):10):0;
    const step=metric==="travel"?(focus?Math.ceil((Math.max(...values)+1-floor)/4):20):metric==="tilt"?3:
      Math.max(2,Math.ceil(Math.max(...values)*1.05/4));
    const top=floor+4*step;
    const x=d=>x0+(d-left)*(x1-x0)/(right-left);
    const y=v=>y1-(v-floor)/(top-floor)*(y1-y0);
    const sample=u=>Math.max(left,Math.min(right,Math.round(4*((u-x0)*(right-left)/(x1-x0)+left))/4));
    const ticks=Array.from({length:5},(_,i)=>left+i*(right-left)/4);
    const levels=Array.from({length:5},(_,i)=>floor+i*step);
    const path=field=>visible.map(p=>[x(p.delta),y(p[field].hit[metric])]);
    const lanes=["before","after"].map((field,n)=>{
      const v=y1+31+n*20;
      const half=(x1-x0)/(2*(visible.length-1));
      return visible.map(p=>({x:x(p.delta)-half,y:v,w:2*half,h:13,pass:p[field].ok,delta:p.delta}));
    });
    return {W,H,x0,x1,y0,y1,x,y,sample,ticks,levels,lanes,left,right,band:hi<floor||lo>top?null:[Math.max(y0,y(hi)),Math.min(y1,y(lo))],edges:[lo,hi].filter(z=>z>=floor&&z<=top).map(y),
      before:path("before"),after:path("after"),index:i-key(left)};
  }
  const api={cases,key,compare,spans,format,describe,metrics,chart};
  if(node)module.exports=api;else root.ProbePairs=api;
})(globalThis);
