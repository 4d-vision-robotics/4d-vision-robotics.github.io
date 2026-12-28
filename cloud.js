// A depth buffer per panel, then a separate wire overlay for the current box.
(() => {
"use strict"
const {frames,labels,pose,collect,metric,colors}=window.cloudLab
const el=id=>document.getElementById(id)
const knob=id=>Number(el(id).value)
const short=(x,p=2)=>x==null?"missing":x.toFixed(p)
const xyz=p=>p.map(x=>short(x,1)).join(", ")
const say=(id,text)=>{el(id).textContent=text}
const stages=["left","right"]
let last=[],marker=null
function draw(target,data,title){
 const k=knob("frame"),part=el("only").checked
 const angle=knob("angle")*Math.PI/180,elev=knob("elevation")*Math.PI/180
 const a=Math.cos(angle),b=Math.sin(angle),c=Math.cos(elev),d=Math.sin(elev)
 const [dx,dy,dz,turn]=pose(k)
 const w=target.width,h=target.height
 const scale=w/(part?1920:2780)
 const cx=part?dx*.45:dx*.35,cy=part?25:55,cz=part?1660:1740
 const project=([x,y,z])=>{
  const u=x-cx,v=z-cz,t=b*u+a*v
  return [w/2+scale*(a*u-b*v),h/2+scale*(c*(y-cy)-d*t),d*(y-cy)+c*t]
 }
 const ctx=target.getContext("2d",{alpha:false})
 const image=ctx.createImageData(w,h),pixels=image.data
 const buffer=new Float32Array(w*h)
 buffer.fill(Infinity)
 for(let i=0;i<pixels.length;i+=4){
  pixels[i]=11;pixels[i+1]=28;pixels[i+2]=43;pixels[i+3]=255
 }
 for(const {p,xyz} of data.points){
  if(part&&p.group!==1)continue
  const [u,v,z]=project(xyz)
  const x=Math.round(u),y=Math.round(v)
  const r=p.group===0?1:part?4:3
  if(x<r||y<r||x>=w-r||y>=h-r)continue
  const tone=(p.group===0?.39:1)*(p.j===k?1:.48+.38*(p.j-data.first)/(k-data.first))
  const [red,green,blue]=colors[p.color]
  for(let s=-r;s<=r;s++){
   for(let t=-r;t<=r;t++){
    if(s*s+t*t>r*r+1)continue
    const idx=(y+s)*w+x+t
    if(buffer[idx]<z)continue
    buffer[idx]=z
    const i=4*idx
    pixels[i]=red*tone;pixels[i+1]=green*tone;pixels[i+2]=blue*tone
   }
  }
 }
 ctx.putImageData(image,0,0)
 const line=(p,q)=>{ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke()}
 if(el("wire").checked){
  ctx.strokeStyle="rgba(255,243,197,.84)"
  ctx.lineWidth=2
  const corners=Array.from({length:8},(_,i)=>{
   const x=(i&1)?240:-240,y=(i&2)?180:-180,z=(i&4)?140:-140
   return project([dx+Math.cos(turn)*x+Math.sin(turn)*z,dy+y,dz-Math.sin(turn)*x+Math.cos(turn)*z])
  })
  for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))line(corners[i],corners[i|bit])
 }
 if(el("probe").checked){
  const loc=project(data.points[marker].xyz)
  for(const [r,col,weight] of [[14,"#071c27",8],[14,"#72ffe1",4]]){
   ctx.beginPath();ctx.arc(loc[0],loc[1],r,0,2*Math.PI)
   ctx.lineWidth=weight;ctx.strokeStyle=col;ctx.stroke()
  }
 }
 ctx.fillStyle="rgba(7,23,38,.87)"
 ctx.fillRect(0,h-75,w,75)
 ctx.fillStyle="#ddedff";ctx.font="500 25px system-ui"
 ctx.fillText("k "+data.first+"–"+k,26,h-28)
 ctx.strokeStyle="#ecf5fc";ctx.lineWidth=4
 const end=w-28
 line([end-scale*500,h-33],[end,h-33])
 line([end-scale*500,h-42],[end-scale*500,h-24])
 line([end,h-42],[end,h-24])
 ctx.textAlign="right";ctx.fillText("0.5 m",end-scale*500-18,h-25)
 ctx.textAlign="left"
 target.setAttribute("aria-label",title+". Frames "+data.first+" through "+k+". "+data.count+
  " orange samples. "+data.over+" over 25 mm from the current surface. RMS "+short(data.rms,3)+" mm. "+
  (part?"Part only. ":"Full scene. ")+"Azimuth "+knob("angle")+" degrees, elevation "+knob("elevation")+" degrees.")
}
function redraw(){
 for(const [i,id] of stages.entries())draw(el(id+"-view"),last[i],labels[el(id).value])
}
function cameraInspect(k,xyz){
 const t=k/10-1,a=Math.cos(.16*t),b=Math.sin(.16*t),c=Math.cos(.145),d=Math.sin(.145)
 const x=xyz[0]-120*t,y=xyz[1]+220,z=xyz[2]-35*Math.cos(2*t)
 const depth=-b*x+a*z,Z=d*y+c*depth
 if(Z<=0)return null
 const u=63.5+118*(a*x+b*z)/Z,v=43.5+118*(c*y-d*depth)/Z
 if(u<0||u>=128||v<0||v>=88)return null
 const obs=frames[k][Math.floor(v/2)*64+Math.floor(u/2)]
 const gap=obs.z-Z
 return {u,v,Z,obs,gap,state:gap < -12?"nearer":gap>12?"farther":"consistent"}
}
function photograph(id,j,spot,note){
 const canvas=el(id+"-image"),ctx=canvas.getContext("2d")
 for(const p of frames[j]){
  ctx.fillStyle="rgb("+colors[p.color].join(",")+")"
  ctx.fillRect((p.u-1)*4,(p.v-1)*4,8,8)
 }
 if(spot){
  const x=spot.u*4,y=spot.v*4
  for(const [width,color] of [[8,"#0b1420"],[4,"#ffec54"]]){
   ctx.beginPath();ctx.arc(x,y,14,0,2*Math.PI)
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
 }
 canvas.setAttribute("aria-label","Frame "+j+". "+note)
 say(id+"-note",note)
}
function chooseCenter(j){
 const [x,y,z,angle]=pose(j),cx=x-140*Math.sin(angle),cz=z-140*Math.cos(angle)
 let best=Infinity,chosen
 for(const p of frames[j]){
  if(p.group!==1)continue
  const distance=(p.base[0]-cx)**2+(p.base[1]-y)**2+(p.base[2]-cz)**2
  if(distance<best){best=distance;chosen=p}
 }
 return chosen
}
function seen(k,id,point){
 const entry=cameraInspect(k,point)
 if(!entry){
   photograph(id,k,null,"Outside the sampled image. No depth comparison.")
   return
 }
 const {u,v,Z,obs,gap,state}=entry
 const name=["room","orange part","blue screen"][obs.group]
 photograph(id,k,obs,"Projected ("+short(u)+", "+short(v)+"), Z "+short(Z,1)+" mm. "+
   "At ("+obs.u+", "+obs.v+"), "+name+" at "+obs.z+" mm. Gap "+short(gap,1)+" mm · "+state+".")
}
function trace(){
 const j=knob("source"),k=knob("frame")
 const first=last[0].first
 const obs=el('pick').value==='center'?chooseCenter(j):last[0].byFrame[j-first].worst.p
 marker=(j-first)*2816+obs.i
 const commands=stages.map(id=>"python3 cloud.py --frame "+k+" --history "+knob("history")+" --mode "+el(id).value+
  " --bias "+knob("bias")+" --period "+knob("period")+" --inspect "+j+" --pick "+el("pick").value+" --select-under "+el("left").value)
 say("commands",commands.join("\n"))
 const dist=metric(k)
 say("source-note","Frame "+j+" · pixel ("+obs.u+", "+obs.v+") · optical depth "+obs.z+" mm")
 photograph("origin",j,obs,"Frame "+j+" · ("+obs.u+", "+obs.v+"), Z "+obs.z+" mm. The orange point is visible at the source time.")
 say("camera-point",xyz(obs.ray))
 say("base-point",xyz(obs.base))
 for(const [i,id] of stages.entries()){
  const pos=last[i].points[marker].xyz
  seen(k,id,pos)
  say(id+"-pos",xyz(pos))
  say(id+"-err",short(dist(pos),3))
 }
 say("sample-text","The same measurement from frame "+j+" is "+el("left-err").textContent+
  " mm from the orange surface in A and "+el("right-err").textContent+" mm in B.")
}
function sync(){
 for(const id of ["frame","history","bias","period","angle","elevation","source"]){
  const v=knob(id)
  const value={
   frame:v+" · "+(v/10).toFixed(1)+" s",history:v+(v===1?" frame":" frames"),
   bias:v+" mm/frame",period:v?"Every "+v:"No fixes",angle:v+"°",elevation:v+"°",source:"Frame "+v
  }[id]
  say(id+"-out",value)
  el(id).setAttribute("aria-valuetext",value)
 }
}
function refresh(fresh=false){
 const k=knob("frame"),length=knob("history"),bias=knob("bias"),period=knob("period")
 const start=Math.max(0,k-length+1)
 const prev=knob("source")
 el("source").min=String(start);el("source").max=String(k)
 el("source").value=String(fresh?start:Math.max(start,Math.min(k,prev)))
 sync()
 last=stages.map(id=>collect(k,length,el(id).value,bias,period))
 const {count,past}=last[0]
 say("support",count.toLocaleString("en-US")+" orange samples · "+(count-past)+" current · "+past.toLocaleString("en-US")+" historical")
 say("frames","Frames "+start+"–"+k+" · "+(k-start+1)+" available")
 for(const [i,id] of stages.entries()){
  const method=labels[el(id).value],out=last[i]
  say(id+"-name",(i?"B · ":"A · ")+method)
  say(id+"-rms",short(out.rms,3)+" mm")
  say(id+"-peak",short(out.peak,3))
  say(id+"-count",out.over+" / "+out.count)
 }
 const body=el("history-rows")
 body.replaceChildren()
 for(const [i,x] of last[0].byFrame.entries()){
  const y=last[1].byFrame[i],r=body.insertRow()
  const head=document.createElement("th")
  head.scope="row";head.textContent=x.j;r.append(head)
  for(const v of [x.n,short(x.rms,3),short(y.rms,3)])r.insertCell().textContent=v
 }

 say("reading",el("frames").textContent+". RMS in A "+el("left-rms").textContent+
  " and B "+el("right-rms").textContent+". "+(length>k+1?"The requested history starts before frame zero. ":"")+
  (bias&&stages.some(id=>el(id).value==="camera")?"Camera stack ignores pose drift and fixes. ":"")+
  (k===start?"There is no earlier sample in this window.":""))
 trace()
 redraw()
}
const controls=["frame","history","bias","period","angle","elevation","source"]
for(const id of controls)el(id).addEventListener("input",()=>{
 if(id==="angle"||id==="elevation"){sync();redraw()}
 else if(id==="source"){sync();trace();redraw()}
 else refresh(true)
})
for(const id of ["only","probe","wire"])el(id).addEventListener("change",redraw)
el("pick").addEventListener("change",()=>{trace();redraw()})
for(const id of stages)el(id).addEventListener("change",()=>refresh())
function preset(k,n,left,right,bias,period,only,angle,elevation){
 for(const [i,name] of ["frame","history","left","right","bias","period","angle","elevation"].entries()){
  el(name).value=String([k,n,left,right,bias,period,angle,elevation][i])
 }
 el("pick").value=k===11&&n===12?"center":"worst"
 el("only").checked=only;el("probe").checked=true;el("wire").checked=true
 refresh(true)
}
const scenarios={
 reset:[20,11,"world","rigid",0,0,false,-13,31],
 wrist:[20,21,"camera","world",0,0,false,-20,34],
 turn:[20,21,"slide","rigid",0,0,true,18,75],
 hidden:[11,12,"world","rigid",0,0,false,0,5],
 drift:[20,21,"slide","rigid",2,0,true,28,65]
}
for(const [id,opts] of Object.entries(scenarios))el(id).addEventListener("click",()=>preset(...opts))
el("cloud-ui").hidden=false
preset(...scenarios.reset)
})()
