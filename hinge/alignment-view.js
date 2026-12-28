/* Pure view model for a rigid interpolation around the raw centroid.
   Coordinates in mm, no DOM access. Keep scales fixed as the slider moves. */
(function(root){
  "use strict";
  const H=typeof module!=="undefined" && module.exports?require("./model.js"):root.Hinge;
  const R=typeof module!=="undefined" && module.exports?require("./registration.js"):root.HingeRegistration;
  const {plus,minus,apply,distance,turn,average}=R;
  const scale=(s,p)=>[p[0]*s,p[1]*s];
  function partial(trial,s) {
    if (!Number.isFinite(s)||s<0||s>1) throw new RangeError("Fraction outside 0…1");
    if (s===0 || !trial.proposal) return R.identity;
    if (s===1) return trial.proposal;
    const pairs=trial.packet.pairs;
    const a=average(pairs.map(p=>p.raw)), b=average(pairs.map(p=>p.survey));
    const angle=trial.proposal.angle*s;
    const center=plus(a,scale(s,minus(b,a)));
    return {angle,shift:minus(center,turn(angle,a))};
  }
  function box(points,width,height) {
    const x=points.map(p=>p[0]), y=points.map(p=>p[1]);
    const minX=Math.min(...x), maxX=Math.max(...x), minY=Math.min(...y), maxY=Math.max(...y);
    const gain=Math.min((width-32)/Math.max(1,maxX-minX),(height-32)/Math.max(1,maxY-minY));
    const origin=[width/2-(minX+maxX)/2*gain,height/2+(minY+maxY)/2*gain];
    const screen=([x,y])=>[origin[0]+x*gain,origin[1]-y*gain];
    const size=width*.36/gain;
    const denom=10**Math.floor(Math.log10(size));
    const unit=(size/denom>=5?5:size/denom>=2?2:1)*denom;
    return {screen,gain,width,height,origin,unit};
  }
  function context(n,frames,shown) {
    const f=H.frame(R.tick(n)), center=f.camera.center.slice(0,2), odometry=R.slip(n);
    const corners=[[-112,-72,16],[112,-72,16],[112,72,16],[-112,72,16]];
    const carrier=corners.map(p=>f.links.base.world(p).slice(0,2));
    const post=[[-131,-221],[-93,-221],[-93,-187],[-131,-187]];
    // Endpoints share a projected XY radius. Directions come from the
    // two side rays through the principal row, not a ground-plane footprint.
    const reference=[center,...[-.5,319.5].map(u=>{
      const ray=f.camera.vector(H.direction(u,H.cy)).slice(0,2);
      return plus(center,scale(220/Math.hypot(...ray),ray));
    })];
    const projected=t=>reference.map(p=>apply(t,apply(odometry,p)));
    return {carrier,post,reference,estimate:projected(shown),bounds:frames.flatMap(projected)};
  }
  function view(n,group,noise,percent) {
    const packet=R.capture(n,{group,noise,lag:0});
    const test=R.inspect(packet,-1,"post");
    const s=test.proposal?percent/100:0;
    const shown=partial(test,s);
    const full=test.proposal;
    const {camera,rawCamera}=R.diagnostic(n);
    const frames=Array.from({length:41},(_,i)=>partial(test,i/40));
    function pin(p,type) {
      const target=p.survey;
      const path=frames.map(m=>apply(m,p.raw));
      const now=apply(shown,p.raw);
      const error=distance(now,target);
      return {target,type,path,now,error,raw:p.raw};
    }
    const marks=packet.pairs.map(p=>pin(p,"mark"));
    const post=pin(packet.post,"post");
    const eye=pin({raw:rawCamera,survey:camera},"eye");
    const points=[...marks,post,eye];
    const collect=pins=>pins.flatMap(p=>[p.target,...p.path]);
    const map=context(n,frames,shown);
    const world=box([...collect(points),...map.bounds,[-390,-760],[390,220]],350,374);
    const pair=box(marks.length?collect(marks.slice(0,2)):[[-50,-10],[50,10]],210,132);
    const zoom=box(collect([eye]),210,132);
    function errors(h) {
      if (!h) return [null,null,null];
      const gap=p=>distance(apply(h,p.raw),p.target);
      return [marks.length?Math.sqrt(marks.reduce((s,p)=>s+gap(p)**2,0)/marks.length):null,
        gap(post),gap(eye)];
    }
    return {s,packet,test,shown,full,marks,post,eye,points,world,pair,zoom,map,
            values:[errors(R.identity),errors(shown),errors(full)]};
  }
  const api={partial,box,view};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  else root.AlignmentView=api;
})(globalThis);