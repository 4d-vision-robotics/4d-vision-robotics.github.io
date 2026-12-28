// Independent one-dimensional mask feedback experiment, with travel in mm.
((root)=>{
"use strict"
function problem(n=4,h=3,jitter=0,d=100,w=0){
 const errors=[-1,.5,1,-.5,.25,-.75,.75,-.25,1,-.5,-1,.5]
 const rows=errors.map((e,i)=>{
   const cart=i>=12-n
   const a=cart ? .4 : .2, flow=(cart?-16:-20)+jitter*e
   return {a,flow,cart,center:-flow/a}
 })
 const r=(row,x)=>row.flow+row.a*x
 const cost=x=>rows.reduce((s,row)=>s+Math.min(h*h,r(row,x)**2),w*((x-d)/5)**2)
 const mask=x=>rows.flatMap((row,i)=>Math.abs(r(row,x))<=h+1e-9?[i]:[])
 function fit(active){
    if(!active.length)return w?d:null
    let mass=w,num=w*d
    for(const i of active){
        const weight=rows[i].cart?4:1
        mass+=weight
        num+=weight*rows[i].center
    }
    return num/mass
 }
 function run(seed){
    let x=seed
    const steps=[]
    for(let j=0;j<29;j++){
        const indices=mask(x),target=fit(indices)
        steps.push({x,indices,target,cost:cost(x)})
        if(target===null)return {steps,status:"no support"}
        if(Math.abs(target-x)<1e-8)return {steps,status:"fixed"}
        x=target
    }
    return {steps,status:"iteration limit"}
 }
 // Enumerate active masks on open cells. The cost is continuous at band edges.
 const cuts=Array.from(new Set(rows.flatMap(row=>[row.center-h/row.a,row.center+h/row.a]))).sort((a,b)=>a-b)
 const candidates=cuts.slice()
 if(w)candidates.push(d)
 for(let j=1;j<cuts.length;j++){
    const l=cuts[j-1],u=cuts[j]
    if(u-l<1e-8)continue
    const v=fit(mask((l+u)/2))
    if(v!==null)candidates.push(Math.max(l,Math.min(u,v)))
 }
 const low=Math.min(...candidates.map(cost))
 const solutions=[]
 for(const x of candidates.sort((a,b)=>a-b))if(Math.abs(cost(x)-low)<1e-8&&
    (!solutions.length||Math.abs(x-solutions[solutions.length-1])>1e-7))solutions.push(x)
 return {rows,run,cost,low,solutions,r}
}
if(typeof module==="object"){module.exports=problem;return}
const get=id=>document.getElementById("rf-"+id)
const knobs=["start","count","cut","noise","encoder","weight"]
const examples=[
 [40,4,3,0,100,0],[100,4,3,0,100,0],[60,4,3,0,100,0],[60,4,8,0,100,0],
 [77,4,3,3,100,0],[40,4,3,0,100,3],[100,4,3,0,40,4],[40,6,4,0,100,4.8]
]
const fmt=x=>x===null?"—":String(Number(x.toFixed(4)))
const txt=(x,y,t,a="middle",color="#d3e4ef")=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" text-anchor="'+a+'">'+t+'</text>'
const line=(x,y,u,v,color,width=1)=>'<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+color+'" stroke-width="'+width+'"/>'
const dot=(x,y,c,size)=>'<circle cx="'+x+'" cy="'+y+'" r="'+size+'" fill="'+c+'"/>'
const table=grid=>grid.map(row=>"<tr>"+row.map((v,i)=>i?"<td>"+v+"</td>":'<th scope="row">'+v+'</th>').join("")+"</tr>").join("")
function show(reset=true){
 const [seed,n,h,b,d,w]=knobs.map(key=>+get(key).value)
 const exp=problem(n,h,b,d,w),result=exp.run(seed),steps=result.steps,last=steps[steps.length-1]
 const current=get("iteration")
 current.max=steps.length-1
 current.disabled=steps.length===1
 if(reset)current.value=0
 const j=+current.value,stage=steps[j]
 ;[...knobs,"iteration"].forEach((k,i)=>{
    const s=get(k).value+[" mm",""," px"," px"," mm",""," / "+(steps.length-1)][i]
    get(k+"-v").textContent=s
    get(k).setAttribute("aria-valuetext",s)
 })
 const costs=Array.from({length:241},(_,i)=>exp.cost(i/2))
 const peak=Math.ceil(Math.max(...costs,1))
 const runs=Array.from({length:121},(_,k)=>exp.run(k))
 const ends=runs.map(o=>o.status==="fixed"?o.steps[o.steps.length-1].x:null)
 const moves=steps.map(t=>t.x)
 const global=exp.solutions.map(fmt).join(", ")
 const start=47,X=x=>start+x*2.48,Y=v=>121-92*v/peak,Z=x=>292-.8*x
 let svg=txt(3,14,"Capped cost  (px²)","start")+txt(3,179,"Final travel  (mm)","start")
 for(const v of [0,40,80,120]){
    svg+=line(X(v),26,X(v),123,"#426077")+line(X(v),194,X(v),294,"#426077")
    svg+=txt(X(v),140,v)+txt(X(v),319,v)
    svg+=txt(start-6,Z(v)+4,v,"end")+line(start,Z(v),X(120),Z(v),"#426077")
 }
 svg+=txt(start-6,Y(0)+4,0,"end")+txt(start-6,Y(peak)+4,Math.ceil(peak),"end")
 svg+=txt(195,154,"Travel x (mm)")+txt(195,340,"Starting travel (mm)")
 svg+='<polyline points="'+costs.map((v,i)=>X(i/2)+","+Y(v)).join(" ")+'" stroke="#96d4fa" stroke-width="2" fill="none"/>'
 for(const x of exp.solutions)svg+='<rect x="'+(X(x)-4)+'" y="'+(Y(exp.low)-4)+'" width="8" height="8" fill="#98edc2"/>'
 for(const x of moves)svg+=dot(X(x),Y(exp.cost(x)),"#ffac78",2)
 svg+=line(X(stage.x),25,X(stage.x),123,"#ffac78",1.2)
 svg+='<circle cx="'+X(stage.x)+'" cy="'+Y(stage.cost)+'" r="5" fill="none" stroke="#ffcf83" stroke-width="2"/>'
 ends.forEach((e,i)=>{
    svg+=e===null?line(X(i),297,X(i),301,"#9daebe",1.5):dot(X(i),Z(e),"#9ae7cf",1.6)
 })
 svg+=line(X(seed),191,X(seed),302,"#ffac78",1.3)
 svg+=dot(X(seed),ends[seed]===null?299:Z(ends[seed]),"#ffac78",4)
 const count=ends.filter(e=>e===null).length
 const outcome=result.status==="fixed"?"Fixed at "+fmt(last.x)+" mm. Gap above best cost "+fmt(Math.max(0,last.cost-exp.low))+" px².":result.status==="no support"?"No support. No travel estimate.":"Iteration limit. No confirmed fit."
 const report="Step "+j+" · "+fmt(stage.x)+" mm. Keep "+stage.indices.length+" of 12. "+(stage.target===null?"No update.":"Propose "+fmt(stage.target)+" mm.")+" "+outcome
 get("report").textContent=report
 get("best").textContent="Global minimum "+fmt(exp.low)+" px² at "+global+" mm. "+count+" of 121 starts return no confirmed fit."
 get("graph").innerHTML=svg
 get("graph").setAttribute("aria-label",report+" "+get("best").textContent+" Tables list costs and final positions for integer starts.")
 get("path").innerHTML=table(steps.map((a,i)=>[i,fmt(a.x),a.indices.length,fmt(a.cost),fmt(a.target)]))
 get("path").rows[j].setAttribute("aria-current","true")
 get("mask").innerHTML=table(exp.rows.map((row,i)=>[i,fmt(row.flow),fmt(exp.r(row,stage.x)),stage.indices.includes(i)?"Keep":"Drop",row.cart?"Cart":"Wall"]))
 get("samples").innerHTML=table(ends.map((e,i)=>[i,fmt(exp.cost(i)),fmt(e),runs[i].status]))
 get("samples").rows[seed].setAttribute("aria-current","true")
 get("run").textContent="python3 consensus.py --refine --start-mm "+seed+" --foreground "+n+" --tolerance "+h+" --noise "+b+" --encoder-mm "+d+" --weight "+w
}
for(const key of knobs)get(key).addEventListener("input",()=>show())
get("iteration").addEventListener("input",()=>show(false))
get("panel").querySelectorAll("button").forEach((b,i)=>b.addEventListener("click",()=>{
    knobs.forEach((k,j)=>get(k).value=examples[i][j])
    show()
}))
get("panel").hidden=false
show()
})(globalThis)
