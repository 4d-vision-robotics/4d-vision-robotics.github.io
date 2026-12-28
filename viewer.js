(() => {
"use strict"
const $=id=>document.getElementById(id)
const fmt=(x,n=3)=>x===null?"—":Number(x.toFixed(n)).toString()
const tickText=(v,n)=>{
 const s=fmt(v,n)
 if(s.length<=6)return s
 return Number(v).toExponential(0).replace("e+","e")
}
const heads="k,center,table_u,block_u,z,camera,pose,"
const style={
 truth:["Reference","#d0deee","7 4"],camera:["Camera","#ffad73",""],
 pose:["Pose","#77dafa","3 3"],anchor:["Anchor","#98f0bb","11 3 2 3"]
}
let data=[],methods=[],generation=0

function parse(text){
 const rows=text.replace(/^\uFEFF/,"").trimEnd().split(/\r?\n/)
 const header=rows.shift()
 if(![heads+"truth_for_evaluation",heads+"anchor,truth_for_evaluation"].includes(header))
    throw new Error("Expected the unmodified audit.py header.")
 const fields=header.split(",")
 if(rows.length!==101)throw new Error("Expected 101 observations.")
 return rows.map((row,k)=>{
    const values=row.split(","),rec={}
    const fail=message=>{throw new Error("Frame "+k+" · "+message)}
    if(values.length!==fields.length)fail("Unexpected column count.")
    fields.forEach((key,i)=>{
       const val=values[i].trim()
       if(!val&&["table_u","block_u","camera","pose","anchor"].includes(key)){rec[key]=null;return}
       if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(val)||!Number.isFinite(Number(val))||Math.abs(Number(val))>1e5)
           fail("Invalid numeric field "+key+".")
       rec[key]=Number(val)
    })
    if(rec.k!==k)fail("Frames must be consecutive from 0 to 100.")
    if(rec.z<=0)fail("Depth must be positive.")
    for(const col of ["block_u","table_u"]){
       if(rec[col]!==null&&(rec[col]<0||rec[col]>=640))fail("Pixel lies outside the image.")
    }
    if(rec.block_u===null&&["camera","pose","anchor"].some(name=>rec[name]!=null))fail("An estimate was reported for a hidden block.")
    rec.truth=rec.truth_for_evaluation
    return rec
 })
}
function score(rows,name){
 const valid=rows.filter(row=>row[name]!==null)
 if(!valid.length)return {mae:null,peak:null,n:0,v:null}
 const first=valid[0],last=valid[valid.length-1]
 const errors=valid.map(row=>Math.abs(row[name]-row.truth)*1000)
 return {mae:errors.reduce((a,b)=>a+b,0)/valid.length,peak:Math.max(...errors),n:valid.length,
         v:valid.length>1?10000*(last[name]-first[name])/(last.k-first.k):null}
}
function showMetrics(){
 $("metrics").querySelector("tbody").innerHTML=methods.map(m=>{
   const s=score(data,m)
   return "<tr>"+[style[m][0],fmt(s.mae),fmt(s.peak),s.n,fmt(s.v)].map(t=>"<td>"+t+"</td>").join("")+"</tr>"
 }).join("")
 const common=data.filter(row=>methods.every(name=>row[name]!==null))
 let message="Shared observations · "+common.length+"/101. MAE over those frames · "+methods.map(m=>style[m][0]+" "+fmt(score(common,m).mae)+" mm").join(", ")+"."
 if(methods.includes("anchor")){
    const s=score(data,"anchor")
    const met=s.n/101>=.9&&s.peak!==null&&Math.round(s.peak*1e6)<30000000&&s.v!==null&&Math.round(Math.abs(s.v-60)*1e6)<5000000
    message+=met?" Anchor meets all three scenario targets.":" Anchor falls short of at least one scenario target."
 }else message+=" To compare your correction, export with --anchor after completing the starter."
 $("report").textContent=message
 const names=["truth",...methods]
 $("table").querySelector("thead").innerHTML="<tr><th>k</th>"+names.map(m=>"<th>"+style[m][0]+"</th>").join("")+"</tr>"
 $("table").querySelector("tbody").innerHTML=data.map(row=>"<tr><td>"+row.k+"</td>"+names.map(m=>"<td>"+fmt(row[m],4)+"</td>").join("")+"</tr>").join("")
}
function markerAudit(){
 const selected=Number($("frame").value),survey=Number($("survey").value)
 const fixes=data.filter(row=>row.table_u!==null).map(row=>{
   const x=(row.table_u-320)*row.z/500+row.center
   return {...row,x,e:1000*(x-survey)}
 })
 const current=fixes.filter(r=>r.k<=selected)
 const last=current[current.length-1],prior=current[current.length-2]
 const prev=fixes.filter(r=>r.k<selected).pop(),next=fixes.find(r=>r.k>selected)
 for(const [id,target] of [["prev-fix",prev],["next-fix",next]]){
   const button=$(id)
   button.disabled=!target
   button.onclick=()=>{
     if(!target)return
     $("frame").value=target.k
     draw()
     if(button.disabled)$(id==="prev-fix"?"next-fix":"prev-fix").focus({preventScroll:true})
   }
 }
 const lo=Math.min(0,...fixes.map(r=>r.e)),hi=Math.max(0,...fixes.map(r=>r.e))
 const range=Math.max(10,hi-lo),mid=(lo+hi)/2
 const X=k=>74+4.48*k,Y=e=>130-(e-mid)*164/range
 const lines=['<rect width="550" height="275" fill="#eff4f5"/>',
    '<text x="15" y="24">Marker error (mm)</text><text x="525" text-anchor="end" y="24">Time (s)</text>']
 for(let i=0;i<=4;i++){
   const tick=mid+range*(i/4-.5)
   lines.push(`<path d="M74 ${Y(tick)} h448" stroke="#c0d0d6"/><text x="65" text-anchor="end" y="${Y(tick)+5}">${tickText(tick,1)}</text>`)
 }
 for(let k=0;k<=100;k+=20)lines.push(`<text x="${X(k)}" text-anchor="middle" y="251">${k/10}</text>`)
 lines.push(`<path d="M74 ${Y(0)} h448" stroke="#5c7689"/><path d="M${X(selected)} 35 V226" stroke="#584134" stroke-dasharray="5 3"/>`)
 for(const f of fixes){
   lines.push(`<circle cx="${X(f.k)}" cy="${Y(f.e)}" r="${f===last?6:3}" fill="${f===last?"#a33d13":"#165372"}"/>`)
 }
 $("fix-chart").innerHTML=lines.join("")
 $("fix-rows").innerHTML=fixes.map(r=>"<tr>"+[r.k,fmt(r.table_u),fmt(r.x,5),fmt(r.e),r.block_u===null?"No":"Yes"].map(t=>"<td>"+t+"</td>").join("")+"</tr>").join("")
 let report=fixes.length+" updates. Cursor at frame "+selected+". "
 if(!last)report+="No earlier or current marker measurement."
 else{
   report+="Latest update at "+last.k+" ("+(selected-last.k)+" frames ago). Signed marker error "+fmt(last.e)+" mm. Block "+(last.block_u===null?"hidden":"visible")+" at that update. "
   if(prior){
     const measured=last.table_u-prior.table_u
     report+="From frame "+prior.k+" to "+last.k+", observed flow "+fmt(measured)+" px. "
     if(Math.abs(last.z-prior.z)<1e-10){
       const expected=-500*(last.center-prior.center)/last.z
       report+="Static prediction "+fmt(expected)+" px. Residual "+fmt(measured-expected)+" px."
     }else report+="Different depths. The constant-depth prediction does not apply."
   }else report+="A second measurement is needed to compare flows."
 }
 document.querySelector(".fix-status").textContent=report
}
function draw(){
 markerAudit()
 const error=document.querySelector('[name="mode"]:checked').value==="error"
 const selected=Number($("frame").value)
 const names=["truth",...methods]
 const value=(row,m)=>row[m]===null?null:error?(row[m]-row.truth)*1000:row[m]
 const values=data.flatMap(row=>names.map(m=>value(row,m))).filter(v=>v!==null)
 const lo=Math.min(0,...values),hi=Math.max(0,...values)
 const margin=Math.max((hi-lo)*.08,.001)
 const X=k=>74+4.48*k,Y=v=>269-(v-lo+margin)*205/(hi-lo+2*margin)
 const tag=(n,a,b="")=>"<"+n+" "+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(" ")+">"+b+"</"+n+">"
 const line=(x1,y1,x2,y2,stroke,dash="",width=1)=>tag("line",{x1,y1,x2,y2,stroke,"stroke-width":width,"stroke-dasharray":dash})
 const label=(x,y,s,fill="#c7d7e5",anchor="middle")=>tag("text",{x,y,fill,"text-anchor":anchor},s)
 let g=tag("rect",{x:0,y:0,width:550,height:345,fill:"#0e2032"})
 g+=label(18,27,error?"Signed position error (mm)":"World position (m)","#f2f6fa","start")+label(525,27,"Time (s)","#bfd4e2","end")
 for(const row of data)if(row.block_u===null)g+=tag("rect",{x:X(row.k)-2.25,y:50,width:4.6,height:226,fill:"#3a4958"})
 for(let i=0;i<=4;i++){
    const v=lo+(hi-lo)*i/4
    if(hi===lo&&i)break
    g+=line(74,Y(v),522,Y(v),"#41586b")+label(65,Y(v)+5,tickText(v,error?1:3),"#c4d9e6","end")
 }
 for(let k=0;k<=100;k+=20)g+=label(X(k),298,k/10)
 g+=line(X(selected),48,X(selected),277,"#eee","4 5")
 names.forEach((m,j)=>{
   const [name,color,dash]=style[m]
   let path="",seen=false
   data.forEach((row,i)=>{
      const val=value(row,m)
      if(val===null){seen=false;return}
      path+=(seen?"L":"M")+X(i)+" "+Y(val)+" "
      if(i===selected||(!seen&&(i===100||value(data[i+1],m)===null)))g+=tag("circle",{cx:X(i),cy:Y(val),r:4,fill:color})
      seen=true
   })
   g+=tag("path",{d:path,fill:"none",stroke:color,"stroke-width":2.6,"stroke-dasharray":dash})
   const x=17+j*135
   g+=line(x,325,x+24,325,color,dash,3)+label(x+30,330,name,color,"start")
 })
 $("chart").innerHTML=g
 $("frame").previousElementSibling.textContent=selected+" / 100"
 $("frame").setAttribute("aria-valuetext","Frame "+selected+", "+fmt(selected/10)+" seconds")
 $("plot").querySelector(".status").textContent=names.map(m=>style[m][0]+" "+fmt(value(data[selected],m),4)).join(" · ")+(error?" (mm)":" (m)")
}
function show(rows,message,example=false,name=""){
 data=rows
 methods=Object.hasOwn(data[0],"anchor")?["camera","pose","anchor"]:["camera","pose"]
 $("notice").className="good"
 $("notice").textContent=message
 $("save").disabled=false
 showMetrics()
 draw()
 startPair(name,example)
}
function reset(){
 generation++
 $("picker").value=""
 const rows=Array.from({length:101},(_,k)=>{
   const truth=.1+.006*k,visible=k<40||k>=50
   return {k,truth,z:2,center:.006*k,table_u:k%20===0?420-k:null,block_u:visible?345+.5*k:null,camera:visible?truth-.004*k:null,pose:visible?truth+.002*k:null}
 })
 $("survey").value="0.4"
 $("frame").value=50
 show(rows,"Built-in example · two baselines, marker updates every 20 frames and a one-second block occlusion.",true)
}
$("picker").addEventListener("change",async e=>{
 const file=e.target.files[0]
 if(!file)return
 const turn=++generation
 try{
   if(file.size>256*1024)throw new Error("File exceeds 256 KB.")
   const data=parse(await file.text())
   if(turn===generation)show(data,"Loaded "+file.name+" locally. No file was sent.",false,file.name)
 }catch(err){
   if(turn!==generation)return
   $("notice").className="bad"
   $("notice").textContent=err.message+" The previous plot is unchanged."
   $("picker").value=""
 }
})
$("save").addEventListener("click",()=>{
 const clone=$("chart").cloneNode(true)
 clone.removeAttribute("xmlns")
 clone.setAttribute("width","1100")
 clone.setAttribute("height","690")
 clone.setAttribute("font-family","monospace")
 clone.setAttribute("font-size","14")
 const error=document.querySelector('[name="mode"]:checked').value==="error"
 const title=error?"Signed block position error in millimeters":"World block position in meters"
 clone.setAttribute("aria-label",title+" versus time in seconds")
 const desc=document.createElementNS("http://www.w3.org/2000/svg","desc")
 desc.textContent="Synthetic workbench trial. Shading marks missing block observations. "+$("plot").querySelector(".status").textContent+" at frame "+$("frame").value+"."
 const heading=document.createElementNS("http://www.w3.org/2000/svg","title")
 heading.textContent=title
 clone.prepend(heading,desc)
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)],{type:"image/svg+xml"}))
 const link=document.createElement("a")
 link.href=url
 link.download="workbench-"+document.querySelector('[name="mode"]:checked').value+".svg"
 link.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
})
$("survey").addEventListener("change",markerAudit)
$("reset").addEventListener("click",reset)
$("frame").addEventListener("input",draw)
document.querySelector("fieldset").addEventListener("change",draw)
// Compare two complete time grids. Preserve blanks independently on each side.
let alt=[],nameA="",nameB="",pairTicket=0,pairSummary
const eps=1e-6
const digits=x=>x===null?"—":fmt(x,3)
const signed=x=>x===null?"—":(x>.0005?"+":"")+digits(x)
const methodName=m=>style[m][0]
function listMethods(id,rows,selected){
 const select=$(id)
 const names=Object.hasOwn(rows[0],"anchor")?["camera","pose","anchor"]:["camera","pose"]
 select.replaceChildren(...names.map(k=>new Option(methodName(k),k)))
 select.value=names.includes(selected)?selected:"pose"
}
function setB(rows,name,method){
 alt=rows
 nameB=name
 $("pair-source").textContent="A · "+nameA+"   /   B · "+nameB
 listMethods("pair-b",rows,method)
 $("pair-notice").className=""
 $("pair-notice").textContent="Comparison ready. Read negative changes as lower error in B."
 $("pair-live").hidden=false
 refreshPair()
}
function startPair(name,example){
 pairTicket++
 nameA=example?"Built-in, gap 10":name
 $("pair-file").value=""
 $("pair-frame").value=50
 $("pair-cost").value=150
 listMethods("pair-a",data,"pose")
 if(example){
   const short=data.map(r=>r.k<40?r:{...r,block_u:null,camera:null,pose:null})
   setB(short,"Built-in, gap 61","pose")
 }else setB(data,"Same run as A",methods.includes("anchor")?"anchor":"camera")
}
function refreshPair(){
 const a=$("pair-a").value,b=$("pair-b").value
 const rows=data.map((r,k)=>{
   const s=alt[k]
   const x=r[a]===null?null:Math.abs(r[a]-r.truth)*1000
   const y=s[b]===null?null:Math.abs(s[b]-s.truth)*1000
   return {k,x,y,d:x===null||y===null?null:y-x}
 })
 const stats=(arr,key)=>{
   const values=arr.map(r=>r[key]).filter(v=>v!==null)
   const n=values.length,sum=values.reduce((u,v)=>u+v,0)
   return {n,sum,m:n?sum/n:null}
 }
 const common=rows.filter(r=>r.d!==null)
 const A=stats(rows,"x"),B=stats(rows,"y"),C=stats(common,"x"),D=stats(common,"y")
 const n=common.length,better=common.filter(r=>r.d < -eps).length,worse=common.filter(r=>r.d>eps).length
 const raw=A.n&&B.n?B.m-A.m:null
 const paired=n?D.m-C.m:null
 pairSummary={rows,A,B,a,b}
 const cell=(row,kind,value)=>{
   const el=document.createElement(kind)
   if(kind==="th")el.scope="row"
   el.textContent=value
   row.append(el)
 }
 const list=$("pair-table").tBodies[0]
 list.replaceChildren()
 for(const [title,x,y,z] of [["Count",A.n,B.n,B.n-A.n],["Own frames",A.m,B.m,raw],["Shared · "+n,C.m,D.m,paired]]){
   const tr=list.insertRow()
   cell(tr,"th",title)
   for(const v of [digits(x),digits(y),signed(z)])cell(tr,"td",v)
 }
 const tbl=$("pair-values").tBodies[0]
 tbl.replaceChildren()
 for(const r of rows){
   const tr=tbl.insertRow()
   cell(tr,"th",r.k)
   for(const v of [digits(r.x),digits(r.y),signed(r.d)])cell(tr,"td",v)
 }
 let story=""
 if(!n)story="The two methods share no reported frames. Their paired difference is undefined. Missing entries are shown as dashes."
 else{
   story="Own-frame change "+signed(raw)+" mm. Restricting A to shared frames contributes "+signed(C.m-A.m)+" mm, switching methods or runs contributes "+signed(paired)+" mm on those frames, and expanding B to its own frames contributes "+signed(B.m-D.m)+" mm."
   if(better+worse===0)story+=" All shared absolute errors agree within tolerance."
   else if(Math.abs(paired)<=eps)story+=" Gains and losses cancel on average. Inspect individual frames."
 }
 $("pair-story").textContent=story
 $("pair-counts").textContent="Shared "+n+" · B lower "+better+" · B higher "+worse+" · Tied "+(n-better-worse)+". A only "+(A.n-n)+" · B only "+(B.n-n)+" · Neither "+(101-A.n-B.n+n)+"."
 $("pair-download").textContent=""
 drawPair()
 drawPrice()
}
const pLine=(x,y,u,v,c="#47617a",width=1,dash="")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
const pLabel=(x,y,s,anchor="middle",c="#d4e5f0")=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>'
const pDot=(x,y,c,r=3)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
function drawPair(){
 const {rows}=pairSummary,k=Number($("pair-frame").value)
 const limit=Math.max(1,...rows.map(r=>Math.abs(r.d??0)))
 const X=i=>104+4.54*i,Y=v=>108-56*v/limit
 let g=pLabel(10,24,"B − A (mm)","start")+pLabel(578,24,"Frame","end")
 for(const d of [limit,0,-limit])g+=pLine(102,Y(d),561,Y(d))+pLabel(91,Y(d)+6,tickText(d,1),"end")
 for(const t of [0,25,50,75,100])g+=pLabel(X(t),264,t)
 for(const [label,y] of [["A",199],["B",226]])g+=pLabel(90,y+6,label,"end")+pLine(102,y,561,y,"#2f4d66",13)
 for(const r of rows){
   const x=X(r.k)
   if(r.x!==null)g+=pLine(x,192,x,206,"#83ceff",4.6)
   if(r.y!==null)g+=pLine(x,219,x,233,"#90e6c5",4.6)
   if(r.d===null)continue
   if(Math.abs(r.d)<=eps)g+=pDot(x,Y(0),"#e0e8f1",1.9)
   else g+=pLine(x,Y(0),x,Y(r.d),r.d>0?"#ffac72":"#90e6c5",3)
 }
 g+=pLine(X(k),38,X(k),238,"#fff",2,"4 4")
 if(rows[k].d!==null)g+=pDot(X(k),Y(rows[k].d),"#fff",5)
 $("pair-plot").innerHTML=g
 const r=rows[k],read=x=>x===null?"missing":digits(x)+" mm"
 const msg="Frame "+k+" · A "+read(r.x)+" · B "+read(r.y)+" · "+(r.d===null?"No paired difference.":"B − A "+signed(r.d)+" mm.")
 $("pair-frame-number").textContent=k+" / 100"
 $("pair-frame").setAttribute("aria-valuetext",msg)
 $("pair-observation").textContent=msg
}
function drawPrice(){
 const {A,B}=pairSummary,cost=Number($("pair-cost").value)
 const value=(s,x)=>(s.sum+(101-s.n)*x)/101
 const end=Math.max(value(A,400),value(B,400),1)
 const X=x=>105+1.13*x,Y=v=>217-160*v/end
 const cross=A.n===B.n?null:(A.sum-B.sum)/(A.n-B.n)
 let g=pLabel(10,24,"Mean loss (mm)","start")+pLabel(580,24,"A solid · B dashed","end")
 for(const d of [0,end/2,end])g+=pLine(105,Y(d),557,Y(d))+pLabel(94,Y(d)+6,tickText(d,1),"end")
 for(const t of [0,100,200,300,400])g+=pLabel(X(t),244,t)
 g+=pLabel(330,278,"Cost per missing frame (mm)")
 for(const [series,color,dash] of [[A,"#83ceff",""],[B,"#ffad75","12 7"]]){
   g+=pLine(X(0),Y(value(series,0)),X(400),Y(value(series,400)),color,4,dash)
   g+=pDot(X(cost),Y(value(series,cost)),color,6)
 }
 g+=pLine(X(cost),40,X(cost),221,"#fff",2,"4 5")
 $("pair-loss").innerHTML=g
 $("pair-price").textContent=cost+" mm"
 $("pair-cost").setAttribute("aria-valuetext",cost+" millimeters per missing report")
 const x=value(A,cost),y=value(B,cost)
 $("pair-costs").textContent="A "+digits(x)+" mm · B "+digits(y)+" mm · "+(Math.abs(y-x)<=eps?"Equal loss at this cost.":(x<y?"A":"B")+" has lower loss at this cost.")
 let msg
 if(cross===null)msg=Math.abs(x-y)<=eps?"The two lines coincide at all costs.":"Counts match. Changing the cost cannot reverse the ranking."
 else if(cross < -eps)msg="The lines cross at "+digits(cross)+" mm, outside the nonnegative cost range."
 else msg="Equal loss at "+digits(Math.max(0,cross))+" mm per missing report. "+(cross>400?"The crossing is outside this plot. ":"")+(A.n>B.n?"B":"A")+" loses more per unit increase in cost because it reports fewer frames."
 $("pair-crossing").textContent=msg
}
$("pair-file").addEventListener("change",async e=>{
 const file=e.target.files[0]
 if(!file)return
 const ticket=++pairTicket
 try{
   if(file.size>256*1024)throw Error("File exceeds 256 KB.")
   const rows=parse(await file.text())
   if(ticket!==pairTicket)return
   const mismatch=rows.find((r,k)=>Math.abs(r.truth-data[k].truth)>1e-9)
   if(mismatch)throw Error("Reference mismatch at frame "+mismatch.k+".")
   setB(rows,file.name,Object.hasOwn(rows[0],"anchor")?"anchor":"pose")
 }catch(err){
   if(ticket!==pairTicket)return
   $("pair-file").value=""
   $("pair-notice").className="bad"
   $("pair-notice").textContent=err.message+" Previous comparison retained."
 }
})
$("pair-same").addEventListener("click",()=>{
 pairTicket++
 $("pair-file").value=""
 setB(data,"Same run as A",methods.includes("anchor")?"anchor":"camera")
})
$("pair-demo").addEventListener("click",reset)
for(const id of ["pair-a","pair-b"])$(id).addEventListener("change",refreshPair)
$("pair-frame").addEventListener("input",drawPair)
$("pair-cost").addEventListener("input",drawPrice)
$("pair-export").addEventListener("click",()=>{
 const {rows,a,b}=pairSummary
 const lines=["k,abs_a_mm,abs_b_mm,delta_b_minus_a_mm"]
 for(const r of rows)lines.push([r.k,...[r.x,r.y,r.d].map(x=>x===null?"":Number(x.toFixed(8)))].join(","))
 const uri=URL.createObjectURL(new Blob([lines.join("\r\n")+"\r\n"],{type:"text/csv;charset=utf-8"}))
 const link=document.createElement("a")
 link.href=uri
 link.download="paired-"+a+"-"+b+".csv"
 link.click()
 setTimeout(()=>URL.revokeObjectURL(uri),15000)
 $("pair-download").textContent="CSV requested. Record both source files, settings and method names alongside your table."
})
reset()
})()
