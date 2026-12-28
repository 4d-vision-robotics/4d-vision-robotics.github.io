// One serial processor, fixed capture cadence and explicit end of clip.
((root)=>{
"use strict"
function simulate(c=4,o=1,period=40,stall=0,budget=120,pulse=6){
 if(![c,o,period,stall,budget,pulse].every(Number.isInteger)||c<1||o<0||o>=c||period<1||stall<0||budget<0||pulse<0||pulse>22)
    throw new RangeError("Invalid chunk experiment")
 const jobs=[],rows=[]
 for(let first=0;rows.length<23;first+=c-o){
    const last=Math.min(first+c-1,22),j=jobs.length,m=last-first+1
    const ready=last*period,start=Math.max(ready,j?jobs[j-1].finish:0)
    const work=12+8*m+m*m+(j===2?stall:0),finish=start+work
    jobs.push({first,last,ready,start,finish})
    for(let k=rows.length;k<=last;k++){
        const cap=k*period,latency=finish-cap
        rows.push({k,j,cap,look:last-k,fill:ready-cap,queue:start-ready,work,finish,latency,
                   on:latency<=budget,delta:first<=pulse&&pulse<=last?120/m:0,
                   prefix:first<=pulse&&pulse<=k?120/(k-first+1):0})
    }
 }
 const times=rows.map(r=>r.latency).sort((a,b)=>a-b)
 return {jobs,rows,on:rows.filter(r=>r.on).length,mean:times.reduce((a,b)=>a+b,0)/23,p95:times[21],max:times[22]}
}
if(typeof module==="object"){module.exports=simulate;return}
const get=k=>document.getElementById("tm-"+k),knobs=["c","o","period","stall","limit","pulse","k"]
const examples=[[4,1,40,0,120,6,5],[1,0,40,0,120,6,5],[4,3,40,0,120,6,22],[4,1,40,180,120,6,10],[4,1,40,0,120,6,22],[4,1,40,0,120,6,3],[3,1,30,90,100,4,7]]
const round=n=>Number(n.toFixed(3))
const ink="#d1e2ec",blue="#83ccfa",green="#8ce0b8",orange="#ffaf75",yellow="#ffe275"
const label=(x,y,t,a="middle",color=ink)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" text-anchor="'+a+'">'+t+'</text>'
const line=(x,y,u,v,color,width=1,dash="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
const rect=(x,y,w,h,fill,stroke="none",sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>'
function latency(run,budget,k){
 const peak=50*Math.ceil(Math.max(run.max,budget,50)/50)
 const y=x=>200-155*x/peak,x=i=>44+13*i
 let s=label(4,16,"Latency (ms)","start")+label(345,16,"budget "+budget,"end",yellow)
 for(const ms of [0,peak/2,peak])s+=label(39,y(ms)+4,ms,"end")+line(42,y(ms),342,y(ms),"#446178")
 for(const r of run.rows){
    const u=x(r.k)
    let top=0
    for(const [v,color] of [[r.fill,blue],[r.queue,orange],[r.work,green]]){
        if(v)s+=rect(u,y(top+v),10,y(top)-y(top+v),color)
        top+=v
    }
    if(r.k===k)s+=rect(u-1.5,y(r.latency)-3,13,203-y(r.latency),"none","#fff6ca",2)
    if(r.k%4===0||r.k===22)s+=label(u+5,218,r.k)
 }
 s+=line(42,y(budget),344,y(budget),yellow,1.8,"5 3")+label(193,237,"Output frame")
 for(const [i,word,color] of [[38,"Fill",blue],[136,"Queue",orange],[250,"Work",green]]){
    s+=rect(i,251,12,12,color)+label(i+18,262,word,"start")
 }
 return s
}
function dependencies(run,pulse,k){
 const x=i=>50+i*12,y=i=>34+i*12
 let s=label(190,13,"Input frame")+label(5,30,"Out","start")
 for(const i of [0,4,8,12,16,20,22]){
    s+=label(x(i)+6,30,i)+label(41,y(i)+10,i,"end")
 }
 s+=rect(50,34,276,276,"#152f47")
 for(let i=0;i<=23;i+=4){
    s+=line(x(i),34,x(i),310,"#345063")+line(50,y(i),326,y(i),"#345063")
 }
 for(const row of run.rows){
    const job=run.jobs[row.j]
    for(let i=job.first;i<=job.last;i++){
       const a=x(i)+1,b=y(row.k)+1
       if(i>row.k)s+='<path fill="'+orange+'" d="M'+a+" "+b+'h10v10Z"/>'
       else s+=rect(a,b,10,10,blue)
    }
 }
 s+=rect(x(pulse),33,12,278,"none",green,1.8)+rect(49,y(k),278,12,"none",yellow,1.8)
 s+=label(50,331,"Output "+k,"start",yellow)+label(326,331,"Pulse "+pulse,"end",green)
 return s
}
const table=grid=>grid.map(row=>"<tr>"+row.map((item,i)=>i?"<td>"+item+"</td>":'<th scope="row">'+item+'</th>').join("")+"</tr>").join("")
function paint(){
 get("o").max=Number(get("c").value)-1
 if(+get("o").value>+get("o").max)get("o").value=get("o").max
 get("o").disabled=+get("c").value===1
 const [c,o,period,stall,budget,pulse,k]=knobs.map(id=>+get(id).value)
 knobs.forEach((id,i)=>{
    const v=get(id).value+["","", " ms"," ms"," ms","",""][i]
    get(id+"-v").textContent=v
    get(id).setAttribute("aria-valuetext",v+(id==="o"?" of at most "+(c-1):""))
 })
 const run=simulate(c,o,period,stall,budget,pulse)
 const r=run.rows[k],job=run.jobs[r.j],work=12+8*c+c*c,spacing=(c-o)*period
 const earlier=run.rows.filter(t=>t.k<pulse&&t.delta).map(t=>t.k)
 get("hits").textContent=run.on+" / 23"
 get("p95").textContent=run.p95+" ms"
 get("max").textContent=run.max+" ms"
 const note="Mean "+round(run.mean)+" ms. Regular full chunks need "+work+" ms of work every "+spacing+
    " ms. "+(work>spacing?"The queue grows by "+(work-spacing)+" ms per full chunk.":work===spacing?"There is no spare time to absorb a stall.":"There are "+(spacing-work)+" ms of spare time per full chunk.")
 const trace="Frame "+k+" · first issued by chunk "+r.j+" ["+job.first+", "+job.last+"]. Captured at "+r.cap+" ms. Released at "+r.finish+" ms. "+
   r.fill+" + "+r.queue+" + "+r.work+" = "+r.latency+" ms. "+(r.on?"On time.":"Late.")
 const effect="Pulse at frame "+pulse+". Earlier outputs changed by the full mean · "+(earlier.join(", ")||"none")+
    ". At frame "+k+" the full mean changes by "+round(r.delta)+" mm and the prefix mean by "+round(r.prefix)+" mm."
 get("note").textContent=note
 get("trace").textContent=trace
 get("effect").textContent=effect
 get("bars").innerHTML=latency(run,budget,k)
 get("matrix").innerHTML=dependencies(run,pulse,k)
 get("bars").setAttribute("aria-label",trace+" "+note+" See the delivery table for all times.")
 get("matrix").setAttribute("aria-label",effect+" Each output uses all inputs from its first chunk, listed in the tables.")
 get("jobs").innerHTML=table(run.jobs.map((v,i)=>[i,v.first+"–"+v.last,v.ready,v.start,v.finish]))
 get("rows").innerHTML=table(run.rows.map(v=>[v.k,v.j,v.cap,v.look,v.fill,v.queue,v.work,v.finish,v.latency,v.on?"Yes":"No",round(v.delta),round(v.prefix)]))
 get("jobs").rows[r.j].setAttribute("aria-current","true")
 get("rows").rows[k].setAttribute("aria-current","true")
 get("run").textContent="python3 memory.py --timing --chunk "+c+" --overlap "+o+" --period-ms "+period+" --stall-ms "+stall+
   " --budget-ms "+budget+" --pulse "+pulse+" --frame "+k
}
for(const k of knobs)get(k).addEventListener("input",paint)
get("panel").querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>{
 get("o").max=examples[i][0]-1
 knobs.forEach((key,j)=>get(key).value=examples[i][j])
 paint()
}))
paint()
get("panel").hidden=false
})(globalThis)
