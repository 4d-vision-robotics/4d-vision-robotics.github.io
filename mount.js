// Compute the same calibration from the centered scatter objective in millimeters.
// The balanced x/y rotation set makes the three normal columns orthogonal.
(() => {
"use strict"
const $=id=>document.getElementById(id)
const root=$("mount"), fields=Array.from(root.querySelectorAll("input"))
const axes=["x","y","z"]
const seq=n=>Array.from({length:n},(_,i)=>i)
const fmt=(x,p=3)=>String(+x.toFixed(p))
const unit=i=>axes.map((_,j)=>Number(i===j))
const plus=(a,b)=>a.map((v,i)=>v+b[i])
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const mean=rows=>axes.map((_,i)=>rows.reduce((s,p)=>s+p[i],0)/rows.length)
const centered=rows=>rows.map(p=>sub(p,mean(rows)))
const inner=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const gram=(a,b)=>a.reduce((s,p,i)=>s+inner(p,b[i]),0)/a.length
function rotate([x,y,z],axis,degrees){
 const angle=degrees*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle)
 return axis===0?[x,c*y-s*z,s*y+c*z]:[c*x+s*z,y,c*z-s*x]
}
function trial(alpha,beta,noise){
 const poses=[[0,0],[0,alpha],[0,-alpha],[1,beta],[1,-beta]]
 const design=axes.map((_,j)=>centered(poses.map(([axis,a])=>rotate(unit(j),axis,a))))
 const columns=design.map(col=>gram(col,col))
 const errors=centered(poses.map(([axis,a],j)=>{
   const e=axes.map((_,i)=>noise*Math.sin((j+1)*(i+2)*1.37))
   return rotate(rotate(e,1,5),axis,a)
 }))
 const delta=columns.map((x,j)=>x<1e-12?0:-gram(design[j],errors)/x)
 const residual=errors.map((v,i)=>design.reduce((p,col,j)=>plus(p,col[i].map(d=>d*delta[j])),v))
 return {columns,delta,rms:Math.sqrt(gram(residual,residual))}
}
const tag=(n,a,s="")=>"<"+n+" "+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(" ")+">"+s+"</"+n+">"
const line=(x1,y1,x2,y2,stroke,width=1.3,dash="")=>tag("line",{x1,y1,x2,y2,stroke,"stroke-width":width,"stroke-dasharray":dash})
const text=(x,y,s,fill="#bdd5e7",anchor="start")=>tag("text",{x,y,fill,"text-anchor":anchor},s)
const colors=["#ffad6d","#77dcff","#94e3ba"]
function draw(){
 const [alpha,beta,noise,probe]=fields.map(el=>Number(el.value))
 fields.forEach((el,i)=>{
   const val=fmt(+el.value)+(i<2?"°":" mm")
   el.previousElementSibling.textContent=val
   el.setAttribute("aria-valuetext",val)
 })
 const {columns,delta,rms}=trial(alpha,beta,noise)
 const identified=columns.every(v=>v>1e-12)
 const rank=columns.filter(x=>x>1e-12).length
 const curve=(x,j)=>Math.sqrt(rms*rms+columns[j]*x*x)
 const target=+root.querySelector("select").value
 const top=Math.max(1,Math.ceil(Math.max(...columns.map((_,i)=>curve(30,i)))))
 const X=x=>56+(x+30)*5.65,Y=y=>213-160*y/top
 let svg=text(10,20,"Target scatter (mm)")+text(409,20,"Probe "+axes[target],colors[target],"end")
 for(let j=0;j<=4;j++){
   const val=j*top/4
   svg+=line(56,Y(val),395,Y(val),"#32506b")+text(48,Y(val)+4,fmt(val,2),"#c4d6e3","end")
 }
 for(let j=-30;j<=30;j+=15)svg+=text(X(j),234,j,"#c4d6e3","middle")
 for(const j of [0,1,2].filter(i=>i!==target).concat(target)){
   const pts=seq(121).map(i=>[X(i/2-30),Y(curve(i/2-30,j))].join(","))
   svg+=tag("polyline",{points:pts.join(" "),stroke:colors[j],fill:"none","stroke-width":j===target?2.8:1.5,"stroke-dasharray":j===target?"":"5 4"})
 }
 svg+=line(X(probe),40,X(probe),215,"#b7c8d6",1,"3 4")
 svg+=tag("circle",{cx:X(probe),cy:Y(curve(probe,target)),r:5,fill:colors[target]})
 svg+=text(220,260,"Offset from fit (mm)","#c4d6e3","middle")
 $("response").innerHTML=svg
 const d=[60,-25,85]
 $("mount-output").innerHTML=axes.map((name,i)=>"<tr><th scope='row' style='color:"+colors[i]+"'>"+name+"</th><td>"+fmt(columns[i],8)+"</td><td>"+(columns[i]>1e-12?fmt(d[i]+delta[i]):"unknown")+"</td><td>"+fmt(curve(probe,i))+"</td></tr>").join("")
 $("mount-report").textContent="Rank "+rank+"/3 · Minimum target scatter "+fmt(rms)+" mm. "+(identified?"Mount position error "+fmt(Math.hypot(...delta))+" mm.":"No unique mount. The flat directions cannot be estimated.")
 $("probe-report").textContent="Offset "+fmt(probe)+" mm along "+axes[target]+" · Predicted scatter "+fmt(curve(probe,target))+" mm."
 $("mount-command").textContent="python3 mount.py --alpha "+alpha+" --beta "+beta+" --noise-mm "+noise
}
const presets=[[20,20,1,15],[0,0,0,25],[20,0,0,25],[20,1,1,25],[20,20,0,25]]
root.querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>{
  fields.forEach((el,j)=>el.value=presets[i][j])
  root.querySelector("select").value="0"
  draw()
}))
root.addEventListener("input",draw)
draw()
})()
