(() => {
"use strict"
const $=id=>document.getElementById(id)
const controls=["scale","bad","ray","iteration"].map($)
const profiles=[[1,0,1,8],[1,0,1,0],[1.5,0,1,8],[1,0,1.4,8],[1,50,1,8],[1,50,1,8]]
const pts=[[-.42,1.65],[-.5,3.8],[-.16,2.3],[.02,4.4],[.29,1.9],[.4,3.1],[.62,2.2],[.8,4]]
const reference=[.18,Math.PI/30],actual=[.38,2.6]
const deg=t=>t*180/Math.PI
const fmt=(x,n=4)=>String(Number(x.toFixed(n)))
const orange="#ffb47c",blue="#7fdbff",green="#abe9c7",light="#e8f0f7"
function observe([X,Z],[c,t]){
 const x=Math.cos(t)*(X-c)-Math.sin(t)*Z
 const z=Math.sin(t)*(X-c)+Math.cos(t)*Z
 if(!(z>0))throw new Error("Point behind camera")
 const r=x/z
 return [320+500*r,-500*Z/(z*z),-500*(1+r*r)]
}
function solve(scale,bad,ray,cutoff){
 const rows=pts.map(([x,z],i)=>[[scale*x,scale*z],observe([x,z],reference)[0]+(i?0:bad)])
 const q=[scale*(.18+.2*ray),scale*2.6*ray]
 const measured=observe(actual,reference)[0]
 let pose=[0,0]
 const states=[]
 for(let j=0;j<=8;j++){
    let a=0,b=0,d=0,g=0,h=0,mse=0
    const matches=rows.map(([point,value])=>{
       const [pixel,p,r]=observe(point,pose)
       const error=pixel-value
       const weight=cutoff&&Math.abs(error)>cutoff?cutoff/Math.abs(error):1
       a+=weight*p*p
       b+=weight*p*r
       d+=weight*r*r
       g+=weight*p*error
       h+=weight*r*error
       mse+=error*error
       return {point,pixel,value,weight,error}
    })
    const result=observe(q,pose)[0]
    states.push({j,pose,matches,q,measured,result,rms:Math.sqrt(mse/rows.length),
       query:result-measured,world:1000*Math.hypot(q[0]-actual[0],q[1]-actual[1])})
    const det=a*d-b*b
    if(!(det>1e-12*a*d))throw new Error("Singular design")
    pose=[pose[0]+(b*h-d*g)/det,pose[1]+(b*g-a*h)/det]
 }
 return states
}
const label=(x,y,text,color=light,anchor="middle")=>`<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}">${text}</text>`
const line=(x,y,a,b,c,width=1,dash="none")=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${width}" stroke-dasharray="${dash}"/>`
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const box=(x,y,r,c)=>`<rect x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}" fill="none" stroke="${c}" stroke-width="2"/>`
function plan(state){
 const {matches,pose,q}=state
 const extent=Math.ceil(Math.max(...matches.map(m=>m.point[1]),q[1],actual[1])*1.08)
 const scale=236/extent
 const X=x=>175+scale*x,Y=z=>278-scale*z
 let g=label(10,20,"Map and query · x,z (m)",light,"start")
 for(let z=0;z<=extent;z+=extent>6?2:1){
    g+=line(38,Y(z),324,Y(z),"#355169")
    g+=label(25,Y(z)+4,z)
 }
 for(let x=-2;x<=2;x++){
    if(X(x)<40||X(x)>320)continue
    g+=line(X(x),40,X(x),278,"#345269")
    g+=label(X(x),298,x)
 }
 const slope=(actual[0]-reference[0])/actual[1]
 g+=line(X(reference[0]),278,X(reference[0]+extent*slope),Y(extent),green,1.7,"5 3")
 matches.forEach(({point:[x,z]},i)=>{
   g+=dot(X(x),Y(z),3.7,blue)
   if(!i)g+=box(X(x),Y(z),7,orange)
 })
 for(const [[c,t],color,dash] of [[reference,green,"4 3"],[pose,orange,"none"]]){
    g+=line(X(c),278,X(c)+45*Math.sin(t),278-45*Math.cos(t),color,2,dash)
 }
 g+=dot(X(reference[0]),278,4.5,green)+box(X(pose[0]),278,6,orange)
 g+=dot(X(actual[0]),Y(actual[1]),5,green)+box(X(q[0]),Y(q[1]),7,orange)
 g+=line(X(pose[0]),278,X(q[0]),Y(q[1]),orange,1.5,"2 4")
 g+=label(174,324,"True ●   Estimated □   Map •")
 $("map").innerHTML=g
}
function pixels(state){
 let g=label(8,20,"Horizontal image coordinate (px)",light,"start")
 const X=u=>37+u*285/640
 for(const u of [0,160,320,480,640]){
    g+=label(X(u),48,u)
    g+=line(X(u),57,X(u),294,"#40637b")
 }
 const values=state.matches.concat([{pixel:state.result,value:state.measured}])
 values.forEach(({pixel,value},i)=>{
    const y=70+26*i
    const color=i===8?green:blue
    g+=label(13,y+4,i===8?"Q":i,color)
    if(i===8)g+=line(2,y-13,335,y-13,"#83c2a5",1,"4 4")
    g+=line(X(pixel),y,X(value),y,light,2)
    g+=dot(X(value),y,4.5,color)+box(X(pixel),y,6,orange)
 })
 g+=label(174,324,"Observed ●   Projected □")
 $("pixels").innerHTML=g
}
function render(){
 const [scale,bad,ray,j]=controls.map(el=>+el.value)
 const cutoff=$("robust").checked?4:0
 const history=solve(scale,bad,ray,cutoff),state=history[j]
 controls.forEach((el,i)=>{
   const text=fmt(+el.value)+["×"," px","×"," / 8"][i]
   el.previousElementSibling.textContent=text
   el.setAttribute("aria-valuetext",text)
 })
 plan(state)
 pixels(state)
 const [c,yaw]=state.pose
 const values=[fmt(1000*c,3)+" mm",fmt(deg(yaw))+"°",fmt(state.rms)+" px"]
 $("pose").querySelectorAll(".stats strong").forEach((el,i)=>el.textContent=values[i])
 $("held").textContent="Query Q · signed pixel residual "+fmt(state.query)+" px. World error "+fmt(state.world,3)+" mm. Camera center error "+fmt(1000*Math.abs(c-.18),3)+" mm. Row 0 weight "+fmt(state.matches[0].weight)+"."
 $("hint").textContent=j===0?"Initial pose. All landmarks have been projected before the first update.":bad?"Compare raw RMS and the held-out query under both weighting rules.":scale!==1?"The map has changed scale. Compare camera center and image agreement.":ray!==1?"The query lies on its original viewing ray. Check its distance from the camera.":"Compare the two symbols in each row and inspect the residuals below."
 $("steps").innerHTML=history.map(x=>`<tr ${x.j===j?'aria-current="step"':""}><th scope="row">${x.j}</th>`+[1000*x.pose[0],deg(x.pose[1]),x.rms,x.query,x.matches[0].weight].map(v=>"<td>"+fmt(v,6)+"</td>").join("")+"</tr>").join("")
 $("points").innerHTML=state.matches.concat([{point:state.q,pixel:state.result,value:state.measured,error:state.query,weight:null}]).map(({point,pixel,value,error,weight},i)=>`<tr><th scope="row">${i===8?"Q":i}</th>`+[...point,value,pixel,error,weight].map(v=>"<td>"+(v===null?"Held out":fmt(v,5))+"</td>").join("")+"</tr>").join("")
 $("command").textContent="python3 pose.py --scale "+scale+" --outlier "+bad+" --ray "+ray+" --cutoff "+cutoff+" --iterations "+j
}
$("pose").querySelectorAll("button").forEach((el,i)=>el.addEventListener("click",()=>{
 controls.forEach((e,k)=>e.value=profiles[i][k])
 $("robust").checked=i===5
 render()
}))
$("pose").addEventListener("input",render)
render()
})()
