/* Camera index a, source index b, evaluation time t. Display coordinates
   are continuous sensor positions. This is a known-scene geometric oracle. */
(function(root,H){
  "use strict";
  const stud=H.frame(0).observe(H.targets.stud).pixel;
  const flipped=H.frame(40).observe(H.targets.stud).pixel;
  const grazing=H.frame(16).observe(H.targets.stud).pixel;
  const presets=[
    [0,0,4,stud.u,stud.v],
    [0,0,10,stud.u,stud.v],
    [0,0,40,stud.u,stud.v],
    [0,0,80,stud.u,stud.v],
    [0,40,0,flipped.u,flipped.v],
    [0,0,80,319,0],
    [0,16,17,grazing.u,grazing.v]
  ];
  function evaluate(a,b,t,u,v){
    if(!H.inView(u,v)) throw new RangeError("Select a source pixel inside the sensor");
    const camera=H.frame(a).camera,source=H.frame(b),next=H.frame(t);
    const first=source.measure(u,v),fixed=next.measure(u,v);
    const start=source.position(first.material);
    const tracked=next.observe(first.material);
    const resampled=next.position(fixed.material);
    const relative=source.links.base.local(start);
    const carried=next.links.base.world(relative);
    return {a,b,t,u,v,first,fixed,tracked,
      sourceXYZ:camera.local(start),trackXYZ:camera.local(tracked.point),
      sampleXYZ:camera.local(resampled),
      displacement:H.distance(start,tracked.point),
      replacement:H.distance(resampled,tracked.point),
      baseError:H.distance(carried,tracked.point)};
  }
  function cycle(r){
    const o=r.tracked;
    if(!o.hit) return null;
    // At the exact projection q in the second frame, the depth sensor
    // measures the nearest point. Return that material to the first frame.
    const back=H.frame(r.b).observe(o.hit.material);
    const du=back.pixel.u-r.u,dv=back.pixel.v-r.v;
    return {back,du,dv,pixels:Math.hypot(du,dv),spatial:H.distance(r.first.point,back.point)};
  }
  function series(b,u,v){
    return Array.from({length:81},(_,t)=>{
      const r=evaluate(0,b,t,u,v);
      return {t,state:r.tracked.state,replacement:r.replacement,baseError:r.baseError};
    });
  }
  root.MapLab={presets,evaluate,series,cycle};
})(globalThis,globalThis.Hinge);
