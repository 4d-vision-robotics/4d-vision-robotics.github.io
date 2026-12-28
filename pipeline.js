// All positions here are in millimeters. The Python lab works in meters.
(() => {
"use strict"
const $=id=>document.getElementById(id), put=(id,v)=>$(id).textContent=v
const units={period:" frames",gap:" frames",frame:"",threshold:" px/frame"}
const fields=["space","model","world","period","gap","frame","threshold"]
const examples=[
 ["pose","hold","pass",20,10,51,1],
 ["camera","hold","pass",20,10,51,1],
 ["anchor","hold","pass",1,10,51,1],
 ["anchor","hold","pass",17,10,51,1],
 ["pose","velocity","bounce",20,10,51,1],
 ["anchor","velocity","pass",25,10,50,1]
]
const presets=[...$("trials").querySelectorAll("button")]
const signed=v=>(v>0?"+":"")+v, rounded=x=>Number(x.toFixed(3))
function observations(period,gap) {
 return Array.from({length:101},(_,k)=>({
   k,report:6*k,mark:k%period===0?420-k:null,
   pixels:k>=40&&k<40+gap?[]:[345+.5*k,496.5-2.5*k].sort((a,b)=>a-b)
 }))
}
// Freeze associations without access to world labels.
function choose(data,space,model) {
 const history=[]
 let fix=0
 return data.map(r=>{
  const {k,mark,report,pixels}=r
  if(mark!==null)fix=400-(4*(mark-320)+report)
  const origin=space==="camera"?0:report+(space==="anchor"?fix:0)
  const xs=pixels.map(u=>4*(u-320)+origin)
  const last=history[history.length-1],prev=history[history.length-2]
  let target=last?last.x:xs[0]
  if(model==="velocity"&&prev)target+=(last.x-prev.x)*(k-last.k)/(last.k-prev.k)
  const rank=!xs.length?null:Number(Math.abs(target-xs[1])+1e-9<Math.abs(target-xs[0]))
  const x=rank===null?null:xs[rank]
  if(x!==null)history.push({k,x})
  return {...r,x,target,rank,xs,origin,prior:last?last.k:null}
 })
}
function evaluate(frozen,world,h){
 const rows=frozen.map(r=>{
  const {k,x,origin,rank}=r
  const query=world==="pass"||k<=50?100+6*k:706-6*k
  const offset=origin-4*k
  const id=x===null?null:x-offset-query
  return {...r,query,offset,id,error:x===null?null:x-query,wrong:id!==null&&id!==0,
          u:rank===null?null:r.pixels[rank]}
 })
 const visible=rows.filter(r=>r.x!==null),wrong=visible.filter(r=>r.wrong).length
 const mae=visible.reduce((tot,r)=>tot+Math.abs(r.error),0)/visible.length
 const peak=Math.max(...visible.map(r=>Math.abs(r.error)))
 const fixes=rows.filter(r=>r.mark!==null)
 const bins={TP:0,FP:0,TN:0,FN:0,ignored:0},pairs=[]
 let contaminated=0
 for(let i=1;i<fixes.length;i++) {
  const a=fixes[i-1],b=fixes[i]
  for(const key of ["mark","u"]) {
   const dynamic=key==="u"&&a.query!==b.query
   const residual=a[key]===null||b[key]===null?null:(b[key]-a[key])/(b.k-a.k)+1.5
   const hit=residual===null?null:Math.abs(residual)>h+1e-9
   const label=hit===null?"ignored":hit?(dynamic?"TP":"FP"):(dynamic?"FN":"TN")
   const bad=key==="u"&&hit!==null&&(a.wrong||b.wrong)
   if(bad)contaminated++
   bins[label]++
   pairs.push([a.k+"–"+b.k,key==="u"?"Query":"Mark",residual===null?"—":signed(rounded(residual)),label+(bad?" *":"")])
  }
 }
 return {rows,visible,wrong,mae,peak,pairs,bins,contaminated}
}
const line=(x,y,a,b,c,w=1,dash="")=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash||"none"}"/>`
const label=(x,y,t,anchor="middle",c="#ebf5ff")=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${c}">${t}</text>`
const dot=(x,y,c)=>`<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`
const mint="#92efcf",sun="#ffb578",blue="#90cfff",white="#fff",guide="#668ba4"
function graph(id,art,title){
 $(id).innerHTML=art
 $(id).setAttribute("aria-label",title)
}
function inspect(r){
 const low=Math.floor(Math.min(...r.xs,r.target))-4,high=Math.ceil(Math.max(...r.xs,r.target))+4
 const X=x=>30+324*(x-low)/(high-low)
 let art=label(20,23,"Matching coordinate · mm","start",blue)
 const x=X(r.target)
 for(const [a,b] of [[54,70],[96,144],[174,211]])art+=line(x,a,x,b,mint,1.8,"5 4")
 art+=label(Math.min(280,Math.max(105,x)),48,"Prediction "+rounded(r.target),"middle",mint)
 art+=line(30,211,354,211,guide)+label(30,234,low)+label(354,234,high)
 if(!r.xs.length)art+=label(192,139,"Detections hidden")
 r.xs.forEach((v,i)=>{
  const y=105+77*i,chosen=r.rank===i,c=chosen?sun:white,delta=rounded(Math.abs(v-r.target))
  art+=label(20,y-16,(i?"Right ":"Left ")+v+(chosen?" · selected":""),"start",c)
  art+=label(366,y-16,"Δ "+delta,"end",c)
  art+=line(30,y,354,y,guide,1)+line(x,y,X(v),y,c,3)+dot(X(v),y,c)
  if(chosen)art+=`<circle cx="${X(v)}" cy="${y}" r="9" stroke="${c}" fill="none" stroke-width="2"/>`
 })
 const msg="Frame "+r.k+". "+(r.prior===null?"Initialize at the left pixel. ":"Previous detection at "+r.prior+". ")+
  "Target "+rounded(r.target)+" mm. "+(r.x===null?"No detection.":r.xs.join(" and ")+" mm. Pick "+r.x+" mm.")
 graph("decision",art,msg)
 put("prediction",msg)
}
function trace(result,k) {
 const {rows,visible}=result
 const bound=Math.max(10,Math.ceil(Math.max(...visible.flatMap(r=>[r.id,r.offset,r.error].map(Math.abs)))/50)*50)
 const X=k=>58+3.03*k,Y=v=>115-83*v/bound
 let art=""
 for(const r of rows)if(r.x===null)art+=`<rect x="${X(r.k)-1.54}" y="31" width="3.1" height="168" fill="#324c62"/>`
 for(const v of [-bound,0,bound])art+=line(58,Y(v),361,Y(v),guide)+label(51,Y(v)+5,signed(v),"end")
 for(let i=0;i<=100;i+=25)art+=label(X(i),222,i)
 art+=label(58,19,"Signed error · mm","start",blue)+label(361,243,"Frame k","end")
 art+=line(X(k),27,X(k),203,white,1.5,"3 4")
 for(const [field,c,dash] of [["id",sun,"2 4"],["offset",blue,"9 4"],["error",mint,"none"]]){
  let d="",pen="M"
  for(const r of rows){
    if(r.x===null){pen="M";continue}
    d+=pen+X(r.k)+" "+Y(r[field])
    pen="L"
  }
  art+=`<path d="${d}" stroke="${c}" stroke-dasharray="${dash}" stroke-width="${field==="error"?2.4:2}" fill="none"/>`
 }
 const r=rows[k]
 if(r.x!==null)art+=dot(X(k),Y(r.error),white)
 const msg=r.x===null?"Frame "+k+" is hidden. No query error.":"Frame "+k+". Identity "+signed(r.id)+", frame "+signed(r.offset)+", total "+signed(r.error)+" mm."
 graph("trace",art,msg+" Peak absolute error "+result.peak+" mm.")
 put("signed",msg)
}
function table(id,rows){
 const body=$(id)
 body.replaceChildren()
 for(const row of rows){
  const tr=body.insertRow()
  row.forEach((v,i)=>{
   const el=document.createElement(i?"td":"th")
   if(!i)el.scope="row"
   el.textContent=v
   tr.appendChild(el)
  })
 }
}
// Compare matching and reporting in a crossed design. Keep raw choices fixed per row.
function comparison(data,space,model,world,period){
 const names={camera:"Camera",pose:"Pose",anchor:"Marker"}
 const methods=Object.keys(names)
 const matrix=methods.map(match=>{
  const result=evaluate(choose(data,match,model),world,1)
  const row=[names[match],result.wrong]
  for(const report of methods){
   const total=result.visible.reduce((sum,r)=>{
    const bias=report==="camera"?-4*r.k:report==="pose"?2*r.k:2*(r.k%period)
    return sum+Math.abs(r.id+bias)
   },0)
   row.push((total/result.visible.length).toFixed(3))
  }
  return row
 })
 table("matrix",matrix)
 const i=methods.indexOf(space)
 const current=$("matrix").rows[i]
 current.className="selected"
 current.cells[i+2].className="diagonal"
 put("control","Read down a column to fix the reporting frame. With "+names[space]+" reporting, Camera, Pose and Marker matching give "+
     matrix.map(r=>r[i+2]).join(", ")+" mm MAE, respectively.")
}
function draw(){
 const values=fields.map(id=>$(id).type==="range"?Number($(id).value):$(id).value)
 const [space,model,world,period,gap,k,h]=values
 presets.forEach((b,i)=>b.setAttribute("aria-pressed",String(values.every((v,j)=>v===examples[i][j]))))
 for(const id of Object.keys(units)){
  const el=$(id),v=el.value+(el.value==="1"&&units[id]===" frames"?" frame":units[id])
  el.previousElementSibling.textContent=v
  el.setAttribute("aria-valuetext",id==="frame"?"Frame "+v:v)
 }
 const data=observations(period,gap)
 const frozen=choose(data,space,model)
 const result=evaluate(frozen,world,h)
 const {rows,visible,mae,peak,pairs,bins,wrong,contaminated}=result
 const n=visible.length,r=rows[k]
 comparison(data,space,model,world,period)
 inspect(r)
 trace(result,k)
 put("wrong",wrong+" / "+n)
 put("mae",mae.toFixed(3)+" mm")
 put("peak",peak+" mm")
 put("costs",(2*n-1)+" / "+(n*(n+1)/2))
 const spot=v=>v===null?"hidden":v
 table("current",[["Anonymous pixels",r.pixels.join(", ")||"hidden"],["Reported center",r.report+" mm"],
 ["Marker pixel",spot(r.mark)],["Selected pixel",spot(r.u)],["Query truth",r.query+" mm"],
 ["Physical pick",r.x===null?"hidden":(r.x-r.offset)+" mm"],["Correct ID",r.x===null?"unscored":r.wrong?"No":"Yes"]])
 put("summary",world.toUpperCase()+" · "+space+" · "+model+". "+wrong+" of "+n+" visible assignments wrong. "+
    (r.x===null?"Hidden at frame "+k+".":(r.wrong?"Wrong":"Correct")+" identity at frame "+k+"."))
 put("counts",Object.entries(bins).map(([name,n])=>name+" "+n).join(" · "))
 put("bad",contaminated+" scored query intervals touch a wrong ID.")
 if($("windows").open)table("pairs",pairs)
 const joined=space==="anchor"||model==="velocity"
 put("command","python3 pipeline.py"+(joined?" --joined":"")+" --space "+space+" --model "+model+" --world "+world+
  " --period "+period+" --gap "+gap+" --frame "+k+" --threshold "+h)
 put("mode",joined?"Requires your completed functions in all five files.":"Runs on fresh starters. Add --joined for counts and attention costs.")
}
function preset(i){
 fields.forEach((name,j)=>$(name).value=examples[i][j])
 draw()
}
presets.forEach((b,i)=>b.addEventListener("click",()=>preset(i)))
for(const id of fields)$(id).addEventListener("input",draw)
$("windows").addEventListener("toggle",draw)
preset(0)
$("experiment").hidden=false
// Evaluate first returns. Cache only the pre-gap history for each period.
// No observation inside or after the gap is used to choose 38 or 39.
const studies=["hold","velocity"],cases=[[39,51],[38,51],[46,51],[47,51],[38,60]]
const pre=studies.map(model=>Array.from({length:50},(_,i)=>{
 const hist=choose(observations(i+1,11).slice(0,40),"anchor",model)
 return {p:i+1,x:hist[38].x,y:hist[39].x,bad:hist.filter(r=>r.rank!==0).map(r=>r.k)}
}))
function probe(){
 const p=+$("probe-p").value,b=+$("return").value
 for(const id of ["probe-p","return"]){
  const el=$(id),s=el.value+(id==="return"?" (gap "+(b-40)+")":"")
  el.previousElementSibling.textContent=s
  el.setAttribute("aria-valuetext",id==="return"?"Frame "+b+", gap "+(b-40):el.value+" frames")
 }
 const buttons=[...$("replays").querySelectorAll("button")]
 buttons.forEach((el,i)=>el.setAttribute("aria-pressed",String(p===cases[i][0]&&b===cases[i][1])))
 const results=pre.map((set,j)=>set.map(r=>{
  const midpoint=403+2*(b%r.p)
  const margin=(x,y)=>y+j*(b-39)*(y-x)-midpoint
  const actual=margin(r.x,r.y),forced=margin(328+2*(38%r.p),334+2*(39%r.p))
  return {...r,midpoint,actual,forced,flip:(actual>0)!==(forced>0)}
 }))
 results.forEach((set,j)=>{
  let art=""
  const model=studies[j]
  for(let row=0;row<5;row++)art+=label(55,31+34*row,(10*row+1)+"–"+(10*row+10),"end",blue)
  set.forEach((r,i)=>{
   const x=64+31*(i%10),y=9+34*Math.floor(i/10),right=r.actual>0
   art+=`<rect x="${x}" y="${y}" width="27" height="26" rx="4" stroke="${r.flip?sun:"none"}" stroke-width="3" fill="${right?mint:"#324f6b"}"/>`
   art+=label(x+13.5,y+19,right?"R":"L","middle",right?"#0a2940":white)
   if(r.p===p)art+=line(x,y+30,x+27,y+30,white,3)
  })
  art+=label(64,195,"Marker period P increases →","start",blue)
  const swaps=set.filter(r=>r.flip).map(r=>r.p)
  const text=set.filter(r=>r.actual>0).length+" of 50 right on return. Branch changes at P = "+(swaps.join(", ")||"none")+"."
  graph(model+"-map",art,model+" at frame "+b+". "+text+" Read the full table for every period.")
  put(model+"-read",text)
 })
 const pair=results.map(s=>s[p-1])
 put("probe-title","P = "+p+" · first return "+b+" · mm")
 table("margins",[["Earlier wrong frames",...pair.map(r=>r.bad.join(", ")||"none")],
  ["Stored at 38",...pair.map(r=>r.x)],["Stored at 39",...pair.map(r=>r.y)],
  ["Return midpoint",...pair.map(r=>r.midpoint)],["Actual margin",...pair.map(r=>signed(r.actual))],
  ["Forced margin",...pair.map(r=>signed(r.forced))],["Branch changed",...pair.map(r=>r.flip?"Yes":"No")]])
 put("prior-report","At period "+p+", frame "+b+". "+pair.map((r,i)=>
   (i?"Velocity":"Hold")+" picks "+(r.actual>0?"right":"left")+
   (r.flip?" and switches with corrected history.":" both times.")).join(" "))
 if($("scan-log").open)table("scan-all",results[0].map((r,i)=>[r.p,...results.map(s=>{
   const q=s[i]
   return signed(q.actual)+" / "+signed(q.forced)+(q.bad.length?" *":"")
 })]))
 const command="python3 pipeline.py --scan --joined --space anchor --gap "+(b-40)
 put("scan-command",command+"\n"+command+" --model velocity")
}
function replay(i){
 $("probe-p").value=cases[i][0]
 $("return").value=cases[i][1]
 probe()
}
$("replays").querySelectorAll("button").forEach((btn,i)=>btn.addEventListener("click",()=>replay(i)))
for(const id of ["probe-p","return"])$(id).addEventListener("input",probe)
$("scan-log").addEventListener("toggle",probe)
replay(0)
$("history").hidden=false
})()
