// Keep hypotheses in path order. Each row can skip, but real column IDs are exclusive.
((root)=>{
"use strict"
const ids=[-1,0,1]
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const scale=xs=>{const s=sum(xs);return xs.map(x=>x/s)}
const best=a=>a.findIndex(x=>x>=Math.max(...a)-1e-10)
function trial(left=-8,right=2,miss=100,temp=100,event=0){
 const costs=[0,10].map(z=>[miss,(z-left)**2,(z-right)**2])
 const pairs=[]
 for(const a of ids)for(const b of ids){
   if(a>=0&&a===b)continue
   const cost=costs[0][a+1]+costs[1][b+1]
   pairs.push({a,b,cost})
 }
 const low=Math.min(...pairs.map(p=>p.cost))
 const probs=scale(pairs.map(p=>Math.exp((low-p.cost)/temp)))
 pairs.forEach((p,i)=>p.prob=probs[i])
 const rows=["a","b"].map(k=>ids.map(id=>sum(pairs.filter(p=>p[k]===id).map(p=>p.prob))))
 const conditioned=scale(ids.map(id=>sum(pairs.filter(p=>p.a===event&&p.b===id).map(p=>p.prob))))
 for(const p of pairs)p.gain=rows[0][p.a+1]+rows[1][p.b+1]
 const votes=rows.map(row=>best(row)-1)
 const duplicate=votes[0]>=0&&votes[0]===votes[1]
 const joint=pairs.findIndex(p=>p.cost===low)
 const utility=best(pairs.map(p=>p.gain))
 const ties=pairs.filter(p=>p.cost===low).length
 return {pairs,rows,conditioned,votes,duplicate,joint,utility,ties,costs}
}
if(typeof module==="object"){module.exports=trial;return}
const by=id=>document.getElementById("mass-"+id)
const controls=["left","right","miss","temp"].map(by)
const name=i=>i<0?"S":String(i)
const path=(a,b)=>"("+name(a)+", "+name(b)+")"
const label=p=>path(p.a,p.b)
const fmt=n=>n===0?"0":n<.00005?"<0.0001":n.toFixed(4)
const value=n=>fmt(n).replace("<","&lt;")
const ink="#163852",teal="#00675c",clay="#a93e0b",grid="#d0dee4"
const text=(x,y,v,c=ink,anchor="middle")=>`<text x="${x}" y="${y}" font-size="14" text-anchor="${anchor}" fill="${c}">${v}</text>`
const rect=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`
const circle=(x,y,c)=>`<circle cx="${x}" cy="${y}" r="3.5" fill="${c}"/>`
function masses(r,event){
 let s=text(164,21,"Joint probability · A and B")
 r.pairs.forEach((p,i)=>{
   const y=47+i*30,active=p.a===event
   s+=text(37,y+4,label(p))+rect(72,y-6,163,12,grid)+rect(72,y-6,163*p.prob,12,active?teal:"#526f87")
   if(active)s+=circle(10,y,teal)
   s+=text(319,y+4,value(p.prob),ink,"end")
 })
 return s+text(164,264,"Dots · A chooses "+name(event),teal)
}
function contrast(r,event){
 let s=text(164,21,"Query B · before and after")
 ids.forEach((id,i)=>{
    const y=52+i*67
    s+=text(28,y+15,"B "+name(id))
    for(let k of [0,1]){
       const v=(k?r.conditioned:r.rows[1])[i],yy=y+k*22,c=k?clay:teal
       s+=rect(54,yy-7,181,12,grid)+rect(54,yy-7,181*v,12,c)+text(319,yy+4,value(v),c,"end")
    }
 })
 return s+text(83,264,"Top · marginal",teal)+text(238,264,"Below · A = "+name(event),clay)
}
const presets=[[-8,100,100,2],[-8,100,25,2],[-8,124,100,2],[-20,400,100,3],[-8,625,100,2]]
function render(){
 const [l,r,m,t]=controls.map(el=>+el.value)
 const event=+by("event").value
 const model=trial(l,r,m,t,event)
 const {pairs,rows,conditioned,votes,duplicate,joint,utility,ties,costs}=model
 controls.forEach((el,i)=>{
    const v=el.value+(i<2?" mm":" mm²")
    by(el.id.slice(5)+"-v").textContent=v
    el.setAttribute("aria-valuetext",v)
 })
 const list=(name,row,asCost=false)=>'<tr><th scope="row">'+name+'</th>'+row.map(x=>'<td>'+(asCost?x:value(x))+'</td>').join("")+'</tr>'
 by("rows").innerHTML=list("A cost",costs[0],true)+list("B cost",costs[1],true)+list("P(A)",rows[0])+list("P(B)",rows[1])+list("B | A = "+name(event),conditioned)
 by("paths").innerHTML=pairs.map((p,i)=>'<tr'+(p.a===event?' class="in-event"':'')+'><th scope="row">'+label(p)+'</th><td>'+p.cost+'</td><td>'+value(p.prob)+'</td><td>'+value(p.gain)+'</td><td>'+(p.a===event?"Yes":"No")+'</td></tr>').join("")
 const one=pairs[joint],two=pairs[utility]
 by("joint").textContent=label(one)+" · P = "+fmt(one.prob)+(ties>1?" · "+ties+" optima":"")
 by("row").textContent=label(two)+" · "+fmt(two.gain)+" of 2"
 by("free").textContent=path(...votes)+(duplicate?" · conflict":" · legal")
 by("status").textContent=(duplicate?"Separate votes reuse column "+votes[0]+". ":"")+
  (joint===utility?"Both legal decisions agree.":"Changing the objective increases expected row agreements by "+fmt(two.gain-one.gain)+".")+
  " Event A = "+name(event)+" has probability "+fmt(rows[0][event+1])+". Given this event, B chooses 1 with probability "+fmt(conditioned[2])+"."
 by("all").innerHTML=masses(model,event)
 by("after").innerHTML=contrast(model,event)
 by("all").setAttribute("aria-label","All seven jointly legal states. Dots mark A = "+name(event)+". The table lists each probability.")
 by("after").setAttribute("aria-label","B probabilities in skip, 0, 1 order. Marginal "+rows[1].map(fmt).join(", ")+". With A = "+name(event)+", "+conditioned.map(fmt).join(", ")+".")
 by("cmd").textContent="python3 association.py --mass --left "+l+" --right "+r+" --miss "+m+" --temp "+t
}
function preset(i){
 const [l,m,t,r]=presets[i]
 controls.forEach((el,j)=>el.value=[l,r,m,t][j])
 by("event").value=i===3?1:0
 render()
}
by("presets").querySelectorAll("button").forEach((b,i)=>b.addEventListener("click",()=>preset(i)))
controls.forEach(el=>el.addEventListener("input",render))
by("event").addEventListener("change",render)
preset(0)
by("panel").hidden=false
})(globalThis)
