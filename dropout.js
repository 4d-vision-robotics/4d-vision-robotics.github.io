// Reachable intervals for the workbench segment. Each path keeps one deletion
// choice through both passes. A different choice at each instant would reuse it.
((root)=>{
"use strict"
const frames=Array.from({length:19},(_,i)=>36+i)
const intersect=(a,b)=>a&&b&&a[0]<=b[1]&&b[0]<=a[1]?[Math.max(a[0],b[0]),Math.min(a[1],b[1])]:null
function solve(query=45,cutoff=45,step=8,radius=2,jump=0,probe=370,repair=false){
 const observations=[[36,300,330]]
 for(let k of [39,50,51,54])if(k<=cutoff){
   const p=100+6*k+(k===50?jump:0)
   observations.push([k,p-radius,p+radius])
 }
 const expand=p=>p?[p[0]-step,p[1]+step]:null
 const paths=(repair?observations:observations.slice(0,1)).map(([skip])=>{
   const bands=[]
   let prior=observations[0].slice(1)
   for(let k of frames){
     if(k>36)prior=expand(prior)
     const measurement=observations.find(r=>r[0]===k&&k!==skip)
     if(measurement)prior=intersect(prior,measurement.slice(1))
     bands.push(prior)
   }
   for(let i=17;i>=0;i--)bands[i]=intersect(bands[i],expand(bands[i+1]))
   return {drop:skip===36?null:skip,bands,at:bands[query-36]}
 })
 const series=frames.map((k,i)=>{
    const regions=paths.map(p=>p.bands[i]).filter(Boolean).sort((a,b)=>a[0]-b[0])
    const result=[]
    for(const [u,v] of regions){
        const last=result[result.length-1]
        if(!last||u>last[1])result.push([u,v])
        else last[1]=Math.max(v,last[1])
    }
    return result
 })
 const parts=series[query-36],n=parts.length
 const low=n?parts[0][0]:null,high=n?parts[n-1][1]:null
 const tag=!n?"Inconsistent":parts.some(([a,b])=>a<=probe&&probe<=b)?"Possible":"Excluded"
 return {series,paths,observations,parts,tag,center:n?(low+high)/2:null,error:n?(high-low)/2:null}
}
if(typeof module==="object"){module.exports=solve;return}
const el=id=>document.getElementById("rg-"+id)
const ids=["query","cutoff","step","radius","jump","probe"]
const presets=[[45,45,8,2,0,370,false],[45,50,8,2,0,370,false],[50,50,8,2,38,430,false],
               [50,50,8,2,38,430,true],[50,51,8,2,38,430,true],[54,39,8,2,0,370,false]]
const line=(x,y,u,v,c,w=1,d="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+d+'"/>'
const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const text=(x,y,t,c="#dbeaf3",anchor="middle")=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'">'+t+'</text>'
const bar=(x,y,u,v,c,w=5)=>line(x,y,u,v,c,w)+dot(x,y,w/2,c)+dot(u,v,w/2,c)
const mint="#95eed5",orange="#ffb573",blue="#8bcaf7",grid="#48677e"
const span=p=>p?"["+p.join(", ")+"]":"Empty"
const union=a=>a.length?a.map(span).join(" ∪ "):"Empty"
function timeline(r,q,t){
 const all=r.series.flat(2).concat(r.observations.flatMap(p=>p.slice(1)))
 const floor=50*Math.floor((Math.min(...all)-5)/50),delta=Math.max(25,25*Math.ceil((Math.max(...all)+5-floor)/100))
 const X=k=>50+(k-36)*17,Y=a=>271-214*(a-floor)/(4*delta)
 let s=text(190,19,"Base position (mm)")+
       '<rect x="'+(X(40)-8)+'" y="50" width="169" height="225" fill="#233d52"/>'
 for(let i=0;i<=4;i++){
    const a=floor+delta*i,y=Y(a)
    s+=line(43,y,368,y,grid)+text(37,y+5,a,"#d7e6ed","end")
 }
 for(let k=36;k<=54;k+=3)s+=text(X(k),296,k)
 s+=text(196,326,"Frame  ·  gap 40–49")
 s+=line(X(t),44,X(t),275,"#e8f2ff",1.6,"4 5")
 s+=text(X(q),40,"Q",orange)
 r.series.forEach((ranges,i)=>{
   for(const [a,b] of ranges)s+=bar(X(i+36),Y(a),X(i+36),Y(b),i+36===q?orange:blue,5)
 })
 for(const [k,a,b] of r.observations){
   for(const v of [a,b])s+=line(X(k)-6,Y(v),X(k)+6,Y(v),mint,2.2)
 }
 return s
}
function branches(r,q,probe){
 const numbers=r.parts.flat().concat([probe])
 const min=Math.min(...numbers),max=Math.max(...numbers)
 const base=Math.floor((min-6)/10)*10
 const tick=Math.max(10,10*Math.ceil((max+6-base)/40))
 const X=x=>83+65*(x-base)/tick
 let s=text(190,19,"Explanations at frame "+q)+text(41,51,"Omit")
 for(let i=0;i<=4;i++){
   const a=base+tick*i
   s+=line(X(a),55,X(a),272,grid)+text(X(a),296,a)
 }
 s+=line(X(probe),52,X(probe),275,orange,2,"5 4")
 for(const [j,p] of r.paths.entries()){
   const y=76+32*j
   s+=text(39,y+5,p.drop===null?"None":p.drop)
   s+=p.at?bar(X(p.at[0]),y,X(p.at[1]),y,blue):text(214,y+5,"Inconsistent","#ffceae")
 }
 s+=line(10,231,362,231,grid)+text(39,259,"Union",mint)
 if(!r.parts.length)s+=text(214,259,"Empty")
 for(const [a,b] of r.parts)s+=bar(X(a),254,X(b),254,mint,6)
 return s+text(X(probe),43,probe,orange)+text(212,326,"Position (mm)")
}
const rows=items=>items.map(row=>"<tr>"+row.map((v,i)=>i?"<td>"+v+"</td>":'<th scope="row">'+v+'</th>').join("")+"</tr>").join("")
function show(){
 const values=ids.map(id=>+el(id).value),repair=el("repair").checked
 const [q,t,s,e,j,p]=values,r=solve(...values,repair)
 const kind=q>t?"Prediction":q<t?"Retrospective":"Current"
 ids.forEach((id,i)=>{
   const v=values[i]+(i<2?"":i===2?" mm/frame":" mm")
   el(id+"-v").textContent=v
   el(id).setAttribute("aria-valuetext",i<2?"Frame "+v:v)
 })
 const statement=kind+" · frame "+q+" using data through "+t+". "+(r.parts.length?
     "Feasible X in mm "+union(r.parts)+". Probe "+p+" mm is "+r.tag.toLowerCase()+". Minimax estimate "+r.center+" mm with worst error "+r.error+" mm.":
     "Inconsistent. No path fits the permitted observations and motion bound.")
 el("result").textContent=statement
 el("range").textContent=union(r.parts)
 el("tag").textContent=r.tag
 el("risk").textContent=r.error===null?"—":r.error+" mm"
 el("timeline").innerHTML=timeline(r,q,t)
 el("choices").innerHTML=branches(r,q,p)
 el("timeline").setAttribute("aria-label",kind+" at "+q+". "+r.observations.length+" measurements through "+t+". Per-frame values follow in the table.")
 el("choices").setAttribute("aria-label",statement)
 el("options").innerHTML=rows(r.paths.map(path=>[path.drop===null?"None":path.drop,span(path.at)]))
 el("segments").innerHTML=rows(frames.map((k,i)=>{
    const a=r.observations.find(v=>v[0]===k)
    return [k,a?span(a.slice(1)):k>t&&[39,50,51,54].includes(k)?"Pending":"—",union(r.series[i])]
 }))
 el("segments").rows[q-36].setAttribute("aria-current","true")
 el("command").textContent="python3 audit.py --dropout --query "+q+" --cutoff "+t+" --step "+s+" --radius-mm "+e+" --jump-mm "+j+" --probe-mm "+p+(repair?" --repair":"")
}
ids.forEach(id=>el(id).addEventListener("input",show))
el("repair").addEventListener("change",show)
el("panel").querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>{
 ids.forEach((id,j)=>el(id).value=presets[i][j])
 el("repair").checked=presets[i][6];show()
}))
show()
el("panel").hidden=false
})(globalThis)
