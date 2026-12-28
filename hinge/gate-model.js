/* The visibility exercise. Gate inputs are the proposed depth and nearby
   sensor measurements. Exact visibility is used only by the scorer. */
(function(root,H){
  "use strict";
  const limits=[8,16,32,64,128,256];
  const levels=Array.from({length:60},(_,i)=>(i+1)/2);
  const names=Object.keys(H.targets);
  function observe(k,name){
    const s=H.frame(k), truth=s.observe(H.targets[name]);
    const {u,v,depth:z}=truth.pixel;
    const i=Math.floor(u), j=Math.floor(v), x=u-i,y=v-j;
    const depths=[s.measure(i,j),s.measure(i+1,j),s.measure(i,j+1),s.measure(i+1,j+1)].map(h=>h.depth);
    const nearest=depths[Number(x>=.5)+2*Number(y>=.5)];
    const [a,b,c,d]=depths;
    const inverse=1/((1-y)*((1-x)/a+x/b)+y*((1-x)/c+x/d));
    return {k,name,x,y,u,v,z,depths,nearest,inverse,span:Math.max(...depths)-Math.min(...depths),
      visible:truth.state==="visible",state:truth.state,front:truth.front,gap:truth.gap};
  }
  function sample(first,last){
    const rows=[];
    for(let k=first;k<=last;k++) for(const n of names) rows.push(observe(k,n));
    return rows;
  }
  const development=()=>sample(0,39),evaluation=()=>sample(40,80);
  function branch(q,rule){
    if(rule==="nearest" || rule==="inverse") return rule;
    if(!limits.includes(rule)) throw new RangeError("Choose an adaptive span limit");
    return q.span<=rule?"inverse":"nearest";
  }
  function matrix(rows,rule,tau){
    let tp=0,fp=0,tn=0,fn=0;
    for(const q of rows){
      const accept=Math.abs(q[branch(q,rule)]-q.z)<=tau;
      if(q.visible) {if(accept) tp++; else fn++;}
      else {if(accept) fp++; else tn++;}
    }
    return {tp,fp,tn,fn};
  }
  const cost=(m,a,b)=>m.fp*a+m.fn*b;
  function curve(rows,rule){
    return levels.map(tau=>({rule,tau,...matrix(rows,rule,tau)}));
  }
  function fit(rows,family,a,b){
    const rules=family==="adaptive"?limits:[family];
    let best=null;
    for(const rule of rules) for(const candidate of curve(rows,rule)){
      const value=cost(candidate,a,b);
      if(!best || value<best.value ||
        (value===best.value && (candidate.fp<best.fp ||
         (candidate.fp===best.fp && candidate.tau<best.tau)))) best={...candidate,value};
    }
    return best;
  }
  function audit(rows,rule,tau){
    return rows.map(q=>{
      const method=branch(q,rule),residual=q[method]-q.z;
      const accept=Math.abs(residual)<=tau;
      const result=(q.visible===accept?"T":"F")+(accept?"P":"N");
      return {...q,method,residual,result};
    });
  }
  root.GateLab={development,evaluation,limits,levels,matrix,cost,curve,fit,audit};
})(globalThis,globalThis.Hinge);
