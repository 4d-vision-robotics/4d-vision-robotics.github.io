/* Compare two certificates on one optical command. A change to the
   reserve is never allowed to change the proposed command or the score. */
(function(root,P,S){
  "use strict";
  const tests=Object.keys(P.limits);
  function pressure(bound){
    if(!bound)return null;
    const fractions=tests.map(t=>Number.isFinite(bound[t])?bound[t]/P.limits[t]:Infinity);
    const peak=Math.max(...fractions);
    return {peak,limiting:tests.filter((_,i)=>fractions[i]===peak),fractions};
  }
  // Work on the same integer slider grid as the reader. Searching the
  // comparisons directly avoids rounding 1 - max(error / limit) at ties.
  function lastVote(bound){
    let ok=-1,bad=101;
    while(bad-ok>1){
      const mid=Math.floor((ok+bad)/2);
      if(P.admit(bound,mid/100))ok=mid;
      else bad=mid;
    }
    return ok;
  }
  function freeze(input,program,{map="burst",horizon=1,mode="fine",gaps=true}={}) {
    const full=[...P.schedule(input,program,{method:"pair",mode,rule:"panel",maps:[map],horizon,gaps})];
    const commands=full.map(row=>{
      const p=row.plans[map];
      const limits=row.forecast.limits;
      if(!limits||!p.beam)throw new Error("The practice clip expects a supported proposal at each issue");
      const [a,b]=limits.basic.band,[c,d]=limits.joint.band;
      if(a>c||d>b||p.proposal.angle<c||p.proposal.angle>d)throw new Error("Opening interval mismatch");
      if(p.basic.marker!==p.joint.marker||p.basic.angle<p.joint.angle)throw new Error("Pose mismatch");
      const test=bound=>({bound,cost:pressure(bound),last:lastVote(bound)});
      const basic=test(p.basic),joint=test(p.joint);
      if(basic.last>joint.last)throw new Error("Nesting lost a vote");
      return {k:row.forecast.k,n:row.forecast.n,limits,plan:p,basic,joint};
    });
    const coverage=Array.from({length:101},(_,r)=>{
      const count=key=>commands.reduce((n,c)=>n+Number(r<=c[key].last),0);
      return {r,basic:count("basic"),joint:count("joint")};
    });
    return {map,full,commands,coverage};
  }
  function assess(frozen,labels) {
    const {map,full,commands,coverage}=frozen;
    const results=S.score(full,labels).map(r=>r.results[map]);
    let pass=0;
    for(const [i,r] of results.entries()){
      if(r.pass)pass++;
      else if(commands[i].joint.last>=0)throw new Error("Admitted failure under original tolerances");
    }
    return {map,commands,coverage,results,pass};
  }
  function decide(run,percent) {
    if(!Number.isInteger(percent)||percent<0||percent>100)throw new Error("Reserve must be an integer percentage");
    const {commands,coverage,results,pass}=run;
    const {basic,joint}=coverage[percent],n=commands.length;
    const gain=joint-basic;
    const groups={both:[],extra:[],withheld:[],miss:[]};
    const decisions=commands.map((cmd,i)=>{
      const a=cmd.basic.last>=percent,b=cmd.joint.last>=percent;
      const key=a?"both":b?"extra":results[i].pass?"withheld":"miss";
      groups[key].push(i);
      return {a,b,key};
    });
    return {percent,n,basic,joint,pass,gain,groups,decisions,
            change:gain/n,recognized:pass?gain/pass:null,relative:basic?gain/basic:null};
  }
  const api={pressure,lastVote,freeze,assess,decide};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.LidDecision=api;
})(globalThis,typeof module!=="undefined"&&module.exports?require("./placement-model.js"):globalThis.LidPlacement,
   typeof module!=="undefined"&&module.exports?require("./endpoint-model.js"):globalThis.LidScore);
