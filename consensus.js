(() => {
"use strict"
const $=id=>document.getElementById(id)
const root=$("consensus")
const fields=["count","motion","threshold","noise","probe"].map($)
const colors=["#75ddff","#ffaf72"]
const profiles=[[4,60,3,0,60],[6,60,3,0,100],[8,60,3,0,40],[4,60,8,0,60],[5,60,1,2,94],[8,0,0,0,100]]
const fmt=(x,d=4)=>String(Number(x.toFixed(d)))
const label=(x,y,s,anchor="middle",color="#e5eef6")=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}">${s}</text>`
const line=(x,y,z,w,color,width=1,dash="none")=>`<line x1="${x}" y1="${y}" x2="${z}" y2="${w}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`
const dot=(x,y,r,color)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const eps=1e-7
let groups=[],index=0
function votes(count,motion,h,noise){
 const factors=[-1,.5,1,-.5,.25,-.75,.75,-.25,1,-.5,-1,.5]
 return factors.map((s,i)=>{
   const near=Number(i>=12-count),z=near?1.5:3,a=.6/z
   const flow=a*(motion*near-100)+s*noise
   return {i,near,z,a,flow,lo:(-flow-h)/a,hi:(-flow+h)/a,center:-flow/a}
 })
}
function ls(rows){
 return -rows.reduce((s,r)=>s+r.flow*r.a,0)/rows.reduce((s,r)=>s+r.a*r.a,0)
}
const supports=(r,x)=>x>=r.lo-eps&&x<=r.hi+eps
function maxima(rows){
 const unique=new Map()
 let size=0
 for(const row of rows){
   const group=rows.filter(r=>r.lo<=row.lo&&row.lo<=r.hi+eps)
   if(group.length>size){size=group.length;unique.clear()}
   if(group.length===size){
      const ids=group.map(r=>r.i)
      const lo=Math.max(...group.map(r=>r.lo)),hi=Math.min(...group.map(r=>r.hi))
      const fit=lo>hi?(lo+hi)/2:Math.max(lo,Math.min(hi,ls(group)))
      const rms=Math.sqrt(group.reduce((s,r)=>s+(r.flow+r.a*fit)**2,0)/size)
      unique.set(ids.join(","),{ids,lo,hi,fit,rms})
   }
 }
 return Array.from(unique.values()).sort((a,b)=>a.lo-b.lo)
}
function diagram(rows,x,fit,group){
 const low=Math.min(-25,...rows.map(r=>r.lo),x)
 const high=Math.max(125,...rows.map(r=>r.hi),x)
 const start=Math.floor(low/25+1e-9)*25,end=Math.ceil(high/25-1e-9)*25
 const X=v=>59+313*(v-start)/(end-start)
 let s=label(4,19,"Row","start")+label(210,19,"Camera travel (mm)")+label(416,19,"Vote")
 const inc=(end-start)>200?50:25
 for(let k=Math.ceil(start/inc)*inc;k<=end;k+=inc){
   s+=line(X(k),50,X(k),351,"#35506a")+label(X(k),42,k)
 }
 s+=line(X(fit),48,X(fit),351,"#d7e7f5",1.5,"3 4")
 s+=line(X(100),48,X(100),351,"#a2edb9",2,"8 4")
 for(const r of rows){
   const y=63+25*r.i,c=colors[r.near]
   const selected=group.ids.includes(r.i)
   s+=label(8,y+5,r.i,"start",c)
   if(selected)s+=label(36,y+5,"+","middle","#a2edb9")
   s+=line(X(r.lo),y,X(r.hi),y,c,3)
   for(const e of [r.lo,r.hi])s+=line(X(e),y-4,X(e),y+4,c,1.5)
   s+=dot(X(r.center),y,3.3,c)
   s+=label(416,y+5,supports(r,x)?"Yes":"No","middle",supports(r,x)?"#b0f6ce":"#aebed1")
 }
 s+=line(X(x),48,X(x),351,"white",1.5)
 for(const r of rows)if(supports(r,x))s+=dot(X(x),63+25*r.i,4.6,"white")
 s+=label(220,378,"Solid = probe · long dash = truth")
 s+=label(220,399,"Short dash = all-row fit · + = selected set")
 $("bands").innerHTML=s
}
function render(reset=true){
 const [count,motion,h,noise,x]=fields.map(el=>Number(el.value))
 const rows=votes(count,motion,h,noise),fit=ls(rows)
 if(reset)index=0
 groups=maxima(rows)
 const group=groups[index]
 fields.forEach((el,i)=>{
   const value=fmt(Number(el.value))+[" rows"," mm"," px"," px"," mm"][i]
   el.previousElementSibling.textContent=value
   el.setAttribute("aria-valuetext",value)
 })
 const accepted=rows.filter(r=>supports(r,x)).length
 const values=[fmt(fit,3)+" mm",group.ids.length+" / 12",accepted+" / 12"]
 root.querySelectorAll(".stats strong").forEach((el,i)=>el.textContent=values[i])
 $("cycle").disabled=groups.length===1
 $("support").textContent="Set "+(index+1)+" of "+groups.length+" · rows "+group.ids.join(", ")+". Travel interval ["+fmt(group.lo)+", "+fmt(group.hi)+"] mm. Fit "+fmt(group.fit)+" mm. Pixel RMS "+fmt(group.rms,5)+". Absolute camera error "+fmt(Math.abs(100-group.fit))+" mm."
 $("interpretation").textContent=groups.length>1?"Several groups tie. Inspect each one before drawing a conclusion.":supports({lo:group.lo,hi:group.hi},100)?"The best interval contains the true camera travel. Check whether its fitted value is exact.":"The largest group excludes the true camera travel. Inspect which surface dominates."
 $("votes").innerHTML=rows.map(r=>`<tr><th scope="row">${r.i}</th>`+[r.z,fmt(r.flow),fmt(r.lo),fmt(r.hi),fmt(r.flow+r.a*x),supports(r,x)?"Yes":"No"].map(t=>"<td>"+t+"</td>").join("")+"</tr>").join("")
 $("sets").innerHTML=groups.map(g=>"<tr>"+[g.ids.join(", "),fmt(g.lo,6),fmt(g.hi,6),fmt(g.fit,6),fmt(g.rms,6)].map(t=>"<td>"+t+"</td>").join("")+"</tr>").join("")
 diagram(rows,x,fit,group)
 $("trial").textContent="python3 consensus.py --foreground "+count+" --motion "+motion/1000+" --tolerance "+h+" --noise "+noise
}
root.querySelectorAll("[data-preset]").forEach((button,i)=>button.addEventListener("click",()=>{
 fields.forEach((el,j)=>el.value=profiles[i][j])
 render()
}))
$("cycle").addEventListener("click",()=>{index=(index+1)%groups.length;render(false)})
root.addEventListener("input",e=>render(e.target!==$("probe")))
render()
})()
