// Independent evaluation in millimeters using a closed-form normal matrix.
((root)=>{
"use strict"
const rad=Math.PI/180, {sin,cos,atan2,hypot}=Math
const sub=(a,b)=>a.map((x,i)=>x-b[i])
const add=(a,b)=>a.map((x,i)=>x+b[i])
const norm=a=>hypot(...a)
const rotate=(v,a,t)=>{
 const [x,y,z]=v,[l,m,n]=a,s=sin(t),c=cos(t)
 const dot=l*x+m*y+n*z, cross=[m*z-n*y,n*x-l*z,l*y-m*x]
 return v.map((x,i)=>c*x+(1-c)*dot*a[i]+s*cross[i])
}
function trial(angle,tilt){
 const phi=angle*rad,e=tilt*rad,u=sin(phi),w=cos(phi)
 const projection=[u*cos(e),sin(e)]
 if(angle===0)return {projection,metrics:null}
 const twist=-atan2(projection[1],projection[0])
 const miss=atan2(hypot(...projection),w*cos(e))-phi
 const z=[0,0,1],d=[60,-25,85],v=[u,0,w]
 const turns=[[z,55*rad],[v,35*rad]]
 const F=(x,a,t)=>sub(rotate(x,a,t),x)
 // Qhat Q^T is the twist about z. Right sides use exact paired translations.
 const rhs=turns.map(([a,t])=>rotate(F(d,a,t),z,twist))
 const [gx,gy,gz]=add(...turns.map(([a,t],i)=>F(rhs[i],a,-t)))
 const [k,h]=turns.map(([a,t])=>2*(1-cos(t)))
 const x=(gx+w*gz/u)/k
 const fitted=[x,gy/(k+h),(gz/h+w*u*x)/(u*u)]
 const errors=turns.map(([a,t],i)=>norm(sub(F(fitted,a,t),rhs[i])))
 const probe=[300,0,1000]
 const before=add(probe,d),after=add(rotate(probe,z,twist),fitted)
 const metrics=[twist/rad,Math.abs(miss/rad),hypot(...errors)/Math.SQRT2,norm(sub(d,fitted)),norm(sub(before,after))]
 return {projection,metrics,fitted,before,after}
}
if(typeof module==="object"){module.exports=trial;return}
const by=id=>document.getElementById("ax-"+id)
const phi=by("sep"),err=by("err")
const fmt=(x,n=3)=>Math.abs(x)<.5/10**n?"0":String(+x.toFixed(n))
const blue="#174869",red="#a23903",teal="#00695e",light="#b7cbd3"
const line=(x,y,X,Y,c=light,size=1,dash="")=>`<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${c}" stroke-width="${size}" stroke-dasharray="${dash}"/>`
const label=(x,y,msg,anchor="middle",c=blue)=>`<text x="${x}" y="${y}" font-size="14" text-anchor="${anchor}" fill="${c}">${msg}</text>`
const dot=(x,y,c=teal)=>`<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`
const square=(x,y)=>`<rect x="${x-6}" y="${y-6}" width="12" height="12" fill="none" stroke="${red}" stroke-width="2.5"/>`
function compass(angle,tilt,row){
 const [x,y]=row.projection,ideal=sin(angle*rad)
 const extent=Math.max(hypot(x,y),ideal,0.001),s=126/extent
 const ox=38,oy=155,rx=ox+s*x,ry=oy-s*y,tx=ox+s*ideal
 let svg=label(152,19,"Projected second axis")+line(ox,28,ox,282)+line(12,oy,292,oy)
 svg+=label(19,41,"y")+label(283,144,"x")
 svg+=line(ox,oy,tx,oy,teal,3)+line(ox,oy,rx,ry,red,2.5,"6 4")
 svg+=dot(tx,oy)+square(rx,ry)+dot(ox,oy,blue)
 svg+=label(286,58,"Length","end")+label(286,78,fmt(ideal,4),"end",teal)
 svg+=label(286,103,fmt(hypot(x,y),4),"end",red)
 svg+=label(286,229,"Twist","end")
 svg+=label(286,249,row.metrics?fmt(row.metrics[0],2)+"°":"Free","end")
 svg+=dot(22,303)+label(35,308,"Commanded","start",teal)+square(164,303)+label(179,308,"Measured","start",red)
 return svg
}
function plot(angle,tilt,zoom){
 const values=Array.from({length:90},(_,i)=>trial(i+1,tilt).metrics)
 const top=zoom?Math.max(1,Math.ceil(Math.max(...values.map(m=>m[2])))):Math.max(10,10*Math.ceil(Math.max(...values.flatMap(m=>m.slice(2)))/10))
 const X=i=>46+(i-1)*235/89,Y=y=>250-y*207/top
 let svg=label(152,19,zoom?"Fit RMS (mm) vs. separation":"Error (mm) vs. separation")
 for(let val of [0,top/2,top])svg+=line(46,Y(val),281,Y(val))+label(39,Y(val)+5,val,"end")
 for(let i of [1,30,60,90])svg+=line(X(i),43,X(i),250)+label(X(i),269,i+"°")

 if(angle>0)svg+=line(X(angle),35,X(angle),250,blue,2,"3 4")
 for(let i of zoom?[2]:[4,2]){
    let color=i===4?red:teal
    svg+='<polyline fill="none" stroke="'+color+'" stroke-width="2.4" points="'+values.map((m,j)=>X(j+1)+","+Y(m[i])).join(" ")+'"/>'
    if(angle>0)svg+=i===4?square(X(angle),Y(values[angle-1][i])):dot(X(angle),Y(values[angle-1][i]))
 }
 if(zoom)return svg+dot(18,303)+label(31,308,"Fit RMS only","start",teal)
 return svg+dot(18,303)+label(31,308,"Fit RMS","start",teal)+square(154,303)+label(169,308,"Probe error","start",red)
}
const legend=by("legend").textContent
let zoom=false
by("zoom").addEventListener("click",()=>{
 zoom=!zoom
 by("zoom").setAttribute("aria-pressed",String(zoom))
 draw()
})
function draw(){
 const a=+phi.value,e=+err.value,row=trial(a,e)
 for(const input of [phi,err]){
    by(input===phi?"s":"e").textContent=input.value+"°"
    input.setAttribute("aria-valuetext",input.value+" degrees")
 }
 const names=["Twist (°)","Axis gap (°)","Fit RMS (mm)","Center (mm)","Probe (mm)"]
 const choices=[...new Set([0,1,5,10,30,60,90,a])].sort((x,y)=>x-y)
 const cols=choices.map(i=>trial(i,e).metrics)
 by("table").innerHTML=choices.map((v,i)=>'<tr'+(v===a?' aria-current="true"':'')+'><th scope="row">'+v+'°</th>'+(!cols[i]?'<td colspan="5">Non-unique</td>':cols[i].map(x=>'<td>'+fmt(x)+'</td>').join(""))+'</tr>').join("")
 const lengths="Projected lengths "+fmt(sin(a*rad),5)+" and "+fmt(hypot(...row.projection),5)+"."
 const title=a+"° separation. "+(row.metrics?names.map((v,i)=>v+" "+fmt(row.metrics[i])).join(", ")+".":"No unique estimate. A noisy camera axis cannot repair parallel commanded rotations.")
 by("result").textContent=title+" "+lengths
 by("compass").innerHTML=compass(a,e,row)
 by("plot").innerHTML=plot(a,e,zoom)
 by("legend").textContent=zoom?"Only the calibration residual is shown. The scale now resolves differences below one millimeter. Compare the smallest fit RMS with the probe errors in the table.":legend
 by("compass").setAttribute("aria-label",lengths+" The two directions determine the twist given below.")
 by("plot").setAttribute("aria-label",(zoom?"Fit RMS":"Fit RMS and probe error")+" from 1 to 90 degrees at "+e+" degrees of tilt. The table includes the selected row and six comparisons.")
 by("cmd").textContent="python3 mount.py --axes --separation "+a+" --tilt "+e
}
for(const el of [phi,err])el.addEventListener("input",draw)
by("buttons").querySelectorAll("button").forEach((b,i)=>b.addEventListener("click",()=>{
 const [a,e]=[[0,1],[1,1],[10,1],[60,1],[90,1],[10,0]][i]
 phi.value=a;err.value=e;draw()
}))
draw()
by("panel").hidden=false
})(globalThis)
