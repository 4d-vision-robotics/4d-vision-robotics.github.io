// All numbers are synthetic. The fit sees static controls only.
(() => {
"use strict"
const $=id=>document.getElementById(id)
const controls=["readout","offset","cx","cy","speed","row","pitch","layout"].map($)
const presets=Array.from(document.querySelectorAll("#scan .presets button"))
const settings=[
 [24,2,2,-4,0,390,0,"spread"],
 [24,2,2,-4,1.5,390,0,"spread"],
 [-24,2,2,-4,0,390,0,"spread"],
 [24,2,2,-4,0,390,1,"band"],
 [24,2,2,-4,0,390,0,"single"],
 [0,0,2,-4,2,390,0,"spread"]
]
const units=[" ms"," ms"," m/s"," m/s"," m/s"," px"]
const fmt=(n,d=3)=>n===null?"—":String(Number(n.toFixed(d)))
const blue="#77d1ff",mint="#80e7bf",orange="#ffae6c",pale="#c5d7e8"
function line(x,y,u,v,c=pale,w=1,dash=""){
 return '<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>'
}
function dot(x,y,c=blue,r=3){
 return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="#102337" stroke-width=".7"/>'
}
function label(x,y,s,anchor="middle"){
 return '<text x="'+x+'" y="'+y+'" fill="#e1eef6" text-anchor="'+anchor+'">'+s+'</text>'
}
function diamond(x,y){
 return '<path d="M'+x+' '+(y-6)+'l6 6 -6 6 -6 -6Z" fill="'+orange+'" stroke="#102337"/>'
}
function render(){
 const args=controls.map((el,i)=>i===7?el.value:Number(el.value))
 const [R,d,cx,cy,V,v0,pitch,layout]=args
 presets.forEach((button,i)=>button.setAttribute("aria-pressed",String(settings[i].every((x,j)=>x===args[j]))))
 controls.slice(0,6).forEach((el,i)=>{
    const text=fmt(args[i])+units[i]
    el.previousElementSibling.textContent=text
    el.setAttribute("aria-valuetext",text)
 })
 const a=-cx/4,b=-cy/4,D=1-R*b/480
 const snap=x=>pitch?pitch*Math.floor(x/pitch+.5+1e-10):x
 const clock=v=>d+R*(v-240)/480
 function point(u,v,s=0){
   // Solve for the detector row directly, then evaluate the scan time there.
   const landing=(v+b*(d-R/2))/D,t=clock(landing)
   const x=snap(u+(a+s/4)*t),y=snap(landing)
   const obs=a===0&&b===0?null:((x-u)*a+(y-v)*b)/(a*a+b*b)
   return {u,v,x,y,t,obs,q:(y-240)/480}
 }
 const ys={spread:[60,150,240,330,420],band:[238,239,240,241,242],single:[240]}[layout]
 const xs=[120,320,520]
 const marks=ys.flatMap(y=>xs.map(x=>point(x,y)))
 const query=point(420,v0,V)
 // Pairwise differences eliminate the intercept in the least-squares slope.
 let denom=0,num=0
 const signal=marks[0].obs!==null
 if(signal)for(const [i,p] of marks.entries())for(const r of marks.slice(i+1)){
   denom+=(p.q-r.q)**2
   num+=(p.q-r.q)*(p.obs-r.obs)
 }
 const ok=denom/marks.length>1e-12
 const span=ok?num/denom:null
 const center=ok?marks.reduce((v,p)=>v+(p.obs-span*p.q),0)/marks.length:null
 const predict=v=>ok?center+span*(v-240)/480:null
 const time=predict(query.y)
 const dx=query.x-query.u,rx=ok?dx-a*time:null
 const speed=ok&&Math.abs(time)>1e-9?4*rx/time:null
 const rms=ok?Math.sqrt(marks.reduce((sum,p)=>sum+(p.obs-predict(p.y))**2,0)/marks.length):null
 const err=ok?time-query.t:null
 const Y=v=>30+v*.425,X=u=>47+u*.425
 function axes(){
   let g=label(10,17,"v (px)","start")
   for(const v of [0,240,480])g+=label(39,Y(v)+5,String(v),"end")+line(47,Y(v),319,Y(v),"#536f83")
   g+=line(47,30,47,234,"#668297")+line(319,30,319,234,"#668297")
   return g+line(47,Y(query.y),319,Y(query.y),orange,1.5,"3 3")
 }
 let g=axes()+label(319,17,"u (px)","end")
 for(const u of [0,320,640])g+=label(X(u),260,String(u))
 for(const u of xs){
    g+=line(X(u),Y(60),X(u),Y(420),pale,1.3,"5 4")
    const first=point(u,60),last=point(u,420)
    g+=line(X(first.x),Y(first.y),X(last.x),Y(last.y),mint,1.3)
 }
 for(const v of [60,150,240,330,420]){
    g+=line(X(120),Y(v),X(520),Y(v),pale,1.3,"5 4")
    const left=point(120,v),right=point(520,v)
    g+=line(X(left.x),Y(left.y),X(right.x),Y(right.y),mint,1.3)
 }
 for(const m of marks)g+=dot(X(m.x),Y(m.y),blue,4.5)
 g+=line(X(420)-7,Y(v0),X(420)+7,Y(v0),"#fff",1.8)+line(X(420),Y(v0)-7,X(420),Y(v0)+7,"#fff",1.8)
 g+=diamond(X(query.x),Y(query.y))
 $("grid").innerHTML=g
 const low=Math.min(...marks.map(m=>m.obs??0)),high=Math.max(...marks.map(m=>m.obs??0))
 const scale=Math.ceil(Math.max(12,Math.abs(clock(0)),Math.abs(clock(480)),Math.abs(predict(0)??0),Math.abs(predict(480)??0),Math.abs(low),Math.abs(high))*1.12)
 const T=t=>183+136*t/scale
 let h=axes()+label(319,17,"t (ms)","end")+line(T(0),30,T(0),234,"#7890a3")
 for(const n of [-scale,0,scale])h+=label(T(n),260,String(n))
 if(ok)h+=line(T(predict(0)),30,T(predict(480)),234,mint,4)
 h+=line(T(clock(0)),30,T(clock(480)),234,"#f2f7fd",1.8,"5 4")
 if(signal)for(const m of marks)h+=dot(T(m.obs),Y(m.y),blue,4)
 h+=diamond(T(query.t),Y(query.y))
 if(ok)h+=line(T(time),Y(query.y)-8,T(time),Y(query.y)+8,mint,2)
 $("timing").innerHTML=h
 $("delay").textContent=ok?fmt(time)+" ms":"—"
 $("shift").textContent=fmt(dx)+" px"
 $("residual").textContent=ok?fmt(rx)+" px":"—"
 $("reading").textContent=ok?"Fit · center "+fmt(center)+" ms, signed readout "+fmt(span)+" ms. Estimated velocity "+(speed===null?"unavailable at zero delay.":fmt(speed)+" m/s."):"Clock unavailable. "+(signal?"Every control has the same measured row.":"The stationary camera produces no control displacement.")
 const gap="The true query delay is "+fmt(query.t)+" ms."
 $("condition").textContent=gap+(ok?" Fitted delay error "+fmt(err)+" ms. Control RMS "+fmt(rms)+" ms. ":" ")+(
   !ok?"The orange diamond still shows the simulated query. No corrected estimate is reported.":
   layout==="band"&&pitch?"Rounding across the narrow band can hide a readout slope. Test the wide spread at the same precision.":
   Math.abs(time)<1?"Near zero delay the velocity estimate becomes sensitive to tiny position errors.":
   pitch?"Compare with continuous measurements. Rounding changes both coordinates in the fit.":
   "Compare raw change with the residual after undoing camera travel.")
 $("query").textContent="Query · (420, "+v0+") → ("+fmt(query.x)+", "+fmt(query.y)+") px. D = "+fmt(D,5)+"."
 // Intersect detector and scene in row coordinates before quantization.
 const vStar=v0+b*query.t
 const candidate=Number($("candidate").value)
 const spot=r=>v0+b*clock(r)
 const gapRow=spot(candidate)-candidate
 const H=r=>47+272*r/480,J=r=>37+198*r/480
 let c=label(12,19,"Projected row (px)","start")
 for(const v of [0,240,480]){
   c+=line(47,J(v),319,J(v),"#526e82")+label(39,J(v)+5,String(v),"end")
   c+=label(H(v),259,String(v))+line(H(v),37,H(v),235,"#526e82")
 }
 c+=label(182,289,"Trial row (px)")+line(47,37,319,235,pale,2,"6 4")
 c+=line(47,J(spot(0)),319,J(spot(480)),mint,3)
 c+=line(H(candidate),37,H(candidate),235,blue,1.5,"3 3")
 c+=line(H(candidate),J(candidate),H(candidate),J(spot(candidate)),blue,3)
 c+=dot(H(candidate),J(spot(candidate)),blue,4)+dot(H(candidate),J(candidate),pale,3)
 c+=diamond(H(vStar),J(vStar))
 $("cross").innerHTML=c
 $("candidate").previousElementSibling.textContent=candidate+" px"
 $("candidate").setAttribute("aria-valuetext","Row "+candidate+" at "+fmt(clock(candidate))+" milliseconds")
 $("reference").onclick=()=>{$("candidate").value=v0;render()}
 $("nearest").onclick=()=>{$("candidate").value=Math.floor(vStar+.5+1e-10);render()}
 $("meeting").textContent="Capture at row "+fmt(vStar,5)+" px, delay "+fmt(query.t,5)+" ms. D = "+fmt(D,5)+"."
 $("mismatch").textContent="At "+fmt(clock(candidate),5)+" ms the point reaches row "+fmt(spot(candidate),5)+". Gap "+fmt(gapRow,5)+" px. "+(Math.abs(gapRow)<1e-8?"The rows coincide.":gapRow>0?"Try a larger row number.":"Try a smaller row number.")
 const table=$("ticks")
 table.replaceChildren()
 for(const m of marks.filter(p=>p.u===320)){
   const tr=table.insertRow()
   for(const v of [m.v,m.x,m.y,m.obs,predict(m.y)])tr.insertCell().textContent=fmt(v)
 }
 $("rms").textContent=marks.length+" marks · "+(signal?marks.length:0)+" usable timing pairs. Centered row sum of squares "+fmt(denom/marks.length,7)+"."
}
function preset(i){
 $("candidate").value=settings[i][5]
 settings[i].forEach((v,j)=>{controls[j].value=v})
 render()
}
presets.forEach((button,i)=>button.addEventListener("click",()=>preset(i)))
for(const el of controls)el.addEventListener(el.type==="range"?"input":"change",render)
$("candidate").addEventListener("input",render)
preset(0)
$("live").hidden=false
})()
