(() => {
"use strict"
const {audit,solve,packet,turn,corners}=window.regModel
const ids="ABCDEFGHI"
const el=id=>document.getElementById(id)
const value=id=>el(id).value
const set=(id,s)=>{el(id).textContent=s}
const fmt=(x,n=2)=>x==null?"—":Number(x).toFixed(n)
const palette=window.courseCloud.colors
const bytes=atob(window.courseCloud.raw)
const cache=new Map()
const cyan="#8ef0d9",amber="#ffb473",gray="#c8d6e1",ink="#092134",white="#f2faff"
const path=(d,color,width=2,dash="")=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+(dash||"none")+'"/>'
const text=(x,y,label,color=white,size=17,a="middle")=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" text-anchor="'+a+'">'+label+'</text>'
const circle=([x,y],r,color,bg=ink)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+bg+'" stroke="'+color+'" stroke-width="2"/>'
const rect=([x,y],r,col)=>'<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+(2*r)+'" height="'+(2*r)+'" fill="'+col+'" stroke="'+ink+'"/>'
const seq=ps=>ps.map(p=>p.join(",")).join("L")
function crop(k){
 if(cache.has(k))return cache.get(k)
 const samples=window.registrationData[k].filter(Boolean)
 const start=Math.max(0,Math.min(76,2*Math.floor((samples[0][0]+samples[samples.length-1][0]-52)/4)))
 const c=document.createElement("canvas")
 c.width=468;c.height=108
 const ctx=c.getContext("2d")
 for(let r=0;r<6;r++)for(let t=0;t<26;t++){
  const i=2*(k*2816+(r+21)*64+t+start/2)
  ctx.fillStyle="rgb("+palette[bytes.charCodeAt(i)&15].join(",")+")"
  ctx.fillRect(18*t,18*r,18,18)
 }
 const result={start,url:c.toDataURL()}
 cache.set(k,result)
 return result
}
function matches(k,rows,fit,chosen){
 const src=crop(0),dst=crop(k)
 let marks=text(26,23,"Source 0  ·  u starts at "+src.start,gray,19,"start")+
  text(26,401,"Target "+k+"  ·  u starts at "+dst.start,gray,19,"start")
 const panel=(img,y)=>'<image x="26" y="'+y+'" width="468" height="108" href="'+img.url+'"/>'
 marks+=panel(src,35)+panel(dst,269)
 let links="",dots=""
 for(const r of [...rows].sort((a,b)=>(a.id===chosen)-(b.id===chosen))){
  const first=[26+9*(r.old[0]-src.start),35+9*(r.old[1]-42)]
  const last=[26+9*(r.now[0]-dst.start),269+9*(r.now[1]-42)]
  const x=first[0],y=last[0]
  const active=r.id===chosen,inside=fit?.within.includes(r.id)
  const col=active?white:inside?cyan:fit?amber:gray
  const d="M"+seq([first,[x,173],[y,266],last])
  links+=path(d,ink,active?7:4)+path(d,col,active?3.6:2.2,inside||!fit?"":"7 5")
  const mark=(p)=>inside||!fit?circle(p,active?7:5,col):rect(p,active?7:5,col)
  dots+=mark(first)+mark(last)+circle([x,159],14,active?white:ink,ink)+text(x,166,r.id,active?white:col,20)
 }
 el("pairs").innerHTML=marks+links+dots
 el("pairs").setAttribute("aria-label","Camera crops, source frame 0 and target frame "+k+". Visible input IDs "+(rows.map(t=>t.id).join(" ")||"none")+". Selected "+(chosen||"none")+". Coordinates are listed below.")
}
function outline(k,rows,fit,chosen){
 const trueBox=corners(k)
 const sample=rows.find(r=>r.id===chosen)
 const all=[...trueBox,...(fit?.pred||[]),...rows.map(r=>r.dst)]
 if(sample&&fit)all.push(turn(sample.src,fit.model))
 const range=i=>{
  const values=all.map(p=>p[i])
  return [Math.min(...values),Math.max(...values)]
 }
 const [a,b]=range(0),[c,d]=range(1),scale=Math.min(405/(b-a),279/(d-c))
 const xy=([x,z])=>[260+(x-(b+a)/2)*scale,198-(z-(d+c)/2)*scale]
 let art=""
 for(let x=30;x<=490;x+=46)art+=path("M"+x+" 46V351","#17374a",1)
 for(let y=46;y<=350;y+=43)art+=path("M30 "+y+"H490","#17374a",1)
 const box=(points,col,dash)=>{
  const ps=points.map(xy)
  return path("M"+seq(ps)+"Z",col,3,dash)+path("M"+seq(ps.slice(0,2)),col,6,dash)
 }
 art+=box(trueBox,cyan,"9 5")
 if(fit){
  art+=box(fit.pred,amber,"")
  const i=fit.corner.indexOf(fit.peak),r=xy(trueBox[i]),q=xy(fit.pred[i])
  art+=path("M"+seq([r,q]),white,2,"4 4")+circle(r,7,cyan)+rect(q,5,amber)
 }
 for(const r of rows)art+=circle(xy(r.dst),3,gray)
 if(sample){
  art+=circle(xy(sample.dst),6,white,"none")
  if(fit){
   const p=xy(turn(sample.src,fit.model))
   art+=path("M"+seq([p,xy(sample.dst)]),white,2)+rect(p,4,white)
  }
 }
 art+=text(23,24,"Base x →    z ↑",gray,17,"start")
 art+=text(495,24,fit?"Largest corner gap":"No estimate",white,17,"end")
 const bar=200*scale
 art+=path("M28 374v12m0 -6h"+bar+"m0 -6v12",white,3)+text(40+bar,386,"200 mm",white,17,"start")
 art+=text(493,386,fit?fmt(fit.peak,1)+" mm":"—",white,18,"end")
 el("map").innerHTML=art
 el("map").setAttribute("aria-label","Overhead x,z plane. "+(fit?"Worst corresponding corner displacement "+fmt(fit.peak,2)+" millimeters, signed yaw error "+fmt(fit.angle,2)+" degrees.":"No estimated pose."))
}
function row(table,values){
 const r=table.insertRow()
 for(const [j,t] of values.entries()){
  const cell=document.createElement(j?"td":"th")
  if(!j)cell.scope="row"
  cell.textContent=t;r.append(cell)
 }
 return r
}
function render(){
 const k=+value("frame"),offset=+value("offset"),radius=+value("radius"),method=value("method")
 const fault=value("fault"),drop=value("drop"),rows=packet(k,fault,offset,drop)
 for(const [id,v] of [["frame",k+" · "+(k/10).toFixed(1)+" s"],["offset",offset+" mm"],["radius",radius+" mm"]]){
  el(id).setAttribute("aria-valuetext",v);set(id+"-value",v)
 }
 const table=el("comp-body");table.replaceChildren()
 let fit=null
 for(const [id,name] of [["all","All rows"],["pair","Two rows"],["refit","Refit"]]){
  const f=audit(k,rows,radius,solve(rows,radius,id))
  const tr=row(table,[name,f?f.within.length+" / "+rows.length:"—",fmt(f?.rms,1),fmt(f?.peak,1)])
  if(id===method){fit=f;tr.className="chosen";tr.querySelector("th").textContent="• "+name}
 }
 let chosen=value("follow")
 const select=el("follow")
 select.replaceChildren()
 for(const r of rows)select.add(new Option("Pair "+r.id,r.id))
 if(rows.some(t=>t.id===chosen))select.value=chosen
 select.disabled=!rows.length
 if(!rows.length)select.add(new Option("No pairs",""))
 chosen=select.value
 matches(k,rows,fit,chosen);outline(k,rows,fit,chosen)
 const report=el("res-body");report.replaceChildren()
 for(const [i,r] of rows.entries()){
  const status=!fit?"—":fit.within.includes(r.id)?"Yes":"No"
  const tr=row(report,[r.id,r.old.slice(0,2).join(", "),r.now.slice(0,2).join(", "),fmt(fit?.e[i],1),status])
  if(chosen===r.id)tr.className="chosen"
 }
 if(!rows.length)row(report,["—","—","—","—","—"])
 const at=rows.findIndex(r=>r.id===chosen),r=rows[at]
 const pos=p=>"("+p.map(v=>fmt(v,2)).join(", ")+")"
 set("sample",r?"Pair "+r.id+" in mm. Source "+pos(r.src)+". Target "+pos(r.dst)+"."+(fit?
   " Predicted "+pos(turn(r.src,fit.model))+". Residual "+fmt(fit.e[at],2)+" mm.":""):"No observations after omission.")
 set("yaw",fit?fmt(fit.yaw,2)+"°":"—")
 set("peak",fit?fmt(fit.peak,2)+" mm":"—")
 set("count",fit?fit.within.length+" / "+rows.length:"—")
 set("rms",fit?fmt(fit.rms,2)+" mm":"—")
 set("pose-note",fit?"True yaw change "+fmt(.042*k*180/Math.PI,2)+"°. Signed error "+fmt(fit.angle,2)+
  "°. Translation "+pos(fit.model.slice(1))+" mm. Seed "+fit.seed+". Fit set "+fit.used+". Within radius after fitting "+(fit.within||"none")+".":
  "No supported estimate. "+(rows.length<2?"At least two distinct matches are needed.":"Check the radius and the geometric spread of the support."))
 set("screen",rows.length+(rows.length===1?" match":" matches")+" after omission. "+(fit?"Worst corner "+fmt(fit.peak,2)+" mm. "+fit.within.length+" within radius.":"No supported estimate."))
 const args=" --frame "+k+" --fault "+fault+" --offset "+offset+" --radius "+radius+" --method "+method+(drop==="-"?"":" --drop "+drop)
 set("command","python3 registration.py"+args)
}
for(const id of ["frame","offset","radius"])el(id).addEventListener("input",render)
for(const id of ["fault","method","drop","follow"])el(id).addEventListener("change",render)
const presets={
 reset:[20,"swap","refit",20,0],full:[20,"clean","all",20,0],reverse:[20,"reverse","pair",20,0],
 sparse:[10,"clean","refit",20,0],missing:[11,"clean","refit",20,0],bias:[20,"clean","all",20,60]
}
for(const [key,values] of Object.entries(presets))el(key).addEventListener("click",()=>{
 for(const [i,id] of ["frame","fault","method","radius","offset"].entries())el(id).value=values[i]
 el("drop").value="-";el("follow").value="A"
 render()
})
el("live").hidden=false
render()
})()
