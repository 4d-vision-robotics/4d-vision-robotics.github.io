// World-space evaluation. All coordinates enter as integers in hundredths of a millimeter.
((root)=>{
"use strict"
const gates=[100,300,500,1000]
const names=["Hold","Follow","Scale"]
const landmarks=[[-420,1650],[-500,3800],[-160,2300],[20,4400],[290,1900],[400,3100],[620,2200],[800,4000]]
const sq=(u,v)=>u.reduce((sum,x,i)=>sum+(x-v[i])**2,0)
function score(background=8,step=20,offset=20,gain=125,align=false){
 const fixed=landmarks.slice(0,background).map(([x,z])=>[x,0,z])
 const rows=Array.from({length:64},(_,i)=>[380+i*step,0,2600])
 return names.map((name,m)=>{
    // Only Scale changes Z, and all its depths change by the same positive factor.
    // Hence the offline ratio of the Z medians is exactly 100/gain for Scale.
    const factor=m===2&&align?100/gain:1
    const traces=[],q=gates.map(()=>0),hits=gates.map(()=>0)
    let task=0
    for(const [k,x] of rows.entries()){
        const out=[rows[0],[x[0]+offset*3/5,offset*4/5,x[2]],x][m]
        const pred=out.map(n=>n*(m===2?gain:100))
        const raw=sq(pred,x.map(n=>n*100))
        const err=m===2&&align?0:raw
        const met=gates.map((t,j)=>{
            if(err<(100*t)**2){q[j]++;return true}
            return false
        })
        const ok=raw<3000**2
        if(ok)task++
        traces.push({raw:Math.sqrt(raw)/100,error:Math.sqrt(err)/100,met,ok})
    }
    for(const f of fixed){
        const d2=m===0||m===2&&align?0:m===1?12000**2:sq(f.map(v=>v*gain),f.map(v=>100*v))
        gates.forEach((t,j)=>{if(d2<(100*t)**2)hits[j]+=64})
    }
    q.forEach((n,i)=>hits[i]+=n)
    const rate=(counts,points)=>counts.reduce((a,b)=>a+b)*100/(256*points)
    return {name,factor,hits,q,overall:rate(hits,background+1),moving:rate(q,1),task,traces}
 })
}
if(typeof module==="object") {module.exports=score;return}
const get=id=>document.getElementById("wc-"+id)
const keys=["n","s","b","g","k"]
const fields=keys.map(get)
const box=get("align"),policy=get("policy")
const fmt=x=>Number(x.toFixed(3))
const cells=row=>row.map((v,j)=>j?"<td>"+v+"</td>":'<th scope="row">'+v+'</th>').join("")
const rank=(data,key)=>{
 const best=Math.max(...data.map(r=>r[key]))
 return data.filter(r=>r[key]===best).map(r=>r.name).join(" and ")
}
const reset=[8,20,20,125,5,false,0]
const presets=[reset,[2,20,20,125,5,false,0],[8,20,20,125,5,true,2],[8,20,30,125,5,false,1]]
function paint(){
 const [n,s,b,g,k]=fields.map(field=>Number(field.value))
 const m=+policy.value
 const rows=score(n,s,b,g,box.checked)
 fields.forEach((field,i)=>{
    const text=field.value+[""," mm"," mm","%"," / 63"][i]
    get(keys[i]+"-value").textContent=text
    field.setAttribute("aria-valuetext",text)
 })
 get("body").innerHTML=rows.map((r,i)=>"<tr"+(i===m?' aria-current="true"':"")+">"+
    cells([r.name,fmt(r.overall)+"%",fmt(r.moving)+"%",r.task+"/64"])+"</tr>").join("")
 const r=rows[m],trace=r.traces[k]
 const text="Highest all-point score · "+rank(rows,"overall")+". Highest moving-point score · "+rank(rows,"moving")+". Most raw Q samples under 30 mm · "+rank(rows,"task")+"."
 const description=r.name+" at frame "+k+". Q error "+fmt(trace.raw)+" mm raw, "+fmt(trace.error)+" mm for scoring. "+
     trace.met.filter(Boolean).length+" of 4 distance thresholds met. "+(trace.ok?"Inside":"Outside")+" the strict raw 30 mm bound."
 get("summary").textContent=text
 get("now").textContent=description
 get("counts").innerHTML=gates.map((limit,i)=>"<tr>"+cells([limit+" mm",r.hits[i]+" / "+64*(n+1),r.q[i]+" / 64",trace.met[i]?"Hit":"Miss"])+"</tr>").join("")
 get("factor").textContent=r.name+" · scale factor "+(m===2&&box.checked?"100/"+g+" ≈ "+fmt(r.factor):"1")+". Counts include frame zero."
 const svg=get("chart"),L=68,W=4,top=32
 const label=(x,y,v,anchor="end",fill="#cee4f4")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+fill+'">'+v+'</text>'
 let shape=label(4,14,"mm","start")+label(L,14,"frame "+k,"start","#ffe69b")+label(354,14,"hits","end")
 const total=[...r.q,r.task]
 ;[...gates,"raw 30"].forEach((t,j)=>{
    const y=top+26*j
    shape+=label(L-7,y+12,t)
    r.traces.forEach((sample,i)=>{
        const x=L+i*W
        const hit=j===4?sample.ok:sample.met[j]
        shape+='<rect x="'+x+'" y="'+(y+(hit?0:6))+'" width="3.4" height="'+(hit?16:4)+'" fill="'+(hit?(j===4?"#ffba85":"#9ae6cf"):"#91aac0")+'"/>'
    })
    shape+=label(354,y+12,total[j])
 })
 for(const i of [0,16,32,48,63]) shape+=label(L+i*W+1,177,i,"middle")
 shape+='<rect x="'+(L+W*k-1)+'" y="26" width="6" height="132" fill="none" stroke="#ffe69b" stroke-width="1.6"/>'
 svg.innerHTML=shape
 svg.setAttribute("aria-label",description+" Q hit counts for 100, 300, 500, 1000 and raw 30 mm in that order are "+total.join(", ")+".")
 get("run").textContent="python3 pose.py --world --background "+n+" --travel "+s+" --offset "+b+" --gain "+g+(box.checked?" --align":"")
}
fields.forEach(f=>f.addEventListener("input",paint))
for(const e of [box,policy])e.addEventListener("change",paint)
document.querySelectorAll("#wc-panel button").forEach((button,i)=>button.addEventListener("click",()=>{
 const record=presets[i]
 fields.forEach((field,j)=>field.value=record[j])
 box.checked=record[5]
 policy.value=record[6]
 paint()
}))
paint()
get("panel").hidden=false
})(globalThis)
