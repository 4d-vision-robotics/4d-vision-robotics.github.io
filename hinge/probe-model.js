/* Static and moving optical endpoint evaluation. World lengths are in mm.
   UI controls and output angles use degrees. command takes radians, as in
   Hinge.frame(k).angle. No graphics, file access or controller in this code. */
(function(root){
  "use strict";
  const H=typeof module!=="undefined" && module.exports?require("./model.js"):root.Hinge;
  const {add,sub,dot,scale,rad,distance}=H;
  const {abs,atan,atan2,cos,sin,hypot}=Math;
  const mark=H.targets.stud.xyz;
  const a=-mark[1],b=mark[2];
  const height=45,spot=4,range=5,tilt=6,mmEps=1e-8,radEps=1e-10;
  const second=2*atan(b/a)/rad;
  const zero=[0,0,0];

  function vector(q){
    if(!Array.isArray(q)||q.length!==3||![q[0],q[1],q[2]].every(Number.isFinite))
      throw new TypeError("Expected three finite coordinates");
    return q;
  }
  function bounded(value,lo,hi){
    if(!Number.isFinite(value)||value<lo||value>hi)throw new RangeError("Setting outside range");
    return value;
  }
  // Only the proposed carrier pose and opening are needed. No true pose.
  function command(base,opening){
    if(!Number.isFinite(opening))throw new RangeError("Expected finite opening in radians");
    const c=cos(opening),s=sin(opening);
    const aim=base.world(add(H.hinge,[mark[0],-a*c+b*s,a*s+b*c]));
    const outward=base.vector([0,s,c]);
    return {origin:add(aim,scale(height,outward)),outward};
  }
  // The evaluator intersects in WORLD coordinates, then measures the
  // residual in true panel axes. An unobservable ray has no hit fields.
  function project(panel,beam){
    const head=vector(beam.origin),axis=vector(beam.outward);
    if(abs(hypot(...axis)-1)>1e-9)throw new RangeError("Expected unit outward vector");
    const target=panel.world(mark),[i,j,n]=panel.axes;
    const h=sub(head,target),along=dot(axis,n),above=dot(h,n);
    const aim=sub(head,scale(height,axis));
    const aimError=distance(aim,target);
    const headError=distance(head,add(target,scale(height,n)));
    const common={target,aim,aimError,headError,origin:head,outward:axis,
      originL:panel.local(head),axisL:panel.express(axis),aimL:panel.local(aim),along,above};
    if(along<=radEps||above<=mmEps)
      return {...common,hit:null,failures:["no-ray"],ok:false,
        reason:along<=radEps?"direction":"origin"};
    const travel=above/along;
    const point=sub(head,scale(travel,axis)),offset=sub(point,target);
    const dx=dot(i,offset),dy=dot(j,offset),radius=hypot(dx,dy);
    const angle=atan2(hypot(dot(i,axis),dot(j,axis)),along)/rad;
    const hit={dx,dy,radius,travel,tilt:angle,point,pointL:panel.local(point)};
    const failures=[];
    if(radius>spot+mmEps)failures.push("spot");
    if(abs(travel-height)>range+mmEps)failures.push("range");
    if(angle>tilt+radEps/rad)failures.push("tilt");
    return {...common,hit,failures,ok:!failures.length,reason:null};
  }
  function trial(k,delta,shift=zero){
    const frame=H.frame(k);
    bounded(delta,-100,100);
    vector(shift).forEach(x=>bounded(x,-100,100));
    const panel=frame.links.lid;
    const proposed=command(frame.links.base,frame.angle+delta*rad);
    const origin=add(proposed.origin,panel.vector(shift));
    const result=project(panel,{...proposed,origin});
    return {k,delta,shift:shift.slice(),...result};
  }
  function budget(d,ball=0){
    bounded(d,0,90);
    if(d===90)throw new RangeError("Use an angle below 90 degrees");
    bounded(ball,0,100);
    const c=cos(d*rad),s=sin(d*rad),loss=2*sin(d*rad/2)**2;
    const spotBase=a*loss+b*s,rangeBase=a*s+b*loss;
    const lateral=spot*c-spotBase,axial=range*c-rangeBase;
    const maxRadius=(spotBase+ball)/c,maxRangeError=(rangeBase+ball)/c;
    const margin=Math.min(lateral,axial);
    const allowance=d>tilt||margin< -mmEps?null:Math.max(0,abs(margin)<=mmEps?0:margin);
    // These are separately attainable plane bounds. If a ray points
    // behind the head, geometric acceptance already fails on travel.
    return {d,ball,maxRadius,maxRangeError,lateral,axial,allowance,
      active:abs(lateral-axial)<1e-10?"both":lateral<axial?"spot":"range",
      guaranteed:allowance!==null&&ball<=allowance+1e-12,
      witnesses:{spot:[0,-ball*c,-ball*s],range:[0,0,-ball]}};
  }
  function sweep(k,shift=zero){
    return Array.from({length:81},(_,i)=>trial(k,(i-40)/4,shift));
  }
  function matched(k,shift){
    const before=sweep(k),after=sweep(k,shift);
    const pairs=before.map((x,i)=>{
      const y=after[i];
      return {delta:x.delta,before:x,after:y,
        state:x.ok?(y.ok?"both":"lost"):(y.ok?"gained":"neither")};
    });
    const counts={both:0,lost:0,gained:0,neither:0};
    for(const p of pairs)counts[p.state]++;
    return {pairs,counts};
  }
  function csv(rows){
    const lines=["frame,delta_deg,ex_mm,ey_mm,ez_mm,dx_mm,dy_mm,radius_mm,travel_mm,tilt_deg,result"];
    for(const r of rows){
      const h=r.hit,measure=h?[h.dx,h.dy,h.radius,h.travel,h.tilt]:[null,null,null,null,null];
      lines.push([r.k,r.delta,...r.shift,...measure,r.failures.join("+")||"pass"].join(","));
    }
    return lines.join("\r\n")+"\r\n";
  }
  function commandLine(t){
    const mode=t.delta===second?"--center":"--delta "+t.delta;
    return "python3 probe.py --frame "+t.k+" "+mode+" --shift "+t.shift.join(" ");
  }
  const api={mark,height,spot,range,tilt,second,command,project,trial,budget,sweep,matched,csv,commandLine};
  if(typeof module!=="undefined" && module.exports)module.exports=api;
  else root.HingeProbe=api;
})(globalThis);
