/* Articulated case study, calibrated pinhole camera. No DOM or network.
   World length in mm, optical depth along +z of the camera, pixel centers at
   integer u,v. A pose stores the three columns of its local-to-world rotation.
   The browser solver clips visible face planes. The Python solver uses slabs. */
(function (root) {
  "use strict";
  const {PI, sin, cos, hypot, floor, abs} = Math;
  const rad = PI / 180, EPS = 1e-8;
  const width = 320, height = 216, cx = 159.5, cy = 107.5, focal = 330;
  const last = 80, hz = 20, hinge = [0, 68, 35];
  const X = [1,0,0], Y = [0,1,0], Z = [0,0,1];
  const sub = (p,q) => [p[0]-q[0],p[1]-q[1],p[2]-q[2]];
  const add = (p,q) => [p[0]+q[0],p[1]+q[1],p[2]+q[2]];
  const scale = (k,p) => [k*p[0],k*p[1],k*p[2]];
  const dot = (p,q) => p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
  const cross = (p,q) => [p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
  const unit = v => scale(1/hypot(...v), v);
  const distance = (p,q) => hypot(...sub(p,q));
  const direction = (u,v) => [(u-cx)/focal,(v-cy)/focal,1];
  const inView = (u,v) => u>=-.5 && u<width-.5 && v>=-.5 && v<height-.5;
  function nearest(u,v) {
    if (!inView(u,v)) throw new RangeError("Pixel outside the image");
    return [floor(u+.5),floor(v+.5)];
  }
  // Plane transforms can move an exact half tie by a few ulps. Canonicalize
  // only projections, never sensor inputs, before half-open boundary checks.
  function snap(value) {
    const edge = Math.round(2*value)/2;
    return abs(value-edge)<1e-10 ? edge : value;
  }
  class Pose {
    constructor(center, axes) {
      this.center = center;
      this.axes = axes;
    }
    vector([x,y,z]) {
      const [a,b,c] = this.axes;
      return [x*a[0]+y*b[0]+z*c[0], x*a[1]+y*b[1]+z*c[1], x*a[2]+y*b[2]+z*c[2]];
    }
    express(p) { return this.axes.map(axis => dot(axis,p)); }
    world(p) { return add(this.center,this.vector(p)); }
    local(p) { return this.express(sub(p,this.center)); }
    compose(child) {
      return new Pose(this.world(child.center),child.axes.map(v => this.vector(v)));
    }
    project(p) {
      const [x,y,z] = this.local(p);
      if (!(z>EPS)) return {u:null,v:null,depth:z,inside:false};
      const u = snap(cx+focal*x/z), v = snap(cy+focal*y/z);
      return {u,v,depth:z,inside:inView(u,v)};
    }
    lift(u,v,z) {
      if (!(z>0) || ![u,v,z].every(Number.isFinite)) throw new RangeError("Invalid pinhole input");
      return this.world(scale(z,direction(u,v)));
    }
  }
  const world = new Pose([0,0,0],[X,Y,Z]);
  function cameraAt(c,roll) {
    const f = unit(sub([0,0,70],c)), r = unit(cross(f,Z)), d = cross(f,r);
    return new Pose(c,[add(scale(cos(roll),r),scale(sin(roll),d)),
      sub(scale(cos(roll),d),scale(sin(roll),r)),f]);
  }
  const blocks = [
    {name:"carrier",link:"base",center:[0,0,16],half:[112,72,16]},
    {name:"panel",link:"lid",center:[0,-68,4],half:[110,68,4]},
    {name:"handle",link:"lid",center:[0,-113,14],half:[26,7,6]},
    {name:"occluder",link:"world",center:[-112,-204,111],half:[19,17,111]}
  ];
  const targets = {
    stud:{link:"lid",xyz:[60,-104,8]},
    inner:{link:"lid",xyz:[-52,-83,0]},
    rim:{link:"lid",xyz:[12,-136,4]},
    base:{link:"base",xyz:[72,-72,18]},
    deck:{link:"base",xyz:[60,-38,32]},
    post:{link:"world",xyz:[-112,-204,222]},
    anchor:{link:"world",xyz:[260,145,0]}
  };

  // Precompute every front-facing face as an infinite plane and two finite
  // bounds. Every camera position is exterior to all four convex blocks.
  function frontFaces(camera,links) {
    const faces = [];
    for (const block of blocks) {
      const pose = links[block.link];
      const origin = sub(camera.center,pose.world(block.center));
      for (let j=0; j<3; j++) {
        const axis = pose.axes[j], signed = dot(origin,axis);
        if (abs(signed)<=block.half[j]) continue;
        const a = (j+1)%3, b = (j+2)%3;
        const normal = scale(Math.sign(signed),axis);
        faces.push({
          block,pose,normal,offset:block.half[j]-abs(signed),
          p:pose.axes[a], q:pose.axes[b],
          p0:dot(origin,pose.axes[a]), q0:dot(origin,pose.axes[b]),
          hp:block.half[a], hq:block.half[b]
        });
      }
    }
    return faces;
  }
  function classify(material,hit,gap) {
    if (gap===0) return "visible";
    // The static post and table share world coordinates but are separate objects.
    if (material.link==="world" && abs(material.xyz[2])<EPS && hit.name==="occluder")
      return "external";
    if (material.link===hit.material.link) return "self";
    if (hit.material.link==="world") return "external";
    return material.link==="world" ? "covered" : "other link";
  }
  class Frame {
    constructor(k) {
      const t = k/last, s = sin(2*PI*t);
      this.k = k;
      this.time = k/hz;
      this.angle = 100*rad*sin(PI*t)**2;
      this.turn = rad*(-24+60*t);
      this.camera = cameraAt([-180+360*t+150*s,-680+25*s,505+40*s],-4*rad*sin(4*PI*t));
      const a = this.turn, b = -this.angle;
      const base = new Pose([-210+420*t,10*s,0],[[cos(a),sin(a),0],[-sin(a),cos(a),0],Z]);
      const lid = base.compose(new Pose(hinge,[X,[0,cos(b),sin(b)],[0,-sin(b),cos(b)]]));
      this.links = {world,base,lid};
      this.faces = frontFaces(this.camera,this.links);
    }
    position(material) { return this.links[material.link].world(material.xyz); }
    measure(u,v) {
      if (!inView(u,v)) throw new RangeError("Cannot measure beyond the sensor");
      const ray = this.camera.vector(direction(u,v));
      if (!(ray[2]<0)) throw new RangeError("Ray does not meet the support plane");
      let depth = -this.camera.center[2]/ray[2], face = null;
      for (const f of this.faces) {
        const a = dot(ray,f.normal);
        if (a>=0) continue;
        const z = f.offset/a;
        if (z>=depth) continue;
        if (abs(f.p0+z*dot(ray,f.p))>f.hp+1e-10) continue;
        if (abs(f.q0+z*dot(ray,f.q))>f.hq+1e-10) continue;
        depth = z;
        face = f;
      }
      const point = add(this.camera.center,scale(depth,ray));
      if (!face) return {name:"table",material:{link:"world",xyz:point},depth,point,normal:Z};
      const {block,pose,normal} = face;
      return {name:block.name,material:{link:block.link,xyz:pose.local(point)},depth,point,normal};
    }
    observe(material) {
      const point = this.position(material), pixel = this.camera.project(point);
      if (!pixel.inside) return {point,pixel,state:"outside",front:"none",gap:null,hit:null};
      const hit = this.measure(pixel.u,pixel.v);
      const delta = pixel.depth-hit.depth;
      if (delta < -EPS) throw new RangeError("Query in front of measured geometry");
      const gap = abs(delta)<=EPS ? 0 : delta;
      return {point,pixel,state:classify(material,hit,gap),front:hit.name,gap,hit};
    }
  }
  const frames = Array.from({length:last+1},(_,k) => new Frame(k));
  function frame(k) {
    if (!Number.isInteger(k) || k<0 || k>last) throw new RangeError("Choose a frame from 0 to 80");
    return frames[k];
  }

  function sampleAt(k,observation,du,dv) {
    const {pixel,hit,point,state} = observation;
    const u = pixel.u+du, v = pixel.v+dv;
    if (!pixel.inside || !inView(u,v)) return null;
    const s = frame(k), sample = s.measure(u,v);
    const row = {u,v,du,dv,sample,shift:sample.depth-pixel.depth,error:distance(sample.point,point),
      gradient:null,linear:null,plane:null,same:null};
    // The front surface does not supply a tangent to a hidden query.
    if (state!=="visible") return row;
    const n = hit.normal, camera = s.camera;
    const a = dot(n,camera.vector(direction(pixel.u,pixel.v)));
    row.same = sample.name===hit.name && dot(sample.normal,n)>1-1e-10;
    if (abs(a)<1e-12) return row;
    const [x,y] = camera.axes;
    const coef = -pixel.depth/(focal*a);
    row.gradient = [coef*dot(n,x),coef*dot(n,y)];
    row.linear = row.gradient[0]*du+row.gradient[1]*dv;
    const b = dot(n,camera.vector(direction(u,v)));
    if (abs(b)>=1e-12 && b*a>0) row.plane = pixel.depth*a/b-pixel.depth;
    return row;
  }
  function rounded(k,observation) {
    const {u,v,inside} = observation.pixel;
    if (!inside) return null;
    const [i,j] = nearest(u,v);
    return sampleAt(k,observation,i-u,j-v);
  }
  function predict(s,obs,point) {
    const pixel = s.camera.project(point);
    const error = distance(point,obs.point);
    const pixels = pixel.u===null || obs.pixel.u===null ? null :
      hypot(pixel.u-obs.pixel.u,pixel.v-obs.pixel.v);
    return {point,pixel,error,pixels};
  }
  function track(material,reference) {
    const initial = frame(reference);
    const start = initial.position(material);
    const local = initial.links.base.local(start);
    const initialPixel = initial.camera.project(start);
    const spans = [];
    const rows = frames.map(s => {
      const obs = s.observe(material);
      const tail = spans[spans.length-1];
      if (tail && tail.state===obs.state && tail.front===obs.front) tail.end = s.k;
      else spans.push({start:s.k,end:s.k,state:obs.state,front:obs.front});
      const fixed = initialPixel.inside ? s.measure(initialPixel.u,initialPixel.v) : null;
      return {k:s.k,obs,
        stationary:predict(s,obs,start),
        base:predict(s,obs,s.links.base.world(local)),
        fixed:fixed && {sample:fixed,error:distance(fixed.point,obs.point)},
        nearest:rounded(s.k,obs)};
    });
    return {material,reference,rows,spans};
  }
  // Keep the denominator explicit. Missing estimates are never zero-error hits.
  function summarize(rows,model,mask="all") {
    if (!["base","stationary","nearest","fixed"].includes(model)) throw new RangeError("Unknown model");
    if (!["visible","hidden","outside","all"].includes(mask)) throw new RangeError("Unknown evaluation set");
    let sum = 0, peak = null, worst = null, requested = 0, count = 0;
    for (const r of rows) {
      const label = r.obs.state==="visible" ? "visible" : r.obs.state==="outside" ? "outside" : "hidden";
      if (mask!=="all" && label!==mask) continue;
      requested++;
      if (!r[model]) continue;
      const e = r[model].error;
      sum += e;
      count++;
      if (peak===null || e>peak) {peak=e; worst=r.k;}
    }
    return {requested,count,mean:count ? sum/count : null,peak,worst};
  }
  const api = {width,height,cx,cy,focal,last,hz,rad,hinge,blocks,targets,
    add,sub,scale,dot,distance,direction,inView,nearest,frame,sampleAt,rounded,track,summarize};
  if (typeof module!=="undefined" && module.exports) module.exports = api;
  else root.Hinge = api;
})(globalThis);
