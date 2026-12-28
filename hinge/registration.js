/* Table registration in XY. Pure computations for the hinged-carrier lesson.
   This browser version fits rotations using pairwise baselines. The Python
   assignment derives the equivalent centered objective. No DOM or I/O. */
(function (root) {
  "use strict";
  const H = typeof module !== "undefined" && module.exports ? require("./model.js") : root.Hinge;
  const {sin,cos,hypot,sqrt,atan2,abs} = Math;
  const end=12*H.last, step=20, limits={fit:2,post:8}, half=sqrt(1300)/2;
  const table=(x,y)=>({link:"world",xyz:[x,y,0]});
  const marks = {
    wide:[table(-260,-145),table(260,-145)],
    short:[table(-half,-145),table(half,-145)],
    back:[table(-260,145),table(260,145)],
    case:[H.targets.deck,H.targets.base]
  };
  marks.four=[...marks.wide,...marks.back];
  const groups=Object.keys(marks);
  const xy=p=>p.slice(0,2);
  const minus=([a,b],[x,y])=>[a-x,b-y];
  const plus=([a,b],[x,y])=>[a+x,b+y];
  const distance=(p,q)=>hypot(...minus(p,q));
  const tick=n=>{
    if (!Number.isInteger(n) || n<0 || n>end) throw new RangeError("Route tick outside 0…960");
    return H.last-abs((n%(2*H.last))-H.last);
  };
  const calibrate=m=>xy(H.frame(40).position(m));
  function turn(a,[x,y]) {
    return [cos(a)*x-sin(a)*y,sin(a)*x+cos(a)*y];
  }
  const identity=Object.freeze({angle:0,shift:Object.freeze([0,0])});
  const apply=(t,p)=>plus(turn(t.angle,p),t.shift);
  function slip(n) {
    return {angle:(.005*n+.16*sin(n/31))*H.rad,
      shift:[.075*n+2*sin(n/29),-.045*n+1.7*sin(n/47)]};
  }
  function settings(options={}) {
    const {group="wide",noise=1,rule="fit",clock="fixed",lag=4}=options;
    if (!(group==="raw" || groups.includes(group))) throw new RangeError("Unknown fit set");
    if (!["fit","post"].includes(rule)) throw new RangeError("Unknown policy");
    if (!["fixed","burst"].includes(clock)) throw new RangeError("Unknown clock");
    if (!Number.isFinite(noise) || noise<0 || noise>5) throw new RangeError("Error outside 0…5 mm");
    if (!Number.isInteger(lag) || lag<0 || lag>40) throw new RangeError("Lag outside 0…40 ticks");
    return {group,noise,rule,clock,lag};
  }
  function capture(n,options) {
    const k=tick(n);
    const {group,noise,lag,clock}=settings(options);
    if (group==="raw") throw new RangeError("Raw odometry receives no packets");
    const f=H.frame(k), map=slip(n);
    function sense(m,id) {
      const obs=f.observe(m);
      const survey=calibrate(m);
      const visible=obs.state==="visible";
      const a=.157*n+2.31*id+.5*sin(.13*n+.61*id);
      const r=noise*(.75+.25*cos(.18*n+id));
      const raw=visible ? plus(apply(map,obs.point),turn(a,[r,0])) : null;
      return {raw,survey,id,visible,obs};
    }
    const offset=group==="back"?2:0;
    const observed=marks[group].map((m,i)=>sense(m,i+offset));
    const pairs=observed.filter(p=>p.visible).map(({raw,survey})=>({raw,survey}));
    const post=sense(H.targets.post,4);
    if (!post.visible) throw new Error("Control outside view");
    const arrival=n+lag+(clock==="burst" && n%60===20?28:0);
    return {stamp:n,k,arrival,observed,pairs,post};
  }
  const average=points=>points.reduce(plus,[0,0]).map(v=>v/points.length);
  function baselines(pairs) {
    const result=[];
    for (let j=1;j<pairs.length;j++) for (let i=0;i<j;i++) {
      const raw=minus(pairs[j].raw,pairs[i].raw);
      const survey=minus(pairs[j].survey,pairs[i].survey);
      const [x,y]=raw,[a,b]=survey;
      result.push({i,j,raw,survey,span:hypot(a,b),length:hypot(x,y),dot:x*a+y*b,cross:x*b-y*a});
    }
    return result;
  }
  function register(pairs) {
    if (pairs.length<2) return null;
    // The sum over unordered pairs equals N times the centered correlation.
    const rows=baselines(pairs);
    const dot=rows.reduce((sum,b)=>sum+b.dot,0)/pairs.length;
    const cross=rows.reduce((sum,b)=>sum+b.cross,0)/pairs.length;
    if (hypot(dot,cross)<=1e-9) return null;
    const angle=atan2(cross,dot);
    const shift=average(pairs.map(({raw,survey})=>minus(survey,turn(angle,raw))));
    return {angle,shift};
  }
  function score(trial,pair) {
    return distance(apply(trial,pair.raw),pair.survey);
  }
  function inspect(packet,latest,rule) {
    if (!["fit","post"].includes(rule)) throw new RangeError("Unknown check");
    const {stamp,pairs,post}=packet;
    const proposal=register(pairs);
    const rms=proposal?sqrt(pairs.reduce((s,p)=>s+score(proposal,p)**2,0)/pairs.length):null;
    const control=proposal?score(proposal,post):null;
    let state="accept";
    if (stamp<=latest) state="stale";
    else if (!proposal) state="geometry";
    else if (rms>limits.fit) state="fit";
    else if (rule==="post" && control>limits.post) state="post";
    return {packet,latest,proposal,rms,control,state};
  }
  function envelope(span,noise,lever) {
    if (![span,noise,lever].every(v=>Number.isFinite(v) && v>=0)) throw new RangeError("Invalid length");
    if (span<=2*noise) return null;
    const theta=Math.asin(2*noise/span);
    const chord=lever*2*sin(theta/2);
    return {theta,chord,total:noise+chord};
  }
  function diagnostic(n) {
    const f=H.frame(tick(n));
    const camera=xy(f.camera.center),stud=xy(f.position(H.targets.stud)),m=slip(n);
    return {camera,stud,rawCamera:apply(m,camera),rawStud:apply(m,stud)};
  }
  function route(options={},until=end,omit=null) {
    tick(until);
    const config=settings(options);
    if (omit!==null) tick(omit);
    if (omit!==null && (config.group==="raw" || omit%step!==0))
      throw new RangeError("Omit one scheduled capture for a measured group");
    const queue=new Map(), rows=[],events=[];
    let latest=-1, correction=identity;
    for (let n=0;n<=until;n++) {
      if (config.group!=="raw" && n%step===0 && n!==omit) {
        const packet=capture(n,config);
        if (queue.has(packet.arrival)) throw new Error("Unexpected clock collision");
        queue.set(packet.arrival,packet);
      }
      const {camera,stud,rawCamera,rawStud}=diagnostic(n);
      const prior=correction;
      const packet=queue.get(n);
      const event=packet ? inspect(packet,latest,config.rule) : null;
      if (event) {
        events.push(event);
        queue.delete(n);
        if (event.state==="accept") {
          correction=event.proposal;
          latest=packet.stamp;
        }
      }
      const before=distance(camera,apply(prior,rawCamera));
      const after=distance(camera,apply(correction,rawCamera));
      const target=distance(stud,apply(correction,rawStud));
      rows.push({n,k:tick(n),latest,event,prior,correction,before,after,target});
    }
    return {config,rows,events,omit};
  }
  function summary({rows,events}) {
    const counts={accept:0,fit:0,post:0,geometry:0,stale:0};
    for (const e of events) counts[e.state]++;
    const rms=sqrt(rows.reduce((s,r)=>s+r.after*r.after,0)/rows.length);
    function high(key) {
      const row=rows.reduce((p,r)=>r[key]>p[key]?r:p);
      return {n:row.n,value:row[key],key};
    }
    const peak=high("after"), pre=high("before"), both=pre.value>peak.value?pre:peak;
    return {counts,rms,peak,both,target:high("target"),issued:rows.length};
  }
  const api={settings,tick,marks,groups,step,end,limits,identity,plus,minus,distance,slip,apply,
    turn,average,capture,baselines,register,inspect,envelope,diagnostic,route,summary};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  else root.HingeRegistration=api;
})(globalThis);
