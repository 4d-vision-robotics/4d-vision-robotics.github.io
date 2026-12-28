// Horizontal coordinates in mm. A positive rotation turns +x toward -z.
(() => {
"use strict"
const {sin,cos,hypot,atan2,PI,sqrt,min,max}=Math
const ids="ABCDEFGHI"
const data=window.registrationData
const rad=180/PI
const turn=([x,z],[a,dx,dz])=>[cos(a)*x+sin(a)*z+dx,-sin(a)*x+cos(a)*z+dz]
const distance=([x,z],[u,v])=>hypot(x-u,z-v)
const lift=(k,[u,v,depth])=>{
 const t=k/10-1,x=(u-63.5)*depth/118,y=(v-43.5)*depth/118
 return turn([x,cos(-.145)*depth+sin(-.145)*y],[-.16*t,120*t,35*cos(2*t)])
}
function packet(k,fault,offset,drop){
 const indices=data[k].map((r,i)=>r?i:-1).filter(i=>i>=0)
 const order=indices.slice()
 if(fault==="swap") [order[0],order[order.length-1]]=[order[order.length-1],order[0]]
 if(fault==="reverse")order.reverse()
 return indices.map((i,j)=>{
  const old=data[0][i],now=data[k][order[j]],dst=lift(k,now)
  dst[0]+=offset
  return {id:ids[i],old,now,src:lift(0,old),dst}
 }).filter(r=>r.id!==drop)
}
function estimate(rows){
 const n=rows.length
 if(n<2)return null
 const mean=field=>[0,1].map(i=>rows.reduce((s,r)=>s+r[field][i],0)/n)
 const [x,z]=mean("src"),[u,v]=mean("dst")
 let A=0,B=0
 for(const {src,dst} of rows){
  A+=(src[0]-x)*(dst[0]-u)+(src[1]-z)*(dst[1]-v)
  B+=(src[1]-z)*(dst[0]-u)-(src[0]-x)*(dst[1]-v)
 }
 if(hypot(A,B)<=1e-9)return null
 const a=atan2(B,A),[i,j]=turn([x,z],[a,0,0])
 return [a,u-i,v-j]
}
const errors=(rows,m)=>rows.map(r=>distance(turn(r.src,m),r.dst))
const support=(rows,e,radius)=>rows.filter((r,i)=>e[i]<=radius+1e-9).map(r=>r.id).join("")
function consensus(rows,radius){
 let best=null
 for(let i=0;i<rows.length;i++){
  for(let j=i+1;j<rows.length;j++){
   const model=estimate([rows[i],rows[j]])
   if(!model)continue
   const e=errors(rows,model)
   const used=support(rows,e,radius)
   if(used.length<2)continue
   const cost=Math.round(1e6*e.reduce((s,v)=>s+min(v*v,radius*radius),0))
   if(!best||used.length>best.used.length||(used.length===best.used.length&&cost<best.cost))
     best={seed:rows[i].id+rows[j].id,used,cost,model}
  }
 }
 return best
}
function solve(rows,radius,method){
 if(method==="all"){
  const model=estimate(rows)
  return model?{seed:"all",used:rows.map(r=>r.id).join(""),model}:null
 }
 const hit=consensus(rows,radius)
 if(!hit)return null
 if(method==="refit")hit.model=estimate(rows.filter(r=>hit.used.includes(r.id)))
 if(method==="pair")hit.used=hit.seed
 return hit.model?hit:null
}
function corners(k){
 const t=k/10-1
 return [[-240,-140],[240,-140],[240,140],[-240,140]].map(p=>turn(p,[.42*t,490*t,1660]))
}
function audit(k,rows,radius,fit){
 if(!fit)return null
 const {seed,used,model}=fit
 const e=errors(rows,model),within=support(rows,e,radius)
 const target=corners(k),pred=corners(0).map(p=>turn(p,model))
 const corner=pred.map((p,i)=>distance(p,target[i]))
 const a=model[0]-.042*k
 return {seed,used,within,model,e,target,pred,corner,peak:max(...corner),
  yaw:model[0]*rad,angle:atan2(sin(a),cos(a))*rad,
  rms:sqrt(e.reduce((s,v)=>s+v*v,0)/e.length)}
}
window.regModel={turn,lift,distance,packet,estimate,solve,audit,corners}
})()
