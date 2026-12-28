(() => {
"use strict"
const get=id=>document.getElementById(id)
const {tip,run}=window.toolTipLab
const {abs,ceil,max,min,hypot}=Math
const mint="#84f3d2",orange="#ffad77",ink="#d6e8f7",blue="#92c2ff",dim="#38576f"
const ranges=["amplitude","travel","lag","length","k"]
const units=["°"," mm"," steps"," mm",""]
const presets={reset:["fixed",12,0,1,240,2,false],compact:["fixed",12,0,1,50,2,false],
  walk:["ramp",12,20,4,240,8,false],odd:["flip",12,0,1,240,5,false],
  even:["flip",12,0,2,240,5,false],pulse:["pulse",12,0,1,240,8,false],
  missing:["pulse",12,0,1,240,8,true],bridge:["pulse",12,0,6,240,5,true]}
const fmt=x=>x==null?"—":(abs(x)<.0005?0:x).toFixed(3)
const line=([a,b],[c,d],color,width=2,dash="")=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
const mark=([x,y],col,r,square=false)=>{
 const s='fill="#0b1c2b" stroke="'+col+'" stroke-width="3"/>'
 return square?'<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" '+s:'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+s
}
const label=([x,y],s,anchor="middle",col=ink)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="19" fill="'+col+'">'+s+'</text>'
function offsets(report,k,L){
 const [q,a,b]=report.rows[k]
 const [x,y]=tip(q,L)
 function diff(p){const [u,v]=tip(p,L);return [u-x,v-y]}
 const e=a?diff(a):null
 const step=ceil(max(14,...(e?e.map(abs):[]))/8)*4
 const xy=([u,v])=>[267+u*71/step,195-v*71/step]
 let g=label([268,25],"vertical error · mm")
 for(let i=-2;i<=2;i++){
  const h=step*i
  g+=line(xy([h,-2*step]),xy([h,2*step]),i===0?ink:dim,i===0?1.5:1)
  g+=line(xy([-2*step,h]),xy([2*step,h]),i===0?ink:dim,i===0?1.5:1)
  g+=label([109,xy([0,h])[1]+7],h,"end")+label([xy([h,0])[0],367],h)
 }
 g+=label([267,399],"horizontal error · mm")
 const origin=xy([0,0])
 const c=xy(diff(b))
 g+=line(origin,c,blue,4,"6 3")
 if(e)g+=line(origin,xy(e),orange,4)
 g+=mark(c,blue,7,true)
 if(e)g+=mark(xy(e),orange,8)
 g+=line([260,188],[274,202],mint,4)+line([260,202],[274,188],mint,4)
 const desc="Sample "+k+". A "+(e?"("+e.map(fmt).join(", ")+") mm.":"has no prediction.")+" B (0, 12) mm. True tool at ("+fmt(x)+", "+fmt(y)+") mm in the base."
 get("offsets").innerHTML=g
 get("offsets").setAttribute("aria-label","Tool error vectors. "+desc)
 get("off-note").textContent=desc
}
function series(report,k,lag){
 const samples=report.a.points.map(p=>p?p[2]:null)
 const top=ceil(max(15,...samples.map(x=>x||0))/4)*4
 const xy=(i,v)=>[80+i*25,327-276*v/top]
 let g=label([80,28],"tip error · mm","start")
 for(let i=0;i<=4;i++){
  const v=i*top/4
  g+=line(xy(0,v),xy(16,v),dim)+label([64,xy(0,v)[1]+7],v,"end")
 }
 for(let i=0;i<=16;i+=2)g+=label([xy(i,0)[0],360],i)
 g+=label([280,395],"sample index")
 g+=line(xy(k,0),xy(k,top),mint,2,"5 3")
 if(k+lag<17)g+=line(xy(k+lag,0),xy(k+lag,top),ink,2,"2 5")
 g+=line(xy(0,12),xy(16,12),blue,4,"8 4")
 for(let i=0;i<17;i++){
  const value=samples[i]
  if(value==null)continue
  if(i&&samples[i-1]!=null)g+=line(xy(i-1,samples[i-1]),xy(i,value),orange,3)
  g+=mark(xy(i,value),orange,i===k?8:4)
 }
 const pair=report.a.pairs[k]
 const info=k+lag>=17?"No endpoint at "+(k+lag)+". Choose an earlier start.":!pair?
  "Pair "+k+" → "+(k+lag)+" is missing at least one A pose.":
  "Pair "+k+" → "+(k+lag)+". A relative translation error "+fmt(pair[0])+" mm. Signed turn error "+fmt(pair[1])+"°."
 get("series").innerHTML=g
 get("series").setAttribute("aria-label","B is constant at 12 mm. A tip errors in mm, in time order. "+samples.map(x=>x==null?"missing":fmt(x)).join(", ")+". "+info)
 get("pair-note").textContent=info
}
function draw(){
 const profile=get("profile").value,gap=get("gap").checked
 const [amp,v,h,L,k]=ranges.map((key,i)=>{
  const el=get(key)
  const text=el.value+(key==="lag"&&el.value==="1"?" step":units[i])
  el.setAttribute("aria-valuetext",text)
  get(key+"-value").textContent=text
  return Number(el.value)
 })
 const data=run(profile,amp,v,gap,h,L)
 offsets(data,k,L)
 series(data,k,h)
 const {a,b,shared}=data
 const rows=["Poses","Pairs","Center · mm","Heading · °","Tip · mm","Rel. move · mm","Rel. turn · °"]
 get("results").innerHTML=rows.map((name,i)=>'<tr><th scope="row">'+name+'</th>'+[a,b,shared].map(x=>'<td>'+(i<2?x.metrics[i]:fmt(x.metrics[i]))+'</td>').join("")+"</tr>").join("")
 get("trace").innerHTML=data.rows.map(([q,p],i)=>{
  const pair=a.pairs[i]
  const cells=[q[2],p&&p[2],a.points[i]&&a.points[i][2],pair&&pair[0],pair&&pair[1]]
  return '<tr'+(i===k?' class="chosen"':'')+'><th scope="row">'+i+'</th>'+cells.map((x,j)=>'<td data-key="'+["True yaw","A yaw","Tip error","Rel. move","Signed turn error"][j]+'">'+fmt(x)+'</td>').join("")+"</tr>"
 }).join("")
 const [poses,pairs,,,error]=a.metrics
 get("poses").textContent=poses+" / 17"
 get("pairs").textContent=pairs+" / "+(17-h)
 get("a-tip").textContent=fmt(error)+" mm"
 get("b-tip").textContent="12.000 mm"
 const msg=abs(error-12)<1e-8?"Equal tip RMS.":(error<12?"A":"B")+" has lower tip RMS on shared poses."
 get("screen").textContent=msg+" A covers "+poses+" of 17 poses and "+pairs+" of "+(17-h)+" pairs."+(gap?" Samples 6–10 are missing from A.":"")
 get("live-description").textContent=get("off-note").textContent+" "+get("pair-note").textContent
 get("survive").textContent="Usable A pair starts at lag "+h+" · "+a.pairs.map((row,i)=>row?i:null).filter(i=>i!=null).join(", ")+"."
 get("command").textContent="python3 tip.py --profile "+profile+" --amplitude "+amp+" --travel "+v+" --lag "+h+" --length "+L+(gap?" --gap":"")
}
for(const [id,values] of Object.entries(presets)){
 get(id).addEventListener("click",()=>{
  get("profile").value=values[0]
  ranges.forEach((key,i)=>get(key).value=values[i+1])
  get("gap").checked=values[6]
  draw()
 })
}
for(const key of ranges)get(key).addEventListener("input",draw)
for(const key of ["profile","gap"])get(key).addEventListener("change",draw)
draw()
get("live").hidden=false
})()
