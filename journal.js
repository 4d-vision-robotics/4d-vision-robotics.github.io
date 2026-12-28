// Optional local rendering of a student's fixed-condition Markdown tables.
(() => {
"use strict"
const root=document.getElementById("record-reader")
if(!root)return
const {key,title,schema,plan,reviewSource}=JSON.parse(document.getElementById("record-schema").textContent)
const make=(tag,text,id)=>{
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 if(id)el.id=id
 return el
}
// Local files can have distinct opaque origins. Chrome may open a sibling .md
// in the same tab despite download. The HTML still exposes a direct, readable link.
if(location.protocol==="file:"){
 const files=[
  ['#record a[href$="-plan.md"]',plan,key+"-plan.md","text/markdown"],
  ['#debug a[download]',reviewSource,"review.py","text/plain"]
 ]
 for(const [selector,contents,name,type] of files)document.querySelector(selector).addEventListener("click",event=>{
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
  event.preventDefault()
  const a=make("a")
  a.href=URL.createObjectURL(new Blob([contents],{type:type+";charset=utf-8"}))
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 })
}
function parse(raw){
 if(raw.length>131072)throw Error("Use the original log under 128 KiB.")
 const lines=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n")
 if(lines[0].endsWith("Prediction sheet"))throw Error("This is a blank prediction sheet. Use the recorded --log file.")
 if(lines[0]!==title)throw Error("Choose the "+key+" lab record for this lesson.")
 const tables=lines.filter(s=>s.startsWith("|")&&!s.startsWith("|---"))
 if(tables.length!==schema.length)throw Error("An observation or header is missing or extra. Generate a fresh log.")
 const data=new Map()
 for(let i=0;i<schema.length;i++){
  const spec=schema[i],id=spec[0]
  const cells=tables[i].split("|")
  if(cells.shift()!==""||cells.pop()!==""||cells.length!==spec.length)throw Error("Check the column count at "+id+".")
  const values=cells.map((cell,j)=>{
   const text=cell.trim()
   if(spec[j]!==""){
    if(text!==spec[j])throw Error("Expected "+id+" with its original settings and column labels.")
    return text
   }
   // Enforce the known observation mask. In particular, a zero in place of
   // a missing observation would draw an invented detection in the gap.
   const frame=id.startsWith("F")?Number(id.slice(1)):-1
   const mustBeMissing=(key==="motion"&&id.endsWith("-i1")&&[4,6].includes(j))||
      (key==="tracks"&&[4,5].includes(frame)&&j>=3&&j<=6)||
      (key==="audit"&&frame>=0&&((frame%20!==0&&[3,5].includes(j))||
       (frame>=40&&frame<50&&[4,6].includes(j))))
   if(mustBeMissing){
    if(text!=="undefined")throw Error("Keep the missing measurement at "+id+", column "+(j+1)+".")
    return null
   }
   if(key==="motion"&&id.includes("-i")&&j===7){
    if(!["ignored","moving","static"].includes(text))throw Error("Check the decision at "+id+".")
    return text
   }
   if(key==="tracks"&&!id.startsWith("F")&&j>=8&&text==="none")return null
   if(text==="undefined"){
    if(key==="motion"&&!id.includes("-i")&&j>=11)return null
    throw Error("Unexpected missing result at "+id+".")
   }
   if(!/^[+-]?[0-9]+(?:[.][0-9]+)?$/.test(text)||!Number.isFinite(Number(text))||Math.abs(Number(text))>1e6)
    throw Error("Check the numeric value at "+id+", column "+(j+1)+".")
   return Number(text)
  })
  if(id!=="ID")data.set(id,values)
 }
 return data
}
const range=n=>Array.from({length:n},(_,i)=>i)
const seq=(prefix,nums)=>nums.map(x=>prefix+x)
const obs=(rows,ids,column)=>ids.map(id=>rows.get(id)[column])
const display=(x,digits=4)=>x===null?"missing":String(Number(x.toFixed(digits)))
function views(data){
 const tab=(name,ids,unit,columns,prompt,connect=false,reference=null)=>{
  const series=columns.map(([title,col])=>[title,typeof col==="number"?obs(data,ids,col):col])
  return {name,ids,unit,series,prompt,connect,reference}
 }
 if(key==="camera"){
  const rays=seq("R",[1,2,3,4,5]),boards=seq("B",[1,2,3,4,5])
  return [
   tab("Position after lifting",rays,"Position (m)",[["Camera X",4],["World X",6]],"Compare R2 with R3, then R1 with R5. Which change affects the world transform?"),
   tab("Focal fit",boards,"Focal length (px)",[["Fitted",4]],"Check the central perturbation against the original board. Compare the signed shift at each edge.",false,500),
   tab("Held-out projection",boards,"Projected u (px)",[["Test slope −0.4",8]],"B2 omits the leftmost observation. Compare its predicted pixel with the original measurement of 119 px.",false,119),
   tab("Retained targets",boards,"Pixel RMS (px)",[["At 500 px",6],["After fitting",7]],"An omitted row also changes which observations contribute to the reported RMS.")
  ]
 }
 if(key==="motion"){
  const z2=seq("Z2-",[0,2,4,8,12]),z25=seq("Z25-",[0,2,4,8,12])
  const ids=["Z2-i4","Z25-i4","R2-i4","R25-i4"]
  return [
   tab("False alarms by threshold",z2.map(v=>v.slice(3)),"False positives",[
    ["2 m",obs(data,z2,7)],["2.5 m",obs(data,z25,7)]],"Horizontal labels are thresholds in px. Compare false positives without changing the valid support."),
   tab("Recall by threshold",z2.map(v=>v.slice(3)),"Recall",[
    ["2 m",obs(data,z2,12)],["2.5 m",obs(data,z25,12)]],"Horizontal labels are thresholds in px. A low false alarm rate can hide missed motion."),
   tab("Precision by threshold",z2.map(v=>v.slice(3)),"Precision",[
    ["2 m",obs(data,z2,11)],["2.5 m",obs(data,z25,11)]],"A missing value can mean no positive calls. Report its denominator."),
   tab("Center of the table",ids,"Flow (px)",[["Observed",4],["Static",5]],"Only the last two settings are pure rotation. Check whether changing depth matters within that pair.")
  ]
 }
 if(key==="tracks"){
  const ids=seq("F",range(11))
  const reports=[["Hold",5],["Velocity",6]]
  return [
    tab("Inside the crossing",ids,"World x (m)",reports,"The plot breaks at missing detections. Step across the gap and compare the two choices.",true),
    tab("Evaluation labels",ids,"World x (m)",[["Pass",7],["Bounce",8]],"The labels describe two simulated histories. Never pass them to a predictor.",true),
    ...["pass","bounce","drift"].map((mode,i)=>tab(["Pass","Bounce","Drift"][i]+" · error by gap",seq(mode+"-",[0,2,4]),"MAE (m)",[["Hold",6],["Velocity",7]],"Each label ends with the gap length. Check coverage in the log before interpreting lower error."))
  ]
 }
 if(key==="drift"){
  const steps=[25,100,400],r=seq("P",[0,14,15,20])
  const counts=["N5-W2","N5-W8","N32-W16","N128-W16","N512-W16"]
  return [
    tab("Peak error",r,"Error (mm)",[["Before fix",2],["After fix",3]],"P0 has no fixes. Compare pre-fix and post-fix peaks in the other three schedules."),
    ...[0,2].map(bias=>tab("Bias "+bias+" mm per step",seq("B"+bias+"-N",steps),"Endpoint RMS (mm)",[["Uncentered",4],["Centered",5]],"N is the number of steps. The two quantities differ when the endpoint distribution has a nonzero mean.")),
    tab("Local to causal ratio",counts,"Fraction", [["Valid pairs",6]],"Labels show N/W. N counts tokens. W includes the current token. This ratio measures work only for an implementation that skips omitted scores.")
  ]
 }
 const periods=seq("P",range(50).map(i=>i+1))
 const stress=["dense","biased","moving","anchor","sparse bias","sparse slip","no gap"]
 const trace=["F0","F20","F39","F40","F49","F50","F59","F60","F100"]
 return [
  tab("Peak by period",periods,"Peak error (mm)",[["Visible peak",10]],"The line marks 30 mm. Use the unrounded results for the strict inequality and check all three criteria.",true,30),
  tab("Velocity by period",periods,"Velocity (mm/s)",[["Endpoint",12]],"Check absolute deviations from the target velocity, including equality at a boundary.",true,60),
  tab("Stress conditions",stress,"Error (mm)",[["MAE",9],["Peak",10]],"Compare a stress row with its matching dense or sparse control. Some labels are abbreviated on the axis."),
  tab("Sampled timestamps",trace,"Block x (mm)",[["Anchor",6],["Evaluation",7]],"These are selected timestamps, equally spaced for comparison. Use the CSV viewer for a full time axis and a submission plot.")
 ]
}
const cs=["#155f77","#b34a1f"]
function plot(spec,at){
 const {ids,series,unit,reference,connect}=spec
 const vals=series.flatMap(([,values])=>values.filter(v=>v!==null))
 if(reference!==null)vals.push(reference)
 let lo=Math.min(...vals),hi=Math.max(...vals)
 if(!vals.length){lo=0;hi=1}
 if(hi===lo){hi+=1;lo-=1}
 // Use a readable interval and label the reference exactly. A tick such
 // as 30.05 over a 30 mm decision boundary is misleading at phone scale.
 const target=(hi-lo)/3.5, factor=10**Math.floor(Math.log10(target))
 const step=unit==="False positives"&&hi-lo===8?2:[1,2,2.5,4,5,7.5,10].map(v=>v*factor)
    .reduce((a,b)=>Math.abs(Math.log(target/a))<Math.abs(Math.log(target/b))?a:b)
 const origin=reference??0
 const ticks=[]
 for(let k=Math.ceil((lo-origin)/step-1e-9);k<=Math.floor((hi-origin)/step+1e-9);k++){
  ticks.push(origin+k*step)
 }
 const pad=.11*(hi-lo)
 lo-=pad;hi+=pad
 const X=i=>94+320*i/(ids.length-1),Y=v=>225-175*(v-lo)/(hi-lo)
 const text=(x,y,s,anchor="middle")=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="#16364c">${s}</text>`
 const line=(x,y,X,Y,color,dash="none")=>`<line x1="${x}" x2="${X}" y1="${y}" y2="${Y}" stroke="${color}" stroke-width="1.4" stroke-dasharray="${dash}"/>`
 let a=text(14,24,unit,"start")
 for(const v of ticks){
  let tick=display(v,6)
  if(tick.length>6)tick=v.toExponential(1).replace("e+","e")
  a+=text(79,Y(v)+6,tick,"end")
  if(v!==reference)a+=line(94,Y(v),414,Y(v),"#c9d8df")
 }
 if(reference!==null)a+=line(94,Y(reference),414,Y(reference),"#50565d","7 5")
 a+=line(X(at),38,X(at),230,"#4e5f70","3 3")
 const short=ids.every(id=>id.length<=5)
 const labels=ids.length<=5&&short?range(ids.length):[0,Math.floor((ids.length-1)/2),ids.length-1]
 for(const i of labels)a+=text(X(i),255,ids[i].replace("sparse ","").replace("-W","/").replace(/^N/,"").slice(0,8))
 for(const [j,[name,values]] of series.entries()){
  const clr=cs[j]
  let markers="",d="",pen="M"
  for(const [i,v] of values.entries()){
   if(v===null){pen="M";continue}
   const x=X(i),y=Y(v)
   d+=pen+x+" "+y
   pen="L"
   markers+=j?`<rect x="${x-4}" y="${y-4}" width="8" height="8" fill="${clr}"/>`:
       `<circle cx="${x}" cy="${y}" r="${i===at?6:5}" fill="white" stroke="${clr}" stroke-width="2.8"/>`
  }
  if(connect)a+=`<path d="${d}" stroke="${clr}" stroke-width="2" fill="none"/>`
  a+=markers
 }
 return a
}
const group=make("div",null,"log-actions")
const picker=make("input",null,"log-file")
picker.type="file"
picker.accept=".md,.txt,text/markdown,text/plain"
const pLabel=make("label","Inspect a recorded Markdown file")
pLabel.htmlFor=picker.id
const info=make("p","Choose the completed --log file from this lesson. Tables are read locally. Nothing is uploaded or saved by this viewer.")
const clear=make("button","Clear","log-clear")
clear.type="button";clear.disabled=true
const status=make("p",null,"log-status")
status.setAttribute("role","status")
group.append(pLabel,info,picker,clear,status)
const panel=make("div",null,"log-plot")
panel.hidden=true
const list=make("select",null,"log-view")
const label=make("label","Comparison")
label.htmlFor=list.id
const chart=document.createElementNS("http://www.w3.org/2000/svg","svg")
chart.id="log-chart";chart.setAttribute("viewBox","0 0 480 268");chart.setAttribute("role","img")
const legend=make("p",null,"log-key"),prompt=make("p",null,"log-prompt")
const slider=make("input",null,"log-row")
slider.type="range";slider.min="0"
const rangeLabel=make("label","Inspect a row")
rangeLabel.htmlFor=slider.id
const result=make("p",null,"log-result")
result.setAttribute("role","status")
const details=make("details")
const table=make("table",null,"log-table")
const caption=table.createCaption()
const head=table.createTHead(),body=table.createTBody()
details.append(make("summary","Read all plotted values"),table)
panel.append(label,list,chart,legend,rangeLabel,slider,result,prompt,details)
const analysis=make("details",null,"log-review")
analysis.hidden=true
function inspectRecord(data){
 const rows=window.measurementReview(key,data)
 const problems=rows.reduce((n,r)=>n+r.failed.length,0)
 const count=rows.reduce((n,r)=>n+r.count,0)
 const heading=make("summary",count+" consistency checks · "+(problems?problems+" to review":"no conflict found"))
 analysis.replaceChildren(heading)
 analysis.hidden=false
 analysis.open=problems>0
 analysis.dataset.warnings=String(problems)
 const guidance=make("p","These checks compare reported values with each other. Consistent measurements can still reflect the wrong model. Reproduce each flagged row in the original program before editing it.")
 analysis.append(guidance)
 for(const {name,note,count,failed} of rows){
  const item=make("div")
  item.append(make("strong",name+" · "+(count-failed.length)+" / "+count+" consistent"))
  if(failed.length)item.append(make("p","Inspect "+failed.join(", ")+"."))
  item.append(make("p",note))
  if(failed.length)item.className="needs-review"
  analysis.append(item)
 }
 if(problems===1)return "One consistency check needs review."
 if(problems>1)return problems+" consistency checks need review."
 return "No conflict found. Check one row independently before drawing conclusions."
}
root.append(group,analysis,panel)
let ticket=0,options=[]
function cursor(){
 const spec=options[list.selectedIndex]
 if(!spec)return
 const i=Number(slider.value)
 const text=spec.ids[i]+" · "+spec.series.map(([key,values])=>key+" "+display(values[i],6)).join(", ")
 chart.innerHTML=plot(spec,i)
 chart.setAttribute("aria-label",spec.name+" · "+spec.unit+". "+text+". "+spec.prompt)
 slider.setAttribute("aria-valuetext",text)
 result.textContent=text+" · "+spec.unit
}
function render(){
 const spec=options[list.selectedIndex]
 if(!spec)return
 slider.max=String(spec.ids.length-1);slider.value="0"
 legend.textContent=spec.series.map(([name],i)=>(i?"Orange squares · ":"Blue rings · ")+name).join(". ")+
  (spec.reference===null?"":". Dashed horizontal line · "+spec.reference)+"."
 prompt.textContent=spec.prompt
 head.replaceChildren();body.replaceChildren()
 caption.textContent=spec.name+" · "+spec.unit
 const tr=head.insertRow()
 for(const name of ["Row",...spec.series.map(([name])=>name)]){
  const th=make("th",name);th.scope="col";tr.append(th)
 }
 spec.ids.forEach((id,i)=>{
  const r=body.insertRow(),th=make("th",id)
  th.scope="row";r.append(th)
  for(const [,v] of spec.series)r.insertCell().textContent=display(v[i],6)
 })
 cursor()
}
function reset(){
 analysis.hidden=true
 analysis.open=false
 analysis.replaceChildren()
 delete analysis.dataset.warnings
 options=[]
 list.replaceChildren()
 chart.replaceChildren()
 chart.removeAttribute("aria-label")
 slider.removeAttribute("aria-valuetext")
 caption.textContent="";head.replaceChildren();body.replaceChildren()
 for(const node of [legend,prompt,status,result])node.textContent=""
 panel.hidden=true
 details.open=false
 clear.disabled=true
}
picker.addEventListener("change",async()=>{
 const file=picker.files[0]
 if(!file)return
 const id=++ticket
 reset()
 clear.disabled=false
 status.textContent="Reading the selected file…"
 try{
  if(file.size>131072)throw Error("Use the original log under 128 KiB.")
  const raw=await file.text()
  if(id!==ticket)return
  const data=parse(raw)
  const reviewMessage=inspectRecord(data)
  options=views(data)
  for(const view of options)list.add(new Option(view.name,view.name))
  panel.hidden=false
  render()
  status.textContent=data.size+" rows loaded. "+reviewMessage
 }catch(error){
  if(id!==ticket)return
  reset()
  picker.value=""
  status.textContent=error.message
 }
})
clear.addEventListener("click",()=>{ticket++;reset();picker.value="";picker.focus();status.textContent="Record cleared."})
list.addEventListener("change",render)
slider.addEventListener("input",cursor)
})()

// Use the exact outputs generated by the offline Python demonstration.
;(() => {
"use strict"
const get=id=>document.getElementById(id)
if(!get("rel-data"))return
const {modes,metric,unit,source}=JSON.parse(get("rel-data").textContent)
const controls=get("rel-template")
controls.replaceWith(controls.content.cloneNode(true))
const picker=get("rel-case"),reveal=get("rel-reveal"),chart=get("rel-chart")
const colors=["#145979","#a13d13"]
let mode=0,show=false
const fmt=x=>String(+x.toFixed(2)).replace("-","−")
function paint(){
 const [rule,rows]=modes[mode],j=+picker.value
 const [a,b,want,observed]=rows[j]
 const code="AB"[mode]+j
 get("rel-rule").textContent=rule
 get("rel-index").textContent="= "+j
 picker.setAttribute("aria-valuetext",code+" of "+"AB"[mode]+"0 through "+"AB"[mode]+"8")
 for(const [i,id] of ["rel-a","rel-b"].entries())get(id).setAttribute("aria-pressed",String(mode===i))
 reveal.setAttribute("aria-pressed",String(show))
 reveal.textContent=show?"Hide flawed program":"Show flawed program"
 const domain=rows.flatMap(row=>row.slice(2))
 const lo=Math.floor(Math.min(0,...domain)),hi=Math.ceil(Math.max(0,...domain))
 const x=i=>76+i*33
 const y=v=>159-113*(v-lo)/(hi-lo||1)
 const line=(x1,y1,x2,y2,c,sw=1)=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" stroke-width="'+sw+'"/>'
 const label=(x,y,s,c="#15334a",a="middle")=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+a+'">'+s+'</text>'
 let drawing='<rect x="'+(x(j)-13)+'" y="34" width="26" height="159" rx="4" fill="#dcefe9"/>'
 for(const v of new Set([lo,0,hi])){
   drawing+=line(66,y(v),348,y(v),v===0?"#7792a1":"#bdcdd0")
   drawing+=label(60,y(v)+5,fmt(v),"#294454","end")
 }
 for(let i=0;i<9;i++)drawing+=label(x(i),186,i)
 for(let c=0;c<=(show?1:0);c++){
   const color=colors[c],offset=c?180:20
   const mark=(a,b)=>c?'<rect x="'+(a-4)+'" y="'+(b-4)+'" width="8" height="8" fill="'+color+'"/>':
       '<circle cx="'+a+'" cy="'+b+'" r="6" stroke="'+color+'" stroke-width="2.4" fill="white"/>'
   drawing+=mark(offset,16)+label(offset+13,21,c?"Flawed":"Required",color,"start")
   const points=rows.map((r,i)=>x(i)+","+y(r[c+2])).join(" ")
   drawing+='<polyline points="'+points+'" fill="none" stroke-width="2.3" stroke="'+color+'" '+(c?'stroke-dasharray="6 4"':'')+'/>'
   rows.forEach((r,i)=>{drawing+=mark(x(i),y(r[c+2]))})
 }
 chart.innerHTML=drawing
 const suffix=unit==="count"?"":" "+unit
 const head=code+" · Required change "+fmt(want)+suffix+"."
 const foot=show?" Flawed program "+fmt(a)+" → "+fmt(b)+". Change "+fmt(observed)+suffix+". "+
    (Math.abs(want-observed)<.0001?"This case misses the defect.":"This case exposes the defect."):" Predict what the flawed program will do."
 get("rel-reading").textContent=head+foot
 chart.setAttribute("aria-label",metric+" by case index, 0 through 8. "+head+foot+" Full values follow in the tables.")
}
picker.addEventListener("input",paint)
for(const [i,id] of ["rel-a","rel-b"].entries())get(id).addEventListener("click",()=>{
 if(mode!==i)show=false
 mode=i
 paint()
})
reveal.addEventListener("click",()=>{show=!show;paint()})
if(location.protocol==="file:")get("relations").querySelector("a[download]").addEventListener("click",e=>{
 if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
 e.preventDefault()
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([source],{type:"text/plain;charset=utf-8"}))
 a.download="relations.py"
 document.body.append(a)
 a.click()
 a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
})
paint()
get("rel-tools").hidden=false
function openFromLink(){
 if(location.hash==="#relations")get("relations").open=true
}
window.addEventListener("hashchange",openFromLink)
openFromLink()
})()
