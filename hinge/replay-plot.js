/* Geometry for two different horizontal axes. The error chart shows
   elapsed route ticks. The packet order diagram uses ordinal positions. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const R=node?require("./registration.js"):root.HingeRegistration;
  function windowAt(n,full=false){
    R.tick(n);
    const span=full?R.end:80;
    const left=full?0:Math.max(0,Math.min(R.end-span,10*Math.round(n/10)-span/2));
    return {left,right:left+span,span};
  }
  function height(values) {
    const max=Math.max(.01,...values);
    const scale=10**Math.floor(Math.log10(max));
    // Leave space for the pre-update circle even when the largest value
    // lies exactly on a round number. All heights include a zero origin.
    const step=[1.25,1.5,2,2.5,3,3.5,4,5,6,7,8,9,10,12].find(k=>k*scale>=1.045*max);
    return step*scale;
  }
  function chart(data,n,{full=false,compact=false,reference=null,stud=false}={}){
    const {left,right,span}=windowAt(n,full);
    const W=compact?360:640,H=compact?248:310;
    const x0=compact?49:60,x1=W-13,y0=12,y1=H-65;
    const x=t=>x0+(t-left)/span*(x1-x0);
    const issue=u=>Math.max(left,Math.min(right,left+Math.round((u-x0)*span/(x1-x0))));
    const rows=data.rows.slice(left,right+1);
    const ref=reference?reference.rows.slice(left,right+1):[];
    const marks=rows.filter(r=>r.event);
    const maximum=height(rows.flatMap(r=>stud?[r.after,r.before,r.target]:[r.after,r.before])
                             .concat(ref.map(r=>r.after)));
    const y=v=>y1-(y1-y0)*v/maximum;
    const ticks=Array.from({length:5},(_,i)=>left+i*span/4);
    const levels=Array.from({length:5},(_,i)=>i*maximum/4);
    // There are two error measurements at a single tick. Never put
    // the old map on the previous tick. Same x, two y positions.
    const path=rows.flatMap(r=>{
      const a=[x(r.n),y(r.after)];
      return r.event?.state==="accept"?[[x(r.n),y(r.before)],a]:[a];
    });
    const active=data.rows[n];
    return {left,right,span,W,H,x0,x1,y0,y1,x,y,issue,maximum,ticks,levels,path,
      comparison:ref.map(r=>[x(r.n),y(r.after)]),
      target:stud?rows.map(r=>[x(r.n),y(r.target)]):[],
      events:marks.map(r=>({state:r.event.state,n:r.n,x:x(r.n),a:y(r.before),b:y(r.after)})),
      selected:{n,x:x(n),a:y(active.before),b:y(active.after)}};
  }
  function schedule(data){
    if(data.config.group==="raw")return [];
    const received=new Map(data.ledger.map(e=>[e.stamp,e]));
    const entries=[];
    for(let stamp=0;stamp<=R.end;stamp+=R.step){
      const e=received.get(stamp);
      const arrival=e?e.arrival:R.capture(stamp,data.config).arrival;
      const state=e?e.state:stamp===data.omit?"omitted":"outside";
      if(state==="outside"&&arrival<=R.end)throw new Error("Missing in-range packet");
      entries.push({stamp,arrival,state,received:!!e,outOfOrder:e?.outOfOrder??false});
    }
    return entries;
  }
  function order(schedule,n,compact=false){
    R.tick(n);
    if(!schedule.length)return null;
    // A window of consecutive captures, sorted by expected delivery
    // for its lower row. Missing or late messages retain a dashed slot.
    const closest=schedule.reduce((a,b)=>Math.abs(b.arrival-n)<Math.abs(a.arrival-n)?b:a);
    const start=Math.max(0,Math.min(schedule.indexOf(closest)-2,schedule.length-5));
    const set=schedule.slice(start,start+5);
    const sorted=set.slice().sort((a,b)=>a.arrival-b.arrival);
    const W=compact?360:640,H=compact?155:183;
    const top=compact?36:40,bottom=H-42;
    const pad=compact?27:58;
    const x=i=>pad+i*(W-2*pad)/(set.length-1);
    const links=set.map((e,i)=>{
      const j=sorted.indexOf(e);
      return {...e,i,j,x:x(i),u:x(j),selected:e.arrival===n};
    });
    return {start,W,H,top,bottom,links};
  }
  const api={windowAt,chart,schedule,order};
  if(node)module.exports=api;
  else root.ReplayPlot=api;
})(globalThis);
