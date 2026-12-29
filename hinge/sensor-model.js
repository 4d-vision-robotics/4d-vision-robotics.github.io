/* Anonymous measurements. All distances are millimeters and angles radians.
   The estimator operates on one camera packet at a time without simulator labels. */
(function (root) {
  "use strict";
  const {PI,atan2,asin,sin,cos,hypot,sqrt,abs,min,max} = Math;
  const rad=PI/180, limit=100*rad, origin=[0,68,35];
  const mobile={stud:[60,-104,8],rim:[12,-136,4],inner:[-52,-83,0]};
  const fixed={base:[72,-72,18],deck:[60,-38,32]};
  const bounds={fine:1.5,coarse:6};
  const norm=(p,q)=>hypot(...p.map((x,i)=>x-q[i]));
  const neg=(p,q)=>p.map((x,i)=>x-q[i]);
  const midpoint=band=>(band[0]+band[1])/2;
  const intersect=(p,q)=>{
    const a=max(p[0],q[0]), b=min(p[1],q[1]);
    return a<=b?[a,b]:null;
  };
  function location(name,theta) {
    const [x,y,z]=mobile[name];
    return [x,origin[1]+y*cos(theta)+z*sin(theta),origin[2]-y*sin(theta)+z*cos(theta)];
  }
  function lift(camera,sample,mode) {
    const [u,v]=sample;
    const depth=sample[mode==="fine"?2:3];
    if (!Object.prototype.hasOwnProperty.call(bounds,mode)||!Number.isFinite(depth)||depth<=0)
      throw new RangeError("Expected a valid depth and fine or coarse precision");
    const q=[(u-159.5)/330,(v-107.5)/330,1];
    const direction=camera[0].map((_,i)=>q.reduce((sum,w,j)=>sum+w*camera[j+1][i],0));
    const point=camera[0].map((c,i)=>c+depth*direction[i]);
    const radius=bounds[mode]*hypot(...q)+1e-8;
    return {u,v,depth,direction,point,radius};
  }
  function test(point,radius,name) {
    const [x,y,z]=neg(point,origin);
    const [a,b,c]=mobile[name];
    const rho=hypot(y,z), r=hypot(b,c);
    if (!point.every(Number.isFinite)||!(radius>=0&&radius<=8))
      throw new RangeError("Expected a 3D point and 0 to 8 mm radius");
    // Use the shortest signed offset from the midpoint of the joint arc.
    const raw=atan2(z,-y)-atan2(c,-b)-limit/2;
    const center=limit/2+atan2(sin(raw),cos(raw));
    const theta=max(0,min(limit,center));
    const gap=x-a;
    const circle=hypot(gap,rho-r);
    const arc=norm(point,location(name,theta));
    // Intersection with the plane x=a, used in the diagram, not the shadow
    // of the whole sphere. If the sphere misses the plane the disk is absent.
    const disk=abs(gap)<=radius?sqrt((radius-abs(gap))*(radius+abs(gap))):null;
    let band=null;
    if (circle<=radius) {
      // r>=83 and radius<=8 imply rho>0 in this branch.
      const half=2*asin(sqrt((radius-circle)*(radius+circle)/(4*r*rho)));
      band=intersect([center-half,center+half],[0,limit]);
    }
    return {name,r,gap,rho,theta,center,circle,arc,disk,band};
  }
  function inspect(frame,mode) {
    return frame.samples.map((s,slot)=>{
      const p=lift(frame.camera,s,mode);
      const stationary=Object.keys(fixed).filter(name=>norm(p.point,fixed[name])<=p.radius);
      const fits=Object.keys(mobile).map(name=>test(p.point,p.radius,name));
      return {...p,slot,stationary,fits};
    });
  }
  function decide(rows,rule) {
    if (rule==="circle") {
      const sorted=rows.filter(row=>row.fits[0].circle<=row.radius).sort((p,q)=>
        p.fits[0].circle-q.fits[0].circle||p.slot-q.slot);
      if (sorted.length===0) return null;
      const best=sorted[0];
      return {angle:best.fits[0].theta,support:[[best.slot,"stud"]],band:null};
    }
    if (rule!=="panel"&&rule!=="stud") throw new RangeError("Unknown association rule");
    let band=[0,limit];
    const support=[];
    for (const row of rows) {
      const good=row.fits.filter(t=>t.band!==null);
      if (row.stationary.length||good.length!==1) continue;
      const match=good[0];
      if (rule==="stud"&&match.name!=="stud") continue;
      if (support.some(s=>s[1]===match.name)) throw new Error("Repeated mark");
      support.push([row.slot,match.name]);
      band=intersect(band,match.band);
      if (!band) throw new Error("Incompatible opening intervals");
    }
    return support.length?{angle:midpoint(band),support,band}:null;
  }
  const api={rad,limit,origin,mobile,fixed,bounds,intersect,midpoint,location,lift,test,inspect,decide};
  if (typeof module!=="undefined"&&module.exports) module.exports=api;
  else root.LidMeasure=api;
})(globalThis);
