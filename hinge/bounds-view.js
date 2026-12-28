/* Worst displacement across error splits. Synthetic camera comparisons
   use exactly the same two landmark sets as registration.js. */
(function(root){
  "use strict";
  const L=typeof module!=="undefined" && module.exports ? require("./leverage-model.js"):root.Leverage;
  const example=[10,3,5];
  const steps=n=>{
    if(!Number.isInteger(n)||n<1||n>1024||(n&(n-1)))throw new RangeError("Expected a power of two through 1024");
    return n;
  };
  function plan(eps,tolerance=.02) {
    if(!Number.isFinite(eps)||eps<0||eps>5||!(tolerance>0)||!Number.isFinite(tolerance))
      throw new RangeError("Choose an endpoint limit and positive tolerance");
    // Strict inequality, including the case of an integral ratio.
    const n=Math.floor(eps*Math.PI/(2*tolerance))+1;
    return {n,power:2**Math.ceil(Math.log2(n)),tolerance};
  }
  function bracket(n){
    return L.grid(...example,steps(n));
  }
  function ceiling(eps,n) {
    return eps*Math.sin(Math.PI/(2*steps(n)));
  }
  function windowFor(g,selected,zoom) {
    if(!Number.isInteger(selected)||selected<0||selected>=g.steps)throw new RangeError("Unknown interval");
    // A local window always includes the inspected interval. Choose a
    // whole number of grid cells so that any click maps to one cell.
    const count=zoom?Math.min(g.steps,8):g.steps;
    const first=Math.max(0,Math.min(selected-Math.floor(count/2),g.steps-count));
    const last=first+count;
    let bottom=0, top=6.5;
    if(zoom){
      const local=g.nodes.slice(first,last+1).map(node=>node.total);
      const lo=Math.min(...local),hi=Math.max(...g.intervals.slice(first,last));
      // Every value inside [a,b] is at least m(b)+h(a).
      const lower=Math.min(...g.intervals.slice(first,last).map((_,j)=>g.nodes[first+j+1].m+g.nodes[first+j].chord));
      const pad=.12*Math.max(hi-lower,.00001);
      bottom=Math.max(0,Math.min(lo,lower)-pad);
      top=hi+pad;
    }
    return {first,last,count,bottom,top};
  }
  function chart(g,i,zoom,compact=false) {
    const z=windowFor(g,i,zoom);
    const {first,last,count,bottom,top}=z;
    const W=compact?366:620,H=compact?276:330;
    const x0=compact?62:74,x1=W-18,y0=15,y1=H-48;
    const x=j=>x0+(x1-x0)*(j-first)/count;
    const y=v=>y1-(y1-y0)*(v-bottom)/(top-bottom);
    const fromX=coord=>Math.max(first,Math.min(last-1,first+Math.floor(count*(coord-x0)/(x1-x0))));
    const nodes=g.nodes.slice(first,last+1).map((p,j)=>[x(j+first),y(p.total)]);
    const stairs=[];
    for(let j=first;j<last;j++)stairs.push([x(j),y(g.intervals[j])],[x(j+1),y(g.intervals[j])]);
    const dense=Array.from({length:401},(_,j)=>{
      const pos=first+j/400*count;
      return [x(pos),y(L.at(...example,L.quarter*(pos/g.steps)).total)];
    });
    return {...z,W,H,x0,x1,y0,y1,x,y,fromX,nodes,stairs,dense,selected:i};
  }
  function transfer(n,stamp,eps){
    const records=["wide","short"].map(group=>{
      const p=L.scene(stamp,eps,group);
      const g=L.grid(p.span,eps,p.lever,steps(n));
      return {p,g,url:"align.html?group="+group+"&tick="+stamp+"&noise="+eps};
    });
    const max=Math.max(1,...records.map(v=>Math.ceil(v.g.simple)));
    return {n,stamp,eps,records,max,plan:plan(eps),guarantee:ceiling(eps,n)};
  }
  const api={example,steps,plan,bracket,ceiling,windowFor,chart,transfer};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.BoundsView=api;
})(globalThis);