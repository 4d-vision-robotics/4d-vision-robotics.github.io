// All probability masses are exact integers (at most 2^36). No external inputs.
(() => {
"use strict"
const $=id=>document.getElementById(id), put=(id,v)=>$(id).textContent=v
const ink="#eff7fd",cyan="#95dcff",mint="#91efce",sun="#ffbf86",grid="#517189"
const number=(n,d=4)=>(n>0?"+":"")+n.toFixed(d)
const label=(x,y,t,a="middle",c=ink)=>`<text x="${x}" y="${y}" fill="${c}" text-anchor="${a}">${t}</text>`
const line=(x,y,X,Y,color,width=1,dash="none")=>`<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`
const dot=(x,y,c,r=4)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#10273a" stroke-width="1.2"/>`
function graph(id,art,description){
 $(id).innerHTML=art
 $(id).setAttribute("aria-label",description)
}
function range(id,unit){
 const el=$(id),t=el.value+unit
 el.previousElementSibling.textContent=t
 el.setAttribute("aria-valuetext",t)
 return Number(el.value)
}
function rows(id,data){
 const body=$(id)
 body.replaceChildren()
 for(const row of data){
  const tr=body.insertRow()
  row.forEach((v,i)=>{
    const c=document.createElement(i?"td":"th")
    if(!i)c.scope="row"
    c.textContent=v
    tr.append(c)
  })
 }
}
const paperRows=Array.from($("published").rows,row=>[...row.cells].map(cell=>cell.textContent))
const cases=$("paper-choice")
for(const [i,r] of paperRows.entries())cases.add(new Option(r[0],String(i)))
function precision(){
 const gain=range("gain","%")
 const [paper,x,y]=paperRows[cases.selectedIndex]
 const [a,b]=$("reverse").checked?[y,x]:[x,y]
 // Use units of half a printed decimal place. Inputs in each pair use equal precision.
 const u=2*Number(a.replace(".","")),v=2*Number(b.replace(".",""))
 const lo=100*(v-u-2)/(u+1),mid=100*(v-u)/u,hi=100*(v-u+2)/(u-1)
 const verdict=100*(v-u+2)<=-gain*(u-1)?"Guaranteed":100*(v-u-2)>-gain*(u+1)?"Ruled out":"Unresolved"
 const show=x=>number(x,5)+"%"
 const reference=-gain
 const X=t=>42+312*(t-lo)/(hi-lo)
 let art=label(198,25,"Printed estimate "+show(mid),"middle",mint)
 art+=line(42,69,354,69,cyan,5)+line(42,55,42,83,ink,2)+line(354,55,354,83,ink,2)
 art+=line(X(mid),35,X(mid),66,mint,2)+dot(X(mid),69,mint,7)
 art+=label(12,106,show(lo),"start")+label(384,106,show(hi),"end")
 if(reference<lo||reference>hi){
   art+=label(198,139,(reference<lo?"← ":"")+"Cutoff "+reference+"% outside range"+(reference>hi?" →":""),"middle",sun)
 }else{
   art+=line(X(reference),49,X(reference),113,sun,2.6,"5 4")
   art+=label(198,139,"Dashed line · cutoff "+reference+"%","middle",sun)
 }
 const text=paper+". "+a+" to "+b+". Signed change "+show(mid)+". Rounding range "+show(lo)+" to "+show(hi)+"."
 graph("interval",art,text+" "+verdict+" for a reduction of at least "+gain+"%.")
 put("values",text)
 put("verdict",verdict)
 put("criterion","Reduction of at least "+gain+"%"+(gain===0?" (no increase)":"")+".")
 put("precision-command","python3 trials.py --paper --gain "+gain+($("reverse").checked?" --reverse":""))
}
for(const id of ["paper-choice","gain","reverse"])$(id).addEventListener("input",precision)
$("precision-reset").addEventListener("click",()=>{
 cases.selectedIndex=0
 $("reverse").checked=false
 $("gain").value=18
 precision()
})
precision()
$("precision").hidden=false

const presets=[[5,8,"episode",6],[5,8,"frame",6],[5,4,"frame",3],[1,0,"episode",1],[3,-8,"episode",6]]
const presetKeys=["length","last","unit","copies"]
const buttons=Array.from($("presets").querySelectorAll("button"))
function histogram(steps){
 let counts=new Map([[0,1]])
 for(const w of steps){
  const next=new Map()
  for(const [x,n] of counts)for(const y of [x+w,x-w])next.set(y,(next.get(y)||0)+n)
  counts=next
 }
 return counts
}
const sum=v=>v.reduce((a,b)=>a+b,0)
function orbit(steps,divisor,copies){
 const raw=Array.from({length:copies},()=>steps).flat()
 const hist=histogram(raw)
 const observed=Math.abs(sum(raw))
 const total=2**raw.length
 const extreme=sum([...hist].map(([x,n])=>Math.abs(x)>=observed?n:0))
 const masses=new Map()
 for(const [x,n] of hist)masses.set(Math.abs(x),(masses.get(Math.abs(x))||0)+n)
 const records=[...masses].sort((a,b)=>a[0]-b[0])
 return {total,extreme,p:extreme/total,records,divisor:divisor*copies}
}
function plotWeights(length,last,unit){
 const X=q=>45+(q-1)*42
 const Y=mm=>118-12*mm
 let art=label(16,22,"Mean B − A (mm)","start",cyan)
 for(const v of [-6,-3,0,3]){
  art+=line(45,Y(v),339,Y(v),v?grid:ink,v?1:1.6)
  art+=label(35,Y(v)+5,number(v,0),"end")
 }
 const a=(-20+last)/6,p=q=>(-20+last*q)/(5+q)
 art+=line(X(1),Y(a),X(8),Y(a),cyan,2.6,"6 4")
 for(let q=1;q<=8;q++){
  const x=X(q)
  if(q>1)art+=line(X(q-1),Y(p(q-1)),x,Y(p(q)),sun,2.7)
  art+=dot(x,Y(p(q)),sun,4)+label(x,219,q)
 }
 art+=line(X(length),40,X(length),202,ink,1.3,"3 5")
 const value=unit==="episode"?a:p(length)
 art+=dot(X(length),Y(value),mint,6.5)
 art+=label(339,244,"Length multiplier q","end")
 const desc="Episode mean "+number(a)+" mm. Frame mean "+number(p(length))+" mm at length "+length+"."
 graph("weight-plot",art,desc+" Frame mean from q = 1 to 8 goes from "+number(p(1))+" to "+number(p(8))+" mm.")
 put("weights",desc)
 rows("by-length",Array.from({length:8},(_,i)=>[i+1,number(a),number(p(i+1))]))
}
function plotTails(actual,naive,step,max){
 const X=s=>46+292*s/max,Y=y=>198-156*y
 let art=label(16,21,"Tail fraction","start",cyan)
 for(const y of [0,.25,.5,.75,1]){
   art+=line(46,Y(y),338,Y(y),grid)+label(39,Y(y)+5,y,"end")
 }
 for(const x of [0,max/2,max])art+=label(X(x),219,Number(x.toFixed(2)))
 for(const [data,c,dash] of [[actual,cyan,"none"],[naive,sun,"5 4"]]){
  let remaining=data.total,d="M46 "+Y(1)
  for(const [pos,n] of data.records){
   remaining-=n
   d+="H"+X(pos/data.divisor)+"V"+Y(remaining/data.total)
  }
  art+=`<path d="${d}" stroke="${c}" stroke-width="2.4" stroke-dasharray="${dash}" fill="none"/>`
 }
 art+=line(X(step),32,X(step),198,mint,1.8,"3 4")
 art+=dot(X(step),Y(actual.p),cyan,6.6)+dot(X(step),Y(naive.p),sun,4)
 art+=label(338,244,"Absolute cutoff (mm)","end")
 graph("tail-plot",art,"At absolute cutoff "+step.toFixed(4)+" mm the valid fraction is "+actual.p.toFixed(8)+". Independent row copies give "+naive.p.toFixed(8)+".")
}
const checks=[..."ABCDEF"].map(c=>$("swap-"+c))
const bits=(n,digits=3)=>n.toString(2).padStart(digits,"0")
const currentMask=()=>checks.reduce((acc,b)=>2*acc+Number(b.checked),0)
let sheet,selected
function arm(step){
 return step>0?"+"+step:String(step)
}
function sums(steps,mask){
 return steps.map((v,i)=>mask&(32>>i)?-v:v)
}
function chooseMask(mask){
 checks.forEach((b,i)=>b.checked=Boolean(mask&(32>>i)))
 selectCell()
}
function fillBoard(steps,w){
 const observed=sum(steps)
 sheet={steps,w,observed}
 const board=$("swap-board")
 const contents=Array.from({length:8},(_,y)=>[bits(y),...Array.from({length:8},(_,x)=>sum(sums(steps,y*8+x)))])
 rows("swap-board",contents)
 for(const row of board.rows){
  for(const cell of [...row.cells].slice(1)){
   const value=Number(cell.textContent),extreme=Math.abs(value)>=Math.abs(observed)
   cell.dataset.tail=String(extreme)
   cell.setAttribute("aria-label",value+(extreme?", in tail":", outside tail"))
   cell.textContent=value+(extreme?"·":"")
  }
 }
 selectCell()
}
function selectCell(){
 const {steps,w,observed}=sheet
 const mask=currentMask(),terms=sums(steps,mask),value=sum(terms)
 if(selected)selected.removeAttribute("aria-current")
 selected=$("swap-board").rows[mask>>3].cells[1+(mask&7)]
 selected.setAttribute("aria-current","true")
 const scroller=$("board").parentElement
 const box=selected.getBoundingClientRect(),rail=scroller.getBoundingClientRect()
 if(box.left<rail.left)scroller.scrollLeft+=box.left-rail.left
 if(box.right>rail.right)scroller.scrollLeft+=box.right-rail.right
 put("picked","Assignment "+(mask+1)+" of 64. Row "+bits(mask>>3)+", column "+bits(mask&7)+". "+
  "Sum "+arm(value)+". "+(Math.abs(value)>=Math.abs(observed)?"In the tail.":"Outside the tail."))
 put("addition","Terms in run order · "+terms.map(arm).join(", ")+". Divide by "+w+" for "+number(value/w)+" mm. Compare |"+value+"| with |"+observed+"|.")
}
checks.forEach(el=>el.addEventListener("input",selectCell))
$("invert").addEventListener("click",()=>chooseMask(63-currentMask()))
$("keep").addEventListener("click",()=>chooseMask(0))
$("next-swap").addEventListener("click",()=>chooseMask((currentMask()+1)%64))
function saveReview(){
 const value=id=>$(id).textContent
 const i=cases.selectedIndex
 const paper=$("published").rows[i].querySelector("a").getAttribute("href")
 const paperRefs=document.querySelectorAll('article a[href^="https://arxiv.org/html/"]')
 const source=paperRefs[Math.floor(i/2)]
 const notes=[
  "# What counts as one trial?",
  "",
  "## Published comparison",
  "",
  source.textContent+" · "+source.getAttribute("href"),
  "Seminar section · "+paper,
  value("values"),
  value("criterion")+" "+value("verdict")+" under nearest-unit rounding.",
  "Direction · "+($("reverse").checked?"B to A":"A to B"),
  "These bounds describe printed precision only. They supply no estimate of run-to-run variability.",
  "",
  "    "+value("precision-command"),
  "",
  "What alignment, sequence filters and raw paired observations would you need?",
  "",
  "## Synthetic robot exercise",
  "",
  "These six simulated episodes are independent of the published comparison above.",
  "Length multiplier "+$("length").value+", last difference "+$("last").value+" mm, target "+$("unit").value+".",
  value("weights"),
  value("frames")+". "+value("stat"),
  "Two-sided episode fraction "+value("fraction")+" = "+value("correct")+".",
  "Copies per run "+$("copies").value+". Independent-copy fraction "+value("naive")+" = "+value("wrong")+".",
  value("diagnosis"),
  "",
  "| Episode | Frames | A MAE | B MAE | B minus A | Mean omitting this run |",
  "|---|---:|---:|---:|---:|---:|",
  ...Array.from($("by-run").rows,r=>"| "+Array.from(r.cells,c=>c.textContent).join(" | ")+" |"),
  "",
  "Errors and means are in mm. Every pair has a measurement.",
  value("picked")+" "+value("addition"),
  "",
  "    "+value("run-command"),
  "    "+value("copy-command"),
  "",
  "The copy command requires sign_counts for two or more copies.",
  "",
  "Which population should receive equal weight? Which signs can be exchanged together? What collection would challenge your recommendation?",
  ""
 ]
 const a=document.createElement("a")
 const url=URL.createObjectURL(new Blob([notes.join("\n")],{type:"text/markdown;charset=utf-8"}))
 a.href=url
 a.download="paired-review.md"
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),3000)
 put("saved","Review prepared. Check your downloads for paired-review.md.")
}
$("save-review").addEventListener("click",saveReview)
function draw(){
 const q=range("length"," ×"),last=range("last"," mm"),copies=range("copies"," ×")
 const unit=$("unit").value
 buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String([q,last,unit,copies].every((v,j)=>v===presets[i][j]))))
 const diffs=[-6,-5,-4,-3,-2,last]
 const weights=[1,1,1,1,1,unit==="episode"?1:q]
 const steps=diffs.map((d,i)=>weights[i]*d),w=sum(weights),t=sum(steps),observed=t/w
 const actual=orbit(steps,w,1),naive=orbit(steps,w,copies)
 const fmt=x=>x.extreme+" / "+x.total
 plotWeights(q,last,unit)
 plotTails(actual,naive,Math.abs(observed),sum(steps.map(Math.abs))/w)
 put("effect",number(observed)+" mm")
 put("direction",observed<0?"B lower":observed>0?"A lower":"Equal means")
 put("correct",actual.p.toFixed(8))
 put("wrong",naive.p.toFixed(8))
 put("fraction",fmt(actual))
 put("naive",fmt(naive))
 const desc=copies===1?"With one copy, both procedures coincide.":"Giving copies independent signs is invalid. They came from the same six runs."
 put("diagnosis",desc)
 put("summary","For "+unit+" weighting, B − A is "+number(observed)+" mm. Episode signs give "+fmt(actual)+". The copy calculation gives "+fmt(naive)+".")
 put("frames",(20+4*q)+" paired frames · 6 episodes")
 put("stat","Weighted sum "+number(t,0)+" divided by "+w+". Each switch flips an entire episode.")
 rows("by-run",diffs.map((d,i)=>["ABCDEF"[i],i===5?4*q:4,11,11+d,number(d,0),number((t-steps[i])/(w-weights[i]),3)]))
 rows("support",actual.records.map(([v,n])=>[(v/w).toFixed(4),n,(v>=Math.abs(t)?"Yes":"No")]))
 fillBoard(steps,w)
 put("saved","")
 put("run-command","python3 trials.py --length "+q+" --last "+last+" --unit "+unit+" --drop")
 put("copy-command","python3 trials.py --length "+q+" --last "+last+" --unit "+unit+" --copies "+copies)
}
function pick(i){
 checks.forEach(el=>el.checked=false)
 presetKeys.forEach((id,j)=>$(id).value=presets[i][j])
 draw()
}
buttons.forEach((b,i)=>b.addEventListener("click",()=>pick(i)))
for(const id of presetKeys)$(id).addEventListener("input",draw)
pick(0)
$("analysis").hidden=false
$("note-actions").hidden=false
})()
