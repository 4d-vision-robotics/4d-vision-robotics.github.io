// Linked world and image views for a moving rectified rig.
(() => {
"use strict"
const root=document.getElementById("stereo")
const inputs=Array.from(root.querySelectorAll("input"))
const rad=degrees=>degrees*Math.PI/180
const blue="#83dcff", orange="#ffac6f", mint="#95e3c4", ink="#bccfdc", shade="#334a60"
const fmt=(n,d=2)=>Number(n.toFixed(d)).toString()
function el(name,attrs,html=""){
  return "<"+name+" "+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(" ")+">"+html+"</"+name+">"
}
const line=([x1,y1],[x2,y2],stroke,width=1.6,dash="")=>el("line",{x1,y1,x2,y2,stroke,"stroke-width":width,"stroke-dasharray":dash})
const mark=([cx,cy],fill,r=5)=>el("circle",{cx,cy,r,fill})
const label=(x,y,s,fill=ink,anchor="middle")=>el("text",{x,y,fill,"text-anchor":anchor},s)
function rot([x,y,z],a){
  const c=Math.cos(a),s=Math.sin(a)
  return [x*c+z*s,y,z*c-x*s]
}
const add=(x,y)=>x.map((v,j)=>v+y[j])
function project(p,center,yaw){
  const [x,y,z]=rot(p.map((v,j)=>v-center[j]),-yaw)
  return [320+500*x/z,240+500*y/z]
}
function hidden(center,p){
  const t=(1.4-center[2])/(p[2]-center[2])
  return t>0&&t<1&&Math.abs(center[0]+t*(p[0]-center[0]))<=.055&&Math.abs(center[1]+t*(p[1]-center[1]))<=.19
}
function sample(k,b,offset,yawBias){
  const t=k/40, yaw=rad(6-12*t),left=[-.22+.44*t,0,0],right=add(left,rot([b,0,0],yaw))
  const p=[-.45+.9*t,.12*Math.sin(2*Math.PI*t),2.4+.4*t]
  const views=[left,right].map(c=>({c,pixel:project(p,c,yaw),hidden:hidden(c,p)}))
  const [u,v]=views[0].pixel
  const d=u-views[1].pixel[0]+offset,z=b*500/d
  const estimate=add(left,rot([(u-320)*z/500,(v-240)*z/500,z],yaw+rad(yawBias)))
  const error=views.some(e=>e.hidden)?null:1000*Math.hypot(...p.map((x,i)=>x-estimate[i]))
  return {views,p,estimate,error,yaw,d,z}
}
function draw(){
 const [k,cm,bias,yaw]=inputs.map(el=>Number(el.value))
 const rows=Array.from({length:41},(_,j)=>sample(j,cm/100,bias,yaw))
 const r=rows[k], metrics=rows.filter(v=>v.error!==null)
 const rms=Math.sqrt(metrics.reduce((s,v)=>s+v.error*v.error,0)/metrics.length)
 const W=([x,y,z])=>[216+170*x,334-98*z]
 let s=label(15,23,"World X–Z",ink,"start")+label(418,23,fmt(k/10,1)+" s",ink,"end")
 for(let z=0;z<=3;z++){
   const y=334-98*z
   s+=line([72,y],[374,y],shade)+label(58,y+5,z+" m",ink,"end")
 }
 for(let i=1;i<41;i++)s+=line(W(rows[i-1].p),W(rows[i].p),shade,4)
 s+=line(W([-.055,0,1.4]),W([.055,0,1.4]),orange,7)+label(244,202,"panel",orange,"start")
 r.views.forEach(({c,hidden},i)=>{
    const a=W(c), col=i?mint:blue
    s+=line(a,W(r.p),col,1.8,hidden?"4 5":"")
    s+=mark(a,col,4)+label(a[0]+(i?7:-7),a[1]+22,i?"R":"L",col)
    s+=line(a,W(add(c,rot([0,0,.43],r.yaw))),col,1.4,"2 3")
 })
 s+=mark(W(r.p),orange,6)
 if(r.error!==null){
    const [cx,cy]=W(r.estimate)
    s+=el("circle",{cx,cy,r:9,stroke:"white",fill:"none","stroke-width":1.7})
 }
 root.querySelector(".topview").innerHTML=s
 let v=""
 const statuses=[]
 r.views.forEach(({c,pixel,hidden},i)=>{
    const ox=10+212*i,oy=34,scale=.3125, col=i?mint:blue
    const P=([u,v])=>[ox+u*scale,oy+v*scale]
    v+=label(ox,21,i?"Right":"Left",col,"start")
    v+=el("rect",{x:ox,y:oy,width:200,height:150,rx:4,fill:"#0b1927",stroke:shade})
    v+=line([ox,oy+75],[ox+200,oy+75],shade)+line([ox+100,oy],[ox+100,oy+150],shade)
    const corners=[[-.055,-.19],[.055,-.19],[.055,.19],[-.055,.19]]
    v+=el("polygon",{points:corners.map(([x,y])=>P(project([x,y,1.4],c,r.yaw)).join(",")).join(" "),fill:"#79563e",stroke:orange})
    if(!hidden)v+=mark(P(pixel),col,4)
    const desc=hidden?"occluded":"("+fmt(pixel[0],1)+", "+fmt(pixel[1],1)+")"
    v+=label(ox+100,209,desc,col)
    statuses.push((i?"Right":"Left")+" "+desc)
 })
 root.querySelector(".pixels").innerHTML=v
 inputs.forEach((el,i)=>{
    const value=el.value+[""," cm"," px","°"][i]
    el.setAttribute("aria-valuetext",value)
    el.previousElementSibling.textContent=value
 })
 const out=r.error===null?"No valid stereo pair.":("Measured disparity "+fmt(r.d)+" px. Estimated depth "+fmt(r.z,3)+" m. Position error "+fmt(r.error,3)+" mm.")
 root.querySelector(".status").textContent=statuses.join(" · ")+". "+out
 root.querySelector(".series").textContent="Entire sequence · "+metrics.length+"/41 pairs · RMS "+fmt(rms,3)+" mm"
 root.querySelector("tbody").innerHTML=rows.map((a,i)=>"<tr><td>"+i+"</td><td>"+a.views.map(b=>b.hidden?"×":"✓").join(" / ")+"</td><td>"+(a.error===null?"—":fmt(a.z,3))+"</td><td>"+(a.error===null?"—":fmt(a.error,3))+"</td></tr>").join("")
}
root.addEventListener("input",draw)
root.querySelectorAll("button").forEach((el,i)=>el.addEventListener("click",()=>{
 const values=[[6,12,0,0],[15,12,0,0],[32,12,.5,0],[32,20,.5,0],[32,12,0,2]][i]
 inputs.forEach((x,j)=>x.value=values[j])
 draw()
}))
draw()
})()
