// Four measured corners, square pixels and a supplied principal point.
// Eliminate the mixed term using signed corner sums, independently of the Python solve.
((root)=>{
"use strict"
const signs=[[-1,-1],[1,-1],[1,1],[-1,1]]
function project(x,y,tilt,spin){
 const theta=tilt*Math.PI/180,beta=spin*Math.PI/180
 const X=x*Math.cos(beta)-y*Math.sin(beta)
 const Y=x*Math.sin(beta)+y*Math.cos(beta)
 const depth=1200-X*Math.sin(theta)
 return [320+600*X*Math.cos(theta)/depth,240+600*Y/depth]
}
function view(t,s,shift,kick){
 const points=signs.map(([i,j],r)=>{
    const [u,v]=project(200*i,150*j,t,s)
    return [u+(r===0?kick:0),v]
 })
 const values=points.map(([u,v])=>[u-320-shift,v-240])
 const sum=(axis,f)=>values.reduce((a,p,i)=>a+p[axis]*f(...signs[i]),0)/4
 const parts=axis=>[sum(axis,(i,j)=>j),sum(axis,(i,j)=>i),-sum(axis,(i,j)=>i*j)]
 const [a,b,c]=parts(0),[d,e,f]=parts(1),det=a*e-b*d
 const m=(c*e-b*f)/det,n=(a*f-c*d)/det
 const col=h=>[0,1].map(axis=>sum(axis,(i,j)=>(h?j:i)*(1+m*i+n*j))/(h?150:200))
 const [x,y]=col(false),[u,v]=col(true),z=m/200,w=n/150
 const L=x*x+y*y+u*u+v*v+250000*(z*z+w*w)
 const rows=[[2*(x*u+y*v)/L,500000*z*w/L],[(x*x+y*y-u*u-v*v)/L,250000*(z*z-w*w)/L]]
 return {points,columns:[[x,y,z],[u,v,w]],rows}
}
function experiment(tilt=30,spin=0,shift=0,kick=0,mirror=false){
 const views=(mirror?[tilt,-tilt]:[tilt]).map(t=>view(t,spin,shift,kick))
 const rows=views.flatMap(r=>r.rows)
 const power=rows.reduce((s,[a,b])=>s+b*b,0)
 const strength=Math.sqrt(power/views.length)
 const g=strength<=1e-7?null:-rows.reduce((s,[a,b])=>s+a*b,0)/power
 const focal=g!==null&&g>0?500*Math.sqrt(g):null
 const held=focal===null?null:1400*(180-shift)/focal-420
 const loss=f=>rows.reduce((s,[a,b])=>s+(a+b*(f/500)**2)**2,0)
 return {views,strength,focal,held,loss}
}
if(typeof module==="object"){module.exports=experiment;return}
const el=k=>document.getElementById("bd-"+k),ids=["tilt","spin","shift","kick","hyp"]
const settings=[[30,0,0,0,800,false],[0,45,0,0,800,false],[30,45,0,0,800,false],
 [5,0,0,1,600,false],[45,0,0,1,600,false],[5,0,6,0,600,false],[5,0,6,0,600,true]]
const fmt=(x,d=3)=>x===null?"—":String(Number(x.toFixed(d)))
const sci=x=>Math.abs(x)<1e-14?"0":x.toExponential(2)
const line=(x,y,u,v,c,w=1,dash="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>'
const label=(x,y,text,color="#d3e3ef",a="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+a+'" fill="'+color+'">'+text+'</text>'
const dot=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>'
function geometry(tilt,spin,shift,views){
 let s=label(180,14,"Board · central image crop")
 const xy=([u,v])=>[180+u-320,164+v-240]
 s+=line(20,164,340,164,"#5c758a",1,"3 4")+line(180,27,180,300,"#5c758a",1,"3 4")
 if(views.length>1){
   const path=views[1].points.map(m=>xy(m).join(",")).join(" ")
   s+='<polygon points="'+path+'" stroke="#b1ebc6" stroke-dasharray="5 4" stroke-width="2" fill="none"/>'
 }
 const points=views[0].points.map(xy)
 for(let i=-4;i<=4;i++){
    const p=xy(project(50*i,-150,tilt,spin)),q=xy(project(50*i,150,tilt,spin))
    s+=line(...p,...q,"#77bde6",i%4===0?2:1)
 }
 for(let i=-3;i<=3;i++){
    const p=xy(project(-200,50*i,tilt,spin)),q=xy(project(200,50*i,tilt,spin))
    s+=line(...p,...q,"#77bde6",i%3===0?2:1)
 }
 s+=line(173+shift,164,187+shift,164,"white",2)+line(180+shift,157,180+shift,171,"white",2)
 for(const [i,[x,y]] of points.entries()){
    const dx=x-180,dy=y-164,n=Math.hypot(dx,dy)
    s+=dot(x,y,4,i===0?"#ffb578":"#ddf6ff")+label(x+dx*15/n,y+dy*15/n+4,i,i===0?"#ffb578":"#ddf6ff")
 }
 return s+label(180,326,"u increases right · v down")
}
function curve(data,trial){
 let s=label(180,14,"Constraint loss J(f)")
 const flat=data.strength<=1e-7
 const maximum=Math.max(data.loss(0),data.loss(1000),1e-15)
 const X=f=>37+.298*f,Y=f=>276-195*data.loss(f)/maximum
 for(let x of [0,250,500,750,1000]){
   s+=line(X(x),75,X(x),276,"#405e76")+label(X(x),297,x)
 }
 s+=label(180,326,"Trial focal length (px)")
 s+=label(180,43,flat?"No resolved slope":"Top of plot · "+sci(maximum))
 s+=line(37,276,335,276,"#99acbb")
 const path=Array.from({length:201},(_,i)=>X(i*5)+","+Y(i*5)).join(" ")
 s+='<polyline fill="none" points="'+path+'" stroke="#8bcffe" stroke-width="2.5"/>'
 if(data.focal!==null&&data.focal<=1000){
    s+=line(X(data.focal),73,X(data.focal),276,"#b4ebc6",1.8,"6 4")
    s+='<rect x="'+(X(data.focal)-5)+'" y="'+(Y(data.focal)-5)+'" width="10" height="10" fill="#b4ebc6"/>'
 }
 return s+line(X(trial),73,X(trial),276,"#ffb578")+dot(X(trial),Y(trial),4,"#ffb578")
}
const table=list=>list.map(row=>"<tr>"+row.map((v,i)=>i?"<td>"+v+"</td>":'<th scope="row">'+v+'</th>').join("")+"</tr>").join("")
function show(){
 const [t,s,d,k,f]=ids.map(key=>+el(key).value),dual=el("mirror").checked
 const r=experiment(t,s,d,k,dual)
 ids.forEach((key,j)=>{
    const txt=el(key).value+(j<2?"°":" px")
    el(key+"-v").textContent=txt
    el(key).setAttribute("aria-valuetext",txt)
 })
 el("focal").textContent=r.focal===null?"No fit":fmt(r.focal)+" px"
 el("error").textContent=r.held===null?"—":fmt(r.held)+" mm"
 el("signal").textContent=fmt(r.strength,7)
 const why=r.focal===null?(r.strength<=1e-7?"Unresolved. The constraints have negligible sensitivity to focal length.":"Rejected. The least-squares squared focal length is not positive."):
    "Fit "+fmt(r.focal)+" px. Signed X error "+fmt(r.held)+" mm at the independent target."+(r.focal>1000?" The minimum is beyond the plotted range.":"")
 const message=why+" At "+f+" px the loss is "+sci(r.loss(f))+" and the target error is "+fmt(1400*(180-d)/f-420)+" mm."
 el("result").textContent=message
 el("project").innerHTML=geometry(t,s,d,r.views)
 el("project").setAttribute("aria-label","Board tilted "+t+" degrees and spun "+s+" degrees. Measured corner zero shifted horizontally by "+k+" px. Exact measurements in table.")
 el("cost").innerHTML=curve(r,f)
 el("cost").setAttribute("aria-label",message)
 el("rows").innerHTML=table(r.views.flatMap((v,i)=>v.points.map(([a,b],j)=>[i,j,fmt(a,5),fmt(b,5)])))
 el("equations").innerHTML=table(r.views.flatMap((v,i)=>v.rows.map(([a,b],j)=>[i,j?"Length":"Dot",fmt(a,7),fmt(b,7)])))
 el("samples").innerHTML=table([300,400,500,600,700,800,900,1000].map(v=>[v,sci(r.loss(v)),fmt(1400*(180-d)/v-420)]))
 el("run").textContent="python3 reproject.py --board --tilt "+t+" --spin "+s+" --shift-px "+d+" --kick-px "+k+(dual?" --mirror":"")
}
ids.forEach(k=>el(k).addEventListener("input",show))
el("mirror").addEventListener("change",show)
el("panel").querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>{
 ids.forEach((key,j)=>el(key).value=settings[i][j])
 el("mirror").checked=settings[i][5]
 show()
}))
show()
el("panel").hidden=false
})(globalThis)
