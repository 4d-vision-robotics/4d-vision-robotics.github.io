// One-second synthetic tip trajectory. Geometry in millimeters and degrees.
(()=>{
"use strict"
const {sin,cos,abs,min,max,hypot}=Math, rad=Math.PI/180
const clip=t=>max(0,min(1,t))
const point=(angle,r)=>[r*cos(rad*angle),r*sin(rad*angle)]
const diff=([x,y],[a,b])=>[x-a,y-b]
const norm=p=>hypot(...p)
const dot=([a,b],[x,y])=>a*x+b*y
function model(span=120,L=240,rho=240,bearing=0,R=24,n=1,budget=0){
 const tip=t=>point(-60+span*t,L),center=point(bearing,rho)
 const gap=p=>norm(diff(p,center))-R,clear=t=>gap(tip(t))
 const pts=Array.from({length:n+1},(_,i)=>tip(i/n))
 const values=pts.map(gap),lines=[]
 for(let i=0;i<n;i++){
    const a=pts[i],u=diff(pts[i+1],a)
    const f=dot(u,u)?clip(dot(diff(center,a),u)/dot(u,u)):0
    lines.push(gap(a.map((x,j)=>x+f*u[j])))
 }
 const sag=2*L*sin(span*rad/(4*n))**2
 const sample=min(...values),chord=min(...lines)
 const band=[chord-sag-budget,min(sample,chord+sag)+budget]
 let time=0,best=clear(0),contact=null
 if(span){
    for(let k=-1;k<=1;k++){
        const t=clip((bearing+360*k+60)/span)
        const d=clear(t)
        if(d<best-1e-9 || (abs(d-best)<=1e-9 && t<time)){time=t;best=d}
    }
 }
 if(abs(best)<1e-9)best=0
 if(best<=0){
    const edge=far=>{
        if(clear(far)<=1e-9)return far
        let inside=time
        for(let k=0;k<55;k++){
            const t=(inside+far)/2
            if(clear(t)<=0)inside=t
            else far=t
        }
        return inside
    }
    contact=!span?[0,1]:best===0?[time,time]:[edge(0),edge(1)]
 }
 return {span,L,rho,bearing,R,n,budget,tip,center,clear,pts,values,lines,sag,sample,chord,band,time,best,contact}
}
if(typeof module==="object"){module.exports={model};return}
const by=id=>document.getElementById("arc-"+id)
const keys=["span","length","rho","bearing","disk","intervals","budget","time"]
const units=["°"," mm"," mm","°"," mm"," intervals"," mm"," ms"]
const fields=keys.map(by)
const cases=[[120,240,240,0,24,1,0,500],[120,240,120,0,24,1,0,500],[120,240,120,0,24,2,0,500],[120,240,264,0,24,1,0,500],[120,240,270,0,24,8,8,500],[-160,240,240,170,24,4,0,812],[0,240,240,-60,24,1,0,0],[120,240,240,0,24,3,0,500]]
const ink="#173550",teal="#006960",rust="#a4370d",grid="#ccdadf",blue="#3957a3"
const fmt=(x,places=3)=>String(+x.toFixed(places))
const line=([x,y],[X,Y],color=grid,w=1,d="")=>`<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" stroke-width="${w}" stroke-dasharray="${d}"/>`
const circle=([x,y],r,stroke,fill,w=1.5)=>`<circle cx="${x}" cy="${y}" r="${r}" stroke="${stroke}" fill="${fill}" stroke-width="${w}"/>`
const path=(pts,c,w,d="")=>`<polyline points="${pts.map(p=>p.join(",")).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d}" stroke-linejoin="round"/>`
const label=(x,y,t,color=ink,a="middle")=>`<text x="${x}" y="${y}" fill="${color}" text-anchor="${a}" font-size="14">${t}</text>`
const range=(a=0,b=1)=>Array.from({length:241},(_,i)=>a+(b-a)*i/240)
function topView(r,t){
 const extent=max(r.L,r.rho+r.R+r.budget,150)
 const scale=119/extent
 const map=([x,y])=>[166+x*scale,155-y*scale]
 let s=label(166,20,"Top view · grid spacing 100 mm")
 for(let k=-5;k<=5;k++){
    const [x,y]=map([100*k,100*k])
    if(x>=29&&x<=303)s+=line([x,29],[x,281])
    if(y>=29&&y<=281)s+=line([29,y],[303,y])
 }
 const o=map([0,0]),c=map(r.center)
 if(r.budget)s+=circle(c,scale*(r.R+r.budget),rust,"#fff2d8",1)
 s+=circle(c,scale*r.R,rust,"#ffd4ba")
 s+=line([c[0]-4,c[1]],[c[0]+4,c[1]],rust,2)+line([c[0],c[1]-4],[c[0],c[1]+4],rust,2)
 s+=path(r.pts.map(map),ink,2.5,"5 4")+path(range().map(v=>map(r.tip(v))),teal,3)
 if(r.contact)s+=path(range(...r.contact).map(v=>map(r.tip(v))),rust,5)
 s+=line(o,map(r.tip(t)),blue,2)+circle(o,3,ink,ink)
 for(const p of r.pts)s+=circle(map(p),3,ink,"white")
 s+=circle(map(r.tip(t)),6,blue,"none",3)
 return s+label(166,300,"Tip at "+Math.round(t*1000)+" ms · "+fmt(r.clear(t),2)+" mm",blue)
}
function chart(r,t){
 const samples=range(),vals=samples.map(r.clear)
 const hi=max(50,Math.ceil(max(...vals)/50)*50),lo=min(-25,-25*Math.ceil(hi/225),Math.floor(r.best/25)*25)
 const X=t=>52+258*t,Y=v=>244-198*(v-lo)/(hi-lo)
 let s=label(166,20,"Nominal clearance (mm)")
 for(let k of [0,.25,.5,.75,1])s+=line([X(k),46],[X(k),244])+label(X(k),269,k*1000)
 for(let v of [hi,0,lo]){
    s+=line([52,Y(v)],[310,Y(v)],v===0?ink:grid)
    const y=Y(v)+4
    s+=label(43,y,v,ink,"end")
 }
 s+=path(samples.map((v,i)=>[X(v),Y(vals[i])]),teal,2.6)
 if(r.contact){
    s+=path(range(...r.contact).map(v=>[X(v),Y(r.clear(v))]),rust,4)
    for(let v of r.contact)s+=circle([X(v),Y(r.clear(v))],3,rust,rust)
 }
 r.values.forEach((v,i)=>s+=circle([X(i/r.n),Y(v)],3,ink,"white"))
 return s+line([X(t),46],[X(t),244],blue,1.5,"3 3")+circle([X(t),Y(r.clear(t))],5,blue,"none",3)+label(166,300,"Elapsed time (ms)")
}
function update(){
 const v=fields.map(el=>Number(el.value)),r=model(...v.slice(0,7)),t=v[7]/1000
 fields.forEach((el,i)=>{
    const value=el.value+(i===5&&v[i]===1?" interval":units[i])
    by(keys[i]+"-v").textContent=value
    el.setAttribute("aria-valuetext",value)
 })
 const contact=r.contact===null?"No nominal contact.":r.contact[0]===r.contact[1]?"Touches at "+fmt(1000*r.contact[0])+" ms.":"Contact from "+fmt(1000*r.contact[0])+" to "+fmt(1000*r.contact[1])+" ms."
 const msg="Nominal minimum "+fmt(r.best)+" mm at "+fmt(r.time*1000)+" ms. "+contact
 const pose=r.tip(t)
 const instant="At "+v[7]+" ms the tip is at ("+pose.map(x=>fmt(x,2)).join(", ")+") mm. Clearance "+fmt(r.clear(t))+" mm."
 by("map").innerHTML=topView(r,t)
 by("chart").innerHTML=chart(r,t)
 by("map").setAttribute("aria-label",instant+" Obstacle center ("+r.center.map(x=>fmt(x,2)).join(", ")+") mm.")
 by("chart").setAttribute("aria-label",msg+" Sample table below.")
 by("status").textContent=msg
 by("instant").textContent=instant
 const [lo,hi]=r.band
 const verdict=lo>1e-9?"Separation proved":hi< -1e-9?"Overlap proved":"Inconclusive"
 by("bound").textContent=verdict+" from chords and error budget. Minimum in ["+fmt(lo)+", "+fmt(hi)+"] mm. Sagitta "+fmt(r.sag)+" mm."
 by("metrics").innerHTML=[["Snapshots",r.sample],["Straight chords",r.chord],["Circular arc",r.best]].map(([k,x])=>'<tr><th scope="row">'+k+'</th><td>'+fmt(x)+'</td><td>'+(x>1e-9?"Separated":x< -1e-9?"Overlap":"Touch")+'</td></tr>').join("")
 by("rows").innerHTML=r.pts.map(([x,y],i)=>'<tr><th scope="row">'+i+'</th><td>'+fmt(1000*i/r.n,2)+'</td><td>'+fmt(x,2)+'</td><td>'+fmt(y,2)+'</td><td>'+fmt(r.values[i],2)+'</td><td>'+(i<r.n?fmt(r.lines[i],2):"—")+'</td></tr>').join("")
 const counts=Array.from({length:32},(_,i)=>i+1)
 let lower=-Infinity,upper=Infinity,first=0
 const parts=[]
 by("grid").innerHTML=counts.map(n=>{
    const {band:[a,b],sample,chord,sag}=model(r.span,r.L,r.rho,r.bearing,r.R,n,r.budget)
    lower=max(lower,a);upper=min(upper,b)
    const answer=a>1e-9?"Separated":b< -1e-9?"Overlap":"Open"
    if(!first&&answer!=="Open")first=n
    parts.push('<tr'+(n===r.n?' aria-current="true"':'')+'><th scope="row">'+n+'</th>'+[sample,chord,sag].map(x=>'<td>'+fmt(x)+'</td>').join("")+'</tr>')
    return '<tr'+(n===r.n?' aria-current="true"':'')+'><th scope="row">'+n+'</th>'+[sample,chord,sag,a,b].map(x=>'<td>'+fmt(x)+'</td>').join("")+'<td>'+answer+'</td></tr>'
 }).join("")
 by("parts").innerHTML=parts.join("")
 by("intersection").textContent=(first?"First conclusive grid at n = "+first+". ":"No conclusive grid through n = 32. ")+"All 32 bounds intersect in ["+fmt(lower)+", "+fmt(upper)+"] mm."
 by("cmd").textContent="python3 tip.py --arc "+keys.slice(0,7).map((name,i)=>"--"+name+" "+v[i]).join(" ")
}
function choose(i){fields.forEach((el,k)=>el.value=cases[i][k]);update()}
by("presets").querySelectorAll("button").forEach((b,i)=>b.addEventListener("click",()=>choose(i)))
for(let el of fields)el.addEventListener("input",update)
choose(0)
by("panel").hidden=false
})()
