/* Adjacent visible-source pairs. Pose perturbations affect only the
   camera-only projection. The original depth decisions stay fixed. */
(function(root,H,G) {
  "use strict";
  const len=([x,y])=>Math.hypot(x,y);
  const diff=(a,b)=>[a.u-b.u,a.v-b.v];
  function read(search){
    const p=new URLSearchParams(search);
    const r=p.get("gate"),t=p.get("tau");
    const rule=["nearest","inverse"].includes(r)?r:G.limits.find(x=>String(x)===r);
    const tau=G.levels.find(x=>String(x)===t);
    if(!rule || !tau || p.getAll("gate").length!==1 || p.getAll("tau").length!==1) return null;
    return {rule,tau};
  }
  function pairs(plan=null){
    const rows=G.evaluation();
    const audit=plan?G.audit(rows,plan.rule,plan.tau):rows;
    const out=[];
    for(const end of audit){
      if(end.k===40) continue;
      const material=H.targets[end.name],start=H.frame(end.k-1).observe(material);
      if(start.state!=="visible") continue;
      const next=H.frame(end.k), predicted=next.camera.project(start.point);
      const actual=next.position(material);
      out.push({k:end.k,name:end.name,origin:start.pixel,end,predicted,
        step:H.distance(start.point,actual),supported:end.visible,flow:diff(end,start.pixel),
        accepted:!plan || end.result[1]==="P",local:next.camera.local(start.point)});
    }
    return out;
  }
  function measure(p,degrees=0){
    // Rotate the assumed later camera by +angle about its own y axis.
    // The same world point in the perturbed camera has coordinates Ry(-angle) X.
    if(!Number.isFinite(degrees)||Math.abs(degrees)>.5) throw new RangeError("Rotation outside the lesson");
    const [x,y,z]=p.local;
    const a=degrees*H.rad,c=Math.cos(a),s=Math.sin(a),den=s*x+c*z;
    const ideal=p.predicted;
    const estimate=degrees===0?ideal:{u:H.cx+H.focal*(c*x-s*z)/den,v:H.cy+H.focal*y/den,depth:den};
    const camera=diff(estimate,p.origin),residual=diff(p.end,estimate);
    const total=len(p.flow),compensation=len(camera),error=len(residual);
    return {...p,estimate,camera,residual,total,compensation,error,
      difference:Math.abs(total-compensation),idealError:len(diff(p.end,ideal)),moving:p.step>1e-7};
  }
  function score(trials,cutoff,gate){
    const count={kept:0,unsupported:0,moving:0,stationary:0,miss:0,alarm:0,rawMiss:0,rawAlarm:0};
    for(const t of trials){
      if(gate && !t.accepted) continue;
      count.kept++;
      if(!t.supported){count.unsupported++;continue;}
      if(t.moving){
        count.moving++;
        if(t.error<=cutoff) count.miss++;
        if(t.total<=cutoff) count.rawMiss++;
      }else{
        count.stationary++;
        if(t.error>cutoff) count.alarm++;
        if(t.total>cutoff) count.rawAlarm++;
      }
    }
    return count;
  }
  root.FlowLab={read,pairs,measure,score};
})(globalThis,globalThis.Hinge,globalThis.GateLab);
