// Planar body-to-base poses, millimeters, degrees, no alignment after prediction.
((root)=>{
"use strict"
const {sin,cos,hypot,PI,sqrt}=Math
const wrap=d=>d-360*Math.floor((d+180)/360)
const rotate=([x,y],angle)=>{
 const t=angle*PI/180
 return [cos(t)*x-sin(t)*y,sin(t)*x+cos(t)*y]
}
const minus=([x,y],[a,b])=>[x-a,y-b]
function tip([x,y,h],L){
 const [u,v]=rotate([L,0],h)
 return [x+u,y+v]
}
const delta=(p,q)=>rotate(minus(q,p),-p[2])
const rms=values=>values.length?sqrt(values.reduce((s,v)=>s+v*v,0)/values.length):null
function score(rows,lag,length){
 const points=[],pairs=[]
 for(let i=0;i<rows.length;i++){
  const [a,p]=rows[i],j=i+lag
  points.push(p?[hypot(...minus(p,a)),wrap(p[2]-a[2]),hypot(...minus(tip(p,length),tip(a,length)))]:null)
  if(j>=rows.length)continue
  const [b,q]=rows[j]
  pairs.push(p&&q?[hypot(...minus(delta(p,q),delta(a,b))),wrap(q[2]-p[2]-(b[2]-a[2]))]:null)
 }
 const valid=points.filter(Boolean),links=pairs.filter(Boolean)
 const column=(array,i)=>rms(array.map(row=>row[i]))
 return {points,pairs,metrics:[valid.length,links.length,...[0,1,2].map(i=>column(valid,i)),...[0,1].map(i=>column(links,i))]}
}
function run(profile,amplitude,travel,gap,lag,length){
 const rows=Array.from({length:17},(_,i)=>{
  const inside=i>=6&&i<=10
  const x=i*travel,h=wrap(165+5*i)
  const a=amplitude*({fixed:1,flip:i%2?-1:1,ramp:i/16,pulse:inside?1:0})[profile]
  return [[x,0,h],gap&&inside?null:[x,0,wrap(h+a)],[x,12,h]]
 })
 const report=fn=>score(rows.map(([q,a,b])=>[q,fn(a,b)]),lag,length)
 return {rows,a:report(a=>a),b:report((a,b)=>b),shared:report((a,b)=>a?b:null)}
}
const api={run,score,tip}
if(typeof module==="object")module.exports=api
else root.toolTipLab=api
})(globalThis)
