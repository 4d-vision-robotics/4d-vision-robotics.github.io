(() => {
"use strict"
const $=id=>document.getElementById(id)
const root=$("memory")
const fields=Array.from(root.querySelectorAll("input"))
const choices=[[.6,.5,3,3],[0,1,6,3],[.6,.5,3,4],[1,1,2,4],[.8,1.4,6,2]]
const format=(v,d=4)=>v===null?"miss":String(+v.toFixed(d))
const plot=(x,y,t,fill="#d9edfa",anchor="middle")=>`<text x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}">${t}</text>`
const path=(d,stroke,width=2,dash="none")=>`<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" fill="none"/>`
const marker=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const amber="#ffb174",blue="#72d6ff",pale="#b0c7d7",green="#a7ecd0"
function compute(rho,rate,repeats,capacity){
 const a=[1,0],b=[rho,Math.sqrt(1-rho*rho)]
 const w=[0,0],cache=[],records=[]
 const read=key=>key[0]*w[0]+key[1]*w[1]
 for(let j=0;j<=repeats;j++){
   const k=j?b:a,value=j?-.4:.6,prior=read(k)
   w[0]+=rate*(value-prior)*k[0]
   w[1]+=rate*(value-prior)*k[1]
   cache.unshift({k,value})
   if(cache.length>capacity)cache.pop()
   const found=cache.find(row=>row.k.every((v,i)=>v===a[i]))
   const hit=found?found.value:null
   records.push([j,prior,read(a),read(b),hit,hit===null?read(a):hit])
 }
 return records
}
function keys(rho,m,capacity){
 const dx=110*rho,dy=110*Math.sqrt(1-rho*rho)
 let g=plot(10,23,"Unit descriptors",pale,"start")
 g+=path("M36 164V40 M36 164H167","#6e8599",1)
 g+=path("M36 54 A110 110 0 0 1 146 164","#6e8599",1,"3 4")
 g+=path("M36 164H146",amber,4)+marker(146,164,5,amber)
 g+=path(`M36 164l${dx} ${-dy}`,blue,3,"6 3")+marker(36+dx,164-dy,4,blue)
 g+=plot(146,187,"A",amber)+plot(49+dx,154-dy,"B",blue)
 g+=plot(199,58,"Similarity ρ",pale,"start")+plot(199,82,format(rho),"white","start")
 g+=plot(199,126,"B writes",pale,"start")+plot(199,150,m,"white","start")
 g+=plot(10,217,"Recent records · oldest first",pale,"start")
 for(let j=0;j<=12;j++){
   const x=10+24*j,inside=j<=m&&j>m-capacity,color=j?blue:amber
   if(j<=m){
     g+=`<rect x="${x}" y="231" width="21" height="30" rx="3" stroke="${inside?color:"#708aa3"}" fill="${inside?color:"#182c40"}"/>`
     g+=plot(x+10.5,251,j?"B":"A",inside?"#0d2135":"#b0c7d7")
   }
 }
 g+=plot(10,285,"Filled = kept · outline = evicted",pale,"start")
 $("keys").innerHTML=g
}
function graph(records){
 const X=j=>48+j*250/12,Y=v=>134-v*80
 let g=plot(12,22,"Weight predictions (m)",pale,"start")
 for(const y of [-1.2,-.6,0,.6,1.2]){
    g+=path("M48 "+Y(y)+"H298","#486176",1)
    g+=plot(40,Y(y)+5,format(y),pale,"end")
 }
 for(let j=0;j<=12;j+=3)g+=plot(X(j),256,j,pale)
 g+=plot(173,281,"B writes",pale)
 for(const [idx,color,ref,name,dash] of [[2,amber,.6,"A","none"],[3,blue,-.4,"B","6 4"]]){
   g+=path("M48 "+Y(ref)+"H298",color,1,"2 5")
   g+=plot(311,Y(ref)+5,name,color)
   g+=path(records.map(([j,...z])=>(j?"L":"M")+X(j)+" "+Y(z[idx-1])).join(" "),color,2.6,dash)
   for(const row of records){
      if(idx===2)g+=marker(X(row[0]),Y(row[idx]),4.7,color)
      else g+=`<rect x="${X(row[0])-3}" y="${Y(row[idx])-3}" width="6" height="6" fill="${color}"/>`
   }
 }
 $("reads").innerHTML=g
}
function render(){
 const values=fields.map(el=>+el.value)
 const [rho,rate,m,capacity]=values
 fields.forEach((el,i)=>{
   const s=format(values[i])
   el.previousElementSibling.textContent=s
   el.setAttribute("aria-valuetext",s+(i===2?" writes":i===3?" records":""))
 })
 const records=compute(...values)
 keys(rho,m,capacity)
 graph(records)
 const [j,prior,a,b,hit,combined]=records[m]
 $("trace").innerHTML=records.map(row=>"<tr>"+row.map((v,i)=>i?"<td>"+format(v)+"</td>":'<th scope="row">'+v+"</th>").join("")+"</tr>").join("")
 const valuesOut=[a,hit,combined]
 root.querySelectorAll(".stats strong").forEach((el,i)=>el.textContent=valuesOut[i]===null?"Miss":format(valuesOut[i])+" m")
 const reason=hit===null?"A is absent from the cache. The combined estimate falls back to the weights.":rho===1&&m?"The descriptors coincide. The most recent match is B, so the cache returns the wrong landmark.":"A is in the cache and its descriptor retrieves the correct value."
 $("memory-status").textContent=reason+" Absolute error on A · "+format(Math.abs(.6-combined))+" m. The B probe reads "+format(b)+" m."
 $("command").textContent="python3 memory.py --rho "+rho+" --rate "+rate+" --repeats "+m+" --capacity "+capacity
}
root.querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>{
 fields.forEach((el,j)=>el.value=choices[i][j])
 render()
}))
root.addEventListener("input",render)
render()
})()
