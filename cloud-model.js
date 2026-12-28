// Backproject odd pixel centers from the supplied RGB-D sequence.
// Units in this module are millimeters. The Python lab transforms in meters.
(() => {
"use strict"
const {cos,sin,max,hypot}=Math
const {raw,colors}=window.courseCloud
const bytes=atob(raw)
const groups=colors.map((c,i)=>i<4?0:i<9?1:2)
const labels={camera:"Camera stack",world:"World stack",slide:"Translation only",rigid:"Rigid transport"}
function camera(k){
 const t=k/10-1, angle=-.16*t, a=cos(angle),b=sin(angle),u=cos(-.145),v=sin(-.145)
 return ([x,y,z])=>{
  const depth=v*y+u*z
  return [a*x+b*depth+120*t,u*y-v*z-220,-b*x+a*depth+35*cos(2*t)]
 }
}
function pose(k,group=1){
 const t=k/10-1
 return group===1?[490*t,40,1660,.42*t]:[46-320*t,-10,1100,-.18+.2*t]
}
function convert(k,j,group,mode,bias,period){
 const offset=bias*(period?j%period:j)
 if(mode==="camera"){
  const transform=camera(k)
  return point=>transform(point.ray)
 }
 if(mode==="world"||!group)return ({base:[x,y,z]})=>[x+offset,y,z]
 const [ox,oy,oz,oa]=pose(j,group),[nx,ny,nz,na]=pose(k,group)
 const angle=mode==="slide"?0:na-oa
 const a=cos(angle),b=sin(angle)
 return ({base:[x,y,z]})=>{
  const u=x+offset-ox,v=z-oz
  return [nx+a*u+b*v,ny+y-oy,nz-b*u+a*v]
 }
}
function metric(k){
 const [x0,y0,z0,angle]=pose(k)
 const a=cos(angle),b=sin(angle)
 return ([x,y,z])=>{
  const u=x-x0,v=z-z0
  const dx=Math.abs(a*u-b*v)-240,dy=Math.abs(y-y0)-180,dz=Math.abs(b*u+a*v)-140
  const top=max(dx,dy,dz)
  return top<=0?-top:hypot(max(0,dx),max(0,dy),max(0,dz))
 }
}
const frames=Array.from({length:21},(_,j)=>{
 const lift=camera(j)
 return Array.from({length:64*44},(_,i)=>{
  const at=2*(2816*j+i)
  const word=bytes.charCodeAt(at)+256*bytes.charCodeAt(at+1)
  const z=word>>4,color=word&15
  const u=(i%64)*2+1,v=2*Math.floor(i/64)+1
  const ray=[z*(u-63.5)/118,z*(v-43.5)/118,z]
  return {j,i,u,v,z,ray,color,group:groups[color],base:lift(ray)}
 })
})
const part=frames.map(row=>row.filter(p=>p.group===1))
function collect(k,length,mode,bias,period,full=true){
 const first=max(0,k-length+1)
 const distance=metric(k)
 const points=[],byFrame=[]
 let sum=0,count=0,peak=0,past=0,over=0
 for(let j=first;j<=k;j++){
  const ops=[0,1,2].map(g=>convert(k,j,g,mode,bias,period))
  let n=0,localSum=0,localMax=0,bad=0,worst=null
  for(const p of (full?frames:part)[j]){
   const xyz=ops[p.group](p)
   if(full)points.push({p,xyz})
   if(p.group!==1)continue
   const e=distance(xyz)
   n++
   localSum+=e*e
   if(e>25)bad++
   if(worst===null||e>localMax){
    worst={p,xyz}
    localMax=e
   }
  }
  byFrame.push({j,n,over:bad,peak:localMax,rms:n?Math.sqrt(localSum/n):null,worst})
  sum+=localSum
  if(j<k)past+=n
  count+=n
  over+=bad
  peak=max(peak,localMax)
 }
 return {points,byFrame,first,count,past,over,rms:count?Math.sqrt(sum/count):null,peak}
}
window.cloudLab={frames,labels,pose,collect,metric,colors}
})()
