// Planar cross-section of a 3D pose. Distances in mm. Times in ms.
((root)=>{
"use strict"
const {sin,cos,PI,hypot}=Math
const add=([x,z],[u,w])=>[x+u,z+w]
const diff=([x,z],[u,w])=>[x-u,z-w]
function rotate(deg,[x,z]){
 const a=deg*PI/180
 return [x*cos(a)+z*sin(a),z*cos(a)-x*sin(a)]
}
function model([ms,turn,lever,delay,bend]){
 const origin=t=>[80*t-40,0], angle=t=>turn*(t-.5)
 const loc=(t,curve=0)=>add(origin(t),rotate(angle(t)+4*curve*t*(1-t),[lever,0]))
 const a=loc(0),b=loc(1),chord=t=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t]
 const s=ms/200, c=loc(s,bend),phi=angle(s)+4*bend*s*(1-s)
 const target=[0,1000], [x,d]=rotate(-phi,diff(target,c)),u=480+300*x/d
 const p=[(u-480)*d/300,d]
 function read(offset){
  const t=(ms+offset)/200
  if(t<0||t>1)return null
  const w=loc(t),l=chord(t),n=t<=.5?0:1
  function error(center,yaw){
   const e=diff(add(center,rotate(yaw,p)),target)
   return [...e,hypot(...e)]
  }
  return {w,l,wrist:error(w,angle(t)),chord:error(l,angle(t)),nearest:error(loc(n),angle(n))}
 }
 const row=read(delay)
 return {s,c,a,b,origin,loc,chord,u,d,phi,read,row}
}
if(typeof module==="object")module.exports=model
else root.syncModel=model
})(globalThis)
