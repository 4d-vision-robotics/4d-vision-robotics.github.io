// Positions integrate local displacement before each turn. The scalar fit uses
// the derivative and curvature, independent of the Python objective search.
((root)=>{
"use strict"
const rad=Math.PI/180,{sin,cos,max,min,hypot,abs,sqrt}=Math
const clip=q=>min(30,max(-30,q))
const turns=(q,c=0)=>[90+c+q,90+c-q,90+c+q,90+c-q]
const diag=q=>3000*cos((90+q)*rad/2)
function path(angles){
 let x=0,y=0,t=0
 const p=[[0,0]]
 for(let a of angles){x+=1500*cos(t);y+=1500*sin(t);t+=rad*a;p.push([x,y])}
 return p
}
const distance=(p,r)=>hypot(p[0]-r[0],p[1]-r[1])
function minimize(q0,M,sigma){
 let q=clip(q0)
 for(let k=0;k<25;k++){
    const D=diag(q),first=-1500*rad*sin((90+q)*rad/2),second=-D*(rad/2)**2
    const grad=q-q0+(D-M)*first/(sigma*sigma)
    const hess=1+(first*first+(D-M)*second)/(sigma*sigma)
    const next=clip(q-grad/hess)
    if(abs(next-q)<1e-12)return next
    q=next
 }
 return q
}
function model(shape=0,common=3,bend=8,shift=0,sigma=25){
 const ref=path(turns(shape)),M=diag(shape)+shift,held=3000*sin((90+shape)*rad/2)
 const observed=turns(shape+bend,common)
 const q0=(observed[0]-observed[1]+observed[2]-observed[3])/4
 const fit=minimize(q0,M,sigma)
 function evaluate(points){
    const errors=points.map((p,i)=>distance(p,ref[i]))
    const stats=[errors[4],max(...errors),hypot(...errors)/sqrt(5),distance(points[0],points[2])-M,distance(points[1],points[3])-held]
    return {points,errors,stats}
 }
 const methods=[observed,turns(q0),turns(fit)].map(t=>evaluate(path(t)))
 const cost=q=>(q-q0)**2+((diag(q)-M)/sigma)**2
 return {observed,M,held,q0,fit,ref,methods,cost}
}
if(typeof module==="object"){module.exports={model,diag,minimize,path};return}
const by=x=>document.getElementById("tr-"+x)
const keys=["shear","common","alt","shift","sigma","guess"],units=["°","°","°"," mm"," mm","°"]
const fields=keys.map(by),names=["Raw","Closed","Fused"]
const fmt=(v,n=3)=>String(+v.toFixed(n))
const ink="#183955",rust="#a5370b",teal="#006960",grid="#c7d8df"
const line=(x,y,X,Y,c=grid,w=1,d="")=>`<line x1="${x}" x2="${X}" y1="${y}" y2="${Y}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d}"/>`
const text=(x,y,v,c=ink,a="middle")=>`<text x="${x}" y="${y}" fill="${c}" font-size="14" text-anchor="${a}">${v}</text>`
const dot=(x,y,c)=>`<circle cx="${x}" cy="${y}" r="4.5" fill="${c}"/>`
const square=(x,y,c)=>`<rect x="${x-6}" y="${y-6}" width="12" height="12" stroke="${c}" fill="none" stroke-width="2"/>`
const curve=(pts,c,w,d="")=>`<polyline fill="none" points="${pts.map(p=>p.join(",")).join(" ")}" stroke="${c}" stroke-linejoin="round" stroke-width="${w}" stroke-dasharray="${d}"/>`
function mapView(r,j){
 const p=r.methods[j].points
 const all=[...p,...r.ref],xs=all.map(pt=>pt[0]),ys=all.map(pt=>pt[1])
 const low=min(...xs),high=max(...xs),bottom=min(...ys),top=max(...ys)
 const f=min(250/(high-low),197/(top-bottom))
 const X=x=>166+f*(x-(high+low)/2),Y=y=>149-f*(y-(top+bottom)/2)
 const xy=([x,y])=>[X(x),Y(y)]
 let out=text(166,21,names[j]+" route · 500 mm grid")
 for(let k=-4;k<=6;k++){
    const x=X(500*k),y=Y(500*k)
    if(x>=17&&x<=315)out+=line(x,33,x,265)
    if(y>=33&&y<=265)out+=line(17,y,315,y)
 }
 const ref=r.ref.map(xy),est=p.map(xy)
 out+=curve(ref,ink,3,"6 4")+curve(est,teal,2.5)
 out+=line(...est[0],...est[2],rust,2)+line(...est[1],...est[3],ink,2,"3 4")
 for(let k=0;k<4;k++){
    const [x,y]=ref[k]
    out+=dot(...est[k],teal)+text(x+(k===0||k===3?-11:11),y+(k<2?17:-8),k)
 }
 out+=square(...est[4],rust)
 return out+text(82,291,"Dashed · truth")+text(245,291,"Solid · estimate",teal)
}
function lossView(r,guess){
 const points=Array.from({length:241},(_,k)=>k/4-30)
 const top=100*Math.ceil(max(r.cost(30),r.cost(-30))/100)
 const X=q=>50+(q+30)*4.3,Y=y=>255-209*y/top
 let svg=text(166,21,"Reduced cost by trial angle")
 for(let n of [0,top/2,top])svg+=line(50,Y(n),308,Y(n))+text(44,Y(n)+4,n,ink,"end")
 for(let q of [-30,-15,0,15,30])svg+=line(X(q),46,X(q),255)+text(X(q),277,q+"°")
 svg+=curve(points.map(q=>[X(q),Y(r.cost(q))]),ink,2)
 svg+=line(X(r.q0),46,X(r.q0),255,teal,2,"4 4")
 svg+=dot(X(r.fit),Y(r.cost(r.fit)),teal)
 svg+=square(X(guess),Y(r.cost(guess)),rust)
 return svg
}
function update(){
 const [shape,c,b,shift,sigma,g]=fields.map(el=>+el.value),r=model(shape,c,b,shift,sigma)
 const j=+by("method").value,method=r.methods[j]
 fields.forEach((el,k)=>{
    const display=el.value+units[k]
    by(keys[k]+"-v").textContent=display
    el.setAttribute("aria-valuetext",display)
 })
 by("map").innerHTML=mapView(r,j)
 by("loss").innerHTML=lossView(r,g)
 const msg=names[j]+" route. End error "+fmt(method.stats[0])+" mm. Peak "+fmt(method.stats[1])+" mm. Test diagonal residual "+fmt(method.stats[4])+" mm."
 const score="Trial "+g+"° costs "+fmt(r.cost(g))+". Minimum "+fmt(r.cost(r.fit))+" at "+fmt(r.fit,4)+"°. Closed angle "+fmt(r.q0)+"° costs "+fmt(r.cost(r.q0))+"."
 by("map").setAttribute("aria-label",msg+" Selected coordinates follow in the corner table.")
 by("loss").setAttribute("aria-label",score)
 by("status").textContent=msg
 by("value").textContent=score
 by("turns").textContent="Readings "+r.observed.join("°, ")+"°. Excess turn "+fmt(4*c)+"°. Survey 0–2 "+fmt(r.M)+" mm. Test 1–3 "+fmt(r.held)+" mm."
 const row=(id,values,active)=>'<tr'+(active?' aria-current="true"':'')+'><th scope="row">'+id+'</th>'+values.map(v=>'<td>'+fmt(v,2)+'</td>').join("")+'</tr>'
 by("metrics").innerHTML=r.methods.map((p,k)=>row(names[k],p.stats,k===j)).join("")
 by("corners").innerHTML=method.points.map((p,k)=>row(k,[...r.ref[k],...p,method.errors[k]],false)).join("")
 by("cmd").textContent="python3 loops.py --turns --shear "+shape+" --common "+c+" --alternating "+b+" --shift-mm "+shift+" --sigma-mm "+sigma
}
const presets=[[0,3,0,0,25,0,0],[0,3,8,0,25,8,1],[8,3,0,0,25,8,1],[0,3,8,0,25,5,2],[0,0,0,-150,25,3,2],[0,0,0,-150,200,0,2]]
function choose(i){
 fields.forEach((el,j)=>el.value=presets[i][j])
 by("method").value=presets[i][6]
 update()
}
by("presets").querySelectorAll("button").forEach((b,i)=>b.addEventListener("click",()=>choose(i)))
by("method").addEventListener("change",update)
fields.forEach(el=>el.addEventListener("input",update))
choose(1)
by("panel").hidden=false
})(globalThis)
