/* Student demonstration, deterministic one-query association.
   The detector supplies fresh rows each time. Only the retrospective scorer
   joins a choice to a landmark name. Frames 0..80, distance in mm. */
(function(root,H){
  "use strict";
  const keys=["camera-hold","camera-slope","world-hold","world-slope","base-hold","base-slope"];
  const events=["correct","wrong","miss","false","quiet"];
  const pose=(scene,mode)=>mode==="camera"?scene.camera:scene.links[mode];
  const mean=values=>values.length?values.reduce((s,v)=>s+v,0)/values.length:null;
  function seed(name){
    if(!Object.hasOwn(H.targets,name)) throw new RangeError("Unknown landmark");
    for(let k=0;k<=H.last;k++){
      const q=H.frame(k).observe(H.targets[name]);
      if(q.state==="visible") return {k,p:q.pixel};
    }
    throw new RangeError("The landmark needs a visible start");
  }
  function detect(scene){
    const visible=[];
    for(const [label,m] of Object.entries(H.targets)){
      const obs=scene.observe(m);
      if(obs.state==="visible")visible.push({label,...obs.pixel});
    }
    visible.sort((a,b)=>a.u-b.u||a.v-b.v||a.depth-b.depth);
    return {ids:visible.map(p=>p.label),rays:visible.map(p=>[p.u,p.v,p.depth])};
  }

  // Tracking kernel. A supplied edit is a one-frame classroom intervention,
  // with -1 representing a skipped update. A null edit is the normal policy.
  function decide(k,history,camera,basis,rays,law,gate,edit=null){
    if(!Number.isFinite(gate)||gate<0)throw new RangeError("Invalid gate");
    if(!["hold","slope"].includes(law))throw new RangeError("Invalid forecast law");
    const [A,B]=history.length===1?[null,history[0]]:history;
    if(!B || k<=B.k || (A && A.k>=B.k) || history.length>2)throw new RangeError("Invalid measurement stamps");
    const factor=A && law==="slope"?(k-B.k)/(B.k-A.k):0;
    const y=B.xyz.map((x,i)=>factor?x+factor*(x-A.xyz[i]):x);
    let nearest=null;
    const rows=rays.map((p,index)=>{
      const xyz=basis.local(camera.lift(...p));
      const distance=H.distance(xyz,y);
      if(!nearest||distance<nearest.distance)nearest={index,distance};
      return {xyz,distance};
    });
    if(edit!==null&&(!Number.isInteger(edit)||edit< -1||edit>=rows.length))
      throw new RangeError("Invalid intervention row");
    const policy=nearest&&nearest.distance<=gate?nearest.index:null;
    const selected=edit===null?policy:edit<0?null:edit;
    const memory=selected===null?history:[B,{k,xyz:rows[selected].xyz}];
    return {factor,y,rows,nearest,policy,selected,memory};
  }

  function trace(target,key,gate,intervention=null,end=H.last){
    if(!keys.includes(key))throw new RangeError("Invalid model");
    const [mode,law]=key.split("-");
    const {k:start,p}=seed(target);
    if(!Number.isInteger(end)||end<=start||end>H.last)throw new RangeError("No scored frame");
    if(intervention && (!Number.isInteger(intervention.k)||intervention.k<=start||
      intervention.k>end||!Number.isInteger(intervention.index)))throw new RangeError("Invalid intervention");
    const initial=H.frame(start);
    let history=[{k:start,xyz:pose(initial,mode).local(initial.camera.lift(p.u,p.v,p.depth))}];
    const results=[];
    for(let k=start+1;k<=end;k++){
      const scene=H.frame(k),basis=pose(scene,mode);
      const {ids,rays}=detect(scene);
      const edit=intervention?.k===k?intervention.index:null;
      const decision=decide(k,history,scene.camera,basis,rays,law,gate,edit);
      const {rows,selected,y}=decision;
      // The rest of this loop measures the choice. No audit metadata
      // passes to the next call of decide.
      const targetObs=scene.observe(H.targets[target]);
      const visible=targetObs.state==="visible";
      const match=selected===null?null:ids[selected];
      const event=visible?(match===null?"miss":match===target?"correct":"wrong"):(match===null?"quiet":"false");
      const estimate=basis.world(y);
      const forecast=H.distance(estimate,targetObs.point);
      const accepted=match===null?null:H.distance(basis.world(rows[selected].xyz),targetObs.point);
      results.push({k,history,decision,ids,rays,edit,targetObs,visible,match,event,forecast,
        accepted,projection:scene.camera.project(estimate)});
      history=decision.memory;
    }
    return results;
  }

  function score(results,common=[]){
    const counts=Object.fromEntries(events.map(code=>[code,0]));
    for(const r of results)counts[r.event]++;
    const visible=results.filter(r=>r.visible);
    const chosen=visible.filter(r=>r.match!==null);
    const shared=chosen.filter(r=>common.includes(r.k));
    return {counts,total:results.length,visible:visible.length,hidden:results.length-visible.length,
      covered:chosen.length,common:shared.length,
      forecast:mean(results.map(r=>r.forecast)),accepted:mean(chosen.map(r=>r.accepted)),
      shared:mean(shared.map(r=>r.accepted))};
  }

  function compare(target,gate){
    const start=seed(target).k;
    const traces=Object.fromEntries(keys.map(key=>[key,trace(target,key,gate)]));
    const common=[];
    for(let k=start+1;k<=H.last;k++){
      if(keys.every(key=>{
        const r=traces[key][k-start-1];
        return r.visible&&r.match!==null;
      }))common.push(k);
    }
    const scores=Object.fromEntries(keys.map(key=>[key,score(traces[key],common)]));
    return {target,gate,start,traces,scores,common};
  }

  function replay(experiment,key,k,index){
    const baseline=experiment.traces[key];
    const trial=trace(experiment.target,key,experiment.gate,{k,index});
    // Evaluate the original and the intervention on the same suffix.
    const before=baseline.filter(r=>r.k>=k);
    const after=trial.filter(r=>r.k>=k);
    const changed=after.filter((r,i)=>r.match!==before[i].match).map(r=>r.k);
    const support=after.filter((r,i)=>r.visible&&r.match!==null&&before[i].match!==null).map(r=>r.k);
    return {trial,changed,support,original:score(before,support),alternative:score(after,support)};
  }
  // For the unedited deterministic controller, a fixed sequence of choices
  // fixes every prediction. Each accepted match adds a lower inequality on
  // the gate. Each nonempty rejected candidate set adds an upper one.
  function gateRange(results){
    let low=0,high=null,lowAt=null,highAt=null;
    for(const r of results){
      if(r.edit!==null)throw new Error("Use an automatic trace");
      const closest=r.decision.nearest;
      if(!closest)continue;
      const d=closest.distance;
      if(r.decision.selected!==null){
        if(d>low || lowAt===null){low=d;lowAt=r.k;}
      }else if(high===null || d<high){high=d;highAt=r.k;}
    }
    return {low,high,lowAt,highAt};
  }

  // Group every integer setting in [1,80] exactly. Every band has constant
  // decisions and scores for this model. The six-model intersection may vary.
  function bands(target,key){
    const result=[];
    let previous=null,lo=1;
    while(lo<=80){
      const rows=trace(target,key,lo);
      const range=gateRange(rows);
      const hi=range.high===null?80:Math.min(80,Math.ceil(range.high)-1);
      if(hi<lo||range.low>lo)throw new Error("Trace outside its own interval");
      const first=previous?rows.find((r,i)=>r.match!==previous[i].match):null;
      const stat=score(rows);
      result.push({lo,hi,range,first:first?.k??null,correct:stat.counts.correct,
        covered:stat.covered,visible:stat.visible,false:stat.counts.false,hidden:stat.hidden});
      previous=rows;
      lo=hi+1;
    }
    return result;
  }

  const api={gateRange,bands,keys,events,seed,detect,decide,trace,score,compare,replay};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.Association=api;
})(globalThis,typeof module!=="undefined"&&module.exports?require("./model.js"):globalThis.Hinge);
