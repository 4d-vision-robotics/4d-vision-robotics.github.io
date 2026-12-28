/* Calibrated association view. Canvas coordinates are twice sensor size.
   Integer sensor locations are pixel centers. Only anonymous positions and
   the current forecast enter label placement, even after revealing names. */
(function(root){
  "use strict";
  const point=(u,v)=>[2*u+1,2*v+1];
  const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  function crosses(p,q,r,s){
    return cross(p,q,r)*cross(p,q,s)<0 && cross(r,s,p)*cross(r,s,q)<0;
  }
  function clearance(a,b,p){
    const x=b[0]-a[0],y=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y)));
    return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);
  }
  const directions=Array.from({length:24},(_,i)=>[Math.cos(Math.PI*i/12),Math.sin(Math.PI*i/12)]);
  function layout(rays,forecast){
    const points=rays.map(([u,v])=>point(u,v));
    const focus=forecast?.inside?point(forecast.u,forecast.v):null;
    const order=points.map((p,i)=>({i,p,room:Math.min(...points.map((q,j)=>i===j?Infinity:gap(p,q)))}));
    order.sort((a,b)=>a.room-b.room||a.i-b.i);
    const placed=[];
    for(const {i,p} of order){
      const peers=points.filter(q=>q!==p);
      let best=null;
      for(const length of [56,71,90,114,140]){
        for(const d of directions){
          const q=p.map((z,j)=>z+length*d[j]);
          if(q[0]<25||q[0]>615||q[1]<25||q[1]>407)continue;
          if(peers.some(a=>gap(a,q)<34||clearance(p,q,a)<10))continue;
          if(focus&&gap(focus,q)<43)continue;
          if(placed.some(a=>gap(a.q,q)<58||clearance(p,q,a.q)<27||
             clearance(a.p,a.q,q)<27||crosses(p,q,a.p,a.q)))continue;
          const space=Math.min(75,...peers.map(a=>gap(a,q)),...placed.map(a=>gap(a.q,q)));
          const cost=length-space*.32+(focus&&gap(p,focus)>12&&clearance(p,q,focus)<14?44:0)
            +7*Math.abs(d[0])+(q[1]>p[1]?2:0);
          if(!best||cost<best.cost)best={i,p,q,cost};
        }
        if(best&&best.cost<length-4)break;
      }
      if(!best)throw new Error("No free detector label position");
      placed.push(best);
    }
    return placed.sort((a,b)=>a.i-b.i);
  }
  function svg(rays,forecast,active){
    const marks=layout(rays,forecast);
    let lines="",dots="",badges="";
    for(const {p,q,i} of marks){
      const on=i===active;
      lines+='<path class="leader" d="M'+p+'L'+q+'"/><path class="thread" d="M'+p+'L'+q+'"/>';
      dots+='<g transform="translate('+p+')" class="pin'+(on?' chosen':'')+'"><circle r="5.2"/></g>';
      badges+='<g transform="translate('+q+')" class="badge'+(on?' chosen':'')+'">'+
        (on?'<rect x="-20" y="-20" width="40" height="40" rx="6"/>':'<circle r="20"/>')+
        '<text text-anchor="middle" y="9">'+i+'</text></g>';
    }
    let cross="";
    if(forecast.inside){
      const d="M-16 0h9M7 0H16M0 -16v9M0 7V16";
      const f=point(forecast.u,forecast.v);
      // Rotate the cross between nearby dots. The center stays calibrated.
      let angle=0,best=-1;
      for(let i=0;i<6;i++){
        const a=Math.PI*i/12;
        const space=Math.min(...marks.flatMap(m=>[0,1,2,3].map(d=>{
          const t=a+d*Math.PI/2;
          const pos=z=>[f[0]+z*Math.cos(t),f[1]+z*Math.sin(t)];
          return clearance(pos(7),pos(16),m.p);
        })));
        if(space>best+.01){best=space;angle=15*i;}
      }
      cross='<g class="guess" transform="translate('+f+') rotate('+angle+')">'+
        '<path class="leader" d="'+d+'"/><path class="plus" d="'+d+'"/></g>';
    }
    return lines+cross+dots+badges;
  }

  class DetectorView {
    constructor(el){
      this.el=el;
      this.canvas=el.querySelector("canvas");
      this.layer=el.querySelector("svg");
      this.note=el.querySelector("span");
      this.serial=0;
      this.cache=new Map();
    }
    sheet(n){
      if(!this.cache.has(n)){
        const image=new Image();
        this.cache.set(n,new Promise((resolve,reject)=>{
          image.onload=()=>image.naturalWidth===1944&&image.naturalHeight===1320?resolve(image):reject();
          image.onerror=()=>reject();
          image.src="rgb/case-"+n+".webp";
        }));
        for(const k of this.cache.keys())if(Math.abs(k-n)>1)this.cache.delete(k);
      }
      return this.cache.get(n);
    }
    mark(r,selected){
      this.layer.innerHTML=svg(r.rays,r.projection,selected);
    }
    async render(r,selected){
      this.mark(r,selected);
      if(this.el.dataset.frame===String(r.k))return;
      const serial=++this.serial;
      this.el.dataset.frame="";
      const ctx=this.canvas.getContext("2d");
      ctx.clearRect(0,0,640,432);
      this.note.hidden=false;
      this.note.textContent="Loading frame "+r.k+"…";
      const n=Math.floor(r.k/9),j=r.k%9;
      try{
        const atlas=await this.sheet(n);
        if(this.serial!==serial)return;
        ctx.drawImage(atlas,4+648*(j%3),4+440*Math.floor(j/3),640,432,0,0,640,432);
        this.note.hidden=true;
        this.el.dataset.frame=String(r.k);
      }catch{
        if(this.serial!==serial)return;
        this.cache.delete(n);
        this.note.textContent="Image unavailable · measured positions only";
        this.el.dataset.frame="unavailable";
      }
    }
  }
  if(typeof module!=="undefined"&&module.exports)module.exports={layout,svg};
  else root.DetectorView=DetectorView;
})(globalThis);
