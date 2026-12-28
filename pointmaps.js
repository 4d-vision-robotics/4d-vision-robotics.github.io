// Analytical rendering of a card and a wall. Every marker is computed in 3D.
(() => {
"use strict"
const root=document.getElementById("pointmaps")
const $=id=>document.getElementById(id)
const fields=['u','v','time','cam','card'].map($)
const W=96,H=64,f=80,cx=47.5,cy=31.5
const format=(x,n=3)=>String(+x.toFixed(n))
const coord=p=>"("+p.map(x=>format(x,4)).join(", ")+")"
const frame=(u,v)=>u>=-.5&&u<W-.5&&v>=-.5&&v<H-.5
const front=(x,y,t,travel)=>Math.abs(x+.45-travel*t)<=.3+1e-12&&Math.abs(y)<=.25+1e-12
const ray=(u,v,t,camera,travel)=>{
  const dx=(u-cx)/f,dy=(v-cy)/f
  const z=front(camera*t+2*dx,2*dy,t,travel)?2:4
  return [camera*t+z*dx,z*dy,z]
}
function query(u,v,t,camera,travel){
  const source=ray(u,v,0,camera,travel)
  const card=source[2]===2
  const tracked=[source[0]+(card?t*travel:0),source[1],source[2]]
  const fixed=ray(u,v,t,camera,travel)
  const landing=cx+f*(tracked[0]-camera*t)/tracked[2]
  const frozen=u-f*camera*t/source[2]
  const status=!frame(landing,v)?"outside":ray(landing,v,t,camera,travel)[2]<source[2]?"occluded":"visible"
  return {source,card,tracked,fixed,landing,frozen,status,
    error:Math.hypot(...fixed.map((x,i)=>x-tracked[i]))}
}

function mark(ctx,x,y,kind){
  ctx.save()
  ctx.translate(x+.5,y+.5)
  const ring=kind==="ring",cross=kind==="cross"
  for (const [color,width] of [["#08182b",1.15],[ring?"#ffffff":cross?"#fff47a":"#84f2db",.5]]){
    ctx.beginPath()
    ctx.lineWidth=width
    ctx.strokeStyle=color
    if(ring)ctx.arc(0,0,2.2,0,Math.PI*2)
    else if(cross){ctx.moveTo(-1.4,-1.4);ctx.lineTo(1.4,1.4);ctx.moveTo(-1.4,1.4);ctx.lineTo(1.4,-1.4)}
    else ctx.rect(-3.1,-3.1,6.2,6.2)
    ctx.stroke()
  }
  ctx.restore()
}
function grid(ctx,t,camera,travel){
  for(let v=0;v<H;v++){
    for(let u=0;u<W;u++){
      const [x,y,z]=ray(u,v,t,camera,travel)
      if(z===2){
        const local=x+.45-travel*t
        const stripe=(Math.floor((local+.3+1e-8)*8)+Math.floor((y+.25+1e-8)*8))%2
        ctx.fillStyle=Math.abs(local)<.03||Math.abs(y)<.025?"#ffe3b2":stripe?"#e57f42":"#fa9f5f"
      }else{
        const tile=(Math.floor(x*2+1e-8)+Math.floor(y*2+1e-8))%2
        ctx.fillStyle=tile?"#244767":"#2d5778"
      }
      ctx.fillRect(u,v,1,1)
    }
  }
}
function context(id){
 const ctx=$(id).getContext("2d")
 ctx.setTransform(8,0,0,8,0,0)
 ctx.clearRect(0,0,W,H)
 return ctx
}
function update(){
 const [u,v,t,camera,travel]=fields.map(el=>Number(el.value))
 fields.forEach((el,i)=>{
    const val=format(+el.value)+[" px"," px"," s"," m/s"," m/s"][i]
    el.previousElementSibling.textContent=val
    el.setAttribute("aria-valuetext",val)
 })
 const source=context("source-map"), target=context("target-map")
 grid(source,0,camera,travel)
 grid(target,t,camera,travel)
 const selected=query(u,v,t,camera,travel)
 mark(source,u,v,"ring")
 mark(target,u,v,"square")
 if(selected.status==="visible")mark(target,selected.landing,v,"ring")
 else if(selected.status==="occluded")mark(target,selected.landing,v,"cross")
 const mode=$("overlay").value,mask=context("diagnostic")
 const counts={visible:0,occluded:0,outside:0}
 let sum=0,largest=0
 const records=[]
 for(let j=0;j<H;j++){
    for(let i=0;i<W;i++){
      const p=query(i,j,t,camera,travel)
      const err=p.error
      counts[p.status]++
      if(p.status==="visible"){sum+=err;largest=Math.max(largest,err)}
      if(j===v)records.push([i,p.card?"card":"wall",p.status,format(p.landing,2),p.status==="visible"?format(err):"—"])
      if(p.status==="outside") mask.fillStyle=(i+j)%4===0?"#425367":"#182c42"
      else if(p.status==="occluded") mask.fillStyle=(i-j)%4===0?"#fff2a6":"#d5a552"
      else if(mode==="surface") mask.fillStyle=p.card?"#f89960":"#487da6"
      else{
        const value=mode==="flow"?Math.abs(p.landing-p.frozen)/48:err/2.5
        const a=Math.min(1,value)
        mask.fillStyle="rgb("+Math.round(29+219*a)+","+Math.round(79+112*a)+","+Math.round(98-17*a)+")"
      }
      mask.fillRect(i,j,1,1)
    }
 }
 mark(mask,u,v,"ring")
 $("query-result").textContent="Source "+(selected.card?"card":"wall")+" · "+selected.status+". Projected target "+coord([selected.landing,v])+" px. Static prediction "+coord([selected.frozen,v])+" px."
 $("stats-map").innerHTML=[["Visible",counts.visible],["Occluded",counts.occluded],["Outside",counts.outside]].map(([key,num])=>"<div>"+key+"<strong>"+num+"</strong></div>").join("")
 $("summary-map").textContent="Fixed-pixel error on visible queries · mean "+format(sum/counts.visible,4)+" m, peak "+format(largest,4)+" m."
 $("legend-map").textContent=mode==="surface"?"Blue wall · orange card":mode==="flow"?"Dark teal 0 px to yellow 48 px · static-flow discrepancy":"Dark teal 0 m to yellow 2.5 m or more · fixed-pixel error"
 $("coords-map").innerHTML=[
   ["Source point",coord(selected.source)],
   ["Tracked point",coord(selected.tracked)],
   ["Same target pixel index",coord(selected.fixed)],
   ["Tracked minus source",coord(selected.tracked.map((x,i)=>x-selected.source[i]))],
   ["Fixed-pixel error",selected.status==="visible"?format(selected.error,4)+" m":"Excluded · "+selected.status]
 ].map(([k,v])=>"<tr><th scope='row'>"+k+"</th><td>"+v+"</td></tr>").join("")
 $("row-map").innerHTML=records.map(row=>"<tr>"+row.map(value=>"<td>"+value+"</td>").join("")+"</tr>").join("")
 $("point-command").textContent="python3 pointmaps.py --pixel "+u+" "+v+" --time "+format(t)+" --camera "+format(camera)+" --travel "+format(travel)
}
const scenarios=[[30,31,1,.4,.9],[56,31,1,.4,.9],[0,31,1,.4,.9],[30,31,1,.4,.4],[30,31,1,.4,0]]
root.querySelectorAll("button").forEach((el,i)=>el.addEventListener("click",()=>{
 fields.forEach((input,j)=>input.value=scenarios[i][j])
 $("overlay").value="surface"
 update()
}))
root.addEventListener("input",update)
for(const id of ["source-map","diagnostic"]){
 const element=$(id)
 element.addEventListener("click",event=>{
   const r=element.getBoundingClientRect()
   fields[0].value=Math.floor((event.clientX-r.left)*W/r.width)
   fields[1].value=Math.floor((event.clientY-r.top)*H/r.height)
   update()
 })
}
update()
})()
